// The terrain's scattered meshes (grass, rocks, bushes): terrain.toml's
// `[[meshes]]` and each region's `.instances.bin`. After Terrain3D's instancer (MIT, Copyright ©
// 2023-2026 Cory Petkovsek, Roope Palmroos, and Contributors).
//
// Instances are grouped in cells of 32×32 pixels per region and mesh. Each cell is drawn at the
// LOD its distance from the camera picks (to the nearest point of its instances' box), or not
// at all past the last LOD's range. Every LOD's part (a glTF primitive, or the generated card)
// is one THREE.InstancedMesh holding all of that mesh's instances at that LOD: a draw call per
// mesh, LOD and part, refilled only when a cell changes LOD. Wind sways vertices by the square
// of their height up the mesh, with gusts and a flutter per instance; the instance's tint is
// three's instance colour.

import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as TSL from "three/tsl";
import { Textures } from "./maps.js";
const { attribute, cameraViewMatrix, clamp, cos, dot, fract, normalize, positionGeometry, positionLocal, sin, uniform, vec2, vec3, vec4 } = TSL;

/** A cell's side in pixels (Terrain3D's `CELL_SIZE`). */
export const CELL_SIZE = 32;
const MAX_LODS = 10;

/** LOD `lod`'s far distance in metres (0: no limit); Terrain3D's defaults where unset. */
export function lodRange(settings, lod, lodCount) {
    if (lod < settings.lod_ranges.length)
        return settings.lod_ranges[lod];
    const range = (lod + 1) * CELL_SIZE;
    return lod === lastDrawnLod(settings, lodCount) ? Math.max(range, 128) : range;
}

export function lastDrawnLod(settings, lodCount) {
    return Math.min(settings.last_lod, Math.max(lodCount, 1) - 1);
}

/** The LOD to draw at a distance, or -1 past the last one's range. */
export function lodForDistance(settings, lodCount, distance) {
    for (let lod = 0; lod <= lastDrawnLod(settings, lodCount); lod++) {
        const end = lodRange(settings, lod, lodCount);
        if (end <= 0 || distance < end)
            return lod;
    }
    return -1;
}

/** Terrain3D's generated card: `faces` quads crossed about +Y, standing on the origin. */
export function cardGeometry(faces, size) {
    const n = Math.min(Math.max(faces, 1), 3);
    const [w, h] = size;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let m = 0; m < n; m++) {
        const angle = (m * Math.PI) / n;
        const c = Math.cos(angle), s = Math.sin(angle);
        const base = positions.length / 3;
        for (const [x, y, u, v] of [[-0.5, 0, 0, 1], [0.5, 0, 1, 1], [-0.5, 1, 0, 0], [0.5, 1, 1, 0]]) {
            // A turn about +Y: (x, y, 0) to (x cos, y, -x sin).
            positions.push(x * w * c, y * h, -x * w * s);
            uvs.push(u, v);
        }
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    // Up, so the grass is lit as the ground it stands on.
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    return geometry;
}

function rand(i, salt) {
    let h = Math.imul(i, 0x9e3779b9) ^ Math.imul(salt, 0x85ebca6b);
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d);
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b);
    h ^= h >>> 16;
    return (h >>> 8) / (1 << 24);
}

const srgbByte = (linear) => {
    const c = Math.min(Math.max(linear, 0), 1);
    return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255);
};

let grass = null;

/**
 * The grass picture for cards without one: a tuft of tapering blades on a clear background,
 * with mipmaps that keep the tuft as full far away as near.
 */
export function grassTexture() {
    if (grass)
        return grass;
    const size = 128;
    let level = Array.from({ length: size * size }, () => [0, 0, 0, 0]);
    for (let blade = 0; blade < 22; blade++) {
        const baseX = 0.12 + 0.76 * rand(blade, 1);
        const height = 0.55 + 0.45 * rand(blade, 2);
        const lean = (rand(blade, 3) - 0.5) * 0.45;
        const width = 0.025 + 0.025 * rand(blade, 4);
        const shade = 0.75 + 0.35 * rand(blade, 5);
        const yellow = rand(blade, 6) * 0.25;
        for (let py = 0; py < size; py++) {
            const t = 1 - (py + 0.5) / size;
            if (t > height)
                continue;
            const k = t / height;
            const center = baseX + lean * k * k;
            const half = width * (1 - k) ** 0.7 + 0.002;
            for (let px = 0; px < size; px++) {
                const x = (px + 0.5) / size;
                const cover = Math.min(Math.max((half - Math.abs(x - center)) * size + 0.5, 0), 1);
                if (cover <= 0)
                    continue;
                const light = (0.45 + 0.55 * k) * shade;
                const c = [(0.2 + yellow) * light, 0.42 * light + yellow * 0.3, 0.08 * light];
                const p = level[py * size + px];
                const a = Math.max(cover, p[3]);
                for (let ch = 0; ch < 3; ch++)
                    p[ch] = p[ch] * (1 - cover) + c[ch] * cover;
                p[3] = a;
            }
        }
    }
    // The colour bled into clear pixels so filtering doesn't darken edges.
    const mean = [0, 0, 0];
    let weight = 0;
    for (const p of level) {
        for (let ch = 0; ch < 3; ch++)
            mean[ch] += p[ch] * p[3];
        weight += p[3];
    }
    for (const p of level)
        if (p[3] === 0)
            for (let ch = 0; ch < 3; ch++)
                p[ch] = mean[ch] / Math.max(weight, 1);
    const coverage = (l) => l.filter((p) => p[3] >= 0.5).length / l.length;
    const target = coverage(level);
    const mipmaps = [];
    for (let s = size;; s = s / 2) {
        const data = new Uint8Array(s * s * 4);
        level.forEach((p, i) => data.set([srgbByte(p[0]), srgbByte(p[1]), srgbByte(p[2]), Math.round(Math.min(Math.max(p[3], 0), 1) * 255)], i * 4));
        mipmaps.push({ data, width: s, height: s });
        if (s === 1)
            break;
        const half = s / 2;
        const next = Array.from({ length: half * half }, (_, i) => {
            const x = i % half, y = Math.floor(i / half);
            const sum = [0, 0, 0, 0];
            for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
                const p = level[(y * 2 + dy) * s + x * 2 + dx];
                for (let ch = 0; ch < 4; ch++)
                    sum[ch] += p[ch] * 0.25;
            }
            return sum;
        });
        // Keep the share of pixels above the alpha cutoff: averaged alpha would thin the grass.
        let lo = 1, hi = 8;
        for (let i = 0; i < 16; i++) {
            const mid = (lo + hi) / 2;
            if (coverage(next.map((p) => [p[0], p[1], p[2], Math.min(p[3] * mid, 1)])) < target)
                lo = mid;
            else
                hi = mid;
        }
        for (const p of next)
            p[3] = Math.min(p[3] * hi, 1);
        level = next;
    }
    grass = new THREE.DataTexture(mipmaps[0].data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    grass.mipmaps = mipmaps;
    grass.colorSpace = THREE.SRGBColorSpace;
    grass.generateMipmaps = false;
    grass.magFilter = THREE.LinearFilter;
    grass.minFilter = THREE.LinearMipmapLinearFilter;
    grass.anisotropy = 4;
    grass.needsUpdate = true;
    return grass;
}

const srgbColor = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

/** The LOD number in a name ending `LOD<digits>` (any case), or null. */
export function lodNumber(name) {
    const m = /lod(\d+)$/i.exec(name);
    return m ? Number(m[1]) : null;
}

// A glTF's meshes (node by node: a node's primitives together), nearest LOD first: those named
// `*LOD0`, `*LOD1`, ... in that order; else every one in order.
function lodSearch(gltf) {
    const units = [];
    const associations = gltf.parser.associations;
    gltf.scene.traverse((object) => {
        const a = associations.get(object);
        if (!a || a.meshes === undefined)
            return;
        if (a.primitives === undefined) {
            // A node with several primitives: a group of meshes.
            units.push({ name: object.name, meshes: object.children.filter((c) => c.isMesh) });
        }
        else if (!(object.parent && associations.get(object.parent)?.meshes === a.meshes && associations.get(object.parent)?.primitives === undefined)) {
            units.push({ name: object.name, meshes: [object] });
        }
    });
    const numbered = units.map((u) => ({ n: lodNumber(u.name), u })).filter((x) => x.n !== null);
    if (numbered.length > 0)
        return numbered.sort((a, b) => a.n - b.n).map((x) => x.u.meshes);
    return units.map((u) => u.meshes);
}

export class Instancer {
    data;
    url;
    /** The instanced meshes' parent (`Instances`). */
    object = new THREE.Group();
    stats = { instances: 0, drawn: 0, cells: 0, cells_drawn: 0, cells_by_lod: [] };
    assets = [];
    cells = [];
    time = uniform(0);
    loader = new GLTFLoader();
    textures;
    models = [];
    disposed = false;

    constructor(data, 
    /** Where a path in terrain.toml is on the site. */
    url = (path) => path) {
        this.data = data;
        this.url = url;
        this.textures = new Textures(url);
        this.object.name = "Instances";
        this.buildCells();
    }

    /** Loads the mesh assets (glTF files); resolves when every one is ready or has failed. */
    async load() {
        const ids = new Set(this.cells.map((c) => c.mesh));
        await Promise.all(this.data.settings.meshes.map(async (settings, id) => {
            const asset = { settings, state: settings.enabled ? "loading" : "off", lods: [], draws: [], capacity: 0, dirty: true };
            this.assets[id] = asset;
            if (!settings.enabled || !ids.has(id))
                return;
            try {
                asset.lods = await this.parts(settings);
                if (asset.lods.length === 0)
                    throw new Error("its glTF has no meshes");
                if (this.disposed)
                    return;
                this.makeDraws(id, asset);
                asset.state = "ready";
            }
            catch (error) {
                console.warn(`terrain [[meshes]] ${id} (${settings.name}): ${error.message ?? error}`);
                asset.state = "failed";
            }
        }));
    }

    // Groups the data's instances into cells, by region, mesh and the cell their position is in.
    buildCells() {
        const size = this.data.regionSize;
        const spacing = this.data.vertexSpacing;
        const last = Math.max(Math.floor(size / CELL_SIZE), 1) - 1;
        const axis = (v) => Math.min(Math.floor(Math.max(Math.floor(v), 0) / CELL_SIZE), last);
        const position = new THREE.Vector3();
        const quaternion = new THREE.Quaternion();
        const scale = new THREE.Vector3();
        const matrix = new THREE.Matrix4();
        const color = new THREE.Color();
        for (const region of this.data.regions) {
            const byCell = new Map();
            for (const group of region.instances) {
                for (let i = 0; i < group.count; i++) {
                    const t = group.transforms;
                    const key = `${group.mesh}:${axis(t[i * 10])}:${axis(t[i * 10 + 2])}`;
                    let cell = byCell.get(key);
                    if (!cell)
                        byCell.set(key, (cell = { mesh: group.mesh, items: [] }));
                    cell.items.push([t, i, group.tints]);
                }
            }
            for (const { mesh, items } of byCell.values()) {
                const n = items.length;
                const cell = { mesh, count: n, matrices: new Float32Array(n * 16), colors: new Float32Array(n * 3), origins: new Float32Array(n * 3), min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity), lod: -1 };
                items.forEach(([t, i, tints], k) => {
                    const o = i * 10;
                    position.set((region.x * size + t[o]) * spacing, t[o + 1], (region.z * size + t[o + 2]) * spacing);
                    quaternion.set(t[o + 3], t[o + 4], t[o + 5], t[o + 6]);
                    scale.set(t[o + 7], t[o + 8], t[o + 9]);
                    matrix.compose(position, quaternion, scale).toArray(cell.matrices, k * 16);
                    position.toArray(cell.origins, k * 3);
                    cell.min.min(position);
                    cell.max.max(position);
                    color.setRGB(tints[i * 4] / 255, tints[i * 4 + 1] / 255, tints[i * 4 + 2] / 255, THREE.SRGBColorSpace).toArray(cell.colors, k * 3);
                });
                this.cells.push(cell);
                this.stats.instances += n;
            }
        }
        this.stats.cells = this.cells.length;
    }

    // Each LOD's parts for a mesh asset: the generated card, or the glTF files' meshes.
    async parts(settings) {
        if (!settings.scene && settings.lods.length === 0) {
            const material = this.material(settings.material ?? null, true, null, 0, settings.generated_size[1], settings);
            return [[{ geometry: cardGeometry(settings.generated_faces, settings.generated_size), material }]];
        }
        const files = settings.lods.length > 0 ? settings.lods : [settings.scene];
        const gltfs = await Promise.all(files.map((f) => this.loader.loadAsync(this.url(f))));
        this.models.push(...gltfs);
        let meshes = [];
        for (const gltf of gltfs) {
            const found = lodSearch(gltf);
            if (settings.lods.length === 0)
                meshes = found;
            else if (found.length > 0)
                meshes.push(found[0]);
        }
        meshes = meshes.slice(0, MAX_LODS).filter((m) => m.length > 0);
        // How tall the nearest LOD is, for the wind (the meshes' transforms in the file are ignored).
        let bottom = Infinity, top = -Infinity;
        for (const mesh of meshes[0] ?? []) {
            mesh.geometry.computeBoundingBox();
            bottom = Math.min(bottom, mesh.geometry.boundingBox.min.y);
            top = Math.max(top, mesh.geometry.boundingBox.max.y);
        }
        if (bottom > top)
            [bottom, top] = [0, 1];
        const shared = settings.material ? this.material(settings.material, false, null, bottom, top, settings) : null;
        const byMaterial = new Map();
        return meshes.map((lod) => lod.map((mesh) => {
            const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            let material = shared ?? byMaterial.get(source);
            if (!material)
                byMaterial.set(source, (material = this.material(null, false, source, bottom, top, settings)));
            return { geometry: mesh.geometry, material };
        }));
    }

    // A part's material: a [meshes.material], the card's grass, or the glTF's own, with the wind.
    material(m, card, source, bottom, top, settings) {
        const material = new THREE.MeshStandardNodeMaterial();
        if (m) {
            material.color = srgbColor(m.albedo_color);
            material.opacity = m.albedo_color[3];
            material.roughness = m.roughness;
            material.metalness = m.metallic;
            material.alphaTest = m.alpha_cutoff;
            material.side = card || m.double_sided ? THREE.DoubleSide : THREE.FrontSide;
            if (card && !m.albedo)
                material.map = grassTexture();
            this.textures.set(material, { map: m.albedo, normalMap: m.normal_map, roughnessMap: m.roughness_map });
        }
        else if (card) {
            material.map = grassTexture();
            material.alphaTest = 0.5;
            material.side = THREE.DoubleSide;
            material.roughness = 0.85;
        }
        else if (source) {
            const s = source;
            const copy = ["name", "color", "map", "roughness", "metalness", "roughnessMap", "metalnessMap", "normalMap", "normalMapType", "normalScale", "aoMap", "aoMapIntensity", "emissive", "emissiveMap", "emissiveIntensity", "alphaMap", "alphaTest", "transparent", "opacity", "side", "vertexColors", "flatShading"];
            const target = material;
            for (const key of copy)
                if (key in s && s[key] !== undefined)
                    target[key] = s[key];
        }
        if (card) {
            // Cards are seen from both sides, lit as the ground: their normal stays up on the back too.
            material.normalNode = normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz);
        }
        if (settings.wind_strength > 0)
            material.positionNode = positionLocal.add(this.sway(settings, bottom, top));
        return material;
    }

    // How far the wind moves a vertex: by the square of its height up the mesh, a gust rolling
    // with the wind and a flutter at the instance's own pace.
    sway(settings, bottom, top) {
        const d = new THREE.Vector2(...settings.wind_direction);
        if (d.lengthSq() < 1e-12)
            d.set(1, 0);
        d.normalize();
        const strength = settings.wind_strength;
        const origin = attribute("terrainOrigin", "vec3");
        const h = clamp(positionGeometry.y.sub(bottom).mul(1 / Math.max(top - bottom, 0.01)), 0, 1);
        const bend = h.mul(h).toVar();
        const dir = vec2(d.x, d.y);
        const side = vec2(-d.y, d.x);
        const t = this.time.mul(settings.wind_speed).toVar();
        const gust = sin(dot(origin.xz, dir).mul(0.15).sub(t.mul(1.7))).mul(cos(dot(origin.xz, side).mul(0.11).add(t.mul(0.6)))).mul(0.5).add(0.5);
        const phase = fract(sin(dot(origin.xz, vec2(12.9898, 78.233))).mul(43758.5453)).toVar();
        const flutter = sin(t.mul(2).mul(phase.add(1)).add(phase.mul(6.28318))).mul(0.25);
        const force = bend.mul(strength).mul(gust.mul(0.65).add(0.35)).toVar();
        const xz = dir.mul(force).add(side.mul(flutter.mul(strength).mul(bend)));
        return vec3(xz.x, force.mul(bend).mul(-0.5), xz.y);
    }

    // The asset's instanced meshes: one per LOD and part, big enough for all its instances.
    makeDraws(id, asset) {
        asset.capacity = this.cells.filter((c) => c.mesh === id).reduce((n, c) => n + c.count, 0);
        const settings = asset.settings;
        asset.draws = asset.lods.map((parts, lod) => parts.map((part) => {
            // The part's geometry with each instance's origin (for the wind) beside it.
            const geometry = new THREE.BufferGeometry();
            for (const [name, value] of Object.entries(part.geometry.attributes))
                geometry.setAttribute(name, value);
            geometry.setIndex(part.geometry.index);
            const origin = new THREE.InstancedBufferAttribute(new Float32Array(asset.capacity * 3), 3);
            geometry.setAttribute("terrainOrigin", origin);
            const mesh = new THREE.InstancedMesh(geometry, part.material, Math.max(asset.capacity, 1));
            mesh.name = `${settings.name || `mesh ${id}`} LOD${lod}`;
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(asset.capacity, 1) * 3), 3);
            mesh.count = 0;
            mesh.castShadow = settings.cast_shadows && lod <= settings.last_shadow_lod;
            mesh.receiveShadow = true;
            this.object.add(mesh);
            return { mesh, origin };
        }));
    }

    /** Picks each cell's LOD from the camera's position and refills what changed. */
    update(eye, seconds) {
        this.time.value = seconds;
        const closest = new THREE.Vector3();
        const byLod = [];
        let drawn = 0, cellsDrawn = 0;
        for (const cell of this.cells) {
            const asset = this.assets[cell.mesh];
            let lod = -1;
            if (asset && asset.state === "ready" && asset.settings) {
                lod = lodForDistance(asset.settings, asset.lods.length, closest.copy(eye).clamp(cell.min, cell.max).distanceTo(eye));
            }
            if (lod !== cell.lod) {
                cell.lod = lod;
                if (asset)
                    asset.dirty = true;
            }
            if (lod >= 0) {
                byLod[lod] = (byLod[lod] ?? 0) + 1;
                drawn += cell.count;
                cellsDrawn++;
            }
        }
        this.stats.drawn = drawn;
        this.stats.cells_drawn = cellsDrawn;
        this.stats.cells_by_lod = Array.from(byLod, (n) => n ?? 0);
        this.assets.forEach((asset, id) => {
            if (!asset || !asset.dirty || asset.state !== "ready")
                return;
            asset.dirty = false;
            asset.draws.forEach((parts, lod) => {
                for (const { mesh, origin } of parts) {
                    let at = 0;
                    const matrices = mesh.instanceMatrix.array;
                    const colors = mesh.instanceColor.array;
                    const origins = origin.array;
                    for (const cell of this.cells) {
                        if (cell.mesh !== id || cell.lod !== lod)
                            continue;
                        matrices.set(cell.matrices, at * 16);
                        colors.set(cell.colors, at * 3);
                        origins.set(cell.origins, at * 3);
                        at += cell.count;
                    }
                    mesh.count = at;
                    mesh.instanceMatrix.needsUpdate = true;
                    mesh.instanceColor.needsUpdate = true;
                    origin.needsUpdate = true;
                    mesh.visible = at > 0;
                    if (at > 0)
                        mesh.computeBoundingSphere();
                }
            });
        });
    }

    /** Frees the instanced meshes and the materials and geometry made for them. */
    dispose() {
        this.disposed = true;
        for (const asset of this.assets) {
            if (!asset)
                continue;
            for (const parts of asset.draws)
                for (const { mesh } of parts)
                    mesh.geometry.dispose();
            for (const parts of asset.lods) {
                for (const part of parts) {
                    part.geometry.dispose();
                    part.material.dispose();
                }
            }
        }
        // What the glTF files brought, their own pictures too.
        for (const { scene } of this.models) {
            scene.traverse((object) => {
                const { material } = object;
                for (const source of material ? [material].flat() : []) {
                    for (const value of Object.values(source))
                        if (value instanceof THREE.Texture)
                            value.dispose();
                    source.dispose();
                }
            });
        }
        this.models.length = 0;
        this.textures.dispose();
        this.object.removeFromParent();
    }
}
