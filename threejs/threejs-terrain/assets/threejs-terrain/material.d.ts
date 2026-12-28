import * as THREE from "three/webgpu";
import { type TerrainSettings } from "./settings.js";
export interface TerrainTextures {
    height: THREE.DataArrayTexture;
    control: THREE.DataArrayTexture;
    color: THREE.DataArrayTexture;
    regions: THREE.DataTexture;
    albedo: THREE.DataArrayTexture;
    normal: THREE.DataArrayTexture;
    noise: THREE.Texture;
    /** How many ground textures there are. */
    count: number;
}
export interface TerrainMaterial {
    material: THREE.MeshStandardNodeMaterial;
    /** The clipmap's target (the camera, or what the detail follows). */
    target: THREE.UniformNode<"vec3", THREE.Vector3>;
}
/** The terrain's material for its settings and textures. */
export declare function terrainMaterial(settings: TerrainSettings, tex: TerrainTextures): TerrainMaterial;
