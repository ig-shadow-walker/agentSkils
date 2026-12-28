// The terrain's material, Terrain3D's shader in TSL on three's
// standard lighting (MeshStandardNodeMaterial: lights, shadows and fog as every other mesh), so
// it runs on WebGPU and the WebGL2 fallback.
//
// Ported from Terrain3D (MIT, Copyright © 2023-2026 Cory Petkovsek, Roope Palmroos, and
// Contributors): src/shaders/main.glsl with auto_shader, dual_scaling, macro_variation,
// projection, backgrounds, debug_views, pbr_views and overlays.
//
// The vertex stage lifts the flat clipmap to the heightmap, morphing each ring's outer vertices
// onto the next ring's grid, and drops holes. The fragment stage works out normals from the
// heightmap and blends up to four vertices' textures (two per vertex, picked by the control map
// or the autoshader). Like Terrain3D (which rewrites its shader per setting), the features a
// terrain turns on are built into its shader: changing them builds the material again
// (`terrain.refresh()`); the clipmap's target and the sun are uniforms.

import * as THREE from "three/webgpu";
import * as TSL from "three/tsl";
import { DEBUG_VIEWS } from "./settings.js";
const { abs, acos, cameraPosition, cameraViewMatrix, clamp, cos, cross, degrees, dFdx, dFdy, dot, exp, exp2, float, floor, Fn, fract, fwidth, If, int, ivec2, length, log, log2, Loop, max, min, mix, modelScale, modelWorldMatrix, modelWorldMatrixInverse, normalize, positionLocal, positionWorld, property, round, select, sin, smoothstep, sqrt, step, texture, textureLoad, uint, uintBitsToFloat, uniform, uniformArray, uvec4, varyingProperty, vec2, vec3, vec4, } = TSL;

const COLOR_MAP_DEF = [1, 1, 1, 0.5];
const DIV_255 = 1 / 255;
const DIV_1024 = 1 / 1024;
const TAU_16TH = -0.392699081698724;
const TAU = 6.283185307179586;

// GLSL's mod: x - y * floor(x / y).
const fmod = (x, y) => x.sub(floor(x.div(y)).mul(y));
// (cs.x * v.x + cs.y * v.y, cs.x * v.y - cs.y * v.x)
const rotate2 = (v, cs) => vec2(cs.x.mul(v.x).add(cs.y.mul(v.y)), cs.x.mul(v.y).sub(cs.y.mul(v.x)));

/** The terrain's material for its settings and textures. */
export function terrainMaterial(settings, tex) {
    const m = settings.material;
    const spacing = settings.vertex_spacing;
    const density = 1 / spacing;
    const regionSize = settings.region_size;
    const texel = 1 / regionSize;
    const meshSize = settings.mesh.size;
    const background = m.world_background === "none" ? 0 : m.world_background === "flat" ? 1 : 2;
    const debug = DEBUG_VIEWS.indexOf(m.debug_view);
    const linear = m.texture_filtering === "linear" || m.texture_filtering === "linear_anisotropic";

    const target = uniform(new THREE.Vector3());
    // A runtime zero, so the hole NaN isn't a constant (constant NaNs aren't valid shaders).
    const zero = uniform(0);

    // The ground textures' settings: tint; normal depth, AO strength, AO light affect, roughness;
    // UV scale, detiling rotation, detiling shift.
    const params = Array.from({ length: 32 }, (_, i) => {
        const t = settings.textures[i];
        if (t) {
            return {
                color: new THREE.Vector4(...t.albedo_color),
                params: new THREE.Vector4(t.normal_depth, Math.min(Math.max(t.ao_strength, 0), 1), t.ao_light_affect, t.roughness),
                scale: new THREE.Vector4(t.uv_scale, t.detiling_rotation, t.detiling_shift, 0),
            };
        }
        // The procedural set: the same settings for each.
        const procedural = settings.textures.length === 0 && i < 4;
        return {
            color: new THREE.Vector4(1, 1, 1, 1),
            params: procedural ? new THREE.Vector4(1, 0.5, 0, 0) : new THREE.Vector4(0, 0, 0, 0),
            scale: procedural ? new THREE.Vector4(0.1, 0, 0, 0) : new THREE.Vector4(0, 0, 0, 0),
        };
    });
    const texColor = uniformArray(params.map((p) => p.color), "vec4");
    const texParams = uniformArray(params.map((p) => p.params), "vec4");
    const texScale = uniformArray(params.map((p) => p.scale), "vec4");

    // ---- Map lookups ----

    const regionMapValue = (pos) => int(textureLoad(tex.regions, max(min(pos, ivec2(31)), ivec2(0))).x);
    const insideMap = (pos) => pos.x.greaterThanEqual(0).and(pos.y.greaterThanEqual(0)).and(pos.x.lessThan(32)).and(pos.y.lessThan(32));

    // Vertex grid coordinates to a texel in a region and its layer (-1 outside regions).
    const indexCoord = (uv) => {
        const r = round(uv).toVar();
        const pos = ivec2(floor(r.mul(texel))).add(16).toVar();
        const z = select(insideMap(pos), regionMapValue(pos).sub(1), int(-1)).toVar();
        return { xy: ivec2(fmod(r, float(regionSize))).toVar(), z };
    };
    // Region space coordinates (world / region size) to 0-1 in a region, and its layer.
    const indexUv = (uv2) => {
        const pos = ivec2(floor(uv2)).add(16).toVar();
        const z = select(insideMap(pos), regionMapValue(pos).sub(1), int(-1)).toVar();
        return { uv: fract(uv2), z };
    };
    const layer = (index) => max(index.z, int(0));
    const heightLoad = (index) => select(index.z.lessThan(0), float(0), textureLoad(tex.height, index.xy).depth(layer(index)).x);
    // The control texel's four bytes back to the 32-bit pixel (see textures.ts).
    const controlLoad = (index) => {
        const b = uvec4(round(textureLoad(tex.control, index.xy).depth(layer(index)).mul(255))).toVar();
        const pixel = b.x.bitOr(b.y.shiftLeft(uint(8))).bitOr(b.z.shiftLeft(uint(16))).bitOr(b.w.shiftLeft(uint(24)));
        return select(index.z.lessThan(0), uint(0), pixel);
    };
    const colorLoad = (index) => select(index.z.lessThan(0), vec4(...COLOR_MAP_DEF), textureLoad(tex.color, index.xy).depth(layer(index)));

    const bits = (pixel, shift, mask) => pixel.shiftRight(uint(shift)).bitAnd(uint(mask));
    const decodeBlend = (c) => float(bits(c, 14, 0xff)).mul(DIV_255);
    const decodeAngle = (c) => float(bits(c, 10, 0xf)).mul(TAU_16TH);
    const decodeScale = (c) => float(0.9).sub(float(bits(c, 7, 0x7).add(uint(3)).mod(uint(8)).add(uint(1))).mul(0.1));
    const decodeHole = (c) => bits(c, 2, 1).equal(uint(1));

    // ---- Backgrounds ----

    // Whether a vertex grid position is part of the NONE background (no mesh).
    const isNoneBg = (uv) => indexCoord(uv.sub(vec2(0.5, 0))).z.lessThan(0)
        .or(indexCoord(uv.sub(vec2(0, 0.5))).z.lessThan(0))
        .or(indexCoord(uv.add(vec2(1, 0))).z.lessThan(0))
        .or(indexCoord(uv.add(vec2(0, 1))).z.lessThan(0));
    const checkRegion = (uv2) => {
        const pos = ivec2(floor(uv2)).add(16).toVar();
        return select(insideMap(pos).and(regionMapValue(pos).greaterThan(0)), float(1), float(0));
    };
    // A blend value (0-2) between empty and valid regions.
    const regionBlend = (uv2In) => {
        const uv2 = uv2In.sub(0.5011).toVar();
        const a = checkRegion(uv2.add(vec2(0, 1)));
        const b = checkRegion(uv2.add(vec2(1, 1)));
        const c = checkRegion(uv2.add(vec2(1, 0)));
        const d = checkRegion(uv2);
        const factor = 2 + 126 * (1 - Math.min(Math.max(m.region_blend, 0.001), 1));
        const f = clamp(fract(uv2), vec2(1e-6), vec2(1 - 1e-6)).toVar();
        const w = float(1).div(exp(log(float(1).sub(f).div(f)).mul(factor)).add(1)).toVar();
        const blend = mix(mix(d, c, w.x), mix(a, b, w.x), w.y);
        return float(1).sub(blend).mul(2);
    };
    // Intentionally and subtly different from regionBlend.
    const noiseRegionBlend = (uv2In) => {
        const uv2 = uv2In.sub(0.5011).toVar();
        const a = checkRegion(uv2.add(vec2(0, 1)));
        const b = checkRegion(uv2.add(vec2(1, 1)));
        const c = checkRegion(uv2.add(vec2(1, 0)));
        const d = checkRegion(uv2);
        const w = smoothstep(vec2(0), vec2(1), fract(uv2)).toVar();
        return float(1).sub(mix(mix(d, c, w.x), mix(a, b, w.x), w.y).mul(2));
    };
    const hashv2 = (v) => fract(sin(v.x.mul(17).add(v.y.mul(0.1))).mul(1e4).mul(abs(sin(v.y.mul(13).add(v.x))).add(0.1)));
    // https://iquilezles.org/articles/morenoise/
    const noise2d = (x) => {
        const f = fract(x).toVar();
        const f2 = f.mul(f);
        const u = f2.mul(f).mul(f2.mul(6).add(f.mul(-15)).add(10)).toVar();
        const s = f.sub(1);
        const du = f2.mul(s.mul(s)).mul(30).toVar();
        const p = floor(x).toVar();
        const a = hashv2(p).toVar();
        const b = hashv2(p.add(vec2(1, 0))).toVar();
        const c = hashv2(p.add(vec2(0, 1))).toVar();
        const d = hashv2(p.add(vec2(1, 1))).toVar();
        const k1 = b.sub(a);
        const k2 = c.sub(a).toVar();
        const k3 = d.sub(b.add(k2)).toVar();
        const value = k2.mul(u.y).add(u.x.mul(k3.mul(u.y).add(k1))).add(a);
        return vec3(value, du.mul(vec2(k3).mul(u.yx).add(vec2(k1, k2))));
    };
    const worldNoise = (pIn, xzDist) => {
        const p = vec2(pIn).toVar();
        const a = float(0).toVar();
        const b = float(1).toVar();
        const d = vec2(0).toVar();
        const octaves = int(clamp(float(m.world_noise_max_octaves).sub(floor(xzDist.div(m.world_noise_lod_distance))), m.world_noise_min_octaves, m.world_noise_max_octaves));
        Loop({ start: int(0), end: octaves, type: "int", condition: "<" }, () => {
            const n = noise2d(p).toVar();
            d.addAssign(n.yz);
            a.addAssign(b.mul(n.x).div(dot(d, d).add(1)));
            b.mulAssign(0.5);
            p.assign(vec2(p.x.mul(0.8).add(p.y.mul(0.6)), p.x.mul(-0.6).add(p.y.mul(0.8))).mul(2));
        });
        return a;
    };
    const noiseHeight = (uv, xzDist) => {
        const out = float(0).toVar();
        const weight = noiseRegionBlend(uv).toVar();
        // Only worked out where it shows.
        If(weight.greaterThan(0.5), () => {
            const rs = regionSize;
            const o = m.world_noise_offset;
            const coords = uv.add(vec2(o[0], o[2]).mul(1024 / rs)).mul((m.world_noise_scale * rs) / 1024 * 0.1);
            const n = worldNoise(coords, xzDist).mul(m.world_noise_height * 10).add(o[1] * 100);
            out.assign(mix(float(0), n, smoothstep(0.5, 1, weight)));
        });
        return out;
    };
    // A height from an index, with the flat background blended in.
    const blendedHeight = (index, indexId, offset) => {
        const h = heightLoad(index);
        if (background === 0)
            return h;
        return mix(h, float(m.ground_level), smoothstep(0, 1, regionBlend(indexId.add(vec2(...offset)).mul(texel))));
    };

    // ---- Vertex ----

    const lodInfo = varyingProperty("vec2", "vTerrainLod");
    const positionNode = Fn(() => {
        const local = positionLocal;
        const v = modelWorldMatrix.mul(vec4(local, 1)).xyz.toVar();
        const xzDist = length(v.xz.sub(target.xz)).toVar();
        // Geomorph across clipmap LODs: the end and start for the height lerp.
        const scale = modelScale.x.toVar();
        const invScale = float(1).div(scale).toVar();
        const maxXz = max(abs(v.x.sub(target.x)), abs(v.z.sub(target.z)));
        const vertexLerp = smoothstep(0, 1, maxXz.mul(invScale).sub(meshSize + 4).div(meshSize - 4)).toVar();
        const vertexFract = fract(local.xz.mul(0.5)).mul(2).toVar();
        const shift = vec2(0).toVar();
        If(scale.lessThan(spacing + 1e-6), () => {
            // LOD0: from the regular grid to the symmetric one LOD1+ uses.
            const k = round(fract(round(fmod(v.z.mul(invScale), 4)).mul(round(fmod(v.x.mul(invScale), 4))).mul(0.25)));
            shift.assign(mix(vertexFract, vec2(vertexFract.x, vertexFract.y.negate()), k));
        }).Else(() => {
            shift.assign(vertexFract.mul(round(fract(v.xz.mul(invScale).mul(0.25)).sub(0.5).mul(4))));
        });
        const startPos = v.xz.mul(density).toVar();
        const endPos = v.xz.sub(shift.mul(scale)).mul(density).toVar();
        const x = v.x.sub(shift.x.mul(scale).mul(vertexLerp)).toVar();
        const z = v.z.sub(shift.y.mul(scale).mul(vertexLerp)).toVar();
        // UV in vertex grid space: 1 per vertex.
        const uv = vec2(x, z).mul(density).toVar();
        const h = float(0).toVar();
        // Holes, and the NONE background, drop the vertex (and so its triangles).
        const startIndex = indexCoord(startPos);
        let drop = decodeHole(controlLoad(startIndex));
        if (background === 0)
            drop = drop.or(isNoneBg(uv));
        If(drop, () => {
            x.assign(uintBitsToFloat(uint(0x7fc00000).bitOr(uint(zero))));
        }).Else(() => {
            const endIndex = indexCoord(endPos);
            h.assign(mix(heightLoad(startIndex), heightLoad(endIndex), vertexLerp));
            if (background !== 0) {
                // The flat background's ground level, blended in at region edges.
                h.assign(mix(h, float(m.ground_level), smoothstep(0, 1, regionBlend(uv.mul(texel)))));
            }
            if (background === 2) {
                h.addAssign(mix(noiseHeight(startPos.mul(texel), xzDist), noiseHeight(endPos.mul(texel), xzDist), vertexLerp));
            }
        });
        // The LOD and how far this vertex has morphed, for the LOD debug view.
        lodInfo.assign(vec2(round(log2(scale.mul(density))), vertexLerp));
        return modelWorldMatrixInverse.mul(vec4(x, h, z, 1)).xyz;
    })();

    const random = (xy) => fract(sin(dot(xy, vec2(12.9898, 78.233))).mul(43758.5453));

    // One texture's lookups at a vertex: albedo+height and normal+roughness, detiled and rotated.
    const sampleTexture = (id, idScale, iUv, iPos, iDd, cCs, pAlign) => {
        const scale = texScale.element(id).toVar();
        const idDd = iDd.mul(idScale).toVar();
        // Detiling and control map rotation.
        const uvCenter = floor(iPos.mul(idScale).add(0.5)).toVar();
        const detile = random(uvCenter).mul(2).sub(1).mul(scale.yz).mul(TAU).toVar();
        const cs = vec2(cos(detile.x), sin(detile.x)).toVar();
        // UV rotation and shift around the pivot.
        const idUv = rotate2(iUv.mul(idScale).sub(uvCenter), cs).add(uvCenter).add(detile.y).sub(0.5).toVar();
        // Rotate derivatives and normals counter to the UV rotation, with the control map's.
        const cs2 = vec2(cs.x.mul(cCs.x).sub(cs.y.mul(cCs.y)), cs.y.mul(cCs.x).add(cs.x.mul(cCs.y))).toVar();
        const ddx = rotate2(idDd.xy, cs2);
        const ddy = rotate2(idDd.zw, cs2);
        const color = texColor.element(id).toVar();
        const p = texParams.element(id).toVar();
        const albRaw = texture(tex.albedo, idUv).depth(id).grad(ddx, ddy).toVar();
        const nrmRaw = texture(tex.normal, idUv).depth(id).grad(ddx, ddy).toVar();
        const alb = vec4(albRaw.rgb.mul(color.rgb), albRaw.a).toVar();
        const roughness = clamp(nrmRaw.a.add(p.w), 0, 1);
        // Unpack and rotate the normal map; its length carries baked AO.
        const n = nrmRaw.xzy.mul(2).sub(1).toVar();
        const aoBase = length(n).mul(2).sub(1).toVar();
        const ao = mix(aoBase.mul(aoBase).mul(p.y).add(float(1).sub(p.y)), float(1), alb.a.mul(alb.a)).toVar();
        const nn = normalize(n).toVar();
        const r = rotate2(nn.xz, cs2).toVar();
        const nxz = vec2(dot(r, pAlign[0]), dot(r, pAlign[1]));
        return { alb, nrm: vec4(nxz.x, nn.y, nxz.y, roughness).toVar(), ao };
    };

    const addWeighted = (mat, s, id, weight) => {
        const p = texParams.element(id);
        mat.albedoHeight.addAssign(s.alb.mul(weight));
        mat.normalRough.addAssign(s.nrm.mul(weight));
        mat.normalMapDepth.addAssign(p.x.mul(weight));
        mat.ao.addAssign(s.ao.mul(weight));
        mat.aoAffect.addAssign(p.z.mul(weight));
        mat.totalWeight.addAssign(weight);
    };

    const dualOn = m.dual_scaling;
    const dualId = Math.min(m.dual_scale_texture, 31);
    const sharpness = 60 * m.blend_sharpness + 4;

    // 2-4 lookups (2-6 with dual scaling) for one corner.
    const accumulate = (baseDdxIn, baseDdyIn, tnb, weight, index, indexPos, control, textureWeight, textureId, iNormal, hIn, vVertex, mat) => {
        // Control map scale. Scaling before projection saves multiplies.
        const controlScale = decodeScale(control).toVar();
        const baseDdx = baseDdxIn.mul(controlScale).toVar();
        const baseDdy = baseDdyIn.mul(controlScale).toVar();
        const iVertex = vVertex.mul(controlScale).toVar();
        const h = hIn.mul(controlScale);
        // The index's position, for detiling.
        const iPos = indexPos.mul(spacing).mul(controlScale).toVar();
        const iUv = iVertex.xz.toVar();
        const iDd = vec4(baseDdx.xz, baseDdy.xz).toVar();
        const align0 = vec2(1, 0).toVar();
        const align1 = vec2(0, 1).toVar();
        if (m.projection) {
            // On steep slopes, textures go sideways (snapped to 45 degrees) instead of stretching.
            If(iNormal.y.lessThanEqual(0.7071067811865475), () => {
                align0.assign(vec2(iNormal.z, iNormal.x.negate()));
                align1.assign(vec2(iNormal.x, iNormal.z));
                // Fast 45 degree snapping, https://iquilezles.org/articles/noatan/
                const xz = round(normalize(iNormal.xz.negate()).mul(1.3065629648763765)).toVar();
                If(abs(xz.x).add(abs(xz.y)).greaterThan(1.5), () => {
                    xz.mulAssign(0.7071067811865475);
                });
                xz.assign(vec2(xz.y.negate(), xz.x));
                iPos.assign(floor(vec2(dot(iPos, xz), h.negate())));
                iUv.assign(vec2(dot(iVertex.xz, xz), iVertex.y.negate()));
                iDd.assign(vec4(dot(baseDdx.xz, xz), baseDdx.y.negate(), dot(baseDdy.xz, xz), baseDdy.y.negate()));
            });
        }
        // Control map rotation, apart from detiling to keep UVs continuous.
        const cAngle = decodeAngle(control);
        const cCs = vec2(cos(cAngle), sin(cAngle)).toVar();
        iUv.assign(rotate2(iUv, cCs));
        iPos.assign(rotate2(iPos, cCs));
        // The overlay's blend is adjusted by the base's normal map, in world space.
        const worldNormal = float(1).toVar();
        const blend = decodeBlend(control).toVar();
        const align = [align0, align1];
        const toWorldY = (n) => tnb[0].y.mul(n.x).add(tnb[1].y.mul(n.y)).add(tnb[2].y.mul(n.z));

        let far = null;
        let farFactor = float(0);
        let farOnly = null;
        if (dualOn) {
            // One texture also sampled at a larger scale far away.
            farFactor = clamp(smoothstep(m.dual_scale_near, m.dual_scale_far, length(vVertex.sub(cameraPosition))), 0, 1).toVar();
            far = { alb: vec4(0).toVar(), nrm: vec4(0).toVar(), ao: float(1).toVar() };
            const f = far;
            If(farFactor.greaterThan(0).and(textureId[0].equal(dualId).or(textureId[1].equal(dualId))), () => {
                const farScale = texScale.element(int(dualId)).x.mul(m.dual_scale_reduction).toVar();
                If(index.z.lessThan(0), () => {
                    farScale.mulAssign(m.tri_scale_reduction);
                });
                const s = sampleTexture(int(dualId), farScale, iUv, iPos, iDd, cCs, align);
                f.alb.assign(s.alb);
                f.nrm.assign(s.nrm);
                f.ao.assign(s.ao);
                // Weighted here when fully far, as the near lookup is skipped.
                If(farFactor.equal(1), () => {
                    const w = select(textureId[0].equal(dualId), textureWeight.x, textureWeight.y);
                    const idWeight = exp2(log2(weight.add(w).add(f.alb.a)).mul(sharpness)).mul(weight);
                    worldNormal.assign(toWorldY(f.nrm.xyz));
                    addWeighted(mat, f, int(dualId), idWeight);
                });
            });
            farOnly = farFactor.equal(1);
        }
        const nearOne = (id, s) => {
            if (far) {
                const f = far;
                If(id.equal(dualId).and(farFactor.greaterThan(0)), () => {
                    s.alb.assign(mix(s.alb, f.alb, farFactor));
                    s.nrm.assign(mix(s.nrm, f.nrm, farFactor));
                    s.ao.assign(mix(s.ao, f.ao, farFactor));
                });
            }
        };

        // 1st texture.
        let first = blend.lessThan(1);
        if (farOnly)
            first = first.and(farOnly.and(textureId[0].equal(dualId)).not());
        If(first, () => {
            const id = textureId[0];
            const s = sampleTexture(id, texScale.element(id).x, iUv, iPos, iDd, cCs, align);
            nearOne(id, s);
            worldNormal.assign(toWorldY(s.nrm.xyz));
            const idWeight = exp2(log2(weight.add(textureWeight.x).add(s.alb.a)).mul(sharpness)).mul(weight);
            addWeighted(mat, s, id, idWeight);
        });
        // 2nd texture.
        let second = blend.greaterThan(0).and(textureId[1].notEqual(textureId[0]));
        if (farOnly)
            second = second.and(farOnly.and(textureId[1].equal(dualId)).not());
        If(second, () => {
            const id = textureId[1];
            const s = sampleTexture(id, texScale.element(id).x, iUv, iPos, iDd, cCs, align);
            nearOne(id, s);
            const idWeight = exp2(log2(weight.add(textureWeight.y).add(s.alb.a.mul(clamp(worldNormal, 0, 1)))).mul(sharpness)).mul(weight);
            addWeighted(mat, s, id, idWeight);
        });
    };

    const singleContour = (thicknessIn, interval, y, yFwidth, wNormal) => {
        // Not on perfectly flat ground.
        const thickness = float(thicknessIn).mul(step(0.0000001, float(1).sub(wNormal.y))).toVar();
        const mi = max(0, thickness.sub(1));
        const ma = max(1, thickness);
        const mx = max(0, float(1).sub(thickness));
        const inv = float(1).div(interval);
        const f = abs(fract(y.add(interval.mul(0.5)).mul(inv)).sub(0.5));
        const df = yFwidth.mul(inv).toVar();
        return clamp(f.sub(df.mul(mi)).div(df.mul(ma.sub(mi)).add(1e-8)), mx, 1);
    };

    // The surface's values, worked out once in the colour node and read by the others.
    const outRoughness = property("float", "terrainRoughness");
    const outAo = property("float", "terrainAo");
    const outNormal = property("vec3", "terrainNormal");

    const surface = Fn(() => {
        const vVertex = positionWorld.toVar();
        const xzDist = length(vVertex.xz.sub(target.xz)).toVar();
        const uv = vVertex.xz.mul(density).toVar();
        const uv2 = uv.mul(texel).add(0.5 * texel).toVar();

        // Derivatives first, while control flow is uniform.
        const baseDdx = dFdx(vVertex).toVar();
        const baseDdy = dFdy(vVertex).toVar();
        // TSL's dFdy is GLSL's (+Y up the screen), the negative of WGSL's dpdy, so the cross
        // product runs the other way from Terrain3D's.
        const flatNormal = normalize(cross(baseDdx, baseDdy)).toVar();
        const uvDdx = dFdx(uv).toVar();
        const uvDdy = dFdy(uv).toVar();
        const yFwidth = fwidth(vVertex.y).toVar();

        // Lookup offsets, ids and blend weights.
        const regionUv = indexUv(uv2);
        const indexId = floor(uv).toVar();
        const weight = min(fract(uv), vec2(1 - 1e-7)).toVar();
        const invert = float(1).sub(weight).toVar();
        const weights = [invert.x.mul(weight.y), weight.x.mul(weight.y), weight.x.mul(invert.y), invert.x.mul(invert.y)].map((w) => w.toVar());

        // index[3] is the (0,0) corner, then (0,1), (1,1), (1,0).
        const index3 = indexCoord(indexId);
        const index = [0, 1, 2].map(() => ({ xy: ivec2(0).toVar(), z: int(-1).toVar() }));
        index.push(index3);
        const offsets = [[0, 1], [1, 1], [1, 0]];
        // Fast path: when the (0,0) corner is two texels inside a region, every sample this cell
        // needs is in the same layer.
        const fast = index3.z.greaterThanEqual(0).and(max(index3.xy.x, index3.xy.y).lessThan(regionSize - 2)).toVar();
        If(fast, () => {
            offsets.forEach(([dx, dz], i) => {
                index[i].xy.assign(index3.xy.add(ivec2(dx, dz)));
                index[i].z.assign(index3.z);
            });
        }).Else(() => {
            offsets.forEach(([dx, dz], i) => {
                const c = indexCoord(indexId.add(vec2(dx, dz)));
                index[i].xy.assign(c.xy);
                index[i].z.assign(c.z);
            });
        });
        const indexPos = [indexId.add(vec2(0, 1)), indexId.add(vec2(1, 1)), indexId.add(vec2(1, 0)), indexId];
        // Extra lookups by index offset, with the fast path.
        const near = (dx, dz) => {
            const i = { xy: ivec2(0).toVar(), z: int(-1).toVar() };
            If(fast, () => {
                i.xy.assign(index3.xy.add(ivec2(dx, dz)));
                i.z.assign(index3.z);
            }).Else(() => {
                const c = indexCoord(indexId.add(vec2(dx, dz)));
                i.xy.assign(c.xy);
                i.z.assign(c.z);
            });
            return i;
        };

        // The effective mip level in region space: when coarse, skip the bilinear blend's lookups.
        const regionMip = log2(max(length(baseDdx.xz), length(baseDdy.xz)).mul(density)).toVar();
        const bilerp = regionMip.lessThan(4).and(index[0].z.greaterThan(-1).or(index[1].z.greaterThan(-1)).or(index[2].z.greaterThan(-1)).or(index3.z.greaterThan(-1))).toVar();

        // Terrain normals from the heightmap.
        const u = float(0).toVar();
        const v = float(0).toVar();
        if (background === 2) {
            // Extra derivatives (the world noise background).
            const nh = noiseHeight(uv2, xzDist).toVar();
            u.addAssign(nh.sub(noiseHeight(uv2.add(vec2(texel, 0)), xzDist)));
            v.addAssign(nh.sub(noiseHeight(uv2.add(vec2(0, texel)), xzDist)));
        }
        const h = [float(0).toVar(), float(0).toVar(), float(0).toVar(), float(0).toVar()];
        h[3].assign(blendedHeight(index3, indexId, [0, 0]));
        h[2].assign(blendedHeight(index[2], indexId, [1, 0]));
        h[0].assign(blendedHeight(index[0], indexId, [0, 1]));
        const indexNormal = [0, 1, 2, 3].map(() => vec3(0, 1, 0).toVar());
        indexNormal[3].assign(normalize(vec3(h[3].sub(h[2]).add(u), spacing, h[3].sub(h[0]).add(v))));
        // The flat world normal, replaced when bilerp is on.
        const wNormal = vec3(indexNormal[3]).toVar();
        indexNormal[0].assign(wNormal);
        indexNormal[1].assign(wNormal);
        indexNormal[2].assign(wNormal);
        h[1].assign(h[3]);

        // Derivatives adjusted for the mipmap bias and the depth blur.
        const bias = mix(float(m.mipmap_bias), float(m.depth_blur + 1), smoothstep(0, 1, xzDist.sub(m.bias_distance).mul(DIV_1024)));
        baseDdx.mulAssign(bias);
        baseDdy.mulAssign(bias);

        // The colour map.
        const colorMap = vec4(...COLOR_MAP_DEF).toVar();
        If(regionUv.z.greaterThan(-1), () => {
            colorMap.assign(texture(tex.color, regionUv.uv).depth(regionUv.z).level(regionMip));
        });

        // Smooth normals and a hand-interpolated colour map, which fixes cross-region artifacts.
        If(bilerp, () => {
            if (linear) {
                colorMap.assign(colorLoad(index[0]).mul(weights[0]).add(colorLoad(index[1]).mul(weights[1])).add(colorLoad(index[2]).mul(weights[2])).add(colorLoad(index3).mul(weights[3])));
            }
            else {
                colorMap.assign(colorLoad(index3));
            }
            h[1].assign(blendedHeight(index[1], indexId, [1, 1]));
            const h4 = blendedHeight(near(1, 2), indexId, [1, 2]).toVar();
            const h5 = blendedHeight(near(2, 1), indexId, [2, 1]).toVar();
            const h6 = blendedHeight(near(2, 0), indexId, [2, 0]).toVar();
            const h7 = blendedHeight(near(0, 2), indexId, [0, 2]).toVar();
            indexNormal[0].assign(normalize(vec3(h[0].sub(h[1]).add(u), spacing, h[0].sub(h7).add(v))));
            indexNormal[1].assign(normalize(vec3(h[1].sub(h5).add(u), spacing, h[1].sub(h4).add(v))));
            indexNormal[2].assign(normalize(vec3(h[2].sub(h6).add(u), spacing, h[2].sub(h[1]).add(v))));
            wNormal.assign(indexNormal[0].mul(weights[0]).add(indexNormal[1].mul(weights[1])).add(indexNormal[2].mul(weights[2])).add(indexNormal[3].mul(weights[3])));
        });

        if (m.flat_terrain_normals)
            wNormal.assign(flatNormal);
        const wTangent = normalize(cross(wNormal, vec3(0, 0, 1))).toVar();
        const wBinormal = normalize(cross(wNormal, wTangent)).toVar();
        const tnb = [wTangent, wNormal, wBinormal];

        // The control pixels: 1-4 lookups.
        const control = [0, 1, 2, 3].map(() => uint(0).toVar());
        control[3].assign(controlLoad(index3));
        for (const i of [0, 1, 2])
            control[i].assign(control[3]);
        If(bilerp, () => {
            for (const i of [0, 1, 2])
                control[i].assign(controlLoad(index[i]));
        });

        // The autoshader: where on (or outside regions), pick textures by slope and height.
        if (m.auto_shader) {
            const autoBlend = clamp(float(m.auto_slope * 2).mul(wNormal.y.sub(1)).add(1).sub(vVertex.y.mul(m.auto_height_reduction * 0.01)), 0, 1);
            const packed = uint(((Math.min(m.auto_base_texture, 31) & 0x1f) << 27) | ((Math.min(m.auto_overlay_texture, 31) & 0x1f) << 22))
                .bitOr(uint(autoBlend.mul(255).add(0.5)).bitAnd(uint(0xff)).shiftLeft(uint(14)))
                .toVar();
            for (let i = 0; i < 4; i++) {
                const isAuto = control[i].bitAnd(uint(1)).equal(uint(1)).or(index[i].z.lessThan(0));
                control[i].assign(select(isAuto, packed, control[i]));
            }
        }

        // Texture ids for each index, and their uninterpolated weights.
        const ids = control.map((c) => [int(bits(c, 27, 0x1f)).toVar(), int(bits(c, 22, 0x1f)).toVar()]);
        const w1 = control.map((c) => float(bits(c, 14, 0xff)).mul(DIV_255).toVar());
        const w0 = w1.map((w) => float(1).sub(w).toVar());
        const tWeights = [0, 1, 2, 3].map((i) => vec2(w0[i], w1[i]).toVar());
        // Interpolated weights: how much of each id there is over the four corners.
        If(bilerp, () => {
            for (let j = 0; j < 4; j++)
                tWeights[j].assign(vec2(0));
            for (let i = 0; i < 4; i++) {
                const a = w0[i].mul(weights[i]).toVar();
                const b = w1[i].mul(weights[i]).toVar();
                for (let j = 0; j < 4; j++) {
                    const eq = (id, other) => select(id.equal(other), float(1), float(0));
                    tWeights[j].addAssign(vec2(a.mul(eq(ids[j][0], ids[i][0])).add(b.mul(eq(ids[j][0], ids[i][1]))), a.mul(eq(ids[j][1], ids[i][0])).add(b.mul(eq(ids[j][1], ids[i][1])))));
                }
            }
        });

        // Every texture's data: 2-4 lookups, 6-12 with bilerp.
        const mat = { albedoHeight: vec4(0).toVar(), normalRough: vec4(0).toVar(), normalMapDepth: float(0).toVar(), ao: float(0).toVar(), aoAffect: float(0).toVar(), totalWeight: float(0).toVar() };
        accumulate(baseDdx, baseDdy, tnb, weights[3], index3, indexPos[3], control[3], tWeights[3], ids[3], indexNormal[3], h[3], vVertex, mat);
        If(bilerp, () => {
            for (const i of [2, 1, 0])
                accumulate(baseDdx, baseDdy, tnb, weights[i], index[i], indexPos[i], control[i], tWeights[i], ids[i], indexNormal[i], h[i], vVertex, mat);
        });

        // Back to the 0-1 range.
        const weightInv = float(1).div(max(mat.totalWeight, 1e-8)).toVar();
        mat.albedoHeight.mulAssign(weightInv);
        mat.normalRough.mulAssign(weightInv);
        mat.normalMapDepth.mulAssign(weightInv);
        mat.ao.mulAssign(weightInv);
        mat.aoAffect.mulAssign(weightInv);

        const normalMap = normalize(mat.normalRough.xzy).mul(0.5).add(0.5).toVar();
        mat.normalMapDepth.mulAssign(clamp(max(length(baseDdx.xz), length(baseDdy.xz)), 1, m.distant_normal_scale));

        // Macro variation: two noise lookups tint the ground.
        if (m.macro_variation) {
            const s1 = m.noise1_scale * 0.1;
            const rot = vec2(Math.cos(m.noise1_angle), Math.sin(m.noise1_angle));
            const n1Uv = rotate2(uv.mul(s1).add(vec2(...m.noise1_offset)), rot);
            const noise1 = texture(tex.noise, n1Uv).grad(rotate2(uvDdx.mul(s1), rot), rotate2(uvDdy.mul(s1), rot)).r;
            const s2 = m.noise2_scale * 0.1;
            const noise2 = texture(tex.noise, uv.mul(s2)).grad(uvDdx.mul(s2), uvDdy.mul(s2)).r;
            const macro = mix(vec3(...m.macro_variation1), vec3(1), noise1).mul(mix(vec3(...m.macro_variation2), vec3(1), noise2));
            mat.albedoHeight.assign(vec4(mat.albedoHeight.rgb.mul(mix(vec3(1), macro, clamp(wNormal.y.add(m.macro_variation_slope), 0, 1))), mat.albedoHeight.a));
        }

        // Wetness: the colour map's alpha, 0-1 to -1..1, as a roughness change.
        const wetness = colorMap.a.mul(-2).add(1);
        const albedo = mat.albedoHeight.rgb.mul(colorMap.rgb).toVar();
        const roughness = clamp(mat.normalRough.a.sub(wetness), 0, 1).toVar();
        const ao = clamp(mat.ao, 0, 1).toVar();
        const normalDepth = float(mat.normalMapDepth).toVar();
        const finalNormalMap = vec3(normalMap).toVar();

        // The debug views (Terrain3D's debug_views and pbr_views).
        if (debug > 0) {
            roughness.assign(0.7);
            ao.assign(1);
            normalDepth.assign(0);
            const ruv = indexCoord(floor(uv));
            const rcontrol = controlLoad(ruv).toVar();
            const palette = (colors, i) => uniformArray(colors.map((c) => new THREE.Vector3(...c)), "vec3").element(int(i));
            const view = DEBUG_VIEWS[debug];
            if (view === "checkered") {
                const w = max(abs(uvDdx), abs(uvDdy)).add(0.01).toVar();
                const i = abs(fract(uv.sub(w.mul(0.5)).div(2)).sub(0.5)).sub(abs(fract(uv.add(w.mul(0.5)).div(2)).sub(0.5))).mul(2).div(w).toVar();
                albedo.assign(vec3(float(0.5).sub(i.x.mul(i.y).mul(0.5)).mul(0.2).add(0.2)));
            }
            else if (view === "grey") {
                albedo.assign(vec3(0.2));
            }
            else if (view === "heightmap") {
                const lo = Math.min(m.heightmap_black_height, m.heightmap_white_height);
                const hi = Math.max(m.heightmap_black_height, m.heightmap_white_height);
                let factor = clamp(vVertex.y.sub(lo).div(Math.max(hi - lo, 1e-6)), 0, 1);
                if (m.heightmap_white_height < m.heightmap_black_height)
                    factor = float(1).sub(factor);
                albedo.assign(vec3(smoothstep(0, 1, factor)));
            }
            else if (view === "jaggedness") {
                const hl = (dx, dz) => heightLoad(indexCoord(indexId.add(vec2(dx, dz)))).toVar();
                const [j0, j1, j2, j3, j4, j5] = [hl(0, 1), hl(1, 1), hl(1, 0), hl(0, 0), hl(2, 0), hl(0, 2)];
                const n0 = normalize(vec3(j0.sub(j1), spacing, j0.sub(j5)));
                const n1 = normalize(vec3(j2.sub(j4), spacing, j2.sub(j1)));
                const n2 = normalize(vec3(j3.sub(j2), spacing, j3.sub(j0))).toVar();
                const jag = max(length(n2.sub(n1)), length(n2.sub(n0)));
                albedo.assign(vec3(jag.pow(8).add(0.01)));
            }
            else if (view === "autoshader") {
                albedo.assign(vec3(select(rcontrol.bitAnd(uint(1)).equal(uint(1)).or(ruv.z.lessThan(0)), float(1), float(0))));
                roughness.assign(1);
            }
            else if (view === "control_texture") {
                const colors = [
                    [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 0], [0.2, 0, 0], [0, 0.2, 0],
                    [0, 0, 0.35], [0.2, 0, 0.2], [0, 0.2, 0.2], [0.2, 0.2, 0], [0.1, 0, 0], [0, 0.1, 0], [0, 0, 0.15], [0.1, 0, 0.1],
                    [0, 0.1, 0.1], [0.1, 0.1, 0], [0.2, 0.05, 0.05], [0.1, 0.3, 0.1], [0.05, 0.05, 0.2], [0.1, 0.05, 0.2], [0.05, 0.15, 0.2], [0.2, 0.2, 0.1],
                    [1, 1, 1], [0.5, 0.5, 0.5], [0.35, 0.35, 0.35], [0.25, 0.25, 0.25], [0.15, 0.15, 0.15], [0.1, 0.1, 0.1], [0.05, 0.05, 0.05], [0.0125, 0.0125, 0.0125],
                ];
                const b = float(bits(rcontrol, 14, 0xff)).mul(DIV_255);
                const over = select(length(fract(uv).sub(0.5)).lessThan(b.mul(0.45).add(0.1)), float(1), float(0));
                albedo.assign(mix(palette(colors, bits(rcontrol, 27, 0x1f)), palette(colors, bits(rcontrol, 22, 0x1f)), over));
                roughness.assign(1);
            }
            else if (view === "control_blend") {
                const auto = m.auto_shader ? select(rcontrol.bitAnd(uint(1)).equal(uint(1)).or(ruv.z.lessThan(0)), float(1), float(0)) : float(0);
                albedo.assign(vec3(float(bits(rcontrol, 14, 0xff)).mul(DIV_255)).mul(float(1).sub(auto)).add(vec3(0.2, 0, 0).mul(auto)));
                roughness.assign(1);
            }
            else if (view === "control_angle") {
                const colors = [
                    [1, 0.2, 0], [0.8, 0, 0.2], [0.6, 0, 0.4], [0.4, 0, 0.6], [0.2, 0, 0.8], [0.1, 0.1, 0.8], [0, 0.2, 0.8], [0, 0.4, 0.6],
                    [0, 0.6, 0.4], [0, 0.8, 0.2], [0, 1, 0], [0.2, 1, 0], [0.4, 1, 0], [0.6, 1, 0], [0.8, 0.6, 0], [1, 0.4, 0],
                ];
                albedo.assign(palette(colors, bits(rcontrol, 10, 0xf)));
                roughness.assign(1);
            }
            else if (view === "control_scale") {
                const colors = [[0.5, 0.5, 0.5], [0.675, 0.25, 0.375], [0.75, 0.125, 0.25], [0.875, 0, 0.125], [1, 0, 0], [0, 0, 1], [0, 0.166, 0.833], [0.166, 0.333, 0.666]];
                albedo.assign(palette(colors, bits(rcontrol, 7, 0x7)));
                roughness.assign(1);
            }
            else if (view === "colormap") {
                albedo.assign(colorMap.rgb);
            }
            else if (view === "roughmap") {
                albedo.assign(vec3(colorMap.a));
            }
            else if (view === "texture_albedo") {
                albedo.assign(mat.albedoHeight.rgb);
            }
            else if (view === "texture_height") {
                albedo.assign(vec3(mat.albedoHeight.a));
            }
            else if (view === "texture_normal") {
                albedo.assign(normalize(mat.normalRough.xzy).mul(0.5).add(0.5));
            }
            else if (view === "texture_roughness") {
                albedo.assign(vec3(mat.normalRough.a));
            }
            else if (view === "texture_ao") {
                albedo.assign(vec3(mat.ao));
            }
            else if (view === "lod") {
                // A colour per clipmap ring, darker where vertices morph.
                const colors = [[0.9, 0.2, 0.2], [0.9, 0.6, 0.1], [0.85, 0.85, 0.2], [0.2, 0.8, 0.3], [0.2, 0.7, 0.9], [0.3, 0.35, 0.9], [0.7, 0.3, 0.9], [0.9, 0.9, 0.9]];
                albedo.assign(palette(colors, clamp(lodInfo.x, 0, 7)).mul(float(1).sub(lodInfo.y.mul(0.55))));
            }
            finalNormalMap.assign(vec3(0.5, 0.5, 1));
        }

        // Overlays.
        if (m.show_slope) {
            const slope = degrees(acos(clamp(wNormal.y, -1, 1))).toVar();
            const softness = 12;
            const intensity = smoothstep(m.slope_angle_low - softness * 0.5, m.slope_angle_low + softness * 0.5, slope);
            const ramp = smoothstep(m.slope_angle_high - softness * 0.5, m.slope_angle_high + softness * 0.5, slope);
            albedo.mulAssign(mix(vec3(1), mix(vec3(1, 0.835, 0), vec3(1, 0, 0), ramp), intensity));
        }
        if (m.show_contours) {
            const interval = float(Math.max(m.contour_interval, 0.01));
            const indexLine = singleContour(2, interval, vVertex.y, yFwidth, wNormal);
            const interLine = singleContour(1.2, interval.mul(0.2), vVertex.y, yFwidth, wNormal);
            const contrib = max(float(1).sub(indexLine), float(1).sub(interLine).mul(0.8));
            albedo.assign(mix(albedo, vec3(0), contrib.mul(0.8)));
        }
        if (m.show_vertex_grid) {
            const line = 0.05;
            const distance = clamp(float(1).sub(length(cameraPosition.sub(vVertex)).div(300)), 0, 1).toVar();
            const mul = select(fmod(uv.x.add(line * 0.5), 1).lessThan(line).or(fmod(uv.y.add(line * 0.5), 1).lessThan(line)), distance.mul(0.5), float(0));
            const add = select(fmod(uv.x.add(line * 2), 1).lessThan(line * 4).and(fmod(uv.y.add(line * 2), 1).lessThan(line * 4)), distance.mul(0.15), float(0));
            albedo.assign(albedo.mul(float(1).sub(mul)).add(add));
        }
        if (m.show_region_grid) {
            const r = uv.mul(texel).toVar();
            const w = fwidth(r).mul(1.5).toVar();
            const g = abs(fract(r.add(0.5)).sub(0.5)).toVar();
            const s = smoothstep(vec2(0), w, g).toVar();
            albedo.assign(mix(albedo, vec3(0.9, 0.3, 0.1), float(1).sub(min(s.x, s.y))));
        }

        // The final normal: the normal map applied with its depth, as Godot does.
        const nmXy = finalNormalMap.xy.mul(2).sub(1).toVar();
        const nm = vec3(nmXy, sqrt(max(0, float(1).sub(dot(nmXy, nmXy))))).toVar();
        const normal = normalize(mix(wNormal, wTangent.mul(nm.x).add(wBinormal.mul(nm.y)).add(wNormal.mul(nm.z)), normalDepth));
        outRoughness.assign(max(roughness, 0.045));
        outAo.assign(ao);
        outNormal.assign(normalize(cameraViewMatrix.mul(vec4(normal, 0)).xyz));
        return vec4(albedo, 1);
    })();

    const material = new THREE.MeshStandardNodeMaterial();
    material.name = "Terrain";
    material.positionNode = positionNode;
    material.colorNode = surface;
    material.roughnessNode = outRoughness;
    material.metalnessNode = float(0);
    material.normalNode = outNormal;
    material.aoNode = outAo;
    // Terrain3D's specular (raised by wetness, lowered facing away from the sun) isn't carried
    // over: three's standard material keeps the default, F0 0.04 (Terrain3D's specular 0.5).
    return { material, target };
}
