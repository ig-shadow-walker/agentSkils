// What terrain.toml says: its keys, defaults and checks (the skill's references/format.md).
// The data model is Terrain3D's (MIT, Copyright © 2023-2026 Cory Petkovsek, Roope Palmroos, and
// Contributors).

import { parseToml } from "./toml.js";

/** The format version this runtime reads (and 1, before `[files]`). */
export const FORMAT_VERSION = 2;
/** Region sizes Terrain3D allows. */
export const REGION_SIZES = [64, 128, 256, 512, 1024, 2048];
/** Terrain3D's debug views, and `lod` (a colour per clipmap ring). */
export const DEBUG_VIEWS = [
    "none", "checkered", "grey", "heightmap", "jaggedness", "autoshader", "control_texture", "control_blend", "control_angle", "control_scale",
    "colormap", "roughmap", "texture_albedo", "texture_height", "texture_normal", "texture_roughness", "texture_ao", "lod",
];

export function defaultMesh() {
    return { size: 48, lods: 7, cull_margin: 0, cast_shadows: true };
}

export function defaultMaterial() {
    return {
        world_background: "flat",
        texture_filtering: "linear_anisotropic",
        ground_level: 0,
        region_blend: 0.25,
        auto_shader: true,
        auto_slope: 1,
        auto_height_reduction: 0.1,
        auto_base_texture: 0,
        auto_overlay_texture: 1,
        dual_scaling: false,
        dual_scale_texture: 0,
        dual_scale_reduction: 0.3,
        tri_scale_reduction: 0.3,
        dual_scale_far: 170,
        dual_scale_near: 100,
        macro_variation: true,
        macro_variation1: [0.88, 0.94, 0.85],
        macro_variation2: [0.96, 0.9, 0.84],
        macro_variation_slope: 0.333,
        noise1_scale: 0.04,
        noise1_angle: 0,
        noise1_offset: [0.5, 0.5],
        noise2_scale: 0.076,
        projection: true,
        flat_terrain_normals: false,
        distant_normal_scale: 2,
        blend_sharpness: 0.5,
        bias_distance: 512,
        mipmap_bias: 1,
        depth_blur: 0,
        world_noise_max_octaves: 4,
        world_noise_min_octaves: 2,
        world_noise_lod_distance: 7500,
        world_noise_scale: 5,
        world_noise_height: 32,
        world_noise_offset: [0, 0, 0],
        debug_view: "none",
        heightmap_black_height: -100,
        heightmap_white_height: 300,
        show_vertex_grid: false,
        show_region_grid: false,
        show_contours: false,
        contour_interval: 100,
        show_slope: false,
        slope_angle_low: 15,
        slope_angle_high: 45,
    };
}

export function defaultTexture() {
    return {
        name: "",
        albedo: "",
        normal: "",
        albedo_color: [1, 1, 1, 1],
        normal_depth: 1,
        ao_strength: 0.5,
        ao_light_affect: 0,
        roughness: 0,
        uv_scale: 0.1,
        detiling_rotation: 0,
        detiling_shift: 0,
    };
}

export function defaultCollision() {
    return { mode: "full", radius: 64, shape_size: 16, member_of: 1, collides_with: 0xffffffff, friction: 1, restitution: 0, rebuild_delay: 0.25 };
}

export function defaultMeshAsset() {
    return {
        name: "",
        enabled: true,
        scene: "",
        lods: [],
        generated_faces: 2,
        generated_size: [1, 1],
        height_offset: 0,
        density: 1,
        cast_shadows: true,
        last_lod: 9,
        last_shadow_lod: 9,
        lod_ranges: [],
        wind_strength: 0,
        wind_speed: 1,
        wind_direction: [1, 1],
    };
}

export function defaultMeshMaterial() {
    return { albedo: "", albedo_color: [1, 1, 1, 1], normal_map: "", roughness_map: "", roughness: 0.8, metallic: 0, alpha_cutoff: 0, double_sided: false };
}

export function defaultSettings() {
    return { version: FORMAT_VERSION, region_size: 256, vertex_spacing: 1, regions: [], mesh: defaultMesh(), material: defaultMaterial(), collision: defaultCollision(), textures: [], meshes: [] };
}

const ENUMS = {
    world_background: ["none", "flat", "noise"],
    texture_filtering: ["linear_anisotropic", "linear", "nearest_anisotropic", "nearest"],
    debug_view: DEBUG_VIEWS,
    mode: ["full", "dynamic", "off"],
};
// Lists of numbers that are empty by default.
const NUMBER_LISTS = new Set(["lod_ranges"]);

// Copies `table` onto `into`, refusing keys it doesn't know and values of the wrong type.
function fill(into, table, where) {
    const target = into;
    for (const [key, value] of Object.entries(table)) {
        const name = where ? `[${where}] ${key}` : key;
        if (!(key in target))
            throw new Error(`unknown field \`${key}\`${where ? ` in [${where}]` : ""}`);
        const current = target[key];
        if (Array.isArray(current)) {
            if (!Array.isArray(value))
                throw new Error(`${name} is a list`);
            if (NUMBER_LISTS.has(key)) {
                if (value.some((v) => typeof v !== "number"))
                    throw new Error(`${name} is a list of numbers`);
            }
            else if (current.length > 0 && typeof current[0] === "number") {
                if (value.length !== current.length || value.some((v) => typeof v !== "number"))
                    throw new Error(`${name} is a list of ${current.length} numbers`);
            }
            else if (value.some((v) => typeof v !== "string")) {
                throw new Error(`${name} is a list of strings`);
            }
            target[key] = value;
        }
        else if (typeof current !== typeof value) {
            throw new Error(`${name} is a ${typeof current}`);
        }
        else if (typeof value === "string" && key in ENUMS && !ENUMS[key].includes(value)) {
            throw new Error(`${name} is "${value}"; it's one of ${ENUMS[key].map((v) => `"${v}"`).join(", ")}`);
        }
        else {
            target[key] = value;
        }
    }
}

/** The location a region name stands for (`"-01_02"` is (-1, 2)), or null. */
export function stringToLocation(text) {
    const m = /^([_-])(\d\d)([_-])(\d\d)$/.exec(text);
    if (!m)
        return null;
    const axis = (sign, digits) => {
        const v = Number(digits);
        if (sign === "-" && v === 0)
            return null;
        return sign === "-" ? -v : v;
    };
    const x = axis(m[1], m[2]);
    const z = axis(m[3], m[4]);
    if (x === null || z === null || x < -16 || x > 15 || z < -16 || z > 15)
        return null;
    return [x, z];
}

/** A region location as its name: (0, 0) is `_00_00`, (-1, 2) is `-01_02`. */
export function locationToString(x, z) {
    const axis = (v) => (v >= 0 ? "_" : "-") + String(Math.abs(v)).padStart(2, "0");
    return axis(x) + axis(z);
}

/** Reads terrain.toml's text, saying what's wrong when it isn't right. */
export function parseSettings(text) {
    const table = parseToml(text);
    const settings = defaultSettings();
    const { mesh, material, collision, textures, meshes, files, ...top } = table;
    fill(settings, top, "");
    const tableOf = (value, name) => {
        if (typeof value !== "object" || Array.isArray(value))
            throw new Error(`[${name}] is a table`);
        return value;
    };
    const listOf = (value, name) => {
        if (!Array.isArray(value))
            throw new Error(`[[${name}]] is a list of tables`);
        return value.map((t, i) => {
            if (typeof t !== "object" || Array.isArray(t))
                throw new Error(`[[${name}]] ${i} is a table`);
            return t;
        });
    };
    if (files !== undefined) {
        settings.files = { height: [], control: [], color: [], instances: [] };
        fill(settings.files, tableOf(files, "files"), "files");
    }
    if (mesh !== undefined)
        fill(settings.mesh, tableOf(mesh, "mesh"), "mesh");
    if (material !== undefined)
        fill(settings.material, tableOf(material, "material"), "material");
    if (collision !== undefined)
        fill(settings.collision, tableOf(collision, "collision"), "collision");
    if (textures !== undefined) {
        settings.textures = listOf(textures, "textures").map((t) => {
            const texture = defaultTexture();
            fill(texture, t, "textures");
            return texture;
        });
    }
    if (meshes !== undefined) {
        settings.meshes = listOf(meshes, "meshes").map((t) => {
            const { material: own, ...rest } = t;
            const asset = defaultMeshAsset();
            fill(asset, rest, "meshes");
            if (own !== undefined) {
                asset.material = defaultMeshMaterial();
                fill(asset.material, tableOf(own, "meshes.material"), "meshes.material");
            }
            return asset;
        });
    }
    checkSettings(settings);
    return settings;
}

export function checkSettings(s) {
    if (s.version > FORMAT_VERSION)
        throw new Error(`version ${s.version} is newer than this code reads (${FORMAT_VERSION})`);
    if (!REGION_SIZES.includes(s.region_size))
        throw new Error(`region_size is ${s.region_size}; it's 64, 128, 256, 512, 1024 or 2048`);
    if (!(s.vertex_spacing > 0 && Number.isFinite(s.vertex_spacing)))
        throw new Error("vertex_spacing must be more than 0");
    for (const name of s.regions) {
        if (!stringToLocation(name))
            throw new Error(`regions: "${name}" isn't a region location (like "_00_00" or "-01_02")`);
    }
    for (const [map, names] of Object.entries(s.files ?? {})) {
        const bad = names.find((name) => !stringToLocation(name));
        if (bad !== undefined)
            throw new Error(`[files] ${map}: "${bad}" isn't a region location (like "_00_00" or "-01_02")`);
    }
    if (!(s.mesh.size >= 8 && s.mesh.size <= 256 && s.mesh.size % 2 === 0))
        throw new Error(`[mesh] size is ${s.mesh.size}; it's an even number from 8 to 256`);
    if (!(s.mesh.lods >= 1 && s.mesh.lods <= 10 && Number.isInteger(s.mesh.lods)))
        throw new Error(`[mesh] lods is ${s.mesh.lods}; it's 1 to 10`);
    const c = s.collision;
    if (!(c.radius >= 16 && c.radius <= 256))
        throw new Error(`[collision] radius is ${c.radius}; it's 16 to 256 vertices`);
    if (!(c.shape_size >= 8 && c.shape_size <= 64 && c.shape_size % 8 === 0))
        throw new Error(`[collision] shape_size is ${c.shape_size}; it's 8 to 64 vertices, a multiple of 8`);
    if (c.shape_size + 8 > c.radius)
        throw new Error(`[collision] shape_size (${c.shape_size}) must be at least 8 less than radius (${c.radius})`);
    if (!(c.friction >= 0 && c.restitution >= 0))
        throw new Error("[collision] friction and restitution are 0 or more");
    if (!(c.rebuild_delay >= 0))
        throw new Error("[collision] rebuild_delay is 0 or more seconds");
    if (s.textures.length > 32)
        throw new Error(`there are ${s.textures.length} [[textures]]; at most 32`);
    if (s.meshes.length > 256)
        throw new Error(`there are ${s.meshes.length} [[meshes]]; at most 256`);
    s.meshes.forEach((m, id) => {
        const fail = (message) => {
            throw new Error(`[[meshes]] ${id}: ${message}`);
        };
        if (![1, 2, 3].includes(m.generated_faces))
            fail(`generated_faces is ${m.generated_faces}; it's 1, 2 or 3`);
        if (!m.generated_size.every((v) => v > 0 && Number.isFinite(v)))
            fail("generated_size must be more than 0");
        if (m.lods.length > 10 || m.lod_ranges.length > 10)
            fail("at most 10 lods and lod_ranges");
        if (!m.lod_ranges.every((v) => v >= 0 && Number.isFinite(v)))
            fail("lod_ranges must be 0 or more");
        if (m.last_lod >= 10 || m.last_shadow_lod >= 10)
            fail("last_lod and last_shadow_lod are 0 to 9");
        if (!(m.density >= 0))
            fail("density must be 0 or more");
        if (m.material && !(m.material.alpha_cutoff >= 0 && m.material.alpha_cutoff <= 1))
            fail("material.alpha_cutoff is 0 to 1");
    });
}
