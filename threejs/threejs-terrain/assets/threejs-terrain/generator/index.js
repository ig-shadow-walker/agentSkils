// Makes a terrain from a recipe, in Node (scripts/terrain.mjs) or in the browser as the game runs:
//
//   import { generate } from "./terrain/generator/index.js";
//   const { data } = generate(recipeText, { seed: 42 });
//   const terrain = await Terrain.create(data, { scene });
//
// A 512 m land takes about a second: behind a loading screen, or in a worker.

import { blankRegion, TerrainData } from "../data.js";
import { defaultSettings } from "../settings.js";
import { buildLand, Grid } from "./land.js";
import { parseRecipe } from "./recipe.js";
import { scatter } from "./scatter.js";

export { parseRecipe } from "./recipe.js";
export { Grid } from "./land.js";

/** The regions that cover `size` metres around `center`: the lowest and highest location. */
export function covering(center, size, settings) {
    const metres = settings.region_size * settings.vertex_spacing;
    const lo = [0, 1].map((k) => Math.floor((center[k] - size[k] / 2) / metres));
    const hi = [0, 1].map((k) => Math.max(Math.ceil((center[k] + size[k] / 2) / metres) - 1, lo[k]));
    if (Math.min(...lo) < -16 || Math.max(...hi) > 15)
        throw new Error(`${size[0]} × ${size[1]} m around (${center}) doesn't fit in 32 × 32 regions of ${metres} m: make it smaller, or use bigger regions`);
    return { lo, hi };
}

/** Makes a recipe's terrain. The same recipe and seed always give the same one. */
export function generate(source, options = {}) {
    const recipe = { ...(typeof source === "string" ? parseRecipe(source) : source) };
    if (options.seed !== undefined)
        recipe.seed = options.seed;
    const { keep } = options;
    const settings = keep?.settings ?? options.settings ?? defaultSettings();
    let { lo, hi } = covering(recipe.center, recipe.size ?? [512, 512], settings);
    if (keep) {
        if (keep.regions.length === 0)
            throw new Error("there's no land to keep");
        lo = [Math.min(...keep.regions.map((r) => r.x)), Math.min(...keep.regions.map((r) => r.z))];
        hi = [Math.max(...keep.regions.map((r) => r.x)), Math.max(...keep.regions.map((r) => r.z))];
    }
    const size = settings.region_size;
    const grid = new Grid(lo[0] * size, lo[1] * size, (hi[0] - lo[0] + 1) * size, (hi[1] - lo[1] + 1) * size, settings.vertex_spacing);
    if (keep) {
        for (const region of keep.regions) {
            eachRow(grid, region, (row, at) => {
                grid.height.set(region.height.subarray(row, row + size), at);
                for (let x = 0; x < size; x++)
                    grid.control[at + x] = (region.control[row + x] & 4) | 1;
            });
        }
    }
    const coverage = buildLand(recipe, grid, keep !== undefined);
    const data = new TerrainData(settings);
    for (let z = lo[1]; z <= hi[1]; z++) {
        for (let x = lo[0]; x <= hi[0]; x++) {
            const old = keep?.region(x, z);
            if (keep && !old)
                continue;
            const region = blankRegion(x, z, size);
            if (old)
                region.color.set(old.color);
            eachRow(grid, region, (row, at) => {
                region.height.set(grid.height.subarray(at, at + size), row);
                region.control.set(grid.control.subarray(at, at + size), row);
            });
            data.addRegion(region);
        }
    }
    const scattered = options.scatter === false ? [] : scatter(data, recipe.scatter, recipe.seed);
    const pixels = grid.height.length;
    return { data, textures: new Map([...coverage.textures].sort((a, b) => a[0] - b[0]).map(([t, n]) => [t, n / pixels])), auto: coverage.auto / pixels, scattered };
}

// A region's rows: where each starts in the region's maps and in the grid's.
function eachRow(grid, region, f) {
    for (let z = 0; z < region.size; z++)
        f(z * region.size, (region.z * region.size + z - grid.startZ) * grid.width + region.x * region.size - grid.startX);
}
