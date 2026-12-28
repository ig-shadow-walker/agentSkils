// Makes the land a recipe describes: heights layer by layer, then the textures.

import { CONTROL_DEFAULT } from "../control.js";
import { Noise, Random } from "./random.js";

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const lerp = (a, b, t) => a + (b - a) * t;
function smoothstep(e0, e1, x) {
    if (e1 <= e0)
        return x < e0 ? 0 : 1;
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
}
// 1 inside the range, fading to 0 over `soft` outside each end.
function within(v, range, soft) {
    const lo = Math.min(...range);
    const hi = Math.max(...range);
    soft = Math.max(soft, 0);
    return smoothstep(lo - soft, lo, v) * (1 - smoothstep(hi, hi + soft, v));
}

/** A rectangle of the terrain's maps: one pixel a vertex, `spacing` metres apart. */
export class Grid {
    startX;
    startZ;
    width;
    depth;
    spacing;
    height;
    control;

    constructor(
    /** The first pixel's place on the vertex grid (its world position over the spacing). */
    startX, startZ, width, depth, spacing) {
        this.startX = startX;
        this.startZ = startZ;
        this.width = width;
        this.depth = depth;
        this.spacing = spacing;
        this.height = new Float32Array(width * depth);
        this.control = new Uint32Array(width * depth).fill(CONTROL_DEFAULT);
    }

    worldX(x) {
        return (this.startX + x) * this.spacing;
    }
    worldZ(z) {
        return (this.startZ + z) * this.spacing;
    }
    /** The pixel at a world X or Z, clamped to the grid. */
    pixelX(wx) {
        return clamp(Math.floor(wx / this.spacing) - this.startX, 0, this.width - 1);
    }
    pixelZ(wz) {
        return clamp(Math.floor(wz / this.spacing) - this.startZ, 0, this.depth - 1);
    }
    /** The height at a pixel, clamped to the grid's edge. */
    at(x, z) {
        return this.height[clamp(z, 0, this.depth - 1) * this.width + clamp(x, 0, this.width - 1)];
    }
    /** The height at a world X, Z, blended from the four pixels around it. */
    sample(wx, wz) {
        const x = wx / this.spacing - this.startX;
        const z = wz / this.spacing - this.startZ;
        const x0 = Math.floor(x);
        const z0 = Math.floor(z);
        return lerp(lerp(this.at(x0, z0), this.at(x0 + 1, z0), x - x0), lerp(this.at(x0, z0 + 1), this.at(x0 + 1, z0 + 1), x - x0), z - z0);
    }
    normal(x, z) {
        const dx = (this.at(x + 1, z) - this.at(x - 1, z)) / (2 * this.spacing);
        const dz = (this.at(x, z + 1) - this.at(x, z - 1)) / (2 * this.spacing);
        const length = Math.sqrt(dx * dx + 1 + dz * dz);
        return [-dx / length, 1 / length, -dz / length];
    }
    /** The slope at a pixel in degrees (0 flat, 90 a wall). */
    slope(x, z) {
        return (Math.acos(clamp(this.normal(x, z)[1], -1, 1)) * 180) / Math.PI;
    }
}

/** Makes a recipe's land over a grid. With `keepLand` the grid's heights stay and only the textures are laid. */
export function buildLand(recipe, grid, keepLand = false) {
    const land = new Land(grid, recipe.seed);
    if (!keepLand) {
        grid.height.fill(recipe.base_height);
        const size = recipe.size ?? [grid.width * grid.spacing, grid.depth * grid.spacing];
        for (const layer of recipe.layers) {
            if (layer.type === "island")
                land.island(layer, recipe.center, size);
            else
                land[layer.type].call(land, layer);
        }
    }
    return land.texture(recipe.textures);
}

class Land {
    grid;
    seed;
    // Paint from layers (roads, rivers, sites), laid over the rules': a texture (-1: none) and its weight.
    paint;
    weight;

    constructor(grid, seed) {
        this.grid = grid;
        this.seed = seed;
        this.paint = new Int8Array(grid.height.length).fill(-1);
        this.weight = new Float32Array(grid.height.length);
    }

    each(f) {
        const { height, width, depth } = this.grid;
        for (let z = 0, i = 0; z < depth; z++) {
            const wz = this.grid.worldZ(z);
            for (let x = 0; x < width; x++, i++)
                height[i] = f(this.grid.worldX(x), wz, height[i], i);
        }
    }

    // The strongest paint on a pixel wins.
    lay(i, texture, weight) {
        if (texture === undefined || weight <= 0 || (this.paint[i] >= 0 && this.weight[i] >= weight))
            return;
        this.paint[i] = texture;
        this.weight[i] = weight;
    }

    noise(l) {
        const noise = new Noise(this.seed + l.seed);
        const warp = new Noise(this.seed + l.seed + 0x5eed);
        const scale = Math.max(l.scale, 0.01);
        const bend = (l.warp / scale) * 2;
        const power = Math.max(l.power, 0.01);
        this.each((wx, wz, h) => {
            let x = (wx + l.offset[0]) / scale;
            let z = (wz + l.offset[1]) / scale;
            if (bend !== 0) {
                x += (warp.fractal("fbm", x * 0.5, z * 0.5, 3) - 0.5) * bend;
                z += (warp.fractal("fbm", x * 0.5 + 31.7, z * 0.5 - 12.3, 3) - 0.5) * bend;
            }
            const v = l.low + noise.fractal(l.kind, x, z, l.octaves, l.lacunarity, l.gain) ** power * (l.height - l.low);
            switch (l.blend) {
                case "add":
                    return h + v;
                case "subtract":
                    return h - v;
                case "max":
                    return Math.max(h, v);
                case "min":
                    return Math.min(h, v);
                case "multiply":
                    return h * v;
                default:
                    return v;
            }
        });
    }

    island(l, center, size) {
        const radius = Math.max(l.radius ?? Math.min(...size) * 0.4, 1);
        const falloff = Math.max(l.falloff ?? radius * 0.4, 0.01);
        const [cx, cz] = l.center ?? center;
        const noise = new Noise(this.seed + l.seed + 0x1514);
        this.each((wx, wz, h) => {
            const dx = wx - cx;
            const dz = wz - cz;
            // The coast wanders with the direction from the centre, so it's the same shape at any size.
            const angle = Math.atan2(dz, dx);
            const wander = noise.fractal("fbm", Math.cos(angle) * 2 + 10, Math.sin(angle) * 2 + 10, 4) - 0.5;
            const r = radius * (1 + l.coast_noise * wander * 2);
            return lerp(h, l.floor, smoothstep(r - falloff, r, Math.hypot(dx, dz)));
        });
    }

    plateau(l) {
        const left = 1 - clamp(l.strength, 0, 1);
        const k = Math.max(l.smoothness, 0.01);
        this.each((wx, wz, h) => {
            const pressed = h > l.height ? l.height + (h - l.height) * left : h;
            const flat = lerp(h, pressed, smoothstep(l.height - k, l.height + k, h));
            if (!l.at)
                return flat;
            return lerp(h, flat, 1 - smoothstep(l.radius, l.radius + l.falloff, Math.hypot(wx - l.at[0], wz - l.at[1])));
        });
    }

    terraces(l) {
        const step = Math.max(l.step, 0.01);
        // The rise takes up this part of each step; the rest is flat.
        const rise = Math.max(1 - clamp(l.sharpness, 0, 1), 0.02);
        const [lo, hi] = l.range ? [Math.min(...l.range), Math.max(...l.range)] : [-Infinity, Infinity];
        this.each((_x, _z, h) => {
            if (h < lo || h > hi)
                return h;
            const level = Math.floor(h / step);
            return step * (level + smoothstep(1 - rise, 1, h / step - level));
        });
    }

    flatten(l) {
        const height = l.height ?? this.grid.at(this.grid.pixelX(l.at[0]), this.grid.pixelZ(l.at[1]));
        this.each((wx, wz, h, i) => {
            const w = 1 - smoothstep(l.radius, l.radius + l.falloff, Math.hypot(wx - l.at[0], wz - l.at[1]));
            this.lay(i, l.texture, smoothstep(0.5, 1, w));
            return lerp(h, height, w);
        });
    }

    mountain(l) {
        const noise = new Noise(this.seed + l.seed + 0x7a11);
        const radius = Math.max(l.radius, 1);
        const rough = clamp(l.roughness, 0, 1);
        const sharpness = Math.max(l.sharpness, 0.05);
        this.each((wx, wz, h) => {
            const d = Math.hypot(wx - l.at[0], wz - l.at[1]);
            if (d >= radius)
                return h;
            const t = smoothstep(0, 1, 1 - d / radius) ** sharpness;
            const ridges = noise.fractal("ridged", wx / (radius * 0.5), wz / (radius * 0.5), 5);
            return h + l.height * t * Math.max(1 - rough + rough * ridges * 1.6, 0);
        });
    }

    crater(l) {
        const radius = Math.max(l.radius, 0.5);
        const rim = l.rim ?? l.depth / 3;
        const rimWidth = Math.max(l.rim_width ?? radius * 0.4, 0.1);
        this.each((wx, wz, h) => {
            const d = Math.hypot(wx - l.at[0], wz - l.at[1]);
            const bowl = d < radius ? -l.depth * (1 - (d / radius) ** 2) : 0;
            return h + bowl + rim * Math.exp(-(((d - radius) / rimWidth) ** 2));
        });
    }

    path(l) {
        const line = curveThrough(l.points, l.curve, this.grid.spacing);
        const along = heightsAlong(this.grid, line, l.smooth, false);
        const core = l.width * 0.5;
        const reach = core + Math.max(l.falloff, 0);
        eachNear(this.grid, line, reach, (i, d, s) => {
            const w = d <= core ? 1 : 1 - smoothstep(core, reach, d);
            const cut = 1 - smoothstep(core * 0.7, core, d);
            const { height } = this.grid;
            height[i] = lerp(height[i], heightAt(along, s) - l.depth * cut, w);
            this.lay(i, l.texture, 1 - smoothstep(core, core + l.falloff * 0.4, d));
        });
    }

    river(l) {
        const line = curveThrough(l.points, l.curve, this.grid.spacing);
        const along = heightsAlong(this.grid, line, l.smooth, true);
        const core = l.width * 0.5;
        const reach = core + Math.max(l.banks, 0);
        eachNear(this.grid, line, reach, (i, d, s) => {
            const bed = heightAt(along, s) - l.depth;
            const { height } = this.grid;
            // A rounded bed, rising through the banks to the land.
            const profile = d <= core ? bed + l.depth * 0.25 * (d / Math.max(core, 0.01)) ** 2 : lerp(bed + l.depth * 0.25, height[i], smoothstep(core, reach, d));
            height[i] = Math.min(height[i], profile);
            this.lay(i, l.texture, 1 - smoothstep(core * 0.9, core * 1.1, d));
            this.lay(i, l.bank_texture, smoothstep(core * 0.9, core * 1.1, d) * (1 - smoothstep(core + l.banks * 0.6, reach, d)) * 0.99);
        });
    }

    hole(l) {
        const r2 = Math.max(l.radius, 0) ** 2;
        this.each((wx, wz, h, i) => {
            if ((wx - l.at[0]) ** 2 + (wz - l.at[1]) ** 2 <= r2)
                this.grid.control[i] |= 4;
            return h;
        });
    }

    erosion(l) {
        if (l.kind === "thermal")
            crumble(this.grid, l.amount ?? 40, l.talus, l.strength);
        else
            rain(this.grid, l.amount ?? Math.floor(this.grid.height.length / 4), l.radius, l.strength, this.seed + l.seed + 0xe905);
    }

    // The texturing rules, then the layers' paint, into the control map.
    texture(rules) {
        const { grid } = this;
        const masks = rules.map((rule) => (rule.noise ? new Noise(this.seed + rule.noise.seed + 0x7e47) : null));
        const coverage = { textures: new Map(), auto: 0 };
        const painters = Array.from({ length: 32 }, (_, id) => [...rules].reverse().find((r) => r.texture === id));
        // Slot 32 is the autoshader.
        const share = new Float64Array(33);
        for (let z = 0, i = 0; z < grid.depth; z++) {
            for (let x = 0; x < grid.width; x++, i++) {
                const wx = grid.worldX(x);
                const wz = grid.worldZ(z);
                const h = grid.height[i];
                const slope = grid.slope(x, z);
                // Each rule paints over the ones before: what's left of each is its weight times what the
                // later rules left uncovered.
                share.fill(0);
                let uncovered = 1;
                for (let r = rules.length - 1; r >= 0; r--) {
                    const rule = rules[r];
                    let w = clamp(rule.strength, 0, 1);
                    if (rule.height)
                        w *= within(h, rule.height, rule.softness);
                    if (rule.slope)
                        w *= within(slope, rule.slope, rule.softness);
                    if (rule.at) {
                        const radius = rule.radius ?? 50;
                        w *= 1 - smoothstep(radius - rule.softness * 0.5, radius + rule.softness * 0.5, Math.hypot(wx - rule.at[0], wz - rule.at[1]));
                    }
                    if (rule.noise && w > 0) {
                        const m = rule.noise;
                        const scale = Math.max(m.scale, 0.01);
                        w *= smoothstep(m.threshold - m.softness, m.threshold + m.softness, masks[r].fractal("fbm", wx / scale, wz / scale, 4));
                    }
                    if (w <= 0)
                        continue;
                    share[rule.auto ? 32 : rule.texture] += w * uncovered;
                    uncovered *= 1 - w;
                }
                share[32] += uncovered;
                if (this.paint[i] >= 0) {
                    for (let t = 0; t < 33; t++)
                        share[t] *= 1 - this.weight[i];
                    share[this.paint[i]] += this.weight[i];
                }
                let first = 0;
                for (let t = 1; t < 32; t++)
                    if (share[t] > share[first])
                        first = t;
                if (share[first] <= 0 || share[32] >= share[first]) {
                    coverage.auto++;
                    grid.control[i] = (grid.control[i] & 4) | CONTROL_DEFAULT;
                    continue;
                }
                let second = -1;
                for (let t = 0; t < 32; t++)
                    if (t !== first && share[t] > 0 && (second < 0 || share[t] > share[second]))
                        second = t;
                const blend = second < 0 ? 0 : share[second] / (share[first] + share[second]);
                if (second < 0)
                    second = first;
                // The texture's angle and scale, from the last rule that paints it.
                const rule = painters[first];
                const angle = clamp(Math.round((rule?.uv_angle ?? 0) / 22.5), 0, 15);
                const scale = [5, 6, 7, 0, 1, 2, 3, 4][clamp(Math.round(((rule?.uv_scale ?? 0) + 60) / 20), 0, 7)];
                grid.control[i] = ((first << 27) | (second << 22) | (Math.round(blend * 255) << 14) | (angle << 10) | (scale << 7) | (grid.control[i] & 4)) >>> 0;
                coverage.textures.set(first, (coverage.textures.get(first) ?? 0) + 1);
            }
        }
        return coverage;
    }
}

// A line through points: straight, or a Catmull-Rom curve in steps of about two pixels.
function curveThrough(points, curve, spacing) {
    if (!curve || points.length < 3)
        return points;
    const out = [];
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(i - 1, 0)];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[Math.min(i + 2, points.length - 1)];
        const steps = Math.max(Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / (spacing * 2)), 1);
        for (let s = 0; s < steps; s++) {
            const t = s / steps;
            const f = (k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
            out.push([f(0), f(1)]);
        }
    }
    out.push(points[points.length - 1]);
    return out;
}

// The heights along a line, each averaged with those within `smooth` metres along it; `downhill` never
// rises from the start to the end. [distance along, height] at each point.
function heightsAlong(grid, line, smooth, downhill) {
    let s = 0;
    const along = line.map((p, i) => {
        if (i > 0)
            s += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]);
        return [s, grid.sample(p[0], p[1])];
    });
    const half = Math.max(smooth, 0) * 0.5;
    let lo = 0;
    let hi = 0;
    let sum = 0;
    const out = along.map(([d]) => {
        while (hi < along.length && along[hi][0] <= d + half)
            sum += along[hi++][1];
        while (along[lo][0] < d - half)
            sum -= along[lo++][1];
        return [d, sum / Math.max(hi - lo, 1)];
    });
    if (downhill)
        for (let i = 1; i < out.length; i++)
            out[i][1] = Math.min(out[i][1], out[i - 1][1]);
    return out;
}

function heightAt(along, s) {
    let lo = 0;
    let hi = along.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (along[mid][0] < s)
            lo = mid + 1;
        else
            hi = mid;
    }
    if (lo === 0)
        return along[0][1];
    if (lo >= along.length)
        return along[along.length - 1][1];
    const [a, b] = [along[lo - 1], along[lo]];
    return lerp(a[1], b[1], b[0] > a[0] ? (s - a[0]) / (b[0] - a[0]) : 0);
}

// Every pixel within `reach` metres of a line: its distance, and how far along the line the nearest point is.
function eachNear(grid, line, reach, f) {
    const nearest = new Map();
    let start = 0;
    for (let k = 1; k < line.length; k++) {
        const a = line[k - 1];
        const b = line[k];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const length = Math.hypot(dx, dz);
        const x1 = grid.pixelX(Math.max(a[0], b[0]) + reach);
        const z1 = grid.pixelZ(Math.max(a[1], b[1]) + reach);
        const x0 = grid.pixelX(Math.min(a[0], b[0]) - reach);
        for (let z = grid.pixelZ(Math.min(a[1], b[1]) - reach); z <= z1; z++) {
            for (let x = x0; x <= x1; x++) {
                const wx = grid.worldX(x);
                const wz = grid.worldZ(z);
                const t = length > 0 ? clamp(((wx - a[0]) * dx + (wz - a[1]) * dz) / (length * length), 0, 1) : 0;
                const d = Math.hypot(wx - a[0] - dx * t, wz - a[1] - dz * t);
                if (d > reach)
                    continue;
                const i = z * grid.width + x;
                const best = nearest.get(i);
                if (!best || d < best[0])
                    nearest.set(i, [d, start + t * length]);
            }
        }
        start += length;
    }
    for (const [i, [d, s]] of nearest)
        f(i, d, s);
}

// Thermal erosion: where ground is steeper than `talus` degrees, some of it slides down to its neighbours.
function crumble(grid, passes, talus, strength) {
    const limit = Math.tan((clamp(talus, 1, 89) * Math.PI) / 180) * grid.spacing;
    const { width: w, depth: d, height } = grid;
    const share = 0.25 * clamp(strength, 0, 1);
    const change = new Float32Array(height.length);
    const drops = [0, 0, 0, 0];
    const steps = [-1, 1, -w, w];
    for (let pass = 0; pass < Math.min(passes, 1000); pass++) {
        change.fill(0);
        for (let z = 0, i = 0; z < d; z++) {
            for (let x = 0; x < w; x++, i++) {
                let total = 0;
                for (let k = 0; k < 4; k++) {
                    const inside = k === 0 ? x > 0 : k === 1 ? x < w - 1 : k === 2 ? z > 0 : z < d - 1;
                    drops[k] = inside ? Math.max(height[i] - height[i + steps[k]] - limit, 0) : 0;
                    total += drops[k];
                }
                if (total <= 0)
                    continue;
                const moved = total * share;
                change[i] -= moved;
                for (let k = 0; k < 4; k++)
                    if (drops[k] > 0)
                        change[i + steps[k]] += (moved * drops[k]) / total;
            }
        }
        for (let i = 0; i < height.length; i++)
            height[i] += change[i];
    }
}

// Hydraulic erosion: each raindrop runs downhill, picking up soil where it speeds up and dropping it where
// it slows or climbs. After the particle method Hans Theobald Beyer describes ("Implementation of a method
// for hydraulic erosion", 2015).
function rain(grid, droplets, radius, strength, seed) {
    const INERTIA = 0.05;
    const CAPACITY = 4;
    const MIN_CAPACITY = 0.01;
    const DEPOSITION = 0.3;
    const GRAVITY = 4;
    const EVAPORATION = 0.01;
    const STEPS = 40;
    const erosion = 0.6 * clamp(strength, 0, 1);
    const { width: w, depth: d } = grid;
    if (w < 3 || d < 3)
        return;
    // In pixel units, so the spacing doesn't change how the water behaves.
    const h = grid.height.map((v) => v / grid.spacing);
    // A drop wears every pixel within the radius, most in the middle.
    const r = clamp(Math.round(radius), 1, 8);
    const brush = [];
    for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
            const far = Math.hypot(dx, dz);
            if (far < r)
                brush.push([dx, dz, r - far]);
        }
    }
    const total = brush.reduce((sum, b) => sum + b[2], 0);
    for (const b of brush)
        b[2] /= total;
    const random = new Random(seed);
    for (let drop = 0; drop < droplets; drop++) {
        let x = random.unit() * (w - 2);
        let z = random.unit() * (d - 2);
        let dirX = 0;
        let dirZ = 0;
        let speed = 1;
        let water = 1;
        let sediment = 0;
        for (let step = 0; step < STEPS; step++) {
            const xi = Math.floor(x);
            const zi = Math.floor(z);
            const u = x - xi;
            const v = z - zi;
            const i = zi * w + xi;
            const nw = h[i];
            const ne = h[i + 1];
            const sw = h[i + w];
            const se = h[i + w + 1];
            dirX = dirX * INERTIA - ((ne - nw) * (1 - v) + (se - sw) * v) * (1 - INERTIA);
            dirZ = dirZ * INERTIA - ((sw - nw) * (1 - u) + (se - ne) * u) * (1 - INERTIA);
            const length = Math.sqrt(dirX * dirX + dirZ * dirZ);
            if (length < 1e-6)
                break;
            dirX /= length;
            dirZ /= length;
            const nx = x + dirX;
            const nz = z + dirZ;
            if (nx < 0 || nz < 0 || nx >= w - 2 || nz >= d - 2)
                break;
            const here = lerp(lerp(nw, ne, u), lerp(sw, se, u), v);
            const xj = Math.floor(nx);
            const zj = Math.floor(nz);
            const j = zj * w + xj;
            const fall = lerp(lerp(h[j], h[j + 1], nx - xj), lerp(h[j + w], h[j + w + 1], nx - xj), nz - zj) - here;
            const capacity = Math.max(-fall * speed * water * CAPACITY, MIN_CAPACITY);
            if (sediment > capacity || fall > 0) {
                // Drop soil: to fill the pit it climbs out of, or what it can't carry.
                const left = fall > 0 ? Math.min(fall, sediment) : (sediment - capacity) * DEPOSITION;
                sediment -= left;
                h[i] += left * (1 - u) * (1 - v);
                h[i + 1] += left * u * (1 - v);
                h[i + w] += left * (1 - u) * v;
                h[i + w + 1] += left * u * v;
            }
            else {
                // Pick soil up, never digging deeper than the drop it just went down.
                const take = Math.min((capacity - sediment) * erosion, -fall);
                for (const [bx, bz, weight] of brush) {
                    const px = xi + bx;
                    const pz = zi + bz;
                    if (px < 0 || pz < 0 || px >= w || pz >= d)
                        continue;
                    h[pz * w + px] -= take * weight;
                    sediment += take * weight;
                }
            }
            speed = Math.sqrt(Math.max(speed * speed + fall * GRAVITY, 0));
            water *= 1 - EVAPORATION;
            x = nx;
            z = nz;
        }
    }
    for (let i = 0; i < h.length; i++)
        grid.height[i] = h[i] * grid.spacing;
}
