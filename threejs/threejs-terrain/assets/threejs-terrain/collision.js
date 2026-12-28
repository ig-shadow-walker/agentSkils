
/**
 * The vertices from (`x`, `z`) on the vertex grid over `size` squares each way. Inside regions
 * a vertex is at the height the mesh draws it, or a hole (`NaN`). Outside regions it's the
 * background: flat at `ground_level`, or nothing (a hole) with `world_background = "none"`.
 */
export function sampleBlock(data, x, z, size) {
    const count = size + 1;
    const heights = new Float32Array(count * count);
    const background = data.settings.material.world_background !== "none";
    const ground = data.settings.material.ground_level;
    let holes = false;
    let inRegion = false;
    for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
            let h = data.modifiedHeight(x + c, z + r);
            if (data.controlDescaled(x + c, z + r) === undefined)
                h = background ? ground : NaN;
            else
                inRegion = true;
            if (Number.isNaN(h))
                holes = true;
            heights[r * count + c] = h;
        }
    }
    return { x, z, size, heights, holes, inRegion };
}

/** The vertex grid place of the dynamic pieces' centre: the target, rounded to the nearest multiple of `shapeSize`. */
export function snapToGrid(x, z, spacing, shapeSize) {
    return [Math.floor(x / spacing / shapeSize + 0.5) * shapeSize, Math.floor(z / spacing / shapeSize + 0.5) * shapeSize];
}

/** The first vertices of the dynamic pieces around a snapped target: the grid's cells whose centres are within `radius` of it. */
export function dynamicPieces(snapped, radius, shapeSize) {
    // The grid: radius * 2 / shape_size cells, rounded up to a multiple of 4.
    const width = (Math.floor((radius * 2) / shapeSize) + 3) & ~3;
    const half = Math.trunc(shapeSize / 2);
    const out = [];
    for (let z = 0; z < width; z++) {
        for (let x = 0; x < width; x++) {
            const fx = snapped[0] - Math.trunc(width / 2) * shapeSize + x * shapeSize;
            const fz = snapped[1] - Math.trunc(width / 2) * shapeSize + z * shapeSize;
            const dx = fx + half - snapped[0];
            const dz = fz + half - snapped[1];
            if (dx * dx + dz * dz <= radius * radius)
                out.push([fx, fz]);
        }
    }
    return out;
}

// What a piece was built from, as a number: its heights and holes.
function fingerprint(block) {
    const bits = new Uint32Array(block.heights.buffer, block.heights.byteOffset, block.heights.length);
    let h = 0x811c9dc5 ^ block.size;
    for (let i = 0; i < bits.length; i++)
        h = Math.imul(h ^ bits[i], 0x01000193);
    return h >>> 0;
}

/** A piece as triangles around its centre, holes left out: for a triangle-mesh collider. */
export function pieceTriangles(piece) {
    const { count, spacing, heights, holes } = piece;
    const half = piece.width / 2;
    const vertices = new Float32Array(count * count * 3);
    for (let r = 0, i = 0; r < count; r++) {
        for (let c = 0; c < count; c++, i++) {
            vertices[i * 3] = c * spacing - half;
            vertices[i * 3 + 1] = heights[i];
            vertices[i * 3 + 2] = r * spacing - half;
        }
    }
    const indices = [];
    const solid = (...corners) => holes.length === 0 || corners.every((i) => !holes[i]);
    for (let r = 0; r < count - 1; r++) {
        for (let c = 0; c < count - 1; c++) {
            const a = r * count + c;
            const b = a + 1;
            const d = a + count;
            const e = d + 1;
            if (solid(a, d, e))
                indices.push(a, d, e);
            if (solid(a, e, b))
                indices.push(a, e, b);
        }
    }
    return { vertices, indices: new Uint32Array(indices) };
}

/** Keeps a physics library's ground in step with the terrain. `terrain.collide(handler)` makes one. */
export class TerrainCollision {
    data;
    handler;
    pieces = new Map();
    lastSnapped = null;
    made = false;

    constructor(data, handler) {
        this.data = data;
        this.handler = handler;
    }

    /** The pieces there are now. */
    list() {
        return Array.from(this.pieces.values(), (p) => p.piece);
    }

    drop(key) {
        const old = this.pieces.get(key);
        if (!old)
            return;
        this.pieces.delete(key);
        this.handler.remove(old.handle, old.piece);
    }

    /**
     * Makes the pieces the settings ask for now. `target`: where "dynamic" pieces gather, in the terrain's
     * own space. `rebuild`: the data changed, so every piece is looked at again (one whose vertices came
     * out the same is left alone).
     */
    update(target, rebuild = false) {
        const data = this.data;
        const settings = data.settings.collision;
        if (settings.mode === "off")
            return this.clear();
        if (!this.made)
            rebuild = true;
        this.made = true;
        const spacing = data.vertexSpacing;
        const regionSize = data.regionSize;
        let wanted;
        if (settings.mode === "full") {
            if (!rebuild)
                return;
            wanted = data.regions.map((region) => [region.x * regionSize, region.z * regionSize, regionSize]);
        }
        else {
            const snapped = snapToGrid(target.x, target.z, spacing, settings.shape_size);
            const key = `${snapped[0]},${snapped[1]}`;
            if (!rebuild && this.lastSnapped === key)
                return;
            this.lastSnapped = key;
            wanted = dynamicPieces(snapped, settings.radius, settings.shape_size).map(([x, z]) => [x, z, settings.shape_size]);
        }
        const keep = new Set(wanted.map(([x, z]) => `${x},${z}`));
        // New ground first, then the old goes: nothing standing on it is ever without.
        for (const [x, z, size] of wanted) {
            const key = `${x},${z}`;
            const old = this.pieces.get(key);
            if (!rebuild && old)
                continue;
            const block = sampleBlock(data, x, z, size);
            const count = size + 1;
            // A hole has no height: it takes the piece's lowest, which keeps the height range tight.
            let lowest = Infinity;
            for (const h of block.heights)
                if (h < lowest)
                    lowest = h;
            if (!block.inRegion || lowest === Infinity) {
                this.drop(key);
                continue;
            }
            const print = fingerprint(block);
            if (old && old.fingerprint === print)
                continue;
            const holes = new Uint8Array(block.holes ? count * count : 0);
            if (block.holes) {
                block.heights.forEach((h, i) => {
                    if (!Number.isNaN(h))
                        return;
                    holes[i] = 1;
                    block.heights[i] = lowest;
                });
            }
            const piece = {
                key,
                center: [(x + size / 2) * spacing, 0, (z + size / 2) * spacing],
                count,
                spacing,
                width: size * spacing,
                heights: block.heights,
                holes,
                friction: settings.friction,
                restitution: settings.restitution,
                memberOf: settings.member_of,
                collidesWith: settings.collides_with,
            };
            const handle = this.handler.add(piece);
            this.drop(key);
            this.pieces.set(key, { piece, handle, fingerprint: print });
        }
        for (const key of Array.from(this.pieces.keys()))
            if (!keep.has(key))
                this.drop(key);
    }

    /** Takes every piece away. */
    clear() {
        for (const key of Array.from(this.pieces.keys()))
            this.drop(key);
        this.made = false;
        this.lastSnapped = null;
    }
}
