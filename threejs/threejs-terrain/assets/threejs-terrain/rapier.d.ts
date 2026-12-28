import { type TerrainCollision } from "./collision.js";
import type { Terrain } from "./index.js";
/** Makes the terrain's static colliders in a Rapier world. `at`: where "dynamic" collision starts (the player's spawn). */
export declare function rapierGround(terrain: Terrain, RAPIER: any, world: any, at?: {
    x: number;
    z: number;
}): TerrainCollision<any>;
