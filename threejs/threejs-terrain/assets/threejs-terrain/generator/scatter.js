import { patchNoise, SquareRandom } from "./random.js";

/** A cell's side in pixels: instances are stored and drawn by the cell. */
const CELL_SIZE = 32;
/** Squares one rule may look at, so a mistyped density can't hang. */
const MAX_CANDIDATES = 20_000_000;

const radians = (degrees) => (degrees * Math.PI) / 180;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

function turn(axis, angle) {
    const s = Math.sin(angle / 2);
    return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
}
// The turn `b`, then `a`.
function after(a, b) {
    return [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ];
}
const xAxis = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)];
const yAxis = ([x, y, z, w]) => [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)];
// From straight up to `up` the short way (the ground never faces down).
function lean(up) {
    const w = 1 + up[1];
    const length = Math.hypot(up[2], up[0], w);
    return [up[2] / length, 0, -up[0] / length, w / length];
}

// A tint darkened and its hue turned.
function vary(color, darken, hue) {
    const [r, g, b] = color.map((c) => c / 255);
    const max = Math.max(r, g, b);
    const chroma = max - Math.min(r, g, b);
    let h = 0;
    if (chroma > 0)
        h = max === r ? 60 * (((g - b) / chroma) % 6) : max === g ? 60 * ((b - r) / chroma + 2) : 60 * ((r - g) / chroma + 4);
    const saturation = max > 0 ? chroma / max : 0;
    const value = clamp(max - darken, 0, 1);
    h = (((h + hue) % 360) + 360) % 360;
    const channel = (n) => {
        const k = (n + h / 60) % 6;
        return Math.round((value - value * saturation * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
    };
    return [channel(5), channel(3), channel(1), color[3]];
}

/** The [[meshes]] entry a rule names. */
function meshId(data, mesh) {
    const { meshes } = data.settings;
    const id = typeof mesh === "number" ? mesh : meshes.findIndex((m) => m.name === mesh);
    if (!meshes[id])
        throw new Error(`[[scatter]] mesh ${JSON.stringify(mesh)} isn't in terrain.toml's [[meshes]] (${meshes.map((m) => m.name).join(", ") || "there are none"})`);
    return id;
}

/** Replaces the terrain's scattered meshes with what the rules make. Returns how many each rule placed. */
export function scatter(data, rules, seed) {
    const groups = new Map();
    const byMesh = new Map();
    const size = data.regionSize;
    const step = data.vertexSpacing;
    const counts = rules.map((rule) => {
        const mesh = meshId(data, rule.mesh);
        const lift = data.settings.meshes[mesh].height_offset;
        const taken = byMesh.get(mesh) ?? new Map();
        byMesh.set(mesh, taken);
        let count = 0;
        for (const placed of candidates(data, rule, rule.density ?? data.settings.meshes[mesh].density, rule.seed + seed, taken)) {
            const up = yAxis(placed.rotation);
            const [x, y, z] = placed.position.map((v, k) => v + up[k] * placed.scale * lift);
            const [rx, rz] = data.regionLocation(x, z);
            if (!data.region(rx, rz))
                continue;
            const local = [x / step - rx * size, y, z / step - rz * size];
            const last = Math.max(Math.floor(size / CELL_SIZE), 1) - 1;
            const cell = (v) => Math.min(Math.floor(Math.max(v, 0) / CELL_SIZE), last);
            const [cx, cz] = [cell(local[0]), cell(local[2])];
            const cells = groups.get(`${rx},${rz}`) ?? new Map();
            groups.set(`${rx},${rz}`, cells);
            const key = `${mesh},${cx},${cz}`;
            const group = cells.get(key) ?? { mesh, cx, cz, items: [] };
            cells.set(key, group);
            group.items.push({ local, placed });
            count++;
        }
        return count;
    });
    for (const region of data.regions) {
        const cells = [...(groups.get(`${region.x},${region.z}`)?.values() ?? [])];
        cells.sort((a, b) => a.mesh - b.mesh || a.cx - b.cx || a.cz - b.cz);
        region.instances = cells.map(({ mesh, cx, cz, items }) => {
            const transforms = new Float32Array(items.length * 10);
            const tints = new Uint8Array(items.length * 4);
            items.forEach(({ local, placed }, i) => {
                transforms.set([...local, ...placed.rotation, placed.scale, placed.scale, placed.scale], i * 10);
                tints.set(placed.tint, i * 4);
            });
            return { mesh, cx, cz, count: items.length, transforms, tints };
        });
    }
    return counts;
}

function* candidates(data, rule, density, seed, taken) {
    if (!(density > 0))
        return;
    const step = 1 / Math.sqrt(density);
    const size = data.regionSize * data.vertexSpacing;
    const { at, radius, spacing } = rule;
    const square = (v) => Math.floor(v / spacing);
    let looked = 0;
    for (const region of data.regions) {
        const x0 = Math.max(region.x * size, at ? at[0] - radius : -Infinity);
        const z0 = Math.max(region.z * size, at ? at[1] - radius : -Infinity);
        const x1 = Math.min((region.x + 1) * size, at ? at[0] + radius : Infinity);
        const z1 = Math.min((region.z + 1) * size, at ? at[1] + radius : Infinity);
        if (x0 >= x1 || z0 >= z1)
            continue;
        const [gx0, gz0, gx1, gz1] = [Math.floor(x0 / step), Math.floor(z0 / step), Math.ceil(x1 / step), Math.ceil(z1 / step)];
        looked += (gx1 - gx0) * (gz1 - gz0);
        if (looked > MAX_CANDIDATES)
            throw new Error(`[[scatter]] ${rule.mesh}: a density of ${density} per m² over this land is too many to look at; lower it or give the rule an \`at\` and \`radius\``);
        for (let gz = gz0; gz < gz1; gz++) {
            for (let gx = gx0; gx < gx1; gx++) {
                const random = new SquareRandom(seed, gx, gz);
                const x = (gx + random.unit()) * step;
                const z = (gz + random.unit()) * step;
                // Each point belongs to the region it's in, so region edges get no doubles.
                const [rx, rz] = data.regionLocation(x, z);
                if (rx !== region.x || rz !== region.z || (at && (x - at[0]) ** 2 + (z - at[1]) ** 2 >= radius * radius))
                    continue;
                const placed = place(data, rule, seed, x, z, random);
                if (!placed)
                    continue;
                if (spacing > 0) {
                    const [sx, sz] = [square(x), square(z)];
                    let crowded = false;
                    for (let dz = -1; dz <= 1 && !crowded; dz++) {
                        for (let dx = -1; dx <= 1 && !crowded; dx++) {
                            crowded = taken.get(`${sx + dx},${sz + dz}`)?.some(([qx, qz]) => (qx - x) ** 2 + (qz - z) ** 2 < spacing * spacing) ?? false;
                        }
                    }
                    if (crowded)
                        continue;
                    const key = `${sx},${sz}`;
                    if (!taken.has(key))
                        taken.set(key, []);
                    taken.get(key).push([x, z]);
                }
                yield placed;
            }
        }
    }
}

// One candidate through the filters and, if it passes, how it stands and its tint.
function place(data, rule, seed, x, z, random) {
    const height = data.surfaceHeight(x, z);
    // A hole, or off the terrain.
    if (!Number.isFinite(height))
        return null;
    if (rule.height_range && (height < rule.height_range[0] || height > rule.height_range[1]))
        return null;
    const [low, high] = rule.slope_range.map((v) => clamp(v, 0, 90));
    const sloped = high - low < 89.99;
    const normal = sloped || rule.align_to_normal ? data.normal(x, z) : null;
    if (sloped) {
        if (!normal)
            return null;
        const degrees = (Math.acos(clamp(normal[1], -1, 1)) * 180) / Math.PI;
        if (degrees < low || degrees > high)
            return null;
    }
    // Drawn whether or not they're used, so changing one rule doesn't reshuffle the others.
    const keep = random.unit();
    const spin = random.unit();
    const tilt = random.signed();
    const grow = random.unit();
    const raise = random.signed();
    const darken = random.unit();
    const hue = random.signed();
    if (rule.noise) {
        const { scale, threshold, octaves, invert } = rule.noise;
        const frequency = 1 / Math.max(scale, 0.01);
        let v = patchNoise(x * frequency, z * frequency, octaves, rule.noise.seed || seed, rule.noise.seed !== 0);
        if (invert)
            v = 1 - v;
        const soft = Math.max(rule.noise.softness, 0);
        const chance = soft > 0 ? clamp((v - (threshold - soft)) / (2 * soft), 0, 1) : v >= threshold ? 1 : 0;
        if (keep >= chance)
            return null;
    }
    if (rule.textures.length > 0) {
        const shown = data.textureId(x, z);
        if (!shown || !Number.isFinite(shown[2]) || !rule.textures.includes(shown[2] > 0.5 ? shown[1] : shown[0]))
            return null;
    }
    // Up, or the ground's normal; a turn about it; a tilt about the instance's X.
    const up = rule.align_to_normal && normal ? normal : [0, 1, 0];
    let rotation = after(turn(up, radians(rule.fixed_rotation + rule.rotation * spin)), lean(up));
    const leaning = radians(rule.fixed_tilt + rule.tilt * tilt);
    if (Math.abs(leaning) > 1e-5)
        rotation = after(turn(xAxis(rotation), leaning), rotation);
    const scale = clamp(rule.scale[0] + (rule.scale[1] - rule.scale[0]) * grow, 0.01, 100);
    const offset = scale * (rule.height_offset + rule.random_height * raise);
    const axis = yAxis(rotation);
    const tint = rule.random_darken > 0 || rule.random_hue > 0 ? vary(rule.color, clamp(rule.random_darken, 0, 1) * darken, rule.random_hue * hue) : rule.color;
    return { position: [x + axis[0] * offset, height + axis[1] * offset, z + axis[2] * offset], rotation, scale, tint };
}
