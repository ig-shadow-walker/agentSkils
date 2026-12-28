import { TerrainData } from "../data.js";
import { type TerrainSettings } from "../settings.js";
import { type Recipe } from "./recipe.js";
export { parseRecipe, type Recipe } from "./recipe.js";
export { Grid } from "./land.js";
export interface GenerateOptions {
    /** In place of the recipe's seed. */
    seed?: number;
    /** terrain.toml's settings (`parseSettings(text)`): region size, spacing, textures and [[meshes]]. */
    settings?: TerrainSettings;
    /** Leave the recipe's [[scatter]] rules out. */
    scatter?: boolean;
    /** Land there already: keep its heights and lay only the textures and scattered meshes. */
    keep?: TerrainData;
}
export interface Generated {
    data: TerrainData;
    /** How much of the land shows each texture most (by id), 0-1; the rest is the autoshader's. */
    textures: Map<number, number>;
    auto: number;
    /** How many instances each [[scatter]] rule placed. */
    scattered: number[];
}
/** The regions that cover `size` metres around `center`: the lowest and highest location. */
export declare function covering(center: [number, number], size: [number, number], settings: TerrainSettings): {
    lo: [number, number];
    hi: [number, number];
};
/** Makes a recipe's terrain. The same recipe and seed always give the same one. */
export declare function generate(source: string | Recipe, options?: GenerateOptions): Generated;
