/** The format version this runtime reads (and 1, before `[files]`). */
export declare const FORMAT_VERSION = 2;
/** Region sizes Terrain3D allows. */
export declare const REGION_SIZES: number[];
export type WorldBackground = "none" | "flat" | "noise";
export type TextureFiltering = "linear_anisotropic" | "linear" | "nearest_anisotropic" | "nearest";
/** Terrain3D's debug views, and `lod` (a colour per clipmap ring). */
export declare const DEBUG_VIEWS: readonly ["none", "checkered", "grey", "heightmap", "jaggedness", "autoshader", "control_texture", "control_blend", "control_angle", "control_scale", "colormap", "roughmap", "texture_albedo", "texture_height", "texture_normal", "texture_roughness", "texture_ao", "lod"];
export type DebugView = (typeof DEBUG_VIEWS)[number];
/** `[mesh]`: the clipmap. */
export interface MeshSettings {
    size: number;
    lods: number;
    cull_margin: number;
    cast_shadows: boolean;
}
/** `[material]`: Terrain3D's material settings. */
export interface MaterialSettings {
    world_background: WorldBackground;
    texture_filtering: TextureFiltering;
    ground_level: number;
    region_blend: number;
    auto_shader: boolean;
    auto_slope: number;
    auto_height_reduction: number;
    auto_base_texture: number;
    auto_overlay_texture: number;
    dual_scaling: boolean;
    dual_scale_texture: number;
    dual_scale_reduction: number;
    tri_scale_reduction: number;
    dual_scale_far: number;
    dual_scale_near: number;
    macro_variation: boolean;
    macro_variation1: [number, number, number];
    macro_variation2: [number, number, number];
    macro_variation_slope: number;
    noise1_scale: number;
    noise1_angle: number;
    noise1_offset: [number, number];
    noise2_scale: number;
    projection: boolean;
    flat_terrain_normals: boolean;
    distant_normal_scale: number;
    blend_sharpness: number;
    bias_distance: number;
    mipmap_bias: number;
    depth_blur: number;
    world_noise_max_octaves: number;
    world_noise_min_octaves: number;
    world_noise_lod_distance: number;
    world_noise_scale: number;
    world_noise_height: number;
    world_noise_offset: [number, number, number];
    debug_view: DebugView;
    heightmap_black_height: number;
    heightmap_white_height: number;
    show_vertex_grid: boolean;
    show_region_grid: boolean;
    show_contours: boolean;
    contour_interval: number;
    show_slope: boolean;
    slope_angle_low: number;
    slope_angle_high: number;
}
/** One `[[textures]]` entry: a ground texture set, channel packed as Terrain3D packs it. */
export interface TextureSettings {
    name: string;
    /** PNG, relative to the site's root: RGB colour (sRGB), A height. */
    albedo: string;
    /** PNG: RGB normal (OpenGL, +Y), A roughness. */
    normal: string;
    albedo_color: [number, number, number, number];
    normal_depth: number;
    ao_strength: number;
    ao_light_affect: number;
    roughness: number;
    uv_scale: number;
    detiling_rotation: number;
    detiling_shift: number;
}
/** `[collision]`: how the ground collides (with a physics engine). */
export interface CollisionSettings {
    /** "full" (every region), "dynamic" (around the target) or "off". */
    mode: "full" | "dynamic" | "off";
    radius: number;
    shape_size: number;
    member_of: number;
    collides_with: number;
    friction: number;
    restitution: number;
    rebuild_delay: number;
}
/** `[meshes.material]`: replaces a mesh asset's materials. */
export interface MeshMaterialSettings {
    albedo: string;
    albedo_color: [number, number, number, number];
    /** A normal map (its RGB, OpenGL convention). */
    normal_map: string;
    /** Roughness in green, or a channel list: `"rock_nrm_rgh.png#roughness=a"`. */
    roughness_map: string;
    roughness: number;
    metallic: number;
    alpha_cutoff: number;
    double_sided: boolean;
}
/** One `[[meshes]]` entry: a mesh the instancer scatters over the ground (read and kept). */
export interface MeshAssetSettings {
    name: string;
    enabled: boolean;
    scene: string;
    lods: string[];
    generated_faces: number;
    generated_size: [number, number];
    height_offset: number;
    density: number;
    cast_shadows: boolean;
    last_lod: number;
    last_shadow_lod: number;
    lod_ranges: number[];
    wind_strength: number;
    wind_speed: number;
    wind_direction: [number, number];
    material?: MeshMaterialSettings;
}
/** `[files]`: the regions that have each of a region's files, by location name. */
export interface RegionFiles {
    height: string[];
    control: string[];
    color: string[];
    instances: string[];
}
/** Everything in terrain.toml. */
export interface TerrainSettings {
    version: number;
    region_size: number;
    vertex_spacing: number;
    regions: string[];
    /** Which files each region has: only those are fetched. Absent (version 1): all are tried. */
    files?: RegionFiles;
    mesh: MeshSettings;
    material: MaterialSettings;
    collision: CollisionSettings;
    textures: TextureSettings[];
    meshes: MeshAssetSettings[];
}
export declare function defaultMesh(): MeshSettings;
export declare function defaultMaterial(): MaterialSettings;
export declare function defaultTexture(): TextureSettings;
export declare function defaultCollision(): CollisionSettings;
export declare function defaultMeshAsset(): MeshAssetSettings;
export declare function defaultMeshMaterial(): MeshMaterialSettings;
export declare function defaultSettings(): TerrainSettings;
/** The location a region name stands for (`"-01_02"` is (-1, 2)), or null. */
export declare function stringToLocation(text: string): [number, number] | null;
/** A region location as its name: (0, 0) is `_00_00`, (-1, 2) is `-01_02`. */
export declare function locationToString(x: number, z: number): string;
/** Reads terrain.toml's text, saying what's wrong when it isn't right. */
export declare function parseSettings(text: string): TerrainSettings;
export declare function checkSettings(s: TerrainSettings): void;
