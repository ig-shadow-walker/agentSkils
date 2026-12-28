// Random numbers and noise from a seed: plain arithmetic, so the same seed gives the same land on every
// computer. 64-bit integers are kept as two 32-bit halves (JavaScript's BigInt is far slower).

// The high and low halves of the last result.
let H = 0;
let L = 0;

function multiply(ah, al, bh, bl) {
    const a0 = al & 0xffff;
    const a1 = al >>> 16;
    const b0 = bl & 0xffff;
    const b1 = bl >>> 16;
    const p00 = a0 * b0;
    const p01 = a0 * b1;
    const p10 = a1 * b0;
    const middle = (p00 >>> 16) + (p01 & 0xffff) + (p10 & 0xffff);
    H = (a1 * b1 + (p01 >>> 16) + (p10 >>> 16) + (middle >>> 16) + Math.imul(ah, bl) + Math.imul(al, bh)) >>> 0;
    L = ((middle << 16) | (p00 & 0xffff)) >>> 0;
}

// SplitMix64's mixing of a 64-bit number, into H and L.
function mix(h, l) {
    multiply((h ^ (h >>> 30)) >>> 0, (l ^ ((l >>> 30) | (h << 2))) >>> 0, 0xbf58476d, 0x1ce4e5b9);
    h = H;
    l = L;
    multiply((h ^ (h >>> 27)) >>> 0, (l ^ ((l >>> 27) | (h << 5))) >>> 0, 0x94d049bb, 0x133111eb);
    h = H;
    l = L;
    H = (h ^ (h >>> 31)) >>> 0;
    L = (l ^ ((l >>> 31) | (h << 1))) >>> 0;
}

const high = (n) => Math.floor(n / 4294967296) >>> 0;

/** Random numbers in a row (SplitMix64). */
export class Random {
    h;
    l;

    constructor(seed) {
        this.h = (high(seed) ^ 0x2545f491) >>> 0;
        this.l = ((seed >>> 0) ^ 0x4f6cdd1d) >>> 0;
    }

    /** The next 64 bits, as their high and low halves. */
    next() {
        const low = this.l + 0x7f4a7c15;
        this.l = low >>> 0;
        this.h = (this.h + 0x9e3779b9 + (low > 0xffffffff ? 1 : 0)) >>> 0;
        mix(this.h, this.l);
        return [H, L];
    }

    /** 0 up to (not including) 1. */
    unit() {
        return (this.next()[0] >>> 8) / 16777216;
    }
}

// A 64-bit mix of a seed and a grid square, into H and L.
function square(seedHigh, seedLow, x, z) {
    multiply(x < 0 ? 0xffffffff : 0, x >>> 0, 0x9e3779b9, 0x7f4a7c15);
    const h = seedHigh ^ H;
    const l = seedLow ^ L;
    multiply(z < 0 ? 0xffffffff : 0, z >>> 0, 0xc2b2ae3d, 0x27d4eb4f);
    mix((h ^ H) >>> 0, (l ^ L) >>> 0);
}

/** The random numbers of one grid square: the same whatever area is being filled. */
export class SquareRandom {
    h;
    l;

    constructor(seed, x, z) {
        square(high(seed), seed >>> 0, x, z);
        this.h = H;
        this.l = L;
    }

    /** 0 up to 1. */
    unit() {
        const low = this.l + 0x7f4a7c15;
        this.l = low >>> 0;
        this.h = (this.h + 0x9e3779b9 + (low > 0xffffffff ? 1 : 0)) >>> 0;
        mix(this.h, this.l);
        return (H >>> 8) / 16777216;
    }

    /** -1 to 1. */
    signed() {
        return this.unit() * 2 - 1;
    }
}

/** Patches for scattering: value noise in `octaves` layers, 0-1, that never repeats. */
export function patchNoise(x, z, octaves, seed, ownSeed) {
    const seedHigh = ownSeed ? high(seed) : (high(seed) ^ 0x000005ee) >>> 0;
    const seedLow = ownSeed ? seed >>> 0 : ((seed >>> 0) ^ 0xd0fa0153) >>> 0;
    let sum = 0;
    let total = 0;
    let amplitude = 1;
    for (let octave = 0; octave < Math.min(Math.max(octaves, 1), 8); octave++) {
        const added = seedLow + octave * 0x9e3779b9;
        const sh = (seedHigh + high(added)) >>> 0;
        const sl = added >>> 0;
        const xi = Math.floor(x);
        const zi = Math.floor(z);
        const fx = x - xi;
        const fz = z - zi;
        const corner = (dx, dz) => {
            square(sh, sl, xi + dx, zi + dz);
            return (H >>> 8) / 16777216;
        };
        const u = fx * fx * (3 - 2 * fx);
        const v = fz * fz * (3 - 2 * fz);
        const a = corner(0, 0) * (1 - u) + corner(1, 0) * u;
        const b = corner(0, 1) * (1 - u) + corner(1, 1) * u;
        sum += amplitude * (a + (b - a) * v);
        total += amplitude;
        amplitude *= 0.5;
        x *= 2;
        z *= 2;
    }
    return sum / total;
}

export const NOISE_KINDS = ["fbm", "ridged", "billow", "value"];

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

function gradient(hash, dx, dy) {
    switch (hash & 7) {
        case 0:
            return dx + dy;
        case 1:
            return dy - dx;
        case 2:
            return dx - dy;
        case 3:
            return -dx - dy;
        case 4:
            return dx;
        case 5:
            return -dx;
        case 6:
            return dy;
        default:
            return -dy;
    }
}

/** A seeded noise field: Perlin's improved gradient noise and value noise, summed in octaves. */
export class Noise {
    table = new Uint8Array(512);

    constructor(seed) {
        const table = Uint8Array.from({ length: 256 }, (_, i) => i);
        const random = new Random(seed);
        for (let i = 255; i > 0; i--) {
            const [h, l] = random.next();
            const m = i + 1;
            const j = ((h % m) * (4294967296 % m) + (l % m)) % m;
            [table[i], table[j]] = [table[j], table[i]];
        }
        for (let i = 0; i < 512; i++)
            this.table[i] = table[i & 255];
    }

    hash(x, y) {
        return this.table[this.table[x & 255] + (y & 255)];
    }

    /** Gradient noise, about -1 to 1. */
    gradient(x, y) {
        const xi = Math.floor(x);
        const yi = Math.floor(y);
        const fx = x - xi;
        const fy = y - yi;
        const u = fade(fx);
        const v = fade(fy);
        const a = lerp(gradient(this.hash(xi, yi), fx, fy), gradient(this.hash(xi + 1, yi), fx - 1, fy), u);
        const b = lerp(gradient(this.hash(xi, yi + 1), fx, fy - 1), gradient(this.hash(xi + 1, yi + 1), fx - 1, fy - 1), u);
        return lerp(a, b, v) * Math.SQRT1_2;
    }

    /** Value noise, 0 to 1. */
    value(x, y) {
        const xi = Math.floor(x);
        const yi = Math.floor(y);
        const u = fade(x - xi);
        const v = fade(y - yi);
        return lerp(lerp(this.hash(xi, yi), this.hash(xi + 1, yi), u), lerp(this.hash(xi, yi + 1), this.hash(xi + 1, yi + 1), u), v) / 255;
    }

    /** Fractal noise, 0 to 1: `octaves` layers, each `lacunarity` times finer and `gain` times weaker. */
    fractal(kind, x, y, octaves, lacunarity = 2, gain = 0.5) {
        let sum = 0;
        let amplitude = 1;
        let frequency = 1;
        let total = 0;
        // Ridged noise weights each octave by the one before, so crests stay sharp and valleys smooth.
        let weight = 1;
        for (let octave = 0; octave < Math.min(Math.max(octaves, 1), 16); octave++) {
            // Each octave from a shifted spot, so their lattices don't line up.
            const px = x * frequency + octave * 17.13;
            const py = y * frequency - octave * 9.71;
            let n;
            if (kind === "fbm")
                n = this.gradient(px, py) * 0.5 + 0.5;
            else if (kind === "value")
                n = this.value(px, py);
            else if (kind === "billow")
                n = Math.abs(this.gradient(px, py));
            else {
                const r = 1 - Math.abs(this.gradient(px, py));
                n = r * r * weight;
                weight = Math.min(n * 2, 1);
            }
            sum += n * amplitude;
            total += amplitude;
            amplitude *= gain;
            frequency *= lacunarity;
        }
        let v = sum / total;
        // Octaves average out towards the middle: spread them back over most of 0-1.
        if (kind === "fbm" || kind === "value")
            v = 0.5 + (v - 0.5) * 1.8;
        return Math.min(Math.max(v, 0), 1);
    }
}
