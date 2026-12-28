import * as THREE from "three/webgpu";
import { type Control } from "./control.js";
import { type TerrainData } from "./data.js";
import { Instancer } from "./instancer.js";
import { TerrainCollision, type GroundHandler } from "./collision.js";
export { TerrainData, blankRegion, dataFromHeights, decodeInstances, type Region, type Instance, type InstanceGroup } from "./data.js";
export { decodeControl, encodeControl, type Control } from "./control.js";
export { defaultSettings, parseSettings, locationToString, stringToLocation, type TerrainSettings, type MaterialSettings, type MeshSettings, type TextureSettings, type MeshAssetSettings } from "./settings.js";
export { Instancer, type InstancerStats } from "./instancer.js";
export { TerrainCollision, pieceTriangles, type GroundHandler, type GroundPiece } from "./collision.js";
export interface TerrainOptions {
    /** Where the terrain goes (a scene, or a group in it). It draws at the world's own axes: don't turn or scale the parent. */
    scene: THREE.Object3D;
    /** What the detail follows, a third-person game's player say (default: the camera). */
    target?: THREE.Object3D | null;
    /** Where the site's files are, for a game that isn't at the root of its site (Vite: `import.meta.env.BASE_URL`). */
    base?: string;
}
/** A terrain in the scene: its data, its clipmap meshes and its material. */
export declare class Terrain {
    /** The regions and their maps: `terrain.data.surfaceHeight(x, z)` and the rest. */
    readonly data: TerrainData;
    private groundTextures;
    private readonly ownsTextures;
    private readonly url;
    /** The terrain's object in the scene (`Terrain`). */
    readonly object: THREE.Group<THREE.Object3DEventMap>;
    /** The clipmap's pieces (`Clipmap`), moved to follow the target. */
    readonly clipmap: THREE.Group<THREE.Object3DEventMap>;
    /** What the detail follows (null: the camera). */
    target: THREE.Object3D | null;
    /** The scattered meshes (`[[meshes]]` and `.instances.bin`), if the terrain has any. */
    instancer: Instancer | null;
    /** The ground for a physics library, once `collide()` has been called. */
    collision: TerrainCollision<any> | null;
    private materialParts;
    private textures;
    private meshes;
    private geometries;
    private offsets;
    private last;
    private lastTarget;
    private disposed;
    private constructor();
    /**
     * Loads a terrain from its folder on the site (`"terrain/hills"`, holding terrain.toml; a path
     * ending in `.toml` names the file itself) and puts it in the scene.
     */
    static load(source: string, options: TerrainOptions): Promise<Terrain>;
    /** Puts a terrain made in code in the scene (`dataFromHeights`, or the generator's `generate`). */
    static create(data: TerrainData, options: TerrainOptions): Promise<Terrain>;
    /** The material the terrain draws with. */
    get material(): THREE.MeshStandardNodeMaterial;
    private build;
    private clear;
    /**
     * Builds the meshes, maps and material again after `terrain.data` or its settings changed
     * (`terrain.data.settings.material.debug_view = "heightmap"; terrain.refresh()`). Resolves when the
     * scattered meshes are back too.
     */
    refresh(): Promise<void>;
    /**
     * Call it every frame before rendering: the detail follows the target (else the camera), scattered
     * meshes pick their LOD, the wind blows (`seconds`: the game's clock) and "dynamic" collision keeps up.
     */
    update(camera: THREE.Camera, seconds?: number): void;
    /** The ground's height under world X, Z as drawn, or null outside the terrain and in holes. */
    height(x: number, z: number): number | null;
    /** The ground's normal under X, Z, or null outside the terrain and in holes. */
    normal(x: number, z: number, out?: THREE.Vector3): THREE.Vector3 | null;
    /**
     * Stands `object` on the ground: its Y becomes the ground's height under it plus `offset`
     * (half a character's height, say). False (and it stays put) outside the terrain or over a hole.
     */
    snap(object: THREE.Object3D, offset?: number): boolean;
    /**
     * Where a ray first goes into the ground from above, or null: for clicks, aiming and line of sight.
     * Use it in place of `raycaster.intersectObject` (`terrain.raycast(raycaster.ray)`).
     */
    raycast(ray: THREE.Ray, far?: number): THREE.Vector3 | null;
    /** Whether there's a hole in the ground under X, Z. */
    isHole(x: number, z: number): boolean;
    /** The control pixel's fields under X, Z (textures, blend, hole, navigation, autoshader). */
    control(x: number, z: number): Control | null;
    /** The ground textures shown under X, Z: base id, overlay id and the blend, or null. */
    textureId(x: number, z: number): [number, number, number] | null;
    /**
     * Gives the ground to a physics library: `handler.add` makes a static collider of each piece, as
     * terrain.toml's `[collision]` says (see collision.ts). `update()` and `refresh()` keep it in step.
     * `at` is where "dynamic" collision starts (the player's spawn point).
     */
    collide<H>(handler: GroundHandler<H>, at?: {
        x: number;
        z: number;
    }): TerrainCollision<H>;
    /** Takes the terrain out of the scene (and its ground out of the physics) and frees its GPU memory. */
    dispose(): void;
}
