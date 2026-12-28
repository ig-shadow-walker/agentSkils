#!/usr/bin/env node
/**
 * Make and look at terrains for a three.js game. <folder> is the terrain's folder on the site, such as
 * public/terrain/hills.
 *
 *   node terrain.mjs new <folder> [--size 512] [--region-size 256] [--spacing 1]
 *       a terrain.toml and a starter recipe.toml, and the land they make
 *   node terrain.mjs generate <folder> [--seed 7] [--keep-land] [--no-scatter]
 *       makes the land from recipe.toml again (--keep-land: only its textures and scattered meshes)
 *   node terrain.mjs import <folder> <heightmap> [--scale 300] [--offset 0] [--at -512,-512] [--raw-size 1024x512]
 *       heights from a .png (16-bit best), .r16, .raw or .r32 file; --at is its top left corner
 *   node terrain.mjs export <folder> <file.png|.r16|.r32>
 *       the heights as one picture (.png and .r16 spread the lowest to the highest over their range)
 *   node terrain.mjs info <folder>
 *   node terrain.mjs map <folder> [height|texture|slope|control] [--out map.png] [--size 1024]
 *       a picture from above; north (-Z) is up
 *   node terrain.mjs texture <out> <ambientCG id> [--size 1024]
 *   node terrain.mjs texture <out> --color c.png [--height h.png] [--normal n.png] [--roughness r.png]
 *       a ground texture's two packed pictures, <out>_alb_ht.png and <out>_nrm_rgh.png. With an id
 *       (Ground037, Rock023) the 1K maps come from ambientcg.com (CC0, about 20 MB to download)
 *       [--normal-dx] a DirectX normal map   [--smoothness] the roughness map is a smoothness map
 *
 * No dependencies: Node 18 or newer.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateRawSync } from 'node:zlib';
import { getBase, getBlend, getOverlay, isAuto, isHole, isNav } from '../assets/threejs-terrain/control.js';
import { blankRegion, encodeInstances, regionFiles, terrainFromFiles } from '../assets/threejs-terrain/data.js';
import { Grid, generate, parseRecipe } from '../assets/threejs-terrain/generator/index.js';
import { decodePng } from '../assets/threejs-terrain/png.js';
import { REGION_SIZES, locationToString, parseSettings, stringToLocation } from '../assets/threejs-terrain/settings.js';

const PROCEDURAL = ['rock', 'grass', 'dirt', 'snow'];
const FILES = ['height', 'control', 'color', 'instances'];

function fail(message) {
  console.error(message);
  process.exit(1);
}

// ---- Pictures ----

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

/** A PNG file. `channels`: 1 grey, 3 RGB, 4 RGBA; `depth` 8 or 16 bits (big-endian). */
function encodePng(width, height, channels, depth, pixels) {
  const bpp = (channels * depth) / 8;
  const stride = width * bpp;
  const raw = Buffer.alloc((stride + 1) * height);
  // Each row holds its differences from the pixel to the left and the row above (PNG's Paeth filter).
  for (let y = 0, o = 0; y < height; y++) {
    raw[o++] = 4;
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const a = x >= bpp ? pixels[i - bpp] : 0;
      const b = y > 0 ? pixels[i - stride] : 0;
      const c = x >= bpp && y > 0 ? pixels[i - stride - bpp] : 0;
      const pa = Math.abs(b - c);
      const pb = Math.abs(a - c);
      const pc = Math.abs(a + b - 2 * c);
      raw[o++] = pixels[i] - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
    }
  }
  const chunk = (kind, body) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(kind, 4, 'latin1');
    body.copy(out, 8);
    let crc = 0xffffffff;
    for (let i = 4; i < body.length + 8; i++) crc = CRC[(crc ^ out[i]) & 255] ^ (crc >>> 8);
    out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 8);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = depth;
  head[9] = { 1: 0, 3: 2, 4: 6 }[channels];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

async function readPng(bytes, name) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) fail(`${name} is a JPEG: save it as PNG first (textures are data here, and JPEG spoils it).`);
  return decodePng(new Uint8Array(bytes), { grey: true }).catch((error) => fail(`${name}: ${error.message}`));
}

/** Resizes a picture to a square, averaging the pixels each new one covers. */
function resize(image, size) {
  const { width: w, height: h, data } = image;
  if (w === size && h === size) return data;
  const out = new Uint8Array(size * size * 4);
  const spans = (from) =>
    Array.from({ length: size }, (_, i) => {
      const scale = from / size;
      const middle = (i + 0.5) * scale;
      const half = Math.max(scale, 1) / 2;
      const span = [];
      for (let p = Math.floor(middle - half); p < middle + half; p++) {
        const weight = Math.min(p + 1, middle + half) - Math.max(p, middle - half);
        if (weight > 1e-6) span.push([((p % from) + from) % from, weight / (half * 2)]);
      }
      return span;
    });
  const across = spans(w);
  const down = spans(h);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (const [py, wy] of down[y]) for (const [px, wx] of across[x]) sum += data[(py * w + px) * 4 + c] * wx * wy;
        out[(y * size + x) * 4 + c] = Math.round(sum);
      }
    }
  }
  return out;
}

// ---- A terrain's folder ----

const settingsFile = (folder) => join(folder, 'terrain.toml');
const recipeFile = (folder) => join(folder, 'recipe.toml');

function readSettings(folder) {
  const file = settingsFile(folder);
  if (!existsSync(file)) fail(`There's no ${file}: \`terrain.mjs new ${folder}\` makes a terrain.`);
  try {
    return parseSettings(readFileSync(file, 'utf8'));
  } catch (error) {
    return fail(`${file}: ${error.message}`);
  }
}

function readTerrain(folder) {
  const read = async (name) => (existsSync(join(folder, name)) ? new Uint8Array(readFileSync(join(folder, name))) : undefined);
  return terrainFromFiles(readSettings(folder), read).catch((error) => fail(`${folder}: ${error.message}`));
}

const list = (names) => `[${names.map((name) => `"${name}"`).join(', ')}]`;

/** Sets a key's value in TOML text, leaving everything else as it's written. `section` is '' for the top. */
function setKey(text, section, key, value) {
  const lines = `\n${text}`;
  let start = 0;
  if (section) {
    const found = lines.match(new RegExp(`\\n\\[${section}\\][^\\n]*`));
    start = found.index + found[0].length;
  }
  const next = lines.slice(start).search(/\n\s*\[/);
  const end = next < 0 ? lines.length : start + next;
  const body = lines.slice(start, end);
  const line = new RegExp(`(\\n\\s*${key}\\s*=\\s*)(?:\\[[^\\]]*\\]|[^\\n#]*?)(?=\\s*(?:#[^\\n]*)?(?:\\n|$))`);
  const changed = line.test(body) ? body.replace(line, (_, before) => before + value) : `${body.trimEnd()}\n${key} = ${value}\n`;
  return (lines.slice(0, start) + changed + lines.slice(end)).slice(1);
}

/** Writes a terrain's maps, its region list and [files]; `maps` are the kinds to write. */
function writeTerrain(folder, data, maps) {
  const bytes = {
    height: (r) => littleEndian(r.height),
    control: (r) => littleEndian(r.control),
    instances: (r) => (r.instances.length ? encodeInstances(r.instances) : null),
  };
  const before = readSettings(folder).regions;
  const regions = [...data.regions].sort((a, b) => a.x - b.x || a.z - b.z);
  const names = regions.map((r) => locationToString(r.x, r.z));
  for (const region of regions) {
    for (const map of maps) {
      const file = join(folder, regionFiles(region.x, region.z)[FILES.indexOf(map)]);
      const body = bytes[map](region);
      if (body) writeFileSync(file, body);
      else rmSync(file, { force: true });
    }
  }
  for (const name of before.filter((n) => !names.includes(n))) for (const file of regionFiles(...stringToLocation(name))) rmSync(join(folder, file), { force: true });
  let text = readFileSync(settingsFile(folder), 'utf8');
  text = setKey(text, '', 'version', '2');
  text = setKey(text, '', 'regions', list(names));
  if (!/^\[files\]/m.test(text)) text = `${text.trimEnd()}\n\n# The files each region has (terrain.mjs writes this): the game asks only for these.\n[files]\n`;
  FILES.forEach((map, i) => {
    const there = regions.filter((r) => existsSync(join(folder, regionFiles(r.x, r.z)[i]))).map((r) => locationToString(r.x, r.z));
    text = setKey(text, 'files', map, list(there));
  });
  writeFileSync(settingsFile(folder), text);
}

function littleEndian(values) {
  const out = Buffer.alloc(values.length * 4);
  const float = values instanceof Float32Array;
  values.forEach((v, i) => (float ? out.writeFloatLE(v, i * 4) : out.writeUInt32LE(v, i * 4)));
  return out;
}

function wholeGrid(data) {
  if (!data.regions.length) fail('The terrain has no land yet.');
  const size = data.regionSize;
  const low = (axis) => Math.min(...data.regions.map((r) => r[axis]));
  const high = (axis) => Math.max(...data.regions.map((r) => r[axis]));
  const [x0, z0] = [low('x'), low('z')];
  const grid = new Grid(x0 * size, z0 * size, (high('x') - x0 + 1) * size, (high('z') - z0 + 1) * size, data.vertexSpacing);
  const present = new Uint8Array(grid.height.length);
  for (const region of data.regions) {
    for (let z = 0; z < size; z++) {
      const at = ((region.z - z0) * size + z) * grid.width + (region.x - x0) * size;
      grid.height.set(region.height.subarray(z * size, (z + 1) * size), at);
      grid.control.set(region.control.subarray(z * size, (z + 1) * size), at);
      present.fill(1, at, at + size);
    }
  }
  return { grid, present };
}

const names = (settings) => (settings.textures.length ? settings.textures.map((t, i) => t.name || `texture ${i}`) : PROCEDURAL);
const metres = (range) => `${range[0].toFixed(1)} to ${range[1].toFixed(1)} m`;

// ---- What it does ----

const starterSettings = (regionSize, spacing) => `# A terrain for three.js. recipe.toml makes its land (terrain.mjs generate); every key here is in the
# threejs-terrain skill's references/format.md.
version = 2
region_size = ${regionSize}
vertex_spacing = ${spacing}
regions = []

[material]
world_background = "noise"   # low hills beyond the land, so it has no edge ("flat" or "none")
world_noise_height = 20.0

# The ground textures, by id. With none listed it draws its own: 0 rock, 1 grass, 2 dirt, 3 snow.
# [[textures]]
# name = "rock"
# albedo = "textures/rock_alb_ht.png"      # terrain.mjs texture makes these two
# normal = "textures/rock_nrm_rgh.png"

# What the recipe's [[scatter]] rules place.
[[meshes]]
name = "grass"               # no scene: crossed cards with a grass picture
generated_size = [0.9, 0.7]
cast_shadows = false
lod_ranges = [80.0]          # metres it's drawn to
wind_strength = 0.08
`;

const starterRecipe = (size) => {
  const n = (k) => `${Math.round(size * k)}.0`;
  return `# How \`terrain.mjs generate\` makes this land: layers in order, then textures, then scattered meshes.
# The same recipe and seed always make the same land. Every layer and rule is in the threejs-terrain
# skill's references/recipe.md.
seed = 1
size = ${size}
center = [0.0, 0.0]

[[layers]]                 # rolling hills
type = "noise"
scale = ${n(0.4)}
height = 30.0
warp = 20.0

[[layers]]
type = "mountain"
at = [${n(0.25)}, ${n(-0.25)}]
radius = ${n(0.2)}
height = 60.0
roughness = 0.5

[[layers]]                 # gullies and worn slopes, before what people built
type = "erosion"
strength = 0.4

[[layers]]                 # from its source to its mouth
type = "river"
points = [[${n(-0.45)}, ${n(-0.25)}], [0.0, 0.0], [${n(0.25)}, ${n(0.45)}]]
width = 8.0
depth = 3.0
banks = 10.0
texture = 2

[[layers]]
type = "path"
points = [[${n(-0.45)}, ${n(0.25)}], [${n(-0.25)}, ${n(0.1)}], [${n(0.25)}, ${n(0.1)}]]
width = 5.0
texture = 2

[[textures]]               # grass on gentle ground
texture = 1
slope = [0.0, 30.0]

[[textures]]               # rock on steep ground
texture = 0
slope = [30.0, 90.0]

[[textures]]               # snow up high
texture = 3
height = [70.0, 1000.0]
softness = 8.0

[[scatter]]
mesh = "grass"
density = 0.4
slope_range = [0.0, 25.0]
textures = [1]
noise = { scale = 30.0, threshold = 0.45, softness = 0.15 }
scale = [0.7, 1.3]
random_darken = 0.25
random_hue = 6.0
`;
};

// With no layers a recipe only dresses the land that's there.
const DRESSING = `# The heights come from a heightmap, so there are no [[layers]]: \`terrain.mjs generate\` keeps them and lays
# these textures (and [[scatter]] rules) over them. See the threejs-terrain skill's references/recipe.md.
seed = 1

[[textures]]               # grass on gentle ground
texture = 1
slope = [0.0, 30.0]

[[textures]]               # rock on steep ground
texture = 0
slope = [30.0, 90.0]
`;

function create(folder, options) {
  const regionSize = options.number('region-size', 256);
  const spacing = options.number('spacing', 1);
  if (!REGION_SIZES.includes(regionSize)) fail(`--region-size is one of ${REGION_SIZES.join(', ')}, not ${regionSize}.`);
  if (!(spacing > 0)) fail('--spacing is more than 0.');
  if (existsSync(settingsFile(folder))) fail(`${settingsFile(folder)} is there already.`);
  mkdirSync(folder, { recursive: true });
  writeFileSync(settingsFile(folder), starterSettings(regionSize, spacing));
}

const commands = {
  async new([folder], options) {
    const size = options.number('size', 512);
    if (!(size > 0)) fail('--size is more than 0.');
    create(folder, options);
    if (!existsSync(recipeFile(folder))) writeFileSync(recipeFile(folder), starterRecipe(size));
    await commands.generate([folder], options);
  },

  async generate([folder], options) {
    const settings = readSettings(folder);
    if (!existsSync(recipeFile(folder))) fail(`There's no ${recipeFile(folder)}: the skill's references/recipe.md says how to write one.`);
    const started = Date.now();
    let recipe;
    let made;
    try {
      recipe = parseRecipe(readFileSync(recipeFile(folder), 'utf8'));
      const land = settings.regions.length > 0;
      const keep = land && (options.flag('keep-land') || recipe.layers.length === 0) ? await readTerrain(folder) : undefined;
      if (!recipe.size && land && !keep) {
        // The regions there are.
        const width = settings.region_size * settings.vertex_spacing;
        const at = settings.regions.map(stringToLocation);
        const range = [0, 1].map((k) => [Math.min(...at.map((l) => l[k])) * width, (Math.max(...at.map((l) => l[k])) + 1) * width]);
        recipe.size = range.map(([a, b]) => b - a);
        recipe.center = range.map(([a, b]) => (a + b) / 2);
      }
      made = generate(recipe, { settings, keep, seed: options.has('seed') ? options.number('seed') : undefined, scatter: !options.flag('no-scatter') });
    } catch (error) {
      return fail(`${recipeFile(folder)}: ${error.message}`);
    }
    writeTerrain(folder, made.data, ['height', 'control', 'instances']);
    const width = settings.region_size * settings.vertex_spacing;
    console.log(`${folder}: ${made.data.regions.length} region(s) of ${width} m, heights ${metres(made.data.heightRange)}, in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
    const share = (part) => `${(part * 100).toFixed(0)}%`;
    console.log(`  Ground: ${[...made.textures].map(([t, part]) => `${names(settings)[t] ?? `texture ${t}`} ${share(part)}`).concat(`by slope (autoshader) ${share(made.auto)}`).join(', ')}.`);
    if (made.scattered.length) console.log(`  Scattered: ${made.scattered.map((n, i) => `${n} ${recipe.scatter[i].mesh}`).join(', ')}.`);
    for (const t of made.textures.keys()) if (t >= names(settings).length) console.log(`  Texture ${t} isn't in terrain.toml's [[textures]], so it can't be drawn.`);
  },

  async import([folder, file], options) {
    if (!file) fail('Say which heightmap: terrain.mjs import <folder> <file>');
    if (!existsSync(file)) fail(`There's no ${file}.`);
    const scale = options.number('scale', 1);
    const offset = options.number('offset', 0);
    const image = await readHeightmap(file, options.text('raw-size'));
    if (!existsSync(settingsFile(folder))) create(folder, options);
    const data = await readTerrain(folder);
    const { regionSize: size, vertexSpacing: spacing } = data;
    const corner = options.has('at') ? options.text('at').split(',').map(Number) : [(-image.width * spacing) / 2, (-image.height * spacing) / 2];
    if (corner.length !== 2 || !corner.every(Number.isFinite)) fail('--at is x,z in metres, like --at -512,-512');
    const [x0, z0] = corner.map((v) => Math.floor(v / spacing));
    const [lx, lz, hx, hz] = [x0, z0, x0 + image.width - 1, z0 + image.height - 1].map((v) => Math.floor(v / size));
    if (Math.min(lx, lz) < -16 || Math.max(hx, hz) > 15) fail(`A ${image.width}×${image.height} heightmap doesn't fit in 32 × 32 regions of ${size} pixels there: use bigger regions (--region-size), or --at.`);
    for (let rz = lz; rz <= hz; rz++) {
      for (let rx = lx; rx <= hx; rx++) {
        const region = data.region(rx, rz) ?? blankRegion(rx, rz, size);
        for (let i = 0; i < size * size; i++) {
          const px = rx * size + (i % size) - x0;
          const pz = rz * size + Math.floor(i / size) - z0;
          if (px < 0 || pz < 0 || px >= image.width || pz >= image.height) continue;
          const v = image.values[pz * image.width + px];
          region.height[i] = Number.isFinite(v) ? v * scale + offset : offset;
        }
        data.addRegion(region);
      }
    }
    writeTerrain(folder, data, ['height', 'control', 'instances']);
    console.log(`${file} (${image.width}×${image.height}) is in ${folder} from (${corner.join(', ')}): ${data.regions.length} region(s), heights ${metres(data.heightRange)}.`);
    if (data.heightRange[1] - data.heightRange[0] < 2) console.log('  That is almost flat: .png, .r16 and .raw heights go from 0 to 1, so they need --scale (their height in metres).');
    if (!existsSync(recipeFile(folder))) {
      writeFileSync(recipeFile(folder), DRESSING);
      console.log(`  ${recipeFile(folder)} has texturing rules for it: \`terrain.mjs generate ${folder}\` lays them.`);
    } else console.log('  `terrain.mjs generate --keep-land` lays the recipe\'s textures and meshes on it; without --keep-land the recipe\'s own land replaces it.');
  },

  async export([folder, file]) {
    if (!file) fail('Say where to: terrain.mjs export <folder> <file.png>');
    const data = await readTerrain(folder);
    const { grid } = wholeGrid(data);
    const [low, high] = data.heightRange;
    const part = (h) => Math.round((Math.min(Math.max(h - low, 0) / Math.max(high - low, 1e-6), 1)) * 65535);
    const kind = extname(file).toLowerCase();
    let body;
    if (kind === '.r32') body = littleEndian(grid.height);
    else if (kind === '.r16' || kind === '.raw' || kind === '.png') {
      body = Buffer.alloc(grid.height.length * 2);
      grid.height.forEach((h, i) => (kind === '.png' ? body.writeUInt16BE(part(h), i * 2) : body.writeUInt16LE(part(h), i * 2)));
      if (kind === '.png') body = encodePng(grid.width, grid.depth, 1, 16, body);
    } else fail('Heightmaps are written as .png, .r16, .raw or .r32.');
    writeFileSync(file, body);
    console.log(`${file}: ${grid.width}×${grid.depth}${kind === '.r32' ? ', heights in metres' : `. To bring it back: --scale ${+(high - low).toFixed(3)} --offset ${+low.toFixed(3)}`} --at ${grid.worldX(0)},${grid.worldZ(0)}`);
  },

  async info([folder]) {
    const data = await readTerrain(folder);
    const { settings } = data;
    const width = data.regionSize * data.vertexSpacing;
    console.log(`${folder}: ${data.regions.length} region(s) of ${data.regionSize} pixels, ${data.vertexSpacing} m apart (${width} m a region)`);
    if (data.regions.length) {
      const range = (axis) => [Math.min(...data.regions.map((r) => r[axis])) * width, (Math.max(...data.regions.map((r) => r[axis])) + 1) * width];
      console.log(`  covers x ${range('x').join(' to ')}, z ${range('z').join(' to ')}; heights ${metres(data.heightRange)}`);
    }
    console.log(`  textures: ${names(settings).map((n, i) => `${i} ${n}`).join(', ')}${settings.textures.length ? '' : ' (its own)'}`);
    const counts = settings.meshes.map(() => 0);
    let holes = 0;
    for (const region of data.regions) {
      for (const group of region.instances) counts[group.mesh] = (counts[group.mesh] ?? 0) + group.count;
      for (const c of region.control) if (isHole(c)) holes++;
    }
    if (counts.length) console.log(`  meshes: ${counts.map((n, i) => `${n} ${settings.meshes[i]?.name || `mesh ${i}`}`).join(', ')}`);
    console.log(`  ${holes} hole pixel(s); collision "${settings.collision.mode}"; background "${settings.material.world_background}"`);
  },

  async map([folder, kind = 'height'], options) {
    if (!['height', 'texture', 'slope', 'control'].includes(kind)) fail(`A map shows height, texture, slope or control, not ${kind}.`);
    const data = await readTerrain(folder);
    const picture = drawMap(data, kind, options.number('size', 1024));
    const file = options.text('out') ?? `terrain-${basename(resolve(folder))}-${kind}.png`;
    mkdirSync(dirname(resolve(file)), { recursive: true });
    writeFileSync(file, encodePng(picture.width, picture.height, 3, 8, picture.pixels));
    console.log(`${file}: ${picture.width}×${picture.height}, ${picture.metres} m a pixel. The top left is (${picture.min.join(', ')}), north (-Z) is up; dark lines are region edges, the pink cross is the origin.`);
    if (kind === 'height') console.log(`  Heights ${metres(data.heightRange)}: blue below 0, then sand, green, brown and white at the top.`);
    if (kind === 'slope') console.log('  Green is flat, yellow 30°, red 45° and steeper. Black: holes.');
    if (kind === 'texture' || kind === 'control') console.log(`  ${names(data.settings).map((n, i) => `${i} ${n} rgb(${textureColor(i)})`).join(', ')}. Black: holes.${kind === 'control' ? ' Pale: the autoshader picks.' : ''}`);
  },

  async texture([out, id], options) {
    if (!out || (!id && !options.has('color'))) fail('Say what to pack: terrain.mjs texture public/textures/grass Ground037, or with --color and the other maps.');
    const maps = {};
    if (id) {
      Object.assign(maps, await ambientCg(id));
    } else {
      for (const key of ['color', 'height', 'normal', 'roughness']) {
        const file = options.text(key);
        if (!file) continue;
        if (!existsSync(file)) fail(`There's no ${file}.`);
        maps[key] = await readPng(readFileSync(file), file);
      }
    }
    const size = options.number('size', 2 ** Math.round(Math.log2(Math.max(maps.color.width, maps.color.height))));
    if (!Number.isInteger(Math.log2(size)) || size > 8192) fail(`--size is a power of two up to 8192, not ${size}: the ground's textures must be.`);
    const { color, height, normal, roughness } = Object.fromEntries(Object.entries(maps).map(([key, image]) => [key, image && resize(image, size)]));
    const albedo = Buffer.alloc(size * size * 4);
    const surface = Buffer.alloc(size * size * 4);
    for (let i = 0; i < albedo.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        albedo[i + c] = color[i + c];
        surface[i + c] = normal ? normal[i + c] : c === 2 ? 255 : 128;
      }
      if (normal && options.flag('normal-dx')) surface[i + 1] = 255 - surface[i + 1];
      albedo[i + 3] = height ? height[i] : 128;
      const rough = roughness ? roughness[i] : 255;
      surface[i + 3] = roughness && options.flag('smoothness') ? 255 - rough : rough;
    }
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(`${out}_alb_ht.png`, encodePng(size, size, 4, 8, albedo));
    writeFileSync(`${out}_nrm_rgh.png`, encodePng(size, size, 4, 8, surface));
    const missing = ['height', 'normal', 'roughness'].filter((key) => !maps[key]);
    console.log(`${out}_alb_ht.png and ${out}_nrm_rgh.png: ${size}×${size}${missing.length ? ` (no ${missing.join(', ')} map)` : ''}. In terrain.toml, after the ones there:\n`);
    const path = resolve(out).replaceAll('\\', '/').replace(/^.*\/(?:public|static)\//, '');
    console.log(`[[textures]]\nname = "${basename(out)}"\nalbedo = "${path}_alb_ht.png"\nnormal = "${path}_nrm_rgh.png"`);
  },
};

async function readHeightmap(file, rawSize) {
  const bytes = readFileSync(file);
  const kind = extname(file).toLowerCase();
  if (kind === '.png') {
    const image = await readPng(bytes, file);
    return { width: image.width, height: image.height, values: Float32Array.from(image.grey, (v) => v / 65535) };
  }
  if (!['.r16', '.raw', '.r32'].includes(kind)) fail(`Heightmaps are .png, .r16, .raw or .r32, not ${kind || 'a file without an ending'}.`);
  const size = kind === '.r32' ? 4 : 2;
  const count = Math.floor(bytes.length / size);
  let [width, height] = rawSize ? rawSize.toLowerCase().split('x').map(Number) : [];
  if (!rawSize) width = height = Math.round(Math.sqrt(count));
  if (!(width * height === count)) fail(`${file} has ${count} heights, ${rawSize ? `not ${rawSize}` : 'which isn\'t a square: give its size with --raw-size 1024x512'}.`);
  return { width, height, values: Float32Array.from({ length: count }, (_, i) => (size === 4 ? bytes.readFloatLE(i * 4) : bytes.readUInt16LE(i * 2) / 65535)) };
}

/** A material's 1K maps from ambientCG. */
async function ambientCg(id) {
  if (!/^[A-Za-z]+\d+[A-Z]?$/.test(id)) fail(`"${id}" isn't an ambientCG material's id: they look like Ground037 or Rock023 (https://ambientcg.com/list?type=material).`);
  const site = process.env.AMBIENTCG_URL ?? 'https://ambientcg.com';
  const file = `${id}_1K-PNG.zip`;
  console.log(`Downloading ${file} from ${site}...`);
  const response = await fetch(`${site}/get?file=${file}`).catch((error) => fail(`Couldn't reach ${site}: ${error.message}`));
  if (!response.ok) fail(`${site} answered ${response.status} for ${file}: is "${id}" on ambientcg.com, with capitals as they write it?`);
  const zip = unzip(Buffer.from(await response.arrayBuffer()), file);
  const map = async (kind) => {
    const name = [...zip.keys()].find((key) => key.endsWith(`_${kind}.png`));
    return name && readPng(zip.get(name)(), name);
  };
  const maps = { color: await map('Color'), height: await map('Displacement'), normal: await map('NormalGL'), roughness: await map('Roughness') };
  if (!maps.color) fail(`${file} has no colour map.`);
  return maps;
}

/** A zip file's entries by name, each read when it's called. */
function unzip(bytes, name) {
  let end = bytes.length - 22;
  while (end >= 0 && bytes.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) fail(`${name} isn't a zip file.`);
  const entries = new Map();
  for (let at = bytes.readUInt32LE(end + 16), n = bytes.readUInt16LE(end + 10); n > 0; n--) {
    const [method, packed, length, extra, comment, start] = [bytes.readUInt16LE(at + 10), bytes.readUInt32LE(at + 20), bytes.readUInt16LE(at + 28), bytes.readUInt16LE(at + 30), bytes.readUInt16LE(at + 32), bytes.readUInt32LE(at + 42)];
    entries.set(bytes.toString('utf8', at + 46, at + 46 + length), () => {
      const from = start + 30 + bytes.readUInt16LE(start + 26) + bytes.readUInt16LE(start + 28);
      const body = bytes.subarray(from, from + packed);
      return method === 0 ? body : inflateRawSync(body);
    });
    at += 46 + length + extra + comment;
  }
  return entries;
}

const PALETTE = [[128, 124, 118], [86, 140, 62], [142, 104, 66], [236, 238, 244], [214, 190, 120], [64, 96, 160], [170, 70, 60], [40, 90, 50], [150, 90, 170], [220, 140, 60], [90, 170, 170], [100, 60, 40], [190, 190, 80], [60, 60, 60], [230, 120, 160], [120, 160, 220]];
const textureColor = (id) => PALETTE[id % PALETTE.length];
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/** The terrain from above, at most `most` pixels on its longer side. */
function drawMap(data, kind, most) {
  const { grid, present } = wholeGrid(data);
  const m = data.settings.material;
  const [low, high] = data.heightRange;
  const step = Math.max(Math.ceil(Math.max(grid.width, grid.depth) / Math.max(most, 16)), 1);
  const width = Math.ceil(grid.width / step);
  const height = Math.ceil(grid.depth / step);
  const pixels = Buffer.alloc(width * height * 3);
  const stops = [[0, [200, 190, 140]], [0.08, [96, 150, 70]], [0.4, [60, 105, 50]], [0.7, [130, 110, 90]], [0.95, [245, 245, 250]]];
  const byHeight = (h) => {
    if (h < 0) return mix([70, 130, 190], [20, 50, 110], clamp(-h / Math.max(-low, 10), 0, 1));
    const t = clamp(h / Math.max(high, low + 1, 1), 0, 1);
    const k = stops.findIndex(([at]) => t <= at);
    if (k < 0) return stops[4][1];
    return k === 0 ? stops[0][1] : mix(stops[k - 1][1], stops[k][1], (t - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0]));
  };
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const [x, z] = [px * step, py * step];
      const i = z * grid.width + x;
      const control = grid.control[i];
      let color = [24, 24, 28];
      if (present[i] && isHole(control)) color = [0, 0, 0];
      else if (present[i]) {
        const normal = grid.normal(x, z);
        // Light from the north-west.
        const lit = (c) => c.map((v) => v * (0.35 + 0.8 * Math.max((normal[0] * -0.5 + normal[1] * 0.75 + normal[2] * -0.43) / 0.999, 0)));
        if (kind === 'height') color = lit(byHeight(grid.height[i]));
        else if (kind === 'slope') {
          const slope = grid.slope(x, z);
          color = slope < 30 ? mix([60, 160, 70], [230, 210, 60], slope / 30) : mix([230, 210, 60], [200, 40, 40], Math.min((slope - 30) / 15, 1));
        } else {
          let [base, overlay, blend] = [getBase(control), getOverlay(control), getBlend(control) / 255];
          if (kind === 'texture' && m.auto_shader && isAuto(control)) {
            [base, overlay] = [m.auto_base_texture, m.auto_overlay_texture];
            blend = clamp(m.auto_slope * 2 * (normal[1] - 1) + 1 - m.auto_height_reduction * 0.01 * grid.height[i], 0, 1);
          }
          color = mix(textureColor(base), textureColor(overlay), blend);
          if (kind === 'texture') color = lit(color);
          else {
            if (isAuto(control)) color = mix(color, [235, 235, 235], 0.6);
            if (isNav(control)) color = mix(color, [40, 90, 255], 0.45);
          }
        }
      }
      const [vx, vz] = [grid.startX + x, grid.startZ + z];
      const edge = (v) => ((v % data.regionSize) + data.regionSize) % data.regionSize < step;
      if (edge(vx) || edge(vz)) color = mix(color, [0, 0, 0], 0.45);
      if (Math.abs(vx) <= 3 * step && Math.abs(vz) <= 3 * step && (Math.abs(vx) < step || Math.abs(vz) < step)) color = [255, 40, 200];
      color.forEach((v, k) => (pixels[(py * width + px) * 3 + k] = clamp(Math.round(v), 0, 255)));
    }
  }
  return { width, height, pixels, metres: step * grid.spacing, min: [grid.worldX(0), grid.worldZ(0)] };
}

// ---- The command line ----

const TAKES = {
  new: ['size', 'region-size', 'spacing'],
  generate: ['seed'],
  import: ['scale', 'offset', 'at', 'raw-size', 'region-size', 'spacing'],
  export: [],
  info: [],
  map: ['out', 'size'],
  texture: ['size', 'color', 'height', 'normal', 'roughness'],
};
const FLAGS = { generate: ['keep-land', 'no-scatter'], texture: ['normal-dx', 'smoothness'] };

const [command, ...rest] = process.argv.slice(2);
if (!command || command === '--help' || command === '-h' || rest.includes('--help')) {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').match(/\/\*\*\n([\s\S]*?)\n \*\//)[1].replace(/^ \* ?/gm, ''));
  process.exit();
}
if (!Object.hasOwn(commands, command)) fail(`There's no "${command}": it's ${Object.keys(commands).join(', ')}. Run it with --help.`);
const values = {};
const words = [];
for (let i = 0; i < rest.length; i++) {
  const arg = rest[i];
  if (!arg.startsWith('--')) words.push(arg);
  else if (FLAGS[command]?.includes(arg.slice(2))) values[arg.slice(2)] = true;
  else if (!TAKES[command].includes(arg.slice(2))) fail(`${command} has no ${arg}. Run it with --help.`);
  else if (rest[i + 1] === undefined) fail(`${arg} needs a value.`);
  else values[arg.slice(2)] = rest[++i];
}
if (!words.length) fail(`Say which folder: terrain.mjs ${command} public/terrain/hills`);
await commands[command](words, {
  has: (key) => key in values,
  flag: (key) => values[key] === true,
  text: (key) => values[key],
  number(key, fallback) {
    if (!(key in values)) return fallback;
    const n = Number(values[key]);
    if (values[key] === '' || !Number.isFinite(n)) fail(`--${key} is a number, not ${values[key]}.`);
    return n;
  },
});
