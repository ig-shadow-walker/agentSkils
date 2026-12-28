// The control map's packed pixel: which ground textures a vertex shows and how. Terrain3D's 32-bit layout
// (MIT, Copyright © 2023-2026 Cory Petkovsek, Roope Palmroos, and Contributors), from the
// highest bits down:
//
// | bits  | what                        | range |
// |-------|-----------------------------|-------|
// | 32-28 | base texture id             | 0-31  |
// | 27-23 | overlay texture id          | 0-31  |
// | 22-15 | blend from base to overlay  | 0-255 |
// | 14-11 | UV angle, in 22.5° steps    | 0-15  |
// | 10-8  | UV scale                    | 0-7   |
// | 7-4   | reserved                    |       |
// | 3     | hole                        | 0-1   |
// | 2     | navigation                  | 0-1   |
// | 1     | autoshader                  | 0-1   |

/** What a new region's control map holds: the autoshader on, nothing else. */
export const CONTROL_DEFAULT = 1;

/** The UV scale percentages the 3 bits stand for, by their value. */
export const UV_SCALES = [0, 20, 40, 60, 80, -60, -40, -20];

export const getBase = (pixel) => (pixel >>> 27) & 0x1f;
export const getOverlay = (pixel) => (pixel >>> 22) & 0x1f;
export const getBlend = (pixel) => (pixel >>> 14) & 0xff;
export const getUvRotation = (pixel) => (pixel >>> 10) & 0xf;
export const getUvScale = (pixel) => (pixel >>> 7) & 0x7;
export const isHole = (pixel) => ((pixel >>> 2) & 1) === 1;
export const isNav = (pixel) => ((pixel >>> 1) & 1) === 1;
export const isAuto = (pixel) => (pixel & 1) === 1;

export function decodeControl(pixel) {
    return {
        base: getBase(pixel),
        overlay: getOverlay(pixel),
        blend: getBlend(pixel) / 255,
        angle: getUvRotation(pixel) * 22.5,
        scale: UV_SCALES[getUvScale(pixel)],
        hole: isHole(pixel),
        navigation: isNav(pixel),
        auto: isAuto(pixel),
    };
}

/** A pixel from its fields (the nearest step of each is kept). */
export function encodeControl(c) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const base = clamp(Math.round(c.base ?? 0), 0, 31);
    const overlay = clamp(Math.round(c.overlay ?? 0), 0, 31);
    const blend = clamp(Math.round((c.blend ?? 0) * 255), 0, 255);
    const angle = clamp(Math.round((c.angle ?? 0) / 22.5), 0, 15);
    const align = [5, 6, 7, 0, 1, 2, 3, 4];
    const scale = align[clamp(Math.round(((c.scale ?? 0) + 60) / 20), 0, 7)];
    const pixel = (base << 27) | (overlay << 22) | (blend << 14) | (angle << 10) | (scale << 7) | (c.hole ? 4 : 0) | (c.navigation ? 2 : 0) | (c.auto ? 1 : 0);
    return pixel >>> 0;
}

/** The multiplier the shader applies to UVs for a pixel's scale (0.5 at +0%). */
export function uvScaleFactor(pixel) {
    return 0.9 - (((getUvScale(pixel) + 3) % 8) + 1) * 0.1;
}
