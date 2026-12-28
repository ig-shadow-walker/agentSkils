import * as THREE from "three/webgpu";
import type { TerrainData } from "./data.js";
import type { MeshAssetSettings } from "./settings.js";
/** A cell's side in pixels (Terrain3D's `CELL_SIZE`). */
export declare const CELL_SIZE = 32;
/** What the instancer draws now. */
export interface InstancerStats {
    instances: number;
    drawn: number;
    cells: number;
    cells_drawn: number;
    cells_by_lod: number[];
}
/** LOD `lod`'s far distance in metres (0: no limit); Terrain3D's defaults where unset. */
export declare function lodRange(settings: MeshAssetSettings, lod: number, lodCount: number): number;
export declare function lastDrawnLod(settings: MeshAssetSettings, lodCount: number): number;
/** The LOD to draw at a distance, or -1 past the last one's range. */
export declare function lodForDistance(settings: MeshAssetSettings, lodCount: number, distance: number): number;
/** Terrain3D's generated card: `faces` quads crossed about +Y, standing on the origin. */
export declare function cardGeometry(faces: number, size: [number, number]): THREE.BufferGeometry;
/**
 * The grass picture for cards without one: a tuft of tapering blades on a clear background,
 * with mipmaps that keep the tuft as full far away as near.
 */
export declare function grassTexture(): THREE.DataTexture;
/** The LOD number in a name ending `LOD<digits>` (any case), or null. */
export declare function lodNumber(name: string): number | null;
export declare class Instancer {
    readonly data: TerrainData;
    /** Where a path in terrain.toml is on the site. */
    private readonly url;
    /** The instanced meshes' parent (`Instances`). */
    readonly object: THREE.Group<THREE.Object3DEventMap>;
    readonly stats: InstancerStats;
    private readonly assets;
    private readonly cells;
    private readonly time;
    private readonly loader;
    private readonly textures;
    private readonly models;
    private disposed;
    constructor(data: TerrainData, 
    /** Where a path in terrain.toml is on the site. */
    url?: (path: string) => string);
    /** Loads the mesh assets (glTF files); resolves when every one is ready or has failed. */
    load(): Promise<void>;
    private buildCells;
    private parts;
    private material;
    private sway;
    private makeDraws;
    /** Picks each cell's LOD from the camera's position and refills what changed. */
    update(eye: THREE.Vector3, seconds: number): void;
    /** Frees the instanced meshes and the materials and geometry made for them. */
    dispose(): void;
}
