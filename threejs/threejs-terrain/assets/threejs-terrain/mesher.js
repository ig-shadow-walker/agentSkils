// The terrain's geometry clipmap. Flat grid meshes made once, in rings of detail around the camera, moved to
// follow it in steps that keep every vertex on the map's pixel grid. The vertex shader lifts
// them to the heightmap and morphs each ring's outer vertices onto the next ring's coarser
// grid, so rings meet without cracks.
//
// Ported from Terrain3D (MIT, Copyright © 2023-2026 Cory Petkovsek, Roope Palmroos, and
// Contributors): `terrain_3d_mesher.cpp` (after Mike J. Savage's geometry clipmaps).
//
// Each LOD is twice as coarse as the last. LOD0 is a 4×4 grid of `size` tiles with a 2-vertex
// trim around it; each further LOD is a ring of 12 tiles with fills in its gaps. Every LOD has
// two edge strips on each axis that bridge to the next, placed by where this LOD sits inside
// the next one's snapped grid.

import * as THREE from "three/webgpu";

export const MESH_TYPES = ["Tile", "EdgeA", "EdgeB", "FillA", "FillB", "StandardTrimA", "StandardTrimB", "StandardTile", "StandardEdgeA", "StandardEdgeB"];

/** Quads across (x) and along (z). */
export function meshTypeSize(type, m) {
    switch (type) {
        case "Tile":
        case "StandardTile":
            return [m, m];
        case "EdgeA":
        case "StandardEdgeA":
            return [2, m * 4 + 8];
        case "EdgeB":
        case "StandardEdgeB":
            return [m * 4 + 4, 2];
        case "FillA":
            return [4, m];
        case "FillB":
            return [m, 4];
        case "StandardTrimA":
            return [2, m * 4 + 2];
        case "StandardTrimB":
            return [m * 4 + 2, 2];
    }
}

/** LOD0's meshes split every quad the same way; the others alternate to line up with the morph. */
export const isStandard = (type) => type.startsWith("Standard");

/**
 * A flat grid of quads from (0, 0) along +X and +Z, one unit apart, facing up (counter-clockwise
 * seen from above, three.js's front face). The shader works out heights and normals.
 */
export function gridGeometry(w, h, standard) {
    const positions = new Float32Array((w + 1) * (h + 1) * 3);
    let p = 0;
    for (let y = 0; y <= h; y++) {
        for (let x = 0; x <= w; x++) {
            positions[p++] = x;
            positions[p++] = 0;
            positions[p++] = y;
        }
    }
    const indices = new Uint32Array(w * h * 6);
    let i = 0;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const bl = y * (w + 1) + x;
            const br = bl + 1;
            const tl = (y + 1) * (w + 1) + x;
            const tr = tl + 1;
            if ((x + y) % 2 === 0 || standard)
                indices.set([bl, tl, tr, bl, tr, br], i);
            else
                indices.set([bl, tl, br, tl, tr, br], i);
            i += 6;
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    // Normals up: three's lighting nodes ask for one; the shader replaces it.
    const normals = new Float32Array(positions.length);
    for (let n = 1; n < normals.length; n += 3)
        normals[n] = 1;
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    return geometry;
}

export function pieceMeshType(piece) {
    const lod0 = piece.lod === 0;
    switch (piece.slot) {
        case 0:
            return lod0 ? "StandardTile" : "Tile";
        case 1:
            return lod0 ? "StandardEdgeA" : "EdgeA";
        case 2:
            return lod0 ? "StandardEdgeB" : "EdgeB";
        case 3:
            return lod0 ? "StandardTrimA" : "FillA";
        default:
            return lod0 ? "StandardTrimB" : "FillB";
    }
}

/** Every instance of a clipmap with `lods` levels. */
export function pieces(lods) {
    const out = [];
    for (let lod = 0; lod < lods; lod++) {
        const tiles = lod === 0 ? 16 : 12;
        for (const [slot, count] of [[0, tiles], [1, 2], [2, 2], [3, 2], [4, 2]]) {
            for (let instance = 0; instance < count; instance++)
                out.push({ lod, slot, instance });
        }
    }
    return out;
}

/** Where every instance's mesh goes for a clipmap size. Meshes grow along +X+Z from their origin. */
export class Offsets {
    tileLod0;
    trimA;
    trimB;
    tile;
    fillA;
    fillB;
    offsetA;
    edge;

    constructor(meshSize) {
        const m = meshSize;
        const a = m * 2 + 2, b = m * 2 + 4, c = m * 2 + 6;
        // LOD0: a full 4x4 grid of tiles, the outer 12 then the inner 4.
        this.tileLod0 = [
            [0, m], [m, m], [m, 0], [m, -m], [m, -m * 2], [0, -m * 2], [-m, -m * 2], [-m * 2, -m * 2],
            [-m * 2, -m], [-m * 2, 0], [-m * 2, m], [-m, m], [0, 0], [-m, 0], [0, -m], [-m, -m],
        ];
        // LOD0: a fixed 2 unit wide ring around the tiles.
        this.trimA = [[m * 2, -m * 2], [-m * 2 - 2, -m * 2 - 2]];
        this.trimB = [[-m * 2, -m * 2 - 2], [-m * 2 - 2, m * 2]];
        // LOD1+: a 4x4 ring of tiles with a 2 unit gap on each axis for the fills.
        this.tile = [
            [2, m + 2], [m + 2, m + 2], [m + 2, -2], [m + 2, -m - 2], [m + 2, -m * 2 - 2], [-2, -m * 2 - 2],
            [-m - 2, -m * 2 - 2], [-m * 2 - 2, -m * 2 - 2], [-m * 2 - 2, -m + 2], [-m * 2 - 2, 2], [-m * 2 - 2, m + 2], [-m + 2, m + 2],
        ];
        this.fillA = [[m - 2, -m * 2 - 2], [-m - 2, m + 2]];
        this.fillB = [[m + 2, m - 2], [-m * 2 - 2, -m - 2]];
        // Edge pairs sit both before, straddling, or both after, by where this LOD is in the next.
        this.offsetA = a;
        this.edge = [[a, a, -b], [b, -b, -c]];
    }

    /** An instance's local origin, given where this LOD sits in the next (0-2 per axis). */
    origin(piece, testX, testZ) {
        const i = piece.instance;
        switch (piece.slot) {
            case 0:
                return piece.lod === 0 ? this.tileLod0[i] : this.tile[i];
            case 1:
                return [this.edge[i][testX], -(this.offsetA + testZ * 2)];
            case 2:
                return [-this.offsetA, this.edge[i][testZ]];
            case 3:
                return piece.lod === 0 ? this.trimA[i] : this.fillA[i];
            default:
                return piece.lod === 0 ? this.trimB[i] : this.fillB[i];
        }
    }
}

/** Each LOD's placement for a target position (Terrain3D's `snap()`). */
export function snap(targetX, targetZ, lods, spacing) {
    const sx = Math.floor(targetX / spacing) * spacing;
    const sz = Math.floor(targetZ / spacing) * spacing;
    const out = [];
    for (let lod = 0; lod < lods; lod++) {
        const step = 2 ** (lod + 1) * spacing;
        const x = roundHalfAway(sx / step) * step;
        const z = roundHalfAway(sz / step) * step;
        const next = 2 ** (lod + 2) * spacing;
        const nx = roundHalfAway(sx / next) * next;
        const nz = roundHalfAway(sz / next) * next;
        const test = (p, n) => Math.min(Math.max(roundHalfAway((p - n) / step) + 1, 0), 2);
        out.push({ x, z, scale: 2 ** lod * spacing, testX: test(x, nx), testZ: test(z, nz) });
    }
    return out;
}

// Rounds halves away from zero (Math.round takes them up).
function roundHalfAway(v) {
    return Math.sign(v) * Math.round(Math.abs(v));
}

/** A piece's world placement: its origin (y 0) and its scale on X and Z. */
export function place(offsets, piece, lod) {
    const [ox, oz] = offsets.origin(piece, lod.testX, lod.testZ);
    return { x: ox * lod.scale + lod.x, z: oz * lod.scale + lod.z, scale: lod.scale };
}

/** Whether the target has moved far enough to snap again (a whole vertex step on either axis). */
export function shouldSnap(last, targetX, targetZ, spacing) {
    return last === null || Math.max(Math.abs(last[0] - targetX), Math.abs(last[1] - targetZ)) >= spacing;
}
