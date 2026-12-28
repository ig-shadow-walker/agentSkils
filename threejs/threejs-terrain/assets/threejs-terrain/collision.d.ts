import type { TerrainData } from "./data.js";
/** The terrain's vertices over a square of the vertex grid, at the heights it draws them. */
export interface Block {
    /** The first vertex's place on the vertex grid (world X and Z over the vertex spacing). */
    x: number;
    z: number;
    /** Squares along each side: there are `size + 1` vertices a side. */
    size: number;
    /** Heights row by row from -Z (`row * (size + 1) + column`); `NaN` in holes. */
    heights: Float32Array;
    /** Whether any vertex is a hole. */
    holes: boolean;
    /** Whether any vertex is in a region (else there's nothing to collide with here). */
    inRegion: boolean;
}
/**
 * The vertices from (`x`, `z`) on the vertex grid over `size` squares each way. Inside regions
 * a vertex is at the height the mesh draws it, or a hole (`NaN`). Outside regions it's the
 * background: flat at `ground_level`, or nothing (a hole) with `world_background = "none"`.
 */
export declare function sampleBlock(data: TerrainData, x: number, z: number, size: number): Block;
/** The vertex grid place of the dynamic pieces' centre: the target, rounded to the nearest multiple of `shapeSize`. */
export declare function snapToGrid(x: number, z: number, spacing: number, shapeSize: number): [number, number];
/** The first vertices of the dynamic pieces around a snapped target: the grid's cells whose centres are within `radius` of it. */
export declare function dynamicPieces(snapped: [number, number], radius: number, shapeSize: number): [number, number][];
/** One static piece of ground, ready for a physics library. */
export interface GroundPiece {
    /** `"x,z"`: its first vertex on the vertex grid. */
    key: string;
    /** The middle of the piece in the terrain's space; heights are measured from Y 0. */
    center: [number, number, number];
    /** Vertices a side. */
    count: number;
    /** Metres between vertices. */
    spacing: number;
    /** Metres a side: `(count - 1) * spacing`. */
    width: number;
    /** Heights in metres, row by row from -Z, each row from -X (`row * count + column`). A hole has the piece's lowest height. */
    heights: Float32Array;
    /** 1 for each vertex that is a hole; empty when there are none. */
    holes: Uint8Array;
    /** From terrain.toml's `[collision]`. */
    friction: number;
    restitution: number;
    memberOf: number;
    collidesWith: number;
}
/** What the game does with the pieces. `add` returns whatever `remove` needs to take the piece away. */
export interface GroundHandler<H> {
    add(piece: GroundPiece): H;
    remove(handle: H, piece: GroundPiece): void;
}
/** A piece as triangles around its centre, holes left out: for a triangle-mesh collider. */
export declare function pieceTriangles(piece: GroundPiece): {
    vertices: Float32Array;
    indices: Uint32Array;
};
/** Keeps a physics library's ground in step with the terrain. `terrain.collide(handler)` makes one. */
export declare class TerrainCollision<H = unknown> {
    readonly data: TerrainData;
    private readonly handler;
    private readonly pieces;
    private lastSnapped;
    private made;
    constructor(data: TerrainData, handler: GroundHandler<H>);
    /** The pieces there are now. */
    list(): GroundPiece[];
    private drop;
    /**
     * Makes the pieces the settings ask for now. `target`: where "dynamic" pieces gather, in the terrain's
     * own space. `rebuild`: the data changed, so every piece is looked at again (one whose vertices came
     * out the same is left alone).
     */
    update(target: {
        x: number;
        z: number;
    }, rebuild?: boolean): void;
    /** Takes every piece away. */
    clear(): void;
}
