import type { Recipe } from "./recipe.js";
/** A rectangle of the terrain's maps: one pixel a vertex, `spacing` metres apart. */
export declare class Grid {
    /** The first pixel's place on the vertex grid (its world position over the spacing). */
    readonly startX: number;
    readonly startZ: number;
    readonly width: number;
    readonly depth: number;
    readonly spacing: number;
    readonly height: Float32Array;
    readonly control: Uint32Array;
    constructor(
    /** The first pixel's place on the vertex grid (its world position over the spacing). */
    startX: number, startZ: number, width: number, depth: number, spacing: number);
    worldX(x: number): number;
    worldZ(z: number): number;
    /** The pixel at a world X or Z, clamped to the grid. */
    pixelX(wx: number): number;
    pixelZ(wz: number): number;
    /** The height at a pixel, clamped to the grid's edge. */
    at(x: number, z: number): number;
    /** The height at a world X, Z, blended from the four pixels around it. */
    sample(wx: number, wz: number): number;
    normal(x: number, z: number): [number, number, number];
    /** The slope at a pixel in degrees (0 flat, 90 a wall). */
    slope(x: number, z: number): number;
}
/** What the texturing made: the pixels that show each texture most, and the autoshader's. */
export interface Coverage {
    textures: Map<number, number>;
    auto: number;
}
/** Makes a recipe's land over a grid. With `keepLand` the grid's heights stay and only the textures are laid. */
export declare function buildLand(recipe: Recipe, grid: Grid, keepLand?: boolean): Coverage;
