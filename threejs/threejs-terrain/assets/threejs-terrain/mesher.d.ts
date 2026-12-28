import * as THREE from "three/webgpu";
export type MeshType = "Tile" | "EdgeA" | "EdgeB" | "FillA" | "FillB" | "StandardTrimA" | "StandardTrimB" | "StandardTile" | "StandardEdgeA" | "StandardEdgeB";
export declare const MESH_TYPES: MeshType[];
/** Quads across (x) and along (z). */
export declare function meshTypeSize(type: MeshType, m: number): [number, number];
/** LOD0's meshes split every quad the same way; the others alternate to line up with the morph. */
export declare const isStandard: (type: MeshType) => boolean;
/**
 * A flat grid of quads from (0, 0) along +X and +Z, one unit apart, facing up (counter-clockwise
 * seen from above, three.js's front face). The shader works out heights and normals.
 */
export declare function gridGeometry(w: number, h: number, standard: boolean): THREE.BufferGeometry;
/** One mesh instance of the clipmap. */
export interface Piece {
    lod: number;
    /** 0 tiles, 1 edges A, 2 edges B, 3 fills A (trims A on LOD0), 4 fills B (trims B on LOD0). */
    slot: number;
    instance: number;
}
export declare function pieceMeshType(piece: Piece): MeshType;
/** Every instance of a clipmap with `lods` levels. */
export declare function pieces(lods: number): Piece[];
type V2 = [number, number];
/** Where every instance's mesh goes for a clipmap size. Meshes grow along +X+Z from their origin. */
export declare class Offsets {
    private readonly tileLod0;
    private readonly trimA;
    private readonly trimB;
    private readonly tile;
    private readonly fillA;
    private readonly fillB;
    private readonly offsetA;
    private readonly edge;
    constructor(meshSize: number);
    /** An instance's local origin, given where this LOD sits in the next (0-2 per axis). */
    origin(piece: Piece, testX: number, testZ: number): V2;
}
/** Where one LOD goes for a target: its snapped centre, scale, and which side its edges are on. */
export interface LodPlacement {
    x: number;
    z: number;
    scale: number;
    testX: number;
    testZ: number;
}
/** Each LOD's placement for a target position (Terrain3D's `snap()`). */
export declare function snap(targetX: number, targetZ: number, lods: number, spacing: number): LodPlacement[];
/** A piece's world placement: its origin (y 0) and its scale on X and Z. */
export declare function place(offsets: Offsets, piece: Piece, lod: LodPlacement): {
    x: number;
    z: number;
    scale: number;
};
/** Whether the target has moved far enough to snap again (a whole vertex step on either axis). */
export declare function shouldSnap(last: V2 | null, targetX: number, targetZ: number, spacing: number): boolean;
export {};
