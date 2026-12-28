/** What a new region's control map holds: the autoshader on, nothing else. */
export declare const CONTROL_DEFAULT = 1;
/** The UV scale percentages the 3 bits stand for, by their value. */
export declare const UV_SCALES: number[];
export declare const getBase: (pixel: number) => number;
export declare const getOverlay: (pixel: number) => number;
export declare const getBlend: (pixel: number) => number;
export declare const getUvRotation: (pixel: number) => number;
export declare const getUvScale: (pixel: number) => number;
export declare const isHole: (pixel: number) => boolean;
export declare const isNav: (pixel: number) => boolean;
export declare const isAuto: (pixel: number) => boolean;
/** A control pixel's fields. */
export interface Control {
    base: number;
    overlay: number;
    /** 0 all base texture, 1 all overlay. */
    blend: number;
    /** Degrees, 22.5° steps. */
    angle: number;
    /** A percentage change: 0, 20, 40, 60, 80, -60, -40 or -20. */
    scale: number;
    hole: boolean;
    navigation: boolean;
    auto: boolean;
}
export declare function decodeControl(pixel: number): Control;
/** A pixel from its fields (the nearest step of each is kept). */
export declare function encodeControl(c: Partial<Control>): number;
/** The multiplier the shader applies to UVs for a pixel's scale (0.5 at +0%). */
export declare function uvScaleFactor(pixel: number): number;
