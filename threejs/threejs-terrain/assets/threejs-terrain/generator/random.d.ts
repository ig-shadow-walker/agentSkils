/** Random numbers in a row (SplitMix64). */
export declare class Random {
    private h;
    private l;
    constructor(seed: number);
    /** The next 64 bits, as their high and low halves. */
    next(): [number, number];
    /** 0 up to (not including) 1. */
    unit(): number;
}
/** The random numbers of one grid square: the same whatever area is being filled. */
export declare class SquareRandom {
    private h;
    private l;
    constructor(seed: number, x: number, z: number);
    /** 0 up to 1. */
    unit(): number;
    /** -1 to 1. */
    signed(): number;
}
/** Patches for scattering: value noise in `octaves` layers, 0-1, that never repeats. */
export declare function patchNoise(x: number, z: number, octaves: number, seed: number, ownSeed: boolean): number;
export declare const NOISE_KINDS: readonly ["fbm", "ridged", "billow", "value"];
/** fbm: rolling hills. ridged: sharp crests. billow: puffy bumps. value: softer, blockier hills. */
export type NoiseKind = (typeof NOISE_KINDS)[number];
/** A seeded noise field: Perlin's improved gradient noise and value noise, summed in octaves. */
export declare class Noise {
    private readonly table;
    constructor(seed: number);
    private hash;
    /** Gradient noise, about -1 to 1. */
    gradient(x: number, y: number): number;
    /** Value noise, 0 to 1. */
    value(x: number, y: number): number;
    /** Fractal noise, 0 to 1: `octaves` layers, each `lacunarity` times finer and `gain` times weaker. */
    fractal(kind: NoiseKind, x: number, y: number, octaves: number, lacunarity?: number, gain?: number): number;
}
