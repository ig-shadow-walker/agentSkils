# Debugging and profiling (three.js)

Adapted from threejs-game-skills' debug playbook (MIT), for `WebGPURenderer` and z3d's tools.

## Symptom, then first check

| Symptom | Likely cause | First check |
| --- | --- | --- |
| Black screen only with bloom on, or only at one angle or effect | an invalid pixel (NaN): a fractional `pow` of a negative number, normalising a zero vector, 0/0 in a shader, spreading through bloom | turn bloom off (`vfxPost(game, { bloom: false })`); in your TSL, `pow(max(x, 0.0001), p)`, `x.mul(x)` for squares, guarded `normalize` |
| Glow ignores emissive above 1, or bloom washes out walls | the threshold too low, or post-processing that isn't reading the HDR scene | z3d's `vfxPost` blooms the HDR pass above 1.0; raise the threshold before lowering emissive |
| Blank picture, only the HUD shows | nothing drawn: no camera in view, an exception before the first frame, a pipeline without a scene pass | `z3d call z3d.hello` (backend), `.z3d/background.log` for exceptions, `z3d query Mesh`, `z3d shot --from 0,20,20 --at 0,0,0` |
| An imported model's part renders black or oddly tinted | a vertex-colour attribute (`COLOR_0`) that isn't colour, read as colour | the mesh's `geometry.attributes.color`; set the material's `vertexColors = false` |
| A character flips 90° or spins on a retargeted clip | the model's bind pose differs from the clip's (Blender's Z-up, a clip from another rig) | correct the hips' rotation once when loading; check walking in a picture sequence |
| Pointer input dead over part of the game | an HTML layer over the canvas swallowing pointer events | `pointer-events: none` on the HUD's layers, `auto` only on its controls (z3d-threejs-ui) |
| Works on WebGPU, wrong on WebGL2 | a compute shader or another WebGPU-only feature | `[web] renderer = "webgl2"` in z3d.toml and compare; give it a WebGL2 way or require WebGPU |
| Fine in a window, slow headless | the headless browser draws differently; its frame times aren't a player's | frame times only from a window (`z3d run`, `z3d profile`); headless draw calls and triangles do count |
| A playtest passes once, not twice | `Math.random`, `performance.now()`, `setTimeout`, CSS timing, or work in changing order | `z3d playtest <file> --twice` lists what differs |

## Triage

1. Reproduce it the way the person did; write it as a playtest when you can.
2. Read the errors: `z3d check` (TypeScript with file, line and column, then the game starting),
   then `.z3d/background.log` (the browser's console, failed loads with their address).
3. Make sure the game you're looking at is the code you changed (z3d restarts its background game
   when code changes and says so).
4. Find the owning part: renderer and post-processing, scene, camera, the tick, effects, assets,
   sound, input, physics, the HUD and CSS, paths.
5. Fix the cause there; rerun the exact path that broke, and the playtests around it.

## A blank or wrong picture, in order

1. **Page and canvas:** the canvas exists and has a size; nothing in the HTML covers it.
2. **Renderer and loop:** `z3d call z3d.hello` says webgpu or webgl2; no exception in the log; the
   game started (`Game.create` awaited, `game.start()` called once).
3. **Post-processing:** `game.pipeline` has a scene pass and reaches the screen; bloom isn't
   blacked out by an invalid pixel.
4. **Camera and scene:** a sane aspect (z3d's `Game` keeps it), `near` and `far`, objects in view
   at the expected scale (`z3d shot --from 0,20,20 --at 0,0,0` looks from anywhere, the camera put
   back after), background and fog not hiding things.
5. **Materials and light:** lights and an environment for metal and glossy surfaces;
   `opacity`, `transparent`, `side`, `depthWrite`, `vertexColors` as intended.
6. **Resizing:** z3d's `Game` handles the canvas, renderer and camera; post-processing of your own
   follows the renderer's size.

## Assets

Paths relative from `public/` (`models/ship.glb`) · the loader from `three/addons/...` · glTF's
external buffers and textures next to it · textures' colour space and `flipY` · loading before
`game.start()` (or a loading state the HUD shows) · freeing replaced assets (`dispose`). For
imported models: file size, Draco or meshopt decoders when compressed, scale, pivot, bounds,
texture sizes, material count, clip names.

## Sound

Files at their paths with the right type · the `AudioContext` resumed after the player's first
input · decoding failures reported, not silent (z3d-threejs-audio's `Sound.load`) · sounds on
events, not every frame · music and ambience stop on pause, restart and leaving · volume reaches
every bus · switching tabs doesn't stack duplicate sources.

## The tick, animation, physics

Seconds, not milliseconds · the clock's clamp for stalled tabs (z3d's does) · physics on a fixed
step · `AnimationMixer.update(time.delta)` in a system · state changes that stop updates or
restart timers · collision shapes against meshes · fast things tunnelling · restart cleaning up
things, listeners, timers, effects and bodies · clips bound to the right root.

## Input and phones

Keyboard focus, and `preventDefault` only on bound keys (z3d's input does) · pointer capture,
release and cancel on touch controls · `touch-action: none` on the canvas (the template has it) ·
page scroll stealing gestures · the pixel ratio making controls tiny or the GPU hot · safe areas ·
rotating the phone · keyboard and gamepad still working after touch controls were added.

## Profiling, in order

1. Fix the scenario: window size, pixel ratio, the moment in the game, what the camera sees.
2. Baseline: `z3d profile` in a window (`z3d run`): frame times, the game's update, the render
   call on the CPU, draw calls and triangles. Headless gives draw calls and triangles only.
3. Name the bottleneck: the game's code (update), draw calls (too many separate meshes and
   materials), fill (overdraw: transparent layers, post-processing, the pixel ratio), vertices
   (triangles, dense shadows), memory (textures, render targets, things never freed), the
   download (`z3d build --target web` prints the size).
4. Change one thing; measure the same scenario again; check pictures and playtests for damage.

Biggest wins first, usually: `InstancedMesh` for repeats · shared geometries, materials and
textures · pools for effects, bullets, pickups and debris · culling and `LOD` for the world ·
a lower pixel ratio · cheaper shadows (fewer casters, smaller maps, contact planes) · fewer
post-processing passes · smaller, compressed textures with mipmaps · nothing allocated per
frame · simpler colliders, sleeping bodies · freeing what's removed (`dispose`). Try those
before cutting what makes the hero readable.

## Mistakes

Guessing without reproducing · profiling headless frame times · cutting detail before checking
the pixel ratio, post-processing, shadows, instancing and culling · fixing CSS when the camera's
aspect is the bug · touch controls without cancel handling · ignoring console errors because the
picture looks fine · shipping a model without checking its scale, collision, clips, texture
memory and phone cost.
