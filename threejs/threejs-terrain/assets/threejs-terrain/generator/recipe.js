// What recipe.toml says: land as layers applied in order, then texturing rules, then scatter rules. Every
// key, its type and its default is here; the skill's references/recipe.md explains them.

import { parseToml } from "../toml.js";
import { NOISE_KINDS } from "./random.js";

const fail = (message) => {
    throw new Error(message);
};
const isNumber = (v) => typeof v === "number" && Number.isFinite(v);
const isPair = (v) => Array.isArray(v) && v.length === 2 && v.every(isNumber);

// Readers for one key each: a default, or undefined where leaving it out means something.
const num = (fallback) => (v, name) => v === undefined ? fallback : isNumber(v) ? v : fail(`${name} is a number`);
const maybe = (v, name) => (v === undefined || isNumber(v) ? v : fail(`${name} is a number`));
const whole = (v, name) => (v === undefined || (isNumber(v) && Number.isInteger(v) && v >= 0) ? v : fail(`${name} is a whole number, 0 or more`));
const seed = (v, name) => (v === undefined ? 0 : Number.isSafeInteger(v) && v >= 0 ? v : fail(`${name} is a whole number, 0 or more`));
const id = (v, name) => (v === undefined || (isNumber(v) && Number.isInteger(v) && v >= 0 && v <= 31) ? v : fail(`${name} is a texture's id, 0 to 31`));
const flag = (fallback) => (v, name) => v === undefined ? fallback : typeof v === "boolean" ? v : fail(`${name} is true or false`);
const pick = (choices, fallback) => (v, name) => v === undefined ? fallback : choices.includes(v) ? v : fail(`${name} is ${choices.join(", ")}`);
const need = (v, name) => (isNumber(v) ? v : fail(v === undefined ? `${name} is missing` : `${name} is a number`));
const pair = (fallback) => (v, name) => v === undefined ? fallback : isPair(v) ? v : fail(`${name} is two numbers`);
const maybePair = (v, name) => (v === undefined || isPair(v) ? v : fail(`${name} is two numbers`));
const place = (v, name) => (isPair(v) ? v : fail(v === undefined ? `${name} is missing: [x, z] in metres` : `${name} is [x, z] in metres`));
const line = (v, name) => (Array.isArray(v) && v.length >= 2 && v.every(isPair) ? v : fail(`${name} is a list of at least two [x, z] points`));
const ids = (v, name) => (v === undefined ? [] : Array.isArray(v) && v.every(isNumber) ? v : fail(`${name} is a list of texture ids`));

function read(table, where, spec) {
    if (table === undefined || typeof table !== "object" || Array.isArray(table))
        return fail(`${where} is a table`);
    for (const key of Object.keys(table))
        if (!(key in spec))
            fail(`${where}: unknown key \`${key}\`; its keys are ${Object.keys(spec).join(", ")}`);
    return Object.fromEntries(Object.entries(spec).map(([key, reader]) => [key, reader(table[key], `${where}: ${key}`)]));
}

const nested = (spec) => (v, name) => v === undefined ? undefined : read(v, name, spec);

const LAYERS = {
    noise: {
        kind: pick(NOISE_KINDS, "fbm"),
        scale: num(200),
        height: num(40),
        low: num(0),
        octaves: num(5),
        lacunarity: num(2),
        gain: num(0.5),
        seed,
        offset: pair([0, 0]),
        warp: num(0),
        power: num(1),
        blend: pick(["add", "subtract", "max", "min", "multiply", "replace"], "add"),
    },
    island: { radius: maybe, falloff: maybe, floor: num(-10), center: maybePair, coast_noise: num(0.25), seed },
    plateau: { height: need, strength: num(1), smoothness: num(3), at: maybePair, radius: num(50), falloff: num(20) },
    terraces: { step: num(8), sharpness: num(0.7), range: maybePair },
    flatten: { at: place, radius: num(50), falloff: num(20), height: maybe, texture: id },
    mountain: { at: place, radius: num(100), height: num(80), sharpness: num(1), roughness: num(0.4), seed },
    crater: { at: place, radius: num(30), depth: num(10), rim: maybe, rim_width: maybe },
    path: { points: line, width: num(6), falloff: num(5), depth: num(0.2), smooth: num(40), curve: flag(true), texture: id },
    river: { points: line, width: num(10), depth: num(3), banks: num(8), smooth: num(60), curve: flag(true), texture: id, bank_texture: id },
    erosion: { kind: pick(["hydraulic", "thermal"], "hydraulic"), amount: whole, strength: num(0.5), talus: num(35), radius: num(3), seed },
    hole: { at: place, radius: num(3) },
};

const TEXTURE = {
    texture: id,
    auto: flag(false),
    height: maybePair,
    slope: maybePair,
    noise: nested({ scale: num(40), threshold: num(0.5), softness: num(0.1), seed }),
    at: maybePair,
    radius: maybe,
    softness: num(4),
    strength: num(1),
    uv_angle: maybe,
    uv_scale: maybe,
};

const SCATTER = {
    mesh: ((v, name) => (typeof v === "string" || isNumber(v) ? v : fail(`${name} is a [[meshes]] name or id in terrain.toml`))),
    seed,
    density: maybe,
    at: maybePair,
    radius: num(50),
    height_range: maybePair,
    slope_range: pair([0, 90]),
    noise: nested({ scale: num(32), threshold: num(0.5), softness: num(0.1), octaves: num(3), seed, invert: flag(false) }),
    textures: ids,
    spacing: num(0),
    scale: pair([1, 1]),
    fixed_rotation: num(0),
    rotation: num(360),
    fixed_tilt: num(0),
    tilt: num(0),
    align_to_normal: flag(false),
    height_offset: num(0),
    random_height: num(0),
    color: ((v, name) => (v === undefined ? [255, 255, 255, 255] : Array.isArray(v) && v.length === 4 && v.every(isNumber) ? v : fail(`${name} is four numbers, 0 to 255`))),
    random_darken: num(0),
    random_hue: num(0),
};

/** Reads recipe.toml's text, saying what's wrong when it isn't right. */
export function parseRecipe(text) {
    const table = parseToml(text);
    const list = (key) => {
        const value = table[key];
        if (value === undefined)
            return [];
        if (!Array.isArray(value) || value.some((t) => typeof t !== "object" || Array.isArray(t)))
            return fail(`[[${key}]] is a list of tables`);
        return value;
    };
    const pass = () => undefined;
    const top = read(table, "recipe", {
        seed,
        size: ((v, name) => (v === undefined ? undefined : isNumber(v) && v > 0 ? [v, v] : isPair(v) && v[0] > 0 && v[1] > 0 ? v : fail(`${name} is metres across, or [width, depth]`))),
        center: pair([0, 0]),
        base_height: num(0),
        layers: pass,
        textures: pass,
        scatter: pass,
    });
    const layers = list("layers").map((entry, i) => {
        const { type, ...rest } = entry;
        const where = `[[layers]] ${i + 1}`;
        if (typeof type !== "string" || !Object.hasOwn(LAYERS, type))
            return fail(`${where}: type is ${Object.keys(LAYERS).join(", ")}`);
        return { type, ...read(rest, `${where} (${type})`, LAYERS[type]) };
    });
    const textures = list("textures").map((entry, i) => {
        const rule = read(entry, `[[textures]] ${i + 1}`, TEXTURE);
        if (rule.texture === undefined && !rule.auto)
            fail(`[[textures]] ${i + 1}: it needs a texture (or auto = true)`);
        return rule;
    });
    const scatter = list("scatter").map((entry, i) => read(entry, `[[scatter]] ${i + 1}`, SCATTER));
    return { seed: top.seed, size: top.size, center: top.center, base_height: top.base_height, layers, textures, scatter };
}
