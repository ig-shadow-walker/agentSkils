export interface PngImage {
    width: number;
    height: number;
    /** RGBA, 8 bits a channel, rows from the top. */
    data: Uint8Array;
    /** Whether the file has alpha (an alpha channel or a transparent colour). */
    hasAlpha: boolean;
    /** With `grey`: the first channel at 16 bits, for heightmaps. */
    grey?: Uint16Array;
}
/** Decodes a PNG file's bytes to RGBA8. */
export declare function decodePng(bytes: Uint8Array, options?: {
    grey?: boolean;
}): Promise<PngImage>;
