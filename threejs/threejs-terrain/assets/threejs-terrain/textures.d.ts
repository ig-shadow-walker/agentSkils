import * as THREE from "three/webgpu";
import type { TerrainData } from "./data.js";
import type { TerrainSettings, TextureFiltering } from "./settings.js";
/** Edge length of the procedural textures. */
export declare const PROCEDURAL_SIZE = 512;
/** The map arrays for a terrain's regions: heights, control (RGBA8, see above) and colour. */
export declare function mapTextures(data: TerrainData): {
    height: THREE.DataArrayTexture;
    control: THREE.DataArrayTexture;
    color: THREE.DataArrayTexture;
    regions: THREE.DataTexture;
};
/** The ground texture arrays from `[[textures]]` (paths relative to the site's root). */
export declare function textureArraysFromFiles(settings: TerrainSettings, fetchBytes: (path: string) => Promise<Uint8Array>): Promise<{
    albedo: THREE.DataArrayTexture;
    normal: THREE.DataArrayTexture;
}>;
/**
 * The procedural ground: rock (0), grass (1), dirt (2), snow (3). Made once (about half a
 * second) and shared by every terrain without `[[textures]]`.
 */
export declare function proceduralTextures(filtering: TextureFiltering): {
    albedo: THREE.DataArrayTexture;
    normal: THREE.DataArrayTexture;
};
/** The macro variation noise: tiling greyscale fbm. */
export declare function noiseTexture(): THREE.DataTexture;
