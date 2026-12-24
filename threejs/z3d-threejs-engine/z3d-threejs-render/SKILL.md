---
name: z3d-threejs-render
description: How a three.js game made with z3d looks and how fast it draws - WebGPURenderer with its WebGL2 fallback, materials and TSL node materials, lighting, shadows and environment light, loading glTF models, instancing, post-processing with RenderPipeline (bloom and the like), tone mapping, budgets and frame times, the art direction and the 10-category visual scorecard. Use for graphics, art style, shaders, models, lighting, post-processing, slow frames, or making the game look premium.
---

# Rendering and art (three.js)

## References

| File | Read it when |
| --- | --- |
| `references/art.md` | an art pass: direction, shapes and world kits in three.js, organising the art, light, LOD, budgets, imported models, and the visual scorecard (with three reference pictures) |
| `references/materials.md` | surfaces and shaders: materials by role, glass, TSL rims, scrolling panels, wind, dissolve, a gradient sky, finishing, cheap tricks |

Read art.md before saying anything is premium.

## The renderer

- `game.renderer` is three.js's `WebGPURenderer`: WebGPU where the browser has it, WebGL2
  otherwise, from the same code. `z3d call z3d.hello` says which is drawing.
- Write materials and shaders in TSL (`three/tsl`): they compile to WGSL for WebGPU and GLSL for
  WebGL2. Compute shaders work on WebGPU only: anything built on them needs another way for
  WebGL2, or the game says it needs WebGPU.
- Check the fallback while developing: `[web] renderer = "webgl2"` in z3d.toml, then `z3d shot`;
  set it back to `"auto"` after.
- Shadows are on (`renderer.shadowMap.enabled`); each light and mesh opts in (`castShadow`,
  `receiveShadow`). Tone mapping is ACES filmic.

## Doing common things

1. A material that moves, driven by the game's clock (not TSL's `time`, which follows the wall
   clock and breaks playtests):
   ```ts
   import * as THREE from "three/webgpu";
   import { color, mix, positionLocal, sin, uniform } from "three/tsl";
   import type { Game } from "../z3d";

   export function pulsingCore(game: Game): THREE.Mesh {
     const clock = uniform(0);
     const glow = uniform(1);
     game.each((time) => {
       clock.value = time.elapsed;
     });
     const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.35, metalness: 0.2 });
     const wave = sin(positionLocal.y.mul(10).add(clock.mul(4))).mul(0.5).add(0.5);
     material.colorNode = mix(color(0x1b4dff), color(0x9fe8ff), wave);
     material.emissiveNode = color(0x3fa0ff).mul(wave).mul(glow);
     const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 2), material);
     core.name = "Core";
     game.scene.add(core);
     return core;
   }
   ```
2. Light that models shapes: a key light with shadows, sky fill, and environment light for
   reflections. Outdoors, z3d's `setSky(game.scene, { sky, horizon, ground, intensity })` is the
   sky fill, the reflections and the background in one (as the engine's `SkyLight`), in place of
   the hemisphere light and room environment below. Indoors:
   ```ts
   import * as THREE from "three/webgpu";
   import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
   import type { Game } from "../z3d";

   export function lightScene(game: Game): void {
     const sun = new THREE.DirectionalLight(0xfff1dd, 2.5);
     sun.name = "Sun";
     sun.position.set(6, 10, 4);
     sun.castShadow = true;
     sun.shadow.mapSize.set(2048, 2048);
     sun.shadow.camera.left = sun.shadow.camera.bottom = -12;
     sun.shadow.camera.right = sun.shadow.camera.top = 12;
     game.scene.add(sun);
     game.scene.add(new THREE.HemisphereLight(0xbcd2ff, 0x2a2622, 0.6));
     const environment = new THREE.PMREMGenerator(game.renderer);
     game.scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture;
     game.scene.environmentIntensity = 0.5;
   }
   ```
3. A model (glTF, in `public/models/`):
   ```ts
   import * as THREE from "three/webgpu";
   import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
   import type { Game } from "../z3d";

   export async function loadShip(game: Game): Promise<THREE.Object3D> {
     const gltf = await new GLTFLoader().loadAsync("models/ship.glb");
     const ship = gltf.scene;
     ship.name = "Ship";
     ship.traverse((part) => {
       part.castShadow = true;
     });
     game.scene.add(ship);
     return ship;
   }
   ```
   Load models before `game.start()` (`await` them in `src/main.ts`), so playtests' first
   steps see them.
4. Glow with bloom, through the game's post-processing:
   ```ts
   import * as THREE from "three/webgpu";
   import { pass } from "three/tsl";
   import { bloom } from "three/addons/tsl/display/BloomNode.js";
   import type { Game } from "../z3d";

   export function addBloom(game: Game): void {
     const scene = pass(game.scene, game.camera);
     const picture = scene.getTextureNode("output");
     const pipeline = new THREE.RenderPipeline(game.renderer);
     // Strength, radius, threshold: only what's brighter than the threshold glows.
     pipeline.outputNode = picture.add(bloom(picture, 0.35, 0.25, 0.9));
     game.pipeline = pipeline;
   }
   ```
   `three/addons/tsl/display/` has more: outlines, FXAA and SMAA, depth of field, film grain,
   colour grading (LUTs), ambient occlusion (GTAO), pixelation, chromatic aberration.
5. Many copies of one thing (rocks, lights, debris): one `InstancedMesh` with a matrix each,
   not hundreds of meshes:
   ```ts
   import * as THREE from "three/webgpu";
   import type { Game } from "../z3d";

   export function scatterRocks(game: Game, count: number): THREE.InstancedMesh {
     const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.3), new THREE.MeshStandardMaterial({ color: 0x6b6460, roughness: 0.9 }), count);
     rocks.name = "Rocks";
     const place = new THREE.Matrix4();
     for (let i = 0; i < count; i++) {
       const size = game.random.range(0.5, 1.6);
       place.compose(
         new THREE.Vector3(game.random.range(-10, 10), 0.1, game.random.range(-10, 10)),
         new THREE.Quaternion().setFromEuler(new THREE.Euler(0, game.random.range(0, Math.PI * 2), 0)),
         new THREE.Vector3(size, size * 0.7, size),
       );
       rocks.setMatrixAt(i, place);
     }
     rocks.instanceMatrix.needsUpdate = true;
     game.scene.add(rocks);
     return rocks;
   }
   ```

## Inspect and check

- `z3d shot` at every target size, and look at it; its measurements flag flat or murky scenes.
- `z3d profile` on a window (`z3d run`, then play to the busiest moment): frame times, the
  game's update and the render call. Headless numbers aren't a player's.
- `z3d profile` reports the last frame's draw calls and triangles too, post-processing
  included (also as `game.drawCalls` and `game.triangles`); headless, they're accurate even
  though the frame times aren't. Compare them with the budgets in `references/art.md`.

## Pitfalls

- TSL's `time` follows the wall clock: drive animated materials with a `uniform` set from
  `time.elapsed`, or pictures and playtests won't repeat.
- A new material per object (`new MeshStandardMaterial` in a loop) costs a draw call and a
  shader each: share materials by role.
- `camera.fov` changes need `camera.updateProjectionMatrix()`.
- Post-processing replaces the normal draw: set `game.pipeline`, and keep a scene pass in it.
- Emissive above 1 only glows with bloom in the pipeline; without bloom, glow is just colour.
- Fog (`scene.fog`) and darkness flatten pictures: check contrast in `z3d shot`'s measurements.
