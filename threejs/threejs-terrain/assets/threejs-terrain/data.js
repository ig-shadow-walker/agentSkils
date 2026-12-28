// A terrain's data, its regions and their maps, and questions
// about them (heights, normals, textures, holes) from anywhere in the world. Ported from Terrain3D (MIT, Copyright © 2023-2026 Cory Petkovsek,
// Roope Palmroos, and Contributors): `terrain_3d_data` and `terrain_3d_region`.
//
// The world is a grid of up to 32×32 regions, locations -16 to 15 on each axis, each
// `region_size` pixels across; one pixel is one vertex, `vertex_spacing` metres apart. Region
// (0, 0)'s corner is at the origin. Positions given here are world X and Z.

import { CONTROL_DEFAULT, getBase, getBlend, getOverlay, isAuto, isHole, isNav } from "./control.js";
import { locationToString, stringToLocation } from "./settings.js";
import { decodePng } from "./png.js";

/** Regions per side of the region map. */
export const REGION_MAP_SIZE = 32;
/** A new region's colour: white, roughness modifier 0.5 (none). */
export const COLOR_DEFAULT = [255, 255, 255, 128];

/** The first bytes of an `.instances.bin`: `T3DI`. */
export const INSTANCES_MAGIC = [0x54, 0x33, 0x44, 0x49];

/** Reads a region's `.instances.bin` (magic `T3DI`, version 1). */
export function decodeInstances(bytes, name = "instances") {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const fail = (message) => {
        throw new Error(`${name}: ${message}`);
    };
    if (bytes.length < 12 || INSTANCES_MAGIC.some((b, i) => bytes[i] !== b))
        fail("not a terrain instances file");
    const version = view.getUint32(4, true);
    if (version > 1)
        fail(`version ${version} is newer than this code reads (1)`);
    const groups = [];
    let at = 12;
    for (let g = view.getUint32(8, true); g > 0; g--) {
        if (at + 12 > bytes.length)
            fail("it ends inside a group");
        const mesh = view.getUint32(at, true);
        const cx = view.getUint16(at + 4, true);
        const cz = view.getUint16(at + 6, true);
        const count = view.getUint32(at + 8, true);
        at += 12;
        if (at + count * 44 > bytes.length)
            fail("it ends inside a group's instances");
        const transforms = new Float32Array(count * 10);
        const tints = new Uint8Array(count * 4);
        for (let i = 0; i < count; i++, at += 44) {
            for (let k = 0; k < 10; k++)
                transforms[i * 10 + k] = view.getFloat32(at + k * 4, true);
            tints.set(bytes.subarray(at + 40, at + 44), i * 4);
        }
        groups.push({ mesh, cx, cz, count, transforms, tints });
    }
    return groups;
}

/** An `.instances.bin`'s bytes from a region's groups (what `decodeInstances` reads). */
export function encodeInstances(groups) {
    const bytes = new Uint8Array(12 + groups.reduce((n, g) => n + 12 + g.count * 44, 0));
    const view = new DataView(bytes.buffer);
    bytes.set(INSTANCES_MAGIC);
    view.setUint32(4, 1, true);
    view.setUint32(8, groups.length, true);
    let at = 12;
    for (const group of groups) {
        view.setUint32(at, group.mesh, true);
        view.setUint16(at + 4, group.cx, true);
        view.setUint16(at + 6, group.cz, true);
        view.setUint32(at + 8, group.count, true);
        at += 12;
        for (let i = 0; i < group.count; i++, at += 44) {
            for (let k = 0; k < 10; k++)
                view.setFloat32(at + k * 4, group.transforms[i * 10 + k], true);
            bytes.set(group.tints.subarray(i * 4, i * 4 + 4), at + 40);
        }
    }
    return bytes;
}

export function blankRegion(x, z, size) {
    const n = size * size;
    const color = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++)
        color.set(COLOR_DEFAULT, i * 4);
    return { x, z, size, height: new Float32Array(n), control: new Uint32Array(n).fill(CONTROL_DEFAULT), color, heightRange: [0, 0], instances: [] };
}

export function heightRangeOf(height) {
    let lo = Infinity, hi = -Infinity;
    for (const h of height) {
        if (!Number.isFinite(h))
            continue;
        if (h < lo)
            lo = h;
        if (h > hi)
            hi = h;
    }
    return lo > hi ? [0, 0] : [lo, hi];
}

const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
    const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
    return t * t * (3 - 2 * t);
};
const mod = (a, n) => ((a % n) + n) % n;

export class TerrainData {
    settings;
    /** The regions in id order (their layers in the GPU arrays). */
    regions = [];
    /** 32×32 entries, row by row from location (-16, -16): region id + 1, or 0. */
    regionMap = new Int32Array(REGION_MAP_SIZE * REGION_MAP_SIZE);
    heightRange = [0, 0];

    constructor(settings) {
        this.settings = settings;
    }

    get regionSize() {
        return this.settings.region_size;
    }
    get vertexSpacing() {
        return this.settings.vertex_spacing;
    }

    /** Where a region location sits in the region map, or -1 outside -16..15. */
    static regionMapIndex(x, z) {
        const lx = x + REGION_MAP_SIZE / 2;
        const lz = z + REGION_MAP_SIZE / 2;
        if (lx < 0 || lz < 0 || lx >= REGION_MAP_SIZE || lz >= REGION_MAP_SIZE)
            return -1;
        return lz * REGION_MAP_SIZE + lx;
    }

    /** Adds a region (replacing any at its location). */
    addRegion(region) {
        const i = TerrainData.regionMapIndex(region.x, region.z);
        if (i < 0)
            throw new Error(`region location (${region.x}, ${region.z}) is outside -16..15`);
        if (region.size !== this.regionSize)
            throw new Error(`the region is ${region.size} across; this terrain's regions are ${this.regionSize}`);
        region.heightRange = heightRangeOf(region.height);
        const existing = this.regions.findIndex((r) => r.x === region.x && r.z === region.z);
        if (existing >= 0)
            this.regions[existing] = region;
        else
            this.regions.push(region);
        this.updateRegionMap();
    }

    updateRegionMap() {
        this.regionMap.fill(0);
        this.regions.forEach((r, id) => (this.regionMap[TerrainData.regionMapIndex(r.x, r.z)] = id + 1));
        this.settings.regions = this.regions.map((r) => locationToString(r.x, r.z));
        this.heightRange = [0, 0];
        for (const r of this.regions) {
            this.heightRange[0] = Math.min(this.heightRange[0], r.heightRange[0]);
            this.heightRange[1] = Math.max(this.heightRange[1], r.heightRange[1]);
        }
    }

    /** The region's id (its GPU layer), or -1. */
    regionId(x, z) {
        const i = TerrainData.regionMapIndex(x, z);
        return i < 0 ? -1 : this.regionMap[i] - 1;
    }
    /** The region at a location, if there is one. */
    region(x, z) {
        const id = this.regionId(x, z);
        return id < 0 ? undefined : this.regions[id];
    }
    /** The location of the region a world position is in. */
    regionLocation(x, z) {
        const s = this.vertexSpacing;
        const size = this.regionSize;
        return [Math.floor(Math.floor(x / s) / size), Math.floor(Math.floor(z / s) / size)];
    }
    regionAt(x, z) {
        const [rx, rz] = this.regionLocation(x, z);
        return this.region(rx, rz);
    }
    hasRegionAt(x, z) {
        return this.regionAt(x, z) !== undefined;
    }

    // The map index of a vertex grid position, with its region, or undefined outside regions.
    pixel(vx, vz) {
        const size = this.regionSize;
        const region = this.region(Math.floor(vx / size), Math.floor(vz / size));
        if (!region)
            return undefined;
        return [region, mod(vz, size) * size + mod(vx, size)];
    }

    /** The height map's value at a vertex grid position (NaN outside regions). */
    heightDescaled(vx, vz) {
        const p = this.pixel(vx, vz);
        return p ? p[0].height[p[1]] : NaN;
    }
    /** The control pixel at a vertex grid position (undefined outside regions). */
    controlDescaled(vx, vz) {
        const p = this.pixel(vx, vz);
        return p ? p[0].control[p[1]] : undefined;
    }

    /** The height map's value at the pixel under a world position (NaN outside regions). */
    height(x, z) {
        const s = this.vertexSpacing;
        return this.heightDescaled(Math.floor(x / s), Math.floor(z / s));
    }
    /** The control pixel under a world position. */
    control(x, z) {
        const s = this.vertexSpacing;
        return this.controlDescaled(Math.floor(x / s), Math.floor(z / s));
    }
    hole(x, z) {
        const c = this.control(x, z);
        return c !== undefined && isHole(c);
    }
    navigation(x, z) {
        const c = this.control(x, z);
        return c !== undefined && isNav(c);
    }
    /** The colour map's pixel (sRGB, alpha the roughness modifier), or undefined. */
    color(x, z) {
        const s = this.vertexSpacing;
        const p = this.pixel(Math.floor(x / s), Math.floor(z / s));
        if (!p)
            return undefined;
        const c = p[0].color;
        const i = p[1] * 4;
        return [c[i], c[i + 1], c[i + 2], c[i + 3]];
    }
    /** The roughness modifier, 0-1 (0.5 none; NaN outside regions). */
    roughness(x, z) {
        const c = this.color(x, z);
        return c ? c[3] / 255 : NaN;
    }

    /**
     * The height at a vertex grid position as drawn: NaN in holes and outside regions, blended
     * to the flat background's ground level near region edges.
     */
    modifiedHeight(vx, vz) {
        const p = this.pixel(vx, vz);
        if (!p)
            return NaN;
        const [region, i] = p;
        if (isHole(region.control[i]))
            return NaN;
        let height = region.height[i];
        const m = this.settings.material;
        if (m.world_background !== "none") {
            const size = this.regionSize;
            height = lerp(height, m.ground_level, smoothstep(0, 1, this.regionBlend(vx / size, vz / size)));
        }
        return height;
    }

    /** How far into the background a region-space position is, 0-2 (the shader's twin). */
    regionBlend(u, v) {
        const check = (x, z) => (this.regionId(Math.floor(x), Math.floor(z)) >= 0 ? 1 : 0);
        u -= 0.5011;
        v -= 0.5011;
        const a = check(u, v + 1);
        const b = check(u + 1, v + 1);
        const c = check(u + 1, v);
        const d = check(u, v);
        const factor = 2 + 126 * (1 - this.settings.material.region_blend);
        const f = (t) => Math.min(Math.max(t - Math.floor(t), 1e-8), 1 - 1e-8);
        const w = (t) => 1 / (1 + Math.exp(factor * Math.log((1 - t) / t)));
        const wx = w(f(u));
        const wz = w(f(v));
        const blend = lerp(lerp(d, c, wx), lerp(a, b, wx), wz);
        return (1 - blend) * 2;
    }

    /**
     * The ground's height under a world position, interpolated between the four vertices around
     * it as the mesh is (NaN in holes and outside regions).
     */
    surfaceHeight(x, z) {
        const step = this.vertexSpacing;
        const px = x / step;
        const pz = z / step;
        const rx = Math.round(px);
        const rz = Math.round(pz);
        if (((px - rx) ** 2 + (pz - rz) ** 2) * step * step < 0.0001)
            return this.modifiedHeight(rx, rz);
        const x0 = Math.floor(px);
        const z0 = Math.floor(pz);
        const h00 = this.modifiedHeight(x0, z0);
        const h01 = this.modifiedHeight(x0, z0 + 1);
        const h10 = this.modifiedHeight(x0 + 1, z0);
        const h11 = this.modifiedHeight(x0 + 1, z0 + 1);
        const fx = px - x0;
        const fz = pz - z0;
        return h00 * (1 - fx) * (1 - fz) + h01 * (1 - fx) * fz + h10 * fx * (1 - fz) + h11 * fx * fz;
    }

    /** The ground's normal under a world position, or null in holes and outside regions. */
    normal(x, z) {
        if (!this.hasRegionAt(x, z) || this.hole(x, z))
            return null;
        const step = this.vertexSpacing;
        const h = this.surfaceHeight(x, z);
        const hx = this.surfaceHeight(x + step, z);
        const hz = this.surfaceHeight(x, z + step);
        if (!(Number.isFinite(h) && Number.isFinite(hx) && Number.isFinite(hz)))
            return null;
        const n = [h - hx, step, h - hz];
        const length = Math.hypot(n[0], n[1], n[2]);
        return [n[0] / length, n[1] / length, n[2] / length];
    }

    /** Whether the slope under a position is within `[low, high]` degrees (0 flat, 90 a wall). */
    isInSlope(x, z, low, high) {
        const lo = Math.min(Math.max(low, 0), 90);
        const hi = Math.min(Math.max(high, 0), 90);
        if (hi - lo > 89.99)
            return true;
        const n = this.normal(x, z);
        if (!n)
            return false;
        const degrees = (Math.acos(Math.min(Math.max(n[1], -1), 1)) * 180) / Math.PI;
        return lo <= degrees && degrees <= hi;
    }

    /**
     * The ground textures at a position as the material picks them (the autoshader's choice
     * where it's on): base id, overlay id and the blend between them; null in holes and outside.
     */
    textureId(x, z) {
        const s = this.vertexSpacing;
        const vx = Math.floor(x / s);
        const vz = Math.floor(z / s);
        const control = this.controlDescaled(vx, vz);
        if (control === undefined || isHole(control))
            return null;
        const m = this.settings.material;
        if (m.auto_shader && isAuto(control)) {
            const height = this.modifiedHeight(vx, vz);
            const normal = this.normal(x, z);
            const ny = normal ? normal[1] : NaN;
            const blend = Math.min(Math.max(m.auto_slope * 2 * (ny - 1) + 1 - m.auto_height_reduction * 0.01 * height, 0), 1);
            return [m.auto_base_texture, m.auto_overlay_texture, blend];
        }
        return [getBase(control), getOverlay(control), getBlend(control) / 255];
    }

    /** Every scattered instance (of one mesh, if given), in world space. */
    *instances(mesh) {
        const size = this.regionSize;
        const s = this.vertexSpacing;
        for (const region of this.regions) {
            for (const group of region.instances) {
                if (mesh !== undefined && group.mesh !== mesh)
                    continue;
                const t = group.transforms;
                for (let i = 0; i < group.count; i++) {
                    const o = i * 10;
                    yield {
                        mesh: group.mesh,
                        position: [(region.x * size + t[o]) * s, t[o + 1], (region.z * size + t[o + 2]) * s],
                        rotation: [t[o + 3], t[o + 4], t[o + 5], t[o + 6]],
                        scale: [t[o + 7], t[o + 8], t[o + 9]],
                        tint: [group.tints[i * 4], group.tints[i * 4 + 1], group.tints[i * 4 + 2], group.tints[i * 4 + 3]],
                    };
                }
            }
        }
    }

    /**
     * A vertex's height at a level of detail: the height there, or with `minimum` the lowest of
     * the `2^lod` square around it (for collision shapes that must not float above the ground).
     */
    meshVertexHeight(lod, minimum, vx, vz) {
        let height = this.modifiedHeight(vx, vz);
        if (!minimum || Number.isNaN(height))
            return height;
        const half = (1 << Math.min(lod, 8)) / 2;
        for (let dx = -half; dx < half; dx++) {
            for (let dz = -half; dz < half; dz++) {
                const h = this.modifiedHeight(vx + dx, vz + dz);
                if (Number.isNaN(h))
                    return NaN;
                height = Math.min(height, h);
            }
        }
        return height;
    }
}

/** A region's file names: heights, control, colour, instances. */
export function regionFiles(x, z) {
    const name = locationToString(x, z);
    return [`${name}.height.r32`, `${name}.control.u32`, `${name}.color.png`, `${name}.instances.bin`];
}

/** A region from its files' bytes (each may be missing: that map holds its default). */
export async function decodeRegion(x, z, size, height, control, color, instances) {
    const name = locationToString(x, z);
    const n = size * size;
    const region = blankRegion(x, z, size);
    const view = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (height) {
        if (height.length !== n * 4)
            throw new Error(`${name}.height.r32 is ${height.length} bytes; a ${size}×${size} region's is ${n * 4}`);
        const v = view(height);
        for (let i = 0; i < n; i++)
            region.height[i] = v.getFloat32(i * 4, true);
    }
    if (control) {
        if (control.length !== n * 4)
            throw new Error(`${name}.control.u32 is ${control.length} bytes; a ${size}×${size} region's is ${n * 4}`);
        const v = view(control);
        for (let i = 0; i < n; i++)
            region.control[i] = v.getUint32(i * 4, true);
    }
    if (color) {
        const image = await decodePng(color).catch((e) => {
            throw new Error(`${name}.color.png: ${e.message}`);
        });
        if (image.width !== size || image.height !== size)
            throw new Error(`${name}.color.png is ${image.width}×${image.height}; the regions are ${size}×${size}`);
        region.color.set(image.data);
        if (!image.hasAlpha)
            for (let i = 0; i < n; i++)
                region.color[i * 4 + 3] = COLOR_DEFAULT[3];
    }
    if (instances)
        region.instances = decodeInstances(instances, `${name}.instances.bin`);
    region.heightRange = heightRangeOf(region.height);
    return region;
}

/** `[files]`' keys, in the order of `regionFiles`. */
const FILE_MAPS = ["height", "control", "color", "instances"];

/**
 * A terrain from terrain.toml's settings and its region files (`read` gives a file's bytes by
 * its name in the terrain's folder, undefined when it isn't there). Only the files `[files]`
 * lists are asked for (every one when it's absent, as in version 1). Regions load in parallel.
 */
export async function terrainFromFiles(settings, read) {
    const locations = settings.regions.map((r) => stringToLocation(r)).filter((l) => l !== null);
    const data = new TerrainData(settings);
    const listed = (map, name) => !settings.files || settings.files[map].includes(name);
    const regions = await Promise.all(locations.map(async ([x, z]) => {
        const name = locationToString(x, z);
        const files = await Promise.all(regionFiles(x, z).map((file, i) => (listed(FILE_MAPS[i], name) ? read(file) : Promise.resolve(undefined))));
        return decodeRegion(x, z, settings.region_size, ...files);
    }));
    for (const region of regions)
        data.addRegion(region);
    return data;
}

/**
 * A terrain from a height function: `size` metres a side, centred on the origin (rounded up to whole
 * regions). `height` gives metres at world X, Z; `control` may give a packed control pixel (see control.ts).
 */
export function dataFromHeights(size, height, settings, control) {
    const data = new TerrainData(settings);
    const region = settings.region_size;
    const spacing = settings.vertex_spacing;
    const lo = Math.floor(-size / 2 / (region * spacing));
    const hi = Math.max(Math.ceil(size / 2 / (region * spacing)) - 1, lo);
    for (let rz = lo; rz <= hi; rz++) {
        for (let rx = lo; rx <= hi; rx++) {
            const made = blankRegion(rx, rz, region);
            for (let z = 0, i = 0; z < region; z++) {
                for (let x = 0; x < region; x++, i++) {
                    const wx = (rx * region + x) * spacing;
                    const wz = (rz * region + z) * spacing;
                    made.height[i] = height(wx, wz);
                    if (control)
                        made.control[i] = control(wx, wz);
                }
            }
            data.addRegion(made);
        }
    }
    return data;
}
