import { type TerrainSettings } from "./settings.js";
/** Regions per side of the region map. */
export declare const REGION_MAP_SIZE = 32;
/** A new region's colour: white, roughness modifier 0.5 (none). */
export declare const COLOR_DEFAULT: readonly [255, 255, 255, 128];
/** One region: `size`×`size` pixels of each map, rows from -Z to +Z, each row -X to +X. */
export interface Region {
    x: number;
    z: number;
    size: number;
    /** Heights in metres. */
    height: Float32Array;
    /** Packed control pixels (see control.ts). */
    control: Uint32Array;
    /** RGBA: sRGB colour, and in alpha a roughness modifier (128 none). */
    color: Uint8Array;
    /** The lowest and highest height. */
    heightRange: [number, number];
    /** Its scattered meshes (`<location>.instances.bin`), grouped by mesh and 32×32 cell. */
    instances: InstanceGroup[];
}
/** One mesh's instances in one cell of a region, as stored (see FORMAT.md). */
export interface InstanceGroup {
    /** The mesh's id: its place in terrain.toml's `[[meshes]]`. */
    mesh: number;
    cx: number;
    cz: number;
    count: number;
    /**
     * Ten floats an instance: position x, y, z (x and z in pixels from the region's corner, y in
     * metres), rotation quaternion x, y, z, w, scale x, y, z.
     */
    transforms: Float32Array;
    /** Four bytes an instance: an sRGB tint (255s: none). */
    tints: Uint8Array;
}
/** One instance in the world. */
export interface Instance {
    mesh: number;
    position: [number, number, number];
    rotation: [number, number, number, number];
    scale: [number, number, number];
    tint: [number, number, number, number];
}
/** The first bytes of an `.instances.bin`: `T3DI`. */
export declare const INSTANCES_MAGIC: number[];
/** Reads a region's `.instances.bin` (magic `T3DI`, version 1). */
export declare function decodeInstances(bytes: Uint8Array, name?: string): InstanceGroup[];
/** An `.instances.bin`'s bytes from a region's groups (what `decodeInstances` reads). */
export declare function encodeInstances(groups: InstanceGroup[]): Uint8Array;
export declare function blankRegion(x: number, z: number, size: number): Region;
export declare function heightRangeOf(height: Float32Array): [number, number];
export declare class TerrainData {
    readonly settings: TerrainSettings;
    /** The regions in id order (their layers in the GPU arrays). */
    readonly regions: Region[];
    /** 32×32 entries, row by row from location (-16, -16): region id + 1, or 0. */
    readonly regionMap: Int32Array<ArrayBuffer>;
    heightRange: [number, number];
    constructor(settings: TerrainSettings);
    get regionSize(): number;
    get vertexSpacing(): number;
    /** Where a region location sits in the region map, or -1 outside -16..15. */
    static regionMapIndex(x: number, z: number): number;
    /** Adds a region (replacing any at its location). */
    addRegion(region: Region): void;
    private updateRegionMap;
    /** The region's id (its GPU layer), or -1. */
    regionId(x: number, z: number): number;
    /** The region at a location, if there is one. */
    region(x: number, z: number): Region | undefined;
    /** The location of the region a world position is in. */
    regionLocation(x: number, z: number): [number, number];
    regionAt(x: number, z: number): Region | undefined;
    hasRegionAt(x: number, z: number): boolean;
    private pixel;
    /** The height map's value at a vertex grid position (NaN outside regions). */
    heightDescaled(vx: number, vz: number): number;
    /** The control pixel at a vertex grid position (undefined outside regions). */
    controlDescaled(vx: number, vz: number): number | undefined;
    /** The height map's value at the pixel under a world position (NaN outside regions). */
    height(x: number, z: number): number;
    /** The control pixel under a world position. */
    control(x: number, z: number): number | undefined;
    hole(x: number, z: number): boolean;
    navigation(x: number, z: number): boolean;
    /** The colour map's pixel (sRGB, alpha the roughness modifier), or undefined. */
    color(x: number, z: number): [number, number, number, number] | undefined;
    /** The roughness modifier, 0-1 (0.5 none; NaN outside regions). */
    roughness(x: number, z: number): number;
    /**
     * The height at a vertex grid position as drawn: NaN in holes and outside regions, blended
     * to the flat background's ground level near region edges.
     */
    modifiedHeight(vx: number, vz: number): number;
    /** How far into the background a region-space position is, 0-2 (the shader's twin). */
    regionBlend(u: number, v: number): number;
    /**
     * The ground's height under a world position, interpolated between the four vertices around
     * it as the mesh is (NaN in holes and outside regions).
     */
    surfaceHeight(x: number, z: number): number;
    /** The ground's normal under a world position, or null in holes and outside regions. */
    normal(x: number, z: number): [number, number, number] | null;
    /** Whether the slope under a position is within `[low, high]` degrees (0 flat, 90 a wall). */
    isInSlope(x: number, z: number, low: number, high: number): boolean;
    /**
     * The ground textures at a position as the material picks them (the autoshader's choice
     * where it's on): base id, overlay id and the blend between them; null in holes and outside.
     */
    textureId(x: number, z: number): [number, number, number] | null;
    /** Every scattered instance (of one mesh, if given), in world space. */
    instances(mesh?: number): Generator<Instance>;
    /**
     * A vertex's height at a level of detail: the height there, or with `minimum` the lowest of
     * the `2^lod` square around it (for collision shapes that must not float above the ground).
     */
    meshVertexHeight(lod: number, minimum: boolean, vx: number, vz: number): number;
}
/** A region's file names: heights, control, colour, instances. */
export declare function regionFiles(x: number, z: number): [string, string, string, string];
/** A region from its files' bytes (each may be missing: that map holds its default). */
export declare function decodeRegion(x: number, z: number, size: number, height?: Uint8Array, control?: Uint8Array, color?: Uint8Array, instances?: Uint8Array): Promise<Region>;
/**
 * A terrain from terrain.toml's settings and its region files (`read` gives a file's bytes by
 * its name in the terrain's folder, undefined when it isn't there). Only the files `[files]`
 * lists are asked for (every one when it's absent, as in version 1). Regions load in parallel.
 */
export declare function terrainFromFiles(settings: TerrainSettings, read: (file: string) => Promise<Uint8Array | undefined>): Promise<TerrainData>;
/**
 * A terrain from a height function: `size` metres a side, centred on the origin (rounded up to whole
 * regions). `height` gives metres at world X, Z; `control` may give a packed control pixel (see control.ts).
 */
export declare function dataFromHeights(size: number, height: (x: number, z: number) => number, settings: TerrainSettings, control?: (x: number, z: number) => number): TerrainData;
