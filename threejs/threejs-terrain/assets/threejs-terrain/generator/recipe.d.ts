import { type Value } from "../toml.js";
type Point = [number, number];
type Reader<T> = (value: Value | undefined, name: string) => T;
type Spec = Record<string, Reader<unknown>>;
type Read<S extends Spec> = {
    [K in keyof S]: ReturnType<S[K]>;
};
declare const LAYERS: {
    noise: {
        kind: Reader<"value" | "fbm" | "ridged" | "billow">;
        scale: Reader<number>;
        height: Reader<number>;
        low: Reader<number>;
        octaves: Reader<number>;
        lacunarity: Reader<number>;
        gain: Reader<number>;
        seed: Reader<number>;
        offset: Reader<Point>;
        warp: Reader<number>;
        power: Reader<number>;
        blend: Reader<string>;
    };
    island: {
        radius: Reader<number | undefined>;
        falloff: Reader<number | undefined>;
        floor: Reader<number>;
        center: Reader<Point | undefined>;
        coast_noise: Reader<number>;
        seed: Reader<number>;
    };
    plateau: {
        height: Reader<number>;
        strength: Reader<number>;
        smoothness: Reader<number>;
        at: Reader<Point | undefined>;
        radius: Reader<number>;
        falloff: Reader<number>;
    };
    terraces: {
        step: Reader<number>;
        sharpness: Reader<number>;
        range: Reader<Point | undefined>;
    };
    flatten: {
        at: Reader<Point>;
        radius: Reader<number>;
        falloff: Reader<number>;
        height: Reader<number | undefined>;
        texture: Reader<number | undefined>;
    };
    mountain: {
        at: Reader<Point>;
        radius: Reader<number>;
        height: Reader<number>;
        sharpness: Reader<number>;
        roughness: Reader<number>;
        seed: Reader<number>;
    };
    crater: {
        at: Reader<Point>;
        radius: Reader<number>;
        depth: Reader<number>;
        rim: Reader<number | undefined>;
        rim_width: Reader<number | undefined>;
    };
    path: {
        points: Reader<Point[]>;
        width: Reader<number>;
        falloff: Reader<number>;
        depth: Reader<number>;
        smooth: Reader<number>;
        curve: Reader<boolean>;
        texture: Reader<number | undefined>;
    };
    river: {
        points: Reader<Point[]>;
        width: Reader<number>;
        depth: Reader<number>;
        banks: Reader<number>;
        smooth: Reader<number>;
        curve: Reader<boolean>;
        texture: Reader<number | undefined>;
        bank_texture: Reader<number | undefined>;
    };
    erosion: {
        kind: Reader<string>;
        amount: Reader<number | undefined>;
        strength: Reader<number>;
        talus: Reader<number>;
        radius: Reader<number>;
        seed: Reader<number>;
    };
    hole: {
        at: Reader<Point>;
        radius: Reader<number>;
    };
};
export type LayerType = keyof typeof LAYERS;
export type LayerOf<T extends LayerType> = Read<(typeof LAYERS)[T]>;
export type Layer = {
    [T in LayerType]: {
        type: T;
    } & LayerOf<T>;
}[LayerType];
declare const TEXTURE: {
    texture: Reader<number | undefined>;
    auto: Reader<boolean>;
    height: Reader<Point | undefined>;
    slope: Reader<Point | undefined>;
    noise: Reader<Read<{
        scale: Reader<number>;
        threshold: Reader<number>;
        softness: Reader<number>;
        seed: Reader<number>;
    }> | undefined>;
    at: Reader<Point | undefined>;
    radius: Reader<number | undefined>;
    softness: Reader<number>;
    strength: Reader<number>;
    uv_angle: Reader<number | undefined>;
    uv_scale: Reader<number | undefined>;
};
export type TextureRule = Read<typeof TEXTURE>;
declare const SCATTER: {
    mesh: Reader<string | number>;
    seed: Reader<number>;
    density: Reader<number | undefined>;
    at: Reader<Point | undefined>;
    radius: Reader<number>;
    height_range: Reader<Point | undefined>;
    slope_range: Reader<Point>;
    noise: Reader<Read<{
        scale: Reader<number>;
        threshold: Reader<number>;
        softness: Reader<number>;
        octaves: Reader<number>;
        seed: Reader<number>;
        invert: Reader<boolean>;
    }> | undefined>;
    textures: Reader<number[]>;
    spacing: Reader<number>;
    scale: Reader<Point>;
    fixed_rotation: Reader<number>;
    rotation: Reader<number>;
    fixed_tilt: Reader<number>;
    tilt: Reader<number>;
    align_to_normal: Reader<boolean>;
    height_offset: Reader<number>;
    random_height: Reader<number>;
    color: Reader<number[]>;
    random_darken: Reader<number>;
    random_hue: Reader<number>;
};
export type ScatterRule = Read<typeof SCATTER>;
export interface Recipe {
    /** Added to every layer's own seed: change it for other land of the same kind. */
    seed: number;
    /** Metres across, or [width, depth]. Default: the terrain's regions as they are, or 512. */
    size: Point | undefined;
    center: Point;
    /** The height everywhere before the first layer. */
    base_height: number;
    layers: Layer[];
    textures: TextureRule[];
    scatter: ScatterRule[];
}
/** Reads recipe.toml's text, saying what's wrong when it isn't right. */
export declare function parseRecipe(text: string): Recipe;
export {};
