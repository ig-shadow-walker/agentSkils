# Three.js Integration

Use this after `threejs-3d-generator` generates or post-processes a model.

## Preferred Outputs

- Three.js runtime: GLB/PBR model first.
- Animation/game-engine interchange: FBX when needed, then convert/import carefully.
- Quads: FBX only; GLB holds triangles.
- 3D print only: STL or 3MF, not for textured game runtime.
- Apple AR: USDZ.

## Import Pattern

Use `GLTFLoader` (wire `DRACOLoader` / `MeshoptDecoder` when models use Draco or meshopt compression):

```ts
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader();
const draco = new DRACOLoader();
draco.setDecoderPath('/draco/'); // optional: only when Draco-compressed GLBs are used
loader.setDRACOLoader(draco);
loader.setMeshoptDecoder(MeshoptDecoder);

const gltf = await loader.loadAsync('/assets/models/asset/model.glb');
scene.add(gltf.scene);
```

For animation:

```ts
const mixer = new THREE.AnimationMixer(gltf.scene);
const action = mixer.clipAction(gltf.animations[0]);
action.play();

// in loop
mixer.update(deltaSeconds);
```

Animation intake notes:

- `tool animate` and `character` return ONE GLB with every clip in it, in the order asked for. The names (`NlaTrack`, `NlaTrack.001`, …) carry no meaning: match clips to animations by position, rename them after load (`clip.name = 'walk'`), then select by your own names.
- Log `gltf.animations.map(c => `${c.name} ${c.tracks.length} tracks`)` after load. A healthy humanoid clip drives many bones; clips with only a handful of tracks mean the skeleton was poor — fix the rig, not the runtime.
- Do NOT strip or neutralize twist-bone tracks (`UpperarmTwist`, `ForearmTwist`, …) when a skeleton has them: much of the limb is skinned to the twist bones, and removing their tracks collapses the limbs into the torso.
- Prefer turning a clip into an in-place one at import over asking for it with `--in-place`, and do it precisely:
  - Touch ONLY the top root bone's position track (`Root.position`). Clips can carry position tracks on every bone; filtering Hip/Pelvis or pattern-matching broadly collapses the skeleton into a hunch.
  - Zero the HORIZONTAL components only — keep Y. Vertical root motion IS the animation for jumps (and the bob in gaits); deleting the whole track turns a jump into grounded hand-waving.

```ts
for (const clip of clips) {
  for (const tr of clip.tracks) {
    if (tr.name !== 'Root.position') continue;
    const v = tr.values, x0 = v[0], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
  }
}
```

FBX intake specifics (a rig or animation asked for with `--out-format fbx`, or a clip from elsewhere):

- `FBXLoader` lives at `three/addons/loaders/FBXLoader.js` and imports `fflate`; bundler projects get it from npm automatically, but import-map/CDN pages must map it (e.g. `"fflate": "https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js"`).
- `FBXLoader` can emit a take twice under different node-path prefixes (`Armature.001|walk` and `Armature|Armature.001|walk`). Keep the one with the SHALLOWER path (fewer `|` segments); the deep one's tracks bind incorrectly.
- Play the clips otherwise untouched, apart from the single root-position strip above.
- FBXLoader produces Phong materials (darker than GLB PBR). For final art parity, convert FBX→GLB offline (Blender import/export or FBX2glTF) — the corrected animation survives conversion.
- A rig made with `--bones mixamo` (or `unity`, `unreal`, `vrm`, `actorcore`) is for clips from elsewhere (Mixamo, custom libraries) — retarget those in a DCC tool or at runtime with `SkeletonUtils.retargetClip`, and expect to supply bone-name mappings and check bind-pose orientation when skeleton conventions differ.

### Mixamo FBX → Blender Z-Up GLB Hips Bind Compensation

Blender-exported GLBs frequently have an armature rotation of `+90° X` compensated by a `Hips` bind quaternion of `-90° X` (`~[-0.707, 0, 0, 0.707]`), whereas Y-up Mixamo FBX clips author `Hips.quaternion` assuming a `0°` identity bind pose. Copying raw FBX `Hips.quaternion` tracks onto such a GLB flips the character **90° face-down horizontal** and twists crossfades. Fix it once during clip retargeting by premultiplying every `Hips` quaternion keyframe by the target skeleton's `hipsBindQuat`:

```ts
const hipsBindQuat = targetHipsBone.quaternion.clone(); // e.g., -90° around X
const qRaw = new THREE.Quaternion();
const qFixed = new THREE.Quaternion();
const v = hipsQuatTrack.values;
for (let i = 0; i < v.length; i += 4) {
  qRaw.set(v[i], v[i + 1], v[i + 2], v[i + 3]);
  qFixed.copy(hipsBindQuat).multiply(qRaw);
  v[i] = qFixed.x; v[i + 1] = qFixed.y; v[i + 2] = qFixed.z; v[i + 3] = qFixed.w;
}
```

### Detached Submesh / Cloth `vertexColors` Black-Mesh Trap

DCC exports (especially cloaks, skirts, or vertex-painted weight masks) often include a `COLOR_0` attribute filled with black or pin weights. Three.js enables `material.vertexColors` automatically when `COLOR_0` is present, turning the mesh pitch black under PBR lighting. Inspect imported meshes and clear `mat.vertexColors = false; mat.needsUpdate = true;` whenever `COLOR_0` is a weight/mask channel rather than authored albedo tint.

## Asset Intake Checklist

Inspect before shipping:

- File size.
- Triangle count.
- Mesh count.
- Material count.
- Texture count and texture dimensions.
- PBR material behavior under the game lighting rig.
- Scale in meters: generated models come at a scale of their own, so size them to the game.
- Pivot/origin and bounds.
- Collision proxy separate from detailed mesh.
- Animation clip names, durations, root motion, and in-place behavior.
- Mobile memory/performance impact.

## Performance Discipline

- Give `--faces` when making a model, or run `tool retopo`, for browser/mobile budgets; shrink textures with `tool convert --texture-size`.
- Prefer one high-fidelity hero asset plus instanced/procedural supporting detail over many unique heavy models.
- Keep textures compressed or reasonably sized.
- Clone carefully. Share geometry/materials when possible.
- Dispose loaded assets when leaving scenes.
- Run renderer diagnostics after importing: calls, triangles, geometries, textures, materials, file sizes.

## Common Fixes

- Model too large/small: normalize bounds in an asset wrapper group.
- Wrong orientation: set a wrapper rotation, or `tool convert --orientation`.
- Animations move out of place: keep exported root motion intact, then strip only horizontal root-position components in code as shown above.
- Too heavy: `tool retopo` to a lower count, a smaller `tool convert --texture-size`, or make it again with fewer `--faces`.
- Materials too dark/bright: check color space, tone mapping, environment, and light exposure.
- Collision too complex: build primitive proxies in Three.js and keep the generated mesh visual-only.
