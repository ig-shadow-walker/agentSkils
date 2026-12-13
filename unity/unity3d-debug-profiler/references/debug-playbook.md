# Debug and profile playbook

Ordered triage for black or wrong pictures, runtime errors, assets and audio, animation, physics and input failures,
mobile bugs, build-only failures, and performance work in a Unity game.

Contents: symptom table · triage order · black or wrong picture · assets · audio · loop, animation, physics · input
and mobile · works in the Editor, breaks elsewhere · profiling order · optimisations · the counters · what to ask the
user to open · recurring mistakes.

## Symptom → likely root cause → first check

Scan this table before any deep debugging. These rows account for most stubborn failures.

| Symptom | Likely root cause | First check |
| --- | --- | --- |
| Game view is black, no errors | No enabled camera, a camera drawing into a Render Texture, a culling mask or clip planes that exclude everything, a camera inside or behind geometry, a full-screen UI panel, or a camera whose position became NaN | `capture_view` scene beside game; the "Cameras" line of the scene audit; `inspect_gameobject` on the camera; add TransformGuard |
| Screen goes black only when bloom is on, or when one effect or angle comes into view | **HDR NaN blackout**: a custom shader's `pow(x, y)` with `x <= 0` (even `pow(negative, 2.0)`), `normalize` of a zero vector, `sqrt` of a negative, or `0/0`. One bad pixel spreads through the bloom chain to the whole frame | Turn post-processing off on the camera: if the picture returns, it is a NaN. Tick **Stop NaNs** on the camera as a stopgap, then fix the shader: `pow(max(x, 1e-4), p)` or `x * x`, `SafeNormalize`, `max(x, 0)` before `sqrt` |
| Bloom ignores bright emissive surfaces, or lowering the threshold washes out the walls | **Colours clamped to 0–1**: HDR is off in the pipeline asset or on the camera, or the emissive colour's intensity is not above 1 | Enable HDR (URP asset ▸ Quality ▸ HDR; camera ▸ Output ▸ HDR). Give emissive colours an HDR intensity above 1 and keep the bloom threshold at 1 or a little over (about 1.05) so only they glow |
| Objects are pink or magenta | The material's shader belongs to another render pipeline, failed to compile, or is missing | The "Materials" lines of the scene audit name the objects and shaders; `console_logs` for shader errors. Give them this pipeline's shader or run the pipeline's material converter |
| Soft particles have hard edges, a depth-fade or refraction effect shows nothing or garbage | The effect samples the camera's depth or colour texture, and that texture is not being made: **Depth Texture** / **Opaque Texture** are off in the URP asset (or overridden off on the camera). Or a custom pass reads the target it is writing | Turn the texture on in the URP asset the active quality level uses. In a custom pass, copy to a temporary target first, never sample the one being drawn into |
| One part of an imported model renders black or dark while the rest is lit | Missing or flipped normals, no tangents under a normal map, a mirrored (negative) scale, or a shader multiplying by vertex colours the mesh carries by accident | Put a default Lit material on it: if it lights correctly, it is the material. Otherwise the model's import settings: Normals ▸ Calculate, Tangents ▸ Calculate |
| A character lies face down, or spins, when an animation clip plays | The clip was made for a different skeleton or bind pose than the model: a Humanoid clip on a Generic rig (or the reverse), an Avatar that did not configure, or a root with a 90° axis-conversion rotation the clip does not expect | Both the model and the clip's source: Rig ▸ Animation Type the same (Humanoid for retargeting) with a valid Avatar. Then the clip's Root Transform Rotation (Bake Into Pose, Based Upon Original) |
| Clicks, drags or camera look are dead over part of the screen | An invisible UI graphic with **Raycast Target** on (often a full-screen panel or a faded-out screen) is swallowing the pointer | Turn Raycast Target off on everything that is not a control; give hidden screens a CanvasGroup with Blocks Raycasts off |
| No input at all, and an InvalidOperationException every frame | The script reads `UnityEngine.Input` but only the Input System package is active (or the reverse: `Keyboard.current` is null) | The facts' active input handling; the audit's first line. Read input for the backend that is active, or guard both with `#if ENABLE_INPUT_SYSTEM` |
| Nothing moves | `Time.timeScale` left at 0 by a pause or a hit-stop; a script that threw in `Awake`/`Start` and never finished setting up; a kinematic or fully constrained Rigidbody; an inactive object | `console_logs` for the first exception of the run; log `Time.timeScale`; `inspect_gameobject` on the thing that should move |
| An object falls through the floor or passes through walls | No collider, a trigger collider, a non-convex MeshCollider on a moving body, a body moved by `transform.position` instead of through its Rigidbody, a fast body on Discrete collision, the layer collision matrix, or a spawn that overlaps | The "Physics" lines of the scene audit; then how the script moves it |
| Movement judders although the frame rate is fine | The camera follows in `Update` while its target moves in `FixedUpdate`; a Rigidbody with Interpolate off; physics forces applied in `Update`; an object moved by both its transform and its Rigidbody | Move the follow to `LateUpdate`, turn Interpolate on for the followed body, and move bodies only in `FixedUpdate` |
| Works on the first play, wrong on the second; or wrong only in the agent's play tests | **Static state with domain reload off**: static singletons, events and lists keep the last run's values, including references to destroyed objects | The audit's "Enter Play Mode" line. Reset every static in a `[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]` method, and unsubscribe from static events in `OnDisable` |
| NullReferenceException, MissingReferenceException, UnassignedReferenceException | An Inspector field never assigned, `Awake`/`Start` order between two scripts, an object destroyed while something still holds it (an event not unsubscribed, a reference cached across a scene load), `GetComponent` on the wrong object | The top stack frame `console_logs` gives; `inspect_gameobject` on that component for empty fields |
| A hitch every few seconds | The garbage collector, fed by per-frame allocations: string building, LINQ, `GetComponents` arrays, boxing, new lists, closures, constant Instantiate and Destroy | SlowFrameLogger says "the garbage collector ran"; PerfProbe's garbage line shows bytes per frame. Find the allocator with the Profiler's GC Alloc column |
| A hitch the first time an effect, enemy or sound appears | First use: a shader variant compiling, a heavy prefab instantiated, a synchronous load, an audio clip decompressing | Instantiate it once off screen during loading, pool it, load it asynchronously, set the clip to load in the background |
| Memory climbs with every restart or level | Runtime materials never destroyed (`renderer.material` makes a copy each time it is first read), generated meshes, textures and Render Textures, DontDestroyOnLoad objects made twice, event subscriptions, static collections | LeakCheck: it names what grew |
| Works in the Editor, broken in a build | See "Works in the Editor, breaks elsewhere" below | The audit's "Build Settings" and "Build" lines |
| Frame rate is fine in a build and poor in the Editor (or in a play test) | The Editor's own cost: an open Scene view drawing the world a second time, gizmos, an Inspector on a busy object, the Profiler recording deep | Compare like with like; PerfProbe's "where" line says where a number was taken. Measure a Development build before optimising |

## Triage order

1. Reproduce it with the exact scene and steps the user used.
2. Capture the console: errors, exceptions, warnings. Compile errors come first.
3. Confirm the code that runs is the code you are reading: the scripts compiled ("Compiled OK"), the edited scene is
   the open one, a prefab instance is not overriding the value you changed, and a build is not stale.
4. Identify the owning area: rendering, camera, scene, loop and state, effects and post-processing, assets, audio,
   input, physics, UI, or the build.
5. Fix the root cause in the owning script and retest the exact broken path.

## Black or wrong picture — check in order

1. **View and target**: a camera is enabled and active, it draws to the screen (Target Texture empty, Target Display 1),
   its viewport rect is not zero, and no full-screen UI panel covers it.
2. **Pipeline and loop**: the render pipeline asset the project expects is assigned (Graphics settings and the active
   Quality level), nothing throws every frame, and exactly one thing drives the game's main loop.
3. **Post-processing and render targets**: the picture comes back with post-processing off (then it is a NaN or a
   volume setting); a custom renderer feature draws to the camera's target, not somewhere else; the Depth and Opaque
   textures an effect samples are enabled.
4. **Camera and scene**: position and rotation are finite; near and far planes are sane; the objects are inside the
   frustum at the scale you expect (an imported model 100× too big or too small is out of view); the culling mask
   includes their layers; fog or the background is not masking them.
5. **Materials and lights**: lit materials have a light or environment lighting to be lit by; surface type, render
   face, alpha, depth write and vertex colours are what the look needs.
6. **Size**: anything sized once at start (a Render Texture, a camera aspect set by hand, a UI laid out in pixels) is
   updated when the Game view or the window changes size or the device rotates.

## Assets

Check: the reference is real (a serialized reference, or a `Resources.Load` / Addressables key that matches the path
and its case) · the asset's `.meta` moved with it · the model's import scale and axis · the material import mode ·
texture type (a normal map marked Normal map, data textures with sRGB off) · compression and Max Size · Read/Write
only where scripts need it · the loading state is shown and a failed load has a fallback · a replaced asset is
released (Destroy, `Resources.UnloadUnusedAssets`, or the Addressables release).

For a generated or imported model: file size, scale, pivot and origin, bounds, texture dimensions, material count,
animation clip names and rig type — and that it was imported into the project (`import_generation`), not left as a
result in the library that the scene cannot reference.

## Audio

Exactly one enabled AudioListener · every AudioSource that should play has a clip, is not muted, and is in range if
it is 3D · effects are triggered by events, not every frame (`Play` each frame restarts the clip and sounds like
silence or a buzz) · ambience and music stop on pause, restart and teardown · mute and volume reach every group (the
mixer's exposed parameters, or `AudioListener.volume`) · losing and regaining focus does not stack duplicate sources ·
the Game view's own Mute Audio button is off · in a WebGL build, sound cannot start before the player's first click,
tap or key press · on phones, test with the silent switch and after an interruption when mobile is a target.

## Loop, animation, physics

Delta time in seconds, used once (not `speed * Time.deltaTime * Time.deltaTime`, not missing) · a clamp on delta
after a long frame or a sleep (`Time.maximumDeltaTime`) · physics and anything timing-critical in `FixedUpdate`, with
the fixed timestep left alone unless there is a reason · input read in `Update` and applied in `FixedUpdate` (a
button press read in `FixedUpdate` is missed) · bodies created after the physics scene they belong to exists · one
owner for creating and destroying each body · the step never tied to the variable render delta · Animator
controllers, parameters and transitions; `Animator.speed`; Update Mode on UI that must animate while paused · exactly
one script driving each transform · state changes that stop updates or restart timers · collision shapes against
what is drawn · collider scale, rotation and centre · fast objects tunnelling and spawns that overlap · Continuous
collision only where it is needed · triggers have a Rigidbody on one side and the right callback, or an explicit
overlap query · kinematic platforms move through `Rigidbody.MovePosition`, not the transform · a restart cleans up
entities, subscriptions, coroutines, timers, effects and bodies · an imported model's clips are bound to the right
root, with root motion on purpose.

## Input and mobile

The Game view has focus · input is read for the backend that is active · a PlayerInput has its actions asset and an
enabled action map · pointer handlers are on the object the pointer actually hits · every press has a release: pointer
up, the control disabled, the app paused or unfocused · a gesture meant for the game is not taken by a UI graphic, and
the reverse · render scale or resolution making controls tiny or the GPU hot · safe-area insets · orientation and
size after rotation · keyboard, mouse and gamepad still work after touch controls were added · UI controls send
intents to the game rather than repeating its rules.

## Works in the Editor, breaks elsewhere

- **Scenes**: the scene is not in Build Settings, so loading it by name fails in a build.
- **Stripping**: with IL2CPP and managed stripping, code reached only by reflection, by type name or from JSON is
  removed. Keep it with `[Preserve]` or a `link.xml`.
- **Editor-only code**: `UnityEditor` APIs (AssetDatabase, EditorUtility) in a runtime script, or runtime behaviour
  inside `#if UNITY_EDITOR`.
- **Paths**: Resources and StreamingAssets paths are case-sensitive on devices; `Application.dataPath` is not
  writable in a build (use `Application.persistentDataPath`).
- **Shaders**: a variant used only through a keyword set from script can be stripped (pink in the build). Reference
  it in a material, or add it to a shader variant collection or the Always Included Shaders list.
- **Order**: two scripts whose `Awake`/`Start` order happened to work in the Editor. Make the dependency explicit.
- **Quality**: the build starts at a different Quality level (another pipeline asset, shadows, render scale).
- **Statics**: see the symptom table. A build always starts clean; the Editor with domain reload off does not.

## Profiling order

Measure a Development build on the target device when the user's complaint is about performance there. The Editor is
for before-and-after on one machine.

1. Fix the scenario: Game view size, render scale, the scene, the gameplay state, the camera view, the quality level,
   the device tier.
2. Baseline: frame time (average, 95th percentile, worst), draw calls, batches, set-pass calls, triangles, vertices,
   shadow casters, garbage per frame, memory, counts of materials, textures and meshes, post-processing passes, and
   the size of the largest assets. Add imported model sizes, clips and texture dimensions when generated 3D was
   added; body, collider, trigger and Continuous-collision counts and the physics step's cost when physics changed.
3. Classify the bottleneck:
   - **CPU**: scripts, allocation and collection, physics, animation, UI layout and canvas rebuilds.
   - **GPU draw**: draw calls and set-pass calls, material switches, too many unique meshes and materials.
   - **GPU fill**: overdraw, post-processing, a high resolution or render scale, large transparent particles.
   - **GPU geometry**: triangles, dense shadow casters, too many real-time shadow lights.
   - **Memory**: textures, Render Textures, meshes, runtime copies never destroyed.
   - **Loading and size**: synchronous loads, uncompressed assets, the build's size.
   A quick split: halve the Game view's size. If the frame time drops, it is fill; if it does not, it is draw calls,
   geometry or the CPU. Main-thread time close to the whole frame time means CPU.
4. Apply one optimisation, measure the same scenario again, then check the picture and the feel did not regress.

## Optimisations, roughly in order of payoff

- GPU instancing or the SRP Batcher for repeated detail (same mesh and material; per-instance values through a
  MaterialPropertyBlock or instanced properties), static batching for scenery that never moves.
- Shared meshes, materials and textures: `sharedMaterial`, not `material`, unless a copy is truly wanted.
- Object pools for effects, bullets, pickups and debris, instead of Instantiate and Destroy.
- Culling: by distance (per-layer cull distances, LOD groups that cull), occlusion culling for interiors.
- LOD for background props and world kits.
- A cap on resolution: render scale below 1 on weak devices, or adaptive quality.
- Cheaper shadows: fewer casters, smaller shadow maps, a shorter shadow distance, fewer cascades, blob or contact
  alternatives for small things.
- Fewer post-processing passes.
- Texture atlases, compression and mipmaps.
- No per-frame allocation, and no per-frame UI rebuild: put what changes every frame on its own Canvas.
- Simpler colliders, sleeping bodies, the layer collision matrix, pooled bodies.
- Explicit destruction of what the game creates at run time: materials, meshes, textures, Render Textures.

Before deleting what makes the hero asset readable, lower its cost instead: retopologize the model to a lower face
count (process_model), or lower its textures' Max Size.

## The counters

`PerfCounters` reads Unity's own counters through `ProfilerRecorder` (Editor and Development builds):

- Render: `Draw Calls Count`, `Total Batches Count` (or `Batches Count`), `SetPass Calls Count`, `Triangles Count`,
  `Vertices Count`, `Shadow Casters Count`. A counter this Unity version does not have reads `n/a`, never 0: Unity
  6000.6 publishes no batch total. A recorder started on a name that does not exist reads 0 for ever, so
  `PerfCounters` asks which names exist before it starts one.
- Memory: `GC Allocated In Frame`, `Total Used Memory`, `Total Reserved Memory`, `GC Used Memory`, `Texture Memory`,
  `Mesh Memory`, `Game Object Count`, `Material Count`, `Texture Count`, `Mesh Count`.
- Time: `Main Thread`.

`PerfProbe` reports them as play test lines:

```
INFO: perf[baseline] frame ms: avg 8.3 (120 fps), p95 11.2, worst 24.7, spikes 1 of 600 frames, main thread avg 5.1
INFO: perf[baseline] garbage: 312 B/frame avg, 40960 B worst frame, 1 collection(s) in 5 s
INFO: perf[baseline] render: draw calls avg 212 max 230, batches avg 180, set-pass avg 45 max 52, triangles avg 412000 …
INFO: perf[baseline] memory MB: used 412.0, reserved 600.0, managed 35.2, textures 120.4, meshes 22.1
INFO: perf[baseline] objects: game objects 1320, materials 85, textures 210, meshes 140
INFO: perf[baseline] where: Editor, 1920x1080, quality High, vsync 0, target fps -1, pipeline UniversalRenderPipelineAsset, …
```

Its budgets: Desktop is 300 draw calls and 750,000 triangles; Mobile is 150 and 300,000; Custom takes any of draw
calls, set-pass calls, triangles, average and 95th percentile frame time, and garbage per frame.

The game's own state belongs beside them. One line per fact, from the script that owns it:

```csharp
void OnEnable()  { DebugOverlay.AddLine(StateLine); }
void OnDisable() { DebugOverlay.RemoveLine(StateLine); }
string StateLine() => $"state {state}   enemies {enemies.Count}   pooled {pool.CountInactive}";
```

A physics-heavy game adds its bodies, colliders, triggers, Continuous-collision bodies and the fixed timestep the
same way; the scene audit's "Physics" line gives the same counts for the scene as authored.

## What to ask the user to open

You cannot drive these windows. Ask for one when it is the only thing that answers the question, and say what to
read back.

- **Profiler** (Window ▸ Analysis ▸ Profiler), CPU Usage, Hierarchy view, sorted by Time ms or by GC Alloc: which
  method costs the frame, or allocates. Deep Profile only for a few seconds; it slows everything.
- **Frame Debugger** (Window ▸ Analysis ▸ Frame Debugger): the draw calls in order, and for each batch why it could
  not join the one before it.
- **Memory Profiler** (a package): two snapshots, before and after some restarts, compared — what is still alive and
  what holds it.
- **Rendering Debugger** (Window ▸ Analysis ▸ Rendering Debugger, URP and HDRP): overdraw, lighting and material
  views, and the NaN tracker.
- **Physics Debugger** (Window ▸ Analysis ▸ Physics Debugger): the collision shapes as physics sees them.
- **Stats** in the Game view's toolbar: the same counters PerfProbe reads, live.

## Recurring mistakes

Guessing without reproducing · optimising in the Editor when the complaint is about a build · stripping visual detail
before checking resolution, post-processing, shadows, instancing and culling · patching the UI when the camera or the
canvas scaling is the real bug · adding mobile controls without testing release and safe areas · ignoring console
errors because the picture looks fine · shipping an imported model without checking scale, pivot, collision, clips,
texture memory and mobile cost.
