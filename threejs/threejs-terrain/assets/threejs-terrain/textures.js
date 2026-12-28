// The terrain's GPU textures.
//
// - The maps as array textures, one layer per region (in region id order):
//   heights (32-bit float, read texel by texel), control and colour.
// - The ground textures as two arrays indexed by texture id (albedo + height, normal +
//   roughness), from terrain.toml's `[[textures]]` PNGs, or, when it lists none, a
//   procedural set: rock (0), grass (1), dirt (2) and snow (3).
// - The macro variation noise.
//
// The control map: its pixels are 32-bit unsigned integers, but the WebGL2 fallback reads
// integer textures unreliably (and three.js's WebGL path handles them poorly). So each pixel's
// four bytes are stored as an RGBA8 texel, little-endian (R holds bits 1-8, A bits 25-32),
// read without filtering. The shader turns the texel back into the same 32-bit integer
// (`round(texel * 255)` per byte is exact) and decodes Terrain3D's bit fields from it, on
// WebGPU and WebGL2 alike.

import * as THREE from "three/webgpu";
import { COLOR_DEFAULT, REGION_MAP_SIZE } from "./data.js";
import { decodePng } from "./png.js";

/** Edge length of the procedural textures. */
export const PROCEDURAL_SIZE = 512;
/** A missing albedo file: white, height 0.5. */
const ALBEDO_MISSING = [255, 255, 255, 128];
/** A missing normal file: flat, roughness 1. */
const NORMAL_MISSING = [128, 128, 255, 255];

function arrayTexture(data, size, layers, srgb, filtering, repeat) {
    const texture = new THREE.DataArrayTexture(data, size, size, layers);
    texture.format = THREE.RGBAFormat;
    texture.type = THREE.UnsignedByteType;
    texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    const linear = filtering === "linear" || filtering === "linear_anisotropic";
    texture.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
    texture.minFilter = linear ? THREE.LinearMipmapLinearFilter : THREE.NearestMipmapLinearFilter;
    texture.wrapS = texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = true;
    // Anisotropy only with every filter linear (as wgpu allows it).
    texture.anisotropy = filtering === "linear_anisotropic" ? 16 : 1;
    texture.needsUpdate = true;
    return texture;
}

/** The map arrays for a terrain's regions: heights, control (RGBA8, see above) and colour. */
export function mapTextures(data) {
    const size = data.regionSize;
    const n = size * size;
    const layers = Math.max(data.regions.length, 1);
    const heights = new Float32Array(n * layers);
    const controls = new Uint8Array(n * 4 * layers);
    const colors = new Uint8Array(n * 4 * layers);
    data.regions.forEach((region, layer) => {
        heights.set(region.height, layer * n);
        colors.set(region.color, layer * n * 4);
        const base = layer * n * 4;
        for (let i = 0; i < n; i++) {
            const c = region.control[i];
            controls[base + i * 4] = c & 0xff;
            controls[base + i * 4 + 1] = (c >>> 8) & 0xff;
            controls[base + i * 4 + 2] = (c >>> 16) & 0xff;
            controls[base + i * 4 + 3] = (c >>> 24) & 0xff;
        }
    });
    if (data.regions.length === 0)
        for (let i = 0; i < n; i++)
            colors.set(COLOR_DEFAULT, i * 4);

    const height = new THREE.DataArrayTexture(heights, size, size, layers);
    height.format = THREE.RedFormat;
    height.type = THREE.FloatType;
    height.magFilter = height.minFilter = THREE.NearestFilter;
    height.generateMipmaps = false;
    height.needsUpdate = true;

    const control = new THREE.DataArrayTexture(controls, size, size, layers);
    control.format = THREE.RGBAFormat;
    control.type = THREE.UnsignedByteType;
    control.colorSpace = THREE.NoColorSpace;
    control.magFilter = control.minFilter = THREE.NearestFilter;
    control.generateMipmaps = false;
    control.needsUpdate = true;

    const color = arrayTexture(colors, size, layers, true, "linear", false);
    color.anisotropy = 1;

    // The region map: region id + 1 (0: none) for each of the 32×32 locations, as floats.
    const ids = new Float32Array(REGION_MAP_SIZE * REGION_MAP_SIZE);
    ids.set(data.regionMap);
    const regions = new THREE.DataTexture(ids, REGION_MAP_SIZE, REGION_MAP_SIZE, THREE.RedFormat, THREE.FloatType);
    regions.magFilter = regions.minFilter = THREE.NearestFilter;
    regions.generateMipmaps = false;
    regions.needsUpdate = true;
    return { height, control, color, regions };
}

/** The ground texture arrays from `[[textures]]` (paths relative to the site's root). */
export async function textureArraysFromFiles(settings, fetchBytes) {
    const filtering = settings.material.texture_filtering;
    const build = async (pick, missing) => {
        const decoded = await Promise.all(settings.textures.map(async (t) => {
            const path = t[pick];
            if (!path)
                return null;
            const image = await decodePng(await fetchBytes(path)).catch((e) => {
                throw new Error(`[[textures]] ${path}: ${e.message}`);
            });
            return { path, image };
        }));
        let size = 0;
        for (const d of decoded) {
            if (!d)
                continue;
            const { width: w, height: h } = d.image;
            if (w !== h || (w & (w - 1)) !== 0)
                throw new Error(`[[textures]] ${d.path}: ${pick} textures are square with a power of two side; this is ${w}×${h}`);
            if (size === 0)
                size = w;
            else if (size !== w)
                throw new Error(`[[textures]] ${d.path}: every ${pick} texture must be the same size (${size}×${size}); this is ${w}×${h}`);
        }
        size ||= 4;
        const layers = Math.max(decoded.length, 1);
        const data = new Uint8Array(size * size * 4 * layers);
        decoded.forEach((d, layer) => {
            if (d)
                data.set(d.image.data, layer * size * size * 4);
            else
                for (let i = 0; i < size * size; i++)
                    data.set(missing, (layer * size * size + i) * 4);
        });
        return arrayTexture(data, size, layers, pick === "albedo", filtering, true);
    };
    const [albedo, normal] = await Promise.all([build("albedo", ALBEDO_MISSING), build("normal", NORMAL_MISSING)]);
    return { albedo, normal };
}

// ---- Procedural textures ----

function hash(x, y, seed) {
    let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(seed, 0xcb1ab31f);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
    return (h & 0x00ffffff) / 16777215;
}

/** Value noise that repeats every `period` cells, so the textures tile. */
function valueNoise(x, y, period, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const w = (i) => ((i % period) + period) % period;
    const a = hash(w(xi), w(yi), seed);
    const b = hash(w(xi + 1), w(yi), seed);
    const c = hash(w(xi), w(yi + 1), seed);
    const d = hash(w(xi + 1), w(yi + 1), seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Tiling fractal noise over the unit square, 0-1. */
function fbm(u, v, freq, octaves, seed) {
    let sum = 0, amp = 0.5, norm = 0, f = freq;
    for (let o = 0; o < octaves; o++) {
        sum += amp * valueNoise(u * f, v * f, f, seed + o * 101);
        norm += amp;
        amp *= 0.5;
        f *= 2;
    }
    return sum / norm;
}

/** One procedural texture set, written into the albedo and normal arrays' layer. */
function proceduralLayer(look, n, albedo, normal, offset) {
    const height = new Float32Array(n * n);
    const tint = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
            const u = x / n, v = y / n;
            let h = fbm(u, v, look.freq, 6, look.seed);
            if (look.seed === 1) {
                // Rock: ridges and strata.
                const r = 1 - Math.abs(fbm(u, v, look.freq * 2, 4, 77) * 2 - 1);
                h = h * 0.6 + r * r * 0.4;
            }
            height[y * n + x] = h;
            tint[y * n + x] = fbm(u, v, Math.max(Math.floor(look.freq / 2), 1), 3, look.seed + 9);
        }
    }
    const at = (x, y) => height[(((y % n) + n) % n) * n + (((x % n) + n) % n)];
    const byte = (v) => Math.min(Math.max(Math.round(v * 255), 0), 255);
    let o = offset;
    for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
            const h = at(x, y);
            const t = tint[y * n + x];
            const shade = Math.min(Math.max(0.55 + 0.9 * h, 0), 1.4) * (0.85 + 0.3 * t);
            for (let c = 0; c < 3; c++) {
                const col = look.dark[c] + (look.light[c] - look.dark[c]) * t;
                albedo[o + c] = byte(Math.min(Math.max(col * shade, 0), 1) ** (1 / 2.2));
            }
            albedo[o + 3] = byte(Math.min(Math.max(h, 0), 1));
            // OpenGL normal (+Y up the image), AO baked into its length as Terrain3D's packer does.
            const dx = ((at(x + 1, y) - at(x - 1, y)) * look.bump * n) / 64;
            const dy = ((at(x, y + 1) - at(x, y - 1)) * look.bump * n) / 64;
            const len = Math.sqrt(dx * dx + dy * dy + 1);
            const ao = Math.min(Math.max(0.35 + 0.9 * h, 0), 1);
            const k = Math.sqrt(ao) * 0.5 + 0.5;
            const nrm = [-dx / len, dy / len, 1 / len];
            for (let c = 0; c < 3; c++)
                normal[o + c] = byte(nrm[c] * k * 0.5 + 0.5);
            normal[o + 3] = Math.floor(Math.min(Math.max(look.roughness + (t - 0.5) * 0.1, 0), 1) * 255);
            o += 4;
        }
    }
}

let procedural = null;

/**
 * The procedural ground: rock (0), grass (1), dirt (2), snow (3). Made once (about half a
 * second) and shared by every terrain without `[[textures]]`.
 */
export function proceduralTextures(filtering) {
    if (procedural)
        return procedural;
    const looks = [
        { dark: [0.22, 0.21, 0.2], light: [0.42, 0.39, 0.35], roughness: 0.85, bump: 2.5, freq: 4, seed: 1 },
        { dark: [0.08, 0.17, 0.04], light: [0.24, 0.33, 0.1], roughness: 0.92, bump: 1.2, freq: 32, seed: 2 },
        { dark: [0.2, 0.14, 0.09], light: [0.36, 0.27, 0.18], roughness: 0.95, bump: 1.5, freq: 16, seed: 3 },
        { dark: [0.78, 0.8, 0.84], light: [0.93, 0.94, 0.96], roughness: 0.6, bump: 0.6, freq: 8, seed: 4 },
    ];
    const n = PROCEDURAL_SIZE;
    const albedo = new Uint8Array(n * n * 4 * looks.length);
    const normal = new Uint8Array(n * n * 4 * looks.length);
    looks.forEach((look, i) => proceduralLayer(look, n, albedo, normal, i * n * n * 4));
    procedural = { albedo: arrayTexture(albedo, n, looks.length, true, filtering, true), normal: arrayTexture(normal, n, looks.length, false, filtering, true) };
    return procedural;
}

let noise = null;

/** The macro variation noise: tiling greyscale fbm. */
export function noiseTexture() {
    if (noise)
        return noise;
    const size = 256;
    const px = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const v = Math.floor(fbm(x / size, y / size, 4, 5, 31) * 255);
            px.set([v, v, v, 255], (y * size + x) * 4);
        }
    }
    noise = new THREE.DataTexture(px, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    noise.magFilter = THREE.LinearFilter;
    noise.minFilter = THREE.LinearMipmapLinearFilter;
    noise.generateMipmaps = true;
    noise.needsUpdate = true;
    return noise;
}
