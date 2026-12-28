import type { TerrainData } from "../data.js";
import type { ScatterRule } from "./recipe.js";
/** Replaces the terrain's scattered meshes with what the rules make. Returns how many each rule placed. */
export declare function scatter(data: TerrainData, rules: ScatterRule[], seed: number): number[];
