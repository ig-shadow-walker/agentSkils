// Terrain for three.js: big landscapes from heightmaps, a port of Terrain3D
// (https://github.com/TokisanGames/Terrain3D, MIT, Copyright © 2023-2026 Cory Petkovsek, Roope Palmroos,
// and Contributors; LICENSE.txt beside this file).
//
//   import { Terrain } from "./terrain/index.js";
//   const terrain = await Terrain.load("terrain/hills", { scene });
//   // each frame, before renderer.render:
//   terrain.update(camera, seconds);
//
//   terrain.height(x, z);          // the ground's height (null outside it and in holes)
//   terrain.snap(player, 0.9);     // stands an object on the ground
//
// It draws with three's WebGPURenderer (`three/webgpu`), which falls back to WebGL2 by itself where a
// browser has no WebGPU. The older WebGLRenderer can't draw it.

import * as THREE from "three/webgpu";
import { decodeControl } from "./control.js";
import { terrainFromFiles } from "./data.js";
import { terrainMaterial } from "./material.js";
import { Instancer } from "./instancer.js";
import { gridGeometry, isStandard, MESH_TYPES, meshTypeSize, Offsets, pieceMeshType, pieces, place, shouldSnap, snap } from "./mesher.js";
import { TerrainCollision } from "./collision.js";
import { parseSettings } from "./settings.js";
import { mapTextures, noiseTexture, proceduralTextures, textureArraysFromFiles } from "./textures.js";

export { TerrainData, blankRegion, dataFromHeights, decodeInstances } from "./data.js";
export { decodeControl, encodeControl } from "./control.js";
export { defaultSettings, parseSettings, locationToString, stringToLocation } from "./settings.js";
export { Instancer } from "./instancer.js";
export { TerrainCollision, pieceTriangles } from "./collision.js";

// A file's bytes, or undefined when it isn't there (some servers, Vite's among them, answer a
// missing file with the page itself).
async function fetchOptional(url) {
    const response = await fetch(url);
    if (!response.ok || (response.headers.get("content-type") ?? "").includes("text/html"))
        return undefined;
    return new Uint8Array(await response.arrayBuffer());
}

async function fetchRequired(url) {
    const bytes = await fetchOptional(url);
    if (!bytes)
        throw new Error(`terrain: couldn't load ${url}`);
    return bytes;
}

/** A terrain in the scene: its data, its clipmap meshes and its material. */
export class Terrain {
    data;
    groundTextures;
    ownsTextures;
    url;
    /** The terrain's object in the scene (`Terrain`). */
    object = new THREE.Group();
    /** The clipmap's pieces (`Clipmap`), moved to follow the target. */
    clipmap = new THREE.Group();
    /** What the detail follows (null: the camera). */
    target;
    /** The scattered meshes (`[[meshes]]` and `.instances.bin`), if the terrain has any. */
    instancer = null;
    /** The ground for a physics library, once `collide()` has been called. */
    collision = null;
    materialParts;
    textures = [];
    meshes = [];
    geometries = new Map();
    offsets;
    last = null;
    lastTarget = new THREE.Vector3();
    disposed = false;

    constructor(
    /** The regions and their maps: `terrain.data.surfaceHeight(x, z)` and the rest. */
    data, groundTextures, 
    // Whether the ground textures are this terrain's own (not the shared procedural set).
    ownsTextures, url, options) {
        this.data = data;
        this.groundTextures = groundTextures;
        this.ownsTextures = ownsTextures;
        this.url = url;
        this.target = options.target ?? null;
        this.object.name = "Terrain";
        this.clipmap.name = "Clipmap";
        this.object.add(this.clipmap);
        this.build();
        options.scene.add(this.object);
    }

    /**
     * Loads a terrain from its folder on the site (`"terrain/hills"`, holding terrain.toml; a path
     * ending in `.toml` names the file itself) and puts it in the scene.
     */
    static async load(source, options) {
        const url = address(options.base);
        const file = source.endsWith(".toml") ? source : `${source.replace(/\/+$/, "")}/terrain.toml`;
        const folder = file.slice(0, file.lastIndexOf("/") + 1);
        const text = new TextDecoder().decode(await fetchRequired(url(file)));
        let settings;
        try {
            settings = parseSettings(text);
        }
        catch (error) {
            throw new Error(`${file}: ${error.message}`);
        }
        return Terrain.create(await terrainFromFiles(settings, (name) => fetchOptional(url(folder + name))), options);
    }

    /** Puts a terrain made in code in the scene (`dataFromHeights`, or the generator's `generate`). */
    static async create(data, options) {
        const url = address(options.base);
        const settings = data.settings;
        const own = settings.textures.length > 0;
        const ground = own ? await textureArraysFromFiles(settings, (path) => fetchRequired(url(path))) : proceduralTextures(settings.material.texture_filtering);
        const terrain = new Terrain(data, ground, own, url, options);
        await terrain.instancer?.load();
        return terrain;
    }

    /** The material the terrain draws with. */
    get material() {
        return this.materialParts.material;
    }

    // Makes the clipmap's meshes, the map textures and the material.
    build() {
        const settings = this.data.settings;
        const maps = mapTextures(this.data);
        this.textures = [maps.height, maps.control, maps.color, maps.regions];
        const count = settings.textures.length > 0 ? settings.textures.length : 4;
        this.materialParts = terrainMaterial(settings, { ...maps, ...this.groundTextures, noise: noiseTexture(), count });
        const size = settings.mesh.size;
        const m = settings.material;
        const [lo, hi] = this.data.heightRange;
        let margin = settings.mesh.cull_margin;
        // The noise hills the CPU doesn't know about.
        if (m.world_background === "noise")
            margin += Math.abs(m.world_noise_height) * 20 + Math.abs(m.world_noise_offset[1]) * 100;
        const low = Math.min(lo, m.ground_level) - margin - 0.1;
        const high = Math.max(hi, m.ground_level) + margin + 0.1;
        for (const type of MESH_TYPES) {
            const [w, h] = meshTypeSize(type, size);
            const geometry = gridGeometry(w, h, isStandard(type));
            geometry.boundingBox = new THREE.Box3(new THREE.Vector3(0, low, 0), new THREE.Vector3(w, high, h));
            geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
            this.geometries.set(type, geometry);
        }
        this.offsets = new Offsets(size);
        for (const piece of pieces(settings.mesh.lods)) {
            const type = pieceMeshType(piece);
            const mesh = new THREE.Mesh(this.geometries.get(type), this.materialParts.material);
            mesh.name = `Terrain clipmap LOD${piece.lod} ${type}`;
            mesh.castShadow = settings.mesh.cast_shadows;
            mesh.receiveShadow = true;
            // The mesh is flat until the shader lifts it, so a Raycaster would hit it in the wrong place:
            // `terrain.raycast` asks the heights instead.
            mesh.raycast = () => { };
            this.clipmap.add(mesh);
            this.meshes.push({ mesh, piece });
        }
        this.last = null;
        if (settings.meshes.length > 0 || this.data.regions.some((r) => r.instances.length > 0)) {
            this.instancer = new Instancer(this.data, this.url);
            this.object.add(this.instancer.object);
        }
    }

    clear() {
        for (const { mesh } of this.meshes)
            this.clipmap.remove(mesh);
        this.meshes = [];
        for (const geometry of this.geometries.values())
            geometry.dispose();
        this.geometries.clear();
        for (const texture of this.textures)
            texture.dispose();
        this.materialParts.material.dispose();
        this.instancer?.dispose();
        this.instancer = null;
    }

    /**
     * Builds the meshes, maps and material again after `terrain.data` or its settings changed
     * (`terrain.data.settings.material.debug_view = "heightmap"; terrain.refresh()`). Resolves when the
     * scattered meshes are back too.
     */
    async refresh() {
        this.clear();
        this.build();
        this.collision?.update(this.lastTarget, true);
        await this.instancer?.load();
    }

    /**
     * Call it every frame before rendering: the detail follows the target (else the camera), scattered
     * meshes pick their LOD, the wind blows (`seconds`: the game's clock) and "dynamic" collision keeps up.
     */
    update(camera, seconds = performance.now() / 1000) {
        if (this.disposed)
            return;
        const at = (this.target ?? camera).getWorldPosition(this.lastTarget);
        this.materialParts.target.value.copy(at);
        this.instancer?.update(camera.getWorldPosition(new THREE.Vector3()), seconds);
        this.collision?.update(at);
        const spacing = this.data.vertexSpacing;
        if (!shouldSnap(this.last, at.x, at.z, spacing))
            return;
        this.last = [at.x, at.z];
        const placements = snap(at.x, at.z, this.data.settings.mesh.lods, spacing);
        for (const { mesh, piece } of this.meshes) {
            const p = place(this.offsets, piece, placements[piece.lod]);
            mesh.position.set(p.x, 0, p.z);
            mesh.scale.set(p.scale, 1, p.scale);
        }
    }

    /** The ground's height under world X, Z as drawn, or null outside the terrain and in holes. */
    height(x, z) {
        const h = this.data.surfaceHeight(x, z);
        return Number.isFinite(h) ? h : null;
    }

    /** The ground's normal under X, Z, or null outside the terrain and in holes. */
    normal(x, z, out = new THREE.Vector3()) {
        const n = this.data.normal(x, z);
        return n ? out.set(n[0], n[1], n[2]) : null;
    }

    /**
     * Stands `object` on the ground: its Y becomes the ground's height under it plus `offset`
     * (half a character's height, say). False (and it stays put) outside the terrain or over a hole.
     */
    snap(object, offset = 0) {
        const h = this.height(object.position.x, object.position.z);
        if (h === null)
            return false;
        object.position.y = h + offset;
        return true;
    }

    /**
     * Where a ray first goes into the ground from above, or null: for clicks, aiming and line of sight.
     * Use it in place of `raycaster.intersectObject` (`terrain.raycast(raycaster.ray)`).
     */
    raycast(ray, far = 2000) {
        const { origin: o, direction: d } = ray;
        // Only the stretch between the lowest and the highest ground can hit.
        const m = this.data.settings.material;
        const low = Math.min(this.data.heightRange[0], m.ground_level) - 0.01;
        const high = Math.max(this.data.heightRange[1], m.ground_level) + 0.01;
        let start = 0;
        let end = far;
        if (Math.abs(d.y) > 1e-9) {
            const a = (low - o.y) / d.y;
            const b = (high - o.y) / d.y;
            start = Math.max(start, Math.min(a, b));
            end = Math.min(end, Math.max(a, b));
        }
        else if (o.y < low || o.y > high)
            return null;
        // Above the ground (positive), under it (negative) or no ground there (NaN).
        const above = (t) => o.y + d.y * t - this.data.surfaceHeight(o.x + d.x * t, o.z + d.z * t);
        const flat = Math.hypot(d.x, d.z);
        const step = flat > 1e-6 ? Math.min((this.data.vertexSpacing * 0.5) / flat, Math.max(end - start, 1e-6)) : Math.max(end - start, 1e-6);
        let before = above(start);
        for (let t = start; t < end;) {
            const next = Math.min(t + step, end);
            const now = above(next);
            if (before >= 0 && now < 0) {
                let lo = t;
                let hi = next;
                for (let i = 0; i < 24; i++) {
                    const mid = (lo + hi) / 2;
                    if (above(mid) >= 0)
                        lo = mid;
                    else
                        hi = mid;
                }
                return new THREE.Vector3(o.x + d.x * hi, o.y + d.y * hi, o.z + d.z * hi);
            }
            before = now;
            t = next;
        }
        return null;
    }

    /** Whether there's a hole in the ground under X, Z. */
    isHole(x, z) {
        return this.data.hole(x, z);
    }

    /** The control pixel's fields under X, Z (textures, blend, hole, navigation, autoshader). */
    control(x, z) {
        const c = this.data.control(x, z);
        return c === undefined ? null : decodeControl(c);
    }

    /** The ground textures shown under X, Z: base id, overlay id and the blend, or null. */
    textureId(x, z) {
        return this.data.textureId(x, z);
    }

    /**
     * Gives the ground to a physics library: `handler.add` makes a static collider of each piece, as
     * terrain.toml's `[collision]` says (see collision.ts). `update()` and `refresh()` keep it in step.
     * `at` is where "dynamic" collision starts (the player's spawn point).
     */
    collide(handler, at = this.lastTarget) {
        this.collision?.clear();
        const collision = new TerrainCollision(this.data, handler);
        this.collision = collision;
        collision.update(at, true);
        return collision;
    }

    /** Takes the terrain out of the scene (and its ground out of the physics) and frees its GPU memory. */
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.clear();
        this.collision?.clear();
        this.object.removeFromParent();
        if (this.ownsTextures) {
            this.groundTextures.albedo.dispose();
            this.groundTextures.normal.dispose();
        }
    }
}

// Paths in terrain.toml are from the site's root; full addresses and absolute paths stay as they are.
function address(base = "") {
    const root = base && !base.endsWith("/") ? `${base}/` : base;
    return (path) => (/^(?:[a-z]+:|\/)/i.test(path) ? path : root + path);
}
