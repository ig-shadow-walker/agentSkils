// The three.js terrain skill: its installer, its terrain tool, and every example in its pages.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SKILL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'threejs', 'threejs-terrain');
const CODE = join(SKILL, 'assets', 'threejs-terrain');
const { parseSettings } = await import(join(CODE, 'settings.js'));
const { parseRecipe, generate } = await import(join(CODE, 'generator', 'index.js'));
const { decodeInstances, encodeInstances } = await import(join(CODE, 'data.js'));

const work = mkdtempSync(join(tmpdir(), 'terrain-'));
after(() => rmSync(work, { recursive: true, force: true }));
const run = (script, ...args) => execFileSync(process.execPath, [join(SKILL, 'scripts', script), ...args], { cwd: work, encoding: 'utf8' });
const fails = (script, ...args) => {
  const result = spawnSync(process.execPath, [join(SKILL, 'scripts', script), ...args], { cwd: work, encoding: 'utf8' });
  assert.equal(result.status, 1);
  return result.stderr;
};
const floats = (file) => new Float32Array(new Uint8Array(readFileSync(join(work, file))).buffer);

test('the installer copies the code, keeps changed files and refuses a folder of other files', () => {
  run('add_terrain.mjs', '--to', 'dry', '--dry-run');
  assert.ok(!existsSync(join(work, 'dry')));
  run('add_terrain.mjs', '--to', 'src/terrain');
  const code = join(work, 'src/terrain');
  for (const file of ['index.js', 'index.d.ts', 'rapier.js', 'generator/index.js', 'LICENSE.txt']) assert.ok(existsSync(join(code, file)), file);
  assert.ok(!existsSync(join(code, 'package.json')));
  appendFileSync(join(code, 'material.js'), '// mine\n');
  rmSync(join(code, 'png.js'));
  assert.match(run('add_terrain.mjs', '--to', 'src/terrain'), /1 written.*\n.*material\.js/);
  assert.match(readFileSync(join(code, 'material.js'), 'utf8'), /\/\/ mine/);
  // Still known as changed the time after.
  assert.match(run('add_terrain.mjs', '--to', 'src/terrain'), /material\.js/);
  run('add_terrain.mjs', '--to', 'src/terrain', '--force');
  assert.doesNotMatch(readFileSync(join(code, 'material.js'), 'utf8'), /\/\/ mine/);
  assert.match(fails('add_terrain.mjs', '--to', 'src'), /did not come from here/);
});

test('a new terrain is made, and the same seed makes the same land', () => {
  run('terrain.mjs', 'new', 'a', '--size', '128', '--region-size', '64');
  const settings = parseSettings(readFileSync(join(work, 'a/terrain.toml'), 'utf8'));
  assert.deepEqual(settings.regions, ['-01-01', '-01_00', '_00-01', '_00_00']);
  assert.deepEqual(settings.files.height, settings.regions);
  const first = floats('a/_00_00.height.r32');
  assert.equal(first.length, 64 * 64);
  run('terrain.mjs', 'generate', 'a', '--seed', '9');
  assert.notDeepEqual(floats('a/_00_00.height.r32'), first);
  run('terrain.mjs', 'generate', 'a');
  assert.deepEqual(floats('a/_00_00.height.r32'), first);
  assert.match(fails('terrain.mjs', 'new', 'a'), /there already/);
});

test('generating keeps what the user wrote in terrain.toml and drops regions outside the land', () => {
  run('terrain.mjs', 'new', 'b', '--size', '128', '--region-size', '64');
  const file = join(work, 'b/terrain.toml');
  writeFileSync(file, readFileSync(file, 'utf8').replace('world_noise_height = 20.0', 'world_noise_height = 12.5 # mine'));
  const recipe = join(work, 'b/recipe.toml');
  writeFileSync(recipe, readFileSync(recipe, 'utf8').replace('size = 128', 'size = 64').replace('center = [0.0, 0.0]', 'center = [32.0, 32.0]'));
  run('terrain.mjs', 'generate', 'b');
  const text = readFileSync(file, 'utf8');
  assert.match(text, /world_noise_height = 12\.5 # mine/);
  assert.deepEqual(parseSettings(text).regions, ['_00_00']);
  assert.ok(!existsSync(join(work, 'b/-01-01.height.r32')));
});

test('heights survive export and import, and keep-land leaves them alone', () => {
  run('terrain.mjs', 'new', 'c', '--size', '128', '--region-size', '64');
  const before = floats('c/_00_00.height.r32');
  for (const kind of ['r32', 'png', 'r16']) {
    const options = run('terrain.mjs', 'export', 'c', `c.${kind}`).match(/--(?:scale|offset|at) \S+/g).flatMap((o) => o.split(' '));
    run('terrain.mjs', 'import', `c-${kind}`, `c.${kind}`, '--region-size', '64', ...options);
    const back = floats(`c-${kind}/_00_00.height.r32`);
    assert.ok(back.every((h, i) => Math.abs(h - before[i]) < 0.01), kind);
    run('terrain.mjs', 'generate', `c-${kind}`);
    assert.deepEqual(floats(`c-${kind}/_00_00.height.r32`), back);
  }
  run('terrain.mjs', 'generate', 'c', '--keep-land', '--seed', '5');
  assert.deepEqual(floats('c/_00_00.height.r32'), before);
  for (const kind of ['height', 'texture', 'slope', 'control']) run('terrain.mjs', 'map', 'c', kind, '--out', `${kind}.png`);
  assert.match(run('terrain.mjs', 'info', 'c'), /4 region\(s\)/);
});

test('every kind of layer works, holes and scattered meshes included', () => {
  const settings = parseSettings('region_size = 64\n[[meshes]]\nname = "rock"\n');
  const layers = ['noise', 'island', 'mountain', 'plateau', 'terraces', 'crater', 'erosion', 'flatten', 'path', 'river', 'hole'];
  const keys = { mountain: 'at = [0, 0]', plateau: 'height = 20', crater: 'at = [9, 9]', flatten: 'at = [0, 0]', path: 'points = [[-50, 0], [50, 0]]', river: 'points = [[0, -50], [0, 50]]', hole: 'at = [20, 20]' };
  const recipe = `size = 128\n${layers.map((type) => `[[layers]]\ntype = "${type}"\n${keys[type] ?? ''}\n`).join('')}[[layers]]\ntype = "erosion"\nkind = "thermal"\n[[scatter]]\nmesh = "rock"\ndensity = 0.1\nspacing = 2`;
  const { data, scattered } = generate(recipe, { settings });
  assert.ok(data.heightRange.every(Number.isFinite));
  assert.ok(data.hole(20, 20) && !data.hole(40, 40));
  assert.ok(scattered[0] > 100);
  const spots = [...data.instances()].map((i) => i.position);
  assert.equal(spots.length, scattered[0]);
  assert.ok(spots.every(([x, , z]) => !data.hole(x, z)));
  for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 1.99);
  const groups = data.region(0, 0).instances;
  assert.deepEqual(decodeInstances(encodeInstances(groups)), groups);
});

test('mistakes are named', () => {
  assert.throws(() => parseRecipe('[[layers]]\ntype = "mountain"'), /at is missing/);
  assert.throws(() => parseRecipe('[[layers]]\ntype = "noise"\nhight = 3'), /unknown key `hight`/);
  assert.throws(() => parseSettings('[material]\nfoo = 1'), /unknown field `foo`/);
  assert.match(fails('terrain.mjs', 'generate', 'nowhere'), /terrain\.mjs new nowhere/);
  assert.match(fails('terrain.mjs', 'map', 'a', '--bogus'), /has no --bogus/);
});

test('the examples in the pages are right', () => {
  const pages = ['SKILL.md', ...readdirSync(join(SKILL, 'references')).map((name) => `references/${name}`)];
  let checked = 0;
  for (const page of pages) {
    for (const [, body] of readFileSync(join(SKILL, page), 'utf8').matchAll(/```toml\n([\s\S]*?)```/g)) {
      const recipe = page.endsWith('recipe.md');
      assert.doesNotThrow(() => (recipe ? parseRecipe(body) : parseSettings(body)), `${page}:\n${body}`);
      checked++;
    }
  }
  assert.ok(checked >= 5);
  // Every layer, and each key and default its table gives.
  const table = readFileSync(join(SKILL, 'references/recipe.md'), 'utf8').matchAll(/^\| `(\w+)` \| (.*) \|$/gm);
  const needed = { mountain: 'at=[0,0]', crater: 'at=[0,0]', flatten: 'at=[0,0]', hole: 'at=[0,0]', plateau: 'height=1', path: 'points=[[0,0],[1,1]]', river: 'points=[[0,0],[1,1]]' };
  let layers = 0;
  for (const [, type, keys] of table) {
    if (type === 'type') continue;
    const [layer] = parseRecipe(`[[layers]]\ntype="${type}"\n${needed[type] ?? ''}`).layers;
    // Erosion's `amount` depends on its kind, so the reader leaves it open.
    for (const [, key, value] of keys.matchAll(/`(\w+)`[^[`]*?\[(-?[\d.]+|"\w+"|true)\]/g)) if (`${type}.${key}` !== 'erosion.amount') assert.equal(layer[key], JSON.parse(value), `${type}.${key}`);
    layers++;
  }
  assert.equal(layers, 11);
});

test('the skill stands on its own', () => {
  for (const entry of readdirSync(SKILL, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) assert.doesNotMatch(readFileSync(join(entry.parentPath ?? entry.path, entry.name), 'utf8'), /z3d/i, entry.name);
  }
});
