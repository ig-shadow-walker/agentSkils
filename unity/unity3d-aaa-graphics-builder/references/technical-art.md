# Technical art for Unity games

The goal is readable authored detail that survives active play, phone screens and the render budget — not maximum
detail.

## Render budget starting points

Starting contracts, not universal limits. Measure on the target game and write down every deliberate overrun as a
trade-off. templates/RenderBudgetProbe.cs.txt measures them: put it on an object in the playing scene, set its Tier
(Desktop or Mobile), aim the game at its heaviest moment and run play_test. It logs every count as
"[ZettaTest] INFO: key=value" and a PASS or FAIL per row.

| Measured in the worst active-play view | Desktop | Mobile |
| --- | --- | --- |
| Draw calls | <= 300 | <= 150 |
| Triangles | <= 750k | <= 300k |
| Meshes in view (different meshes) | <= 300 | <= 200 |
| Textures in use | <= 60 | <= 40 |
| Texture memory | <= 256 MB | <= 128 MB |
| Shadow-casting lights | <= 2 | 1 |
| Shadow map size | <= 2048 | <= 1024 |
| Resolution cap | 2× the screen's point size; render scale 1 | 1.5–2× the point size; render scale 0.7–0.85 |
| Heavy post passes | <= 2 | 0–1 |

- Resolution: Unity draws at the screen's full pixel count, and a phone has 3× or more pixels per point. Cap what is
  drawn with the URP asset's Render Scale (never above 1), not with fewer details.
- Heavy post passes: Bloom, Depth Of Field, Motion Blur and Screen Space Lens Flare on a Volume, plus Screen Space
  Ambient Occlusion and every Full Screen Pass renderer feature. The probe counts the Volume ones; add the renderer
  features by hand (Tools/Game/Graphics/URP/Report lists them). Tone mapping, colour adjustments and vignette share
  URP's final pass and count as none.
- The probe also logs batches, SetPass calls, vertices, shadow casters, materials in view, frame time and the
  tightest row. SetPass calls are the cost that the SRP Batcher removes; draw calls are what instancing removes.
- Which counters Unity publishes changes with its version. One it does not have is logged as "not available"
  (Unity 6000.6 has no batch total), and where Unity does not count textures the probe counts the textures on the
  materials in view instead and says so. The counters only run while the Editor draws the Game view.

Where to spend: draw calls go to instanced repeats and to meshes merged per material role; triangles go to the
silhouettes near the camera, with LOD behind; the count of different shaders and materials grows faster than the
count of meshes, so share roles hard; real shadows go to the hero and the grounding anchors, with blob shadows
(templates/ContactShadowBlob.cs.txt) under small repeated props.

After a graphics pass report the real numbers: draw calls, triangles, meshes, textures, materials, post passes,
shadow settings, render scale, and which row is the bottleneck.

## Keeping draw calls down in Unity

- SRP Batcher (URP, on by default): objects whose shaders keep every material property in one UnityPerMaterial
  block draw with almost no per-object cost, whatever their materials. Few shaders matter more than few materials.
  URP Lit and every shader in this skill qualify. A MaterialPropertyBlock takes that renderer out of the batcher, so
  use one only for a short-lived state (a flash, a dissolve) and remove it afterwards.
- Merge per role: MeshBuilder.Append joins every part that shares a material into one mesh, so a model costs one
  draw per role, not one per part.
- GPU instancing: templates/InstancedProps.cs.txt draws a thousand copies of one mesh and material in one or two
  calls. Call SetInstances once after a batch of changes, not per copy. Its copies are never culled one by one, so
  keep each group local (one per district, not one for the world). Different materials or transforms that change
  every frame erase the win. Collision stays separate from instanced detail.
- Static batching: mark world pieces that never move Batching Static. It trades memory for draw calls. Not for
  anything that uses the wind shader.

## Material kit

Named shared roles, reused on every mesh that plays the same part — not one-off colours:

bodyPrimary (dominant shell) · bodySecondary (panel contrast) · trim (rails, bevels, edge highlights) · hazard
(danger, damage, warning stripes) · reward (collectibles) · shieldBoost (shield, boost, status) · glass (cockpit,
lens, visor) · emissiveSignal (authored glow strips, status lights) · groundContact (dark matte, shadow receivers) ·
decalDark and decalLight (panel lines, scratches, numbers).

Tools/Game/Graphics/Materials/Create Material Kit makes one material per role under Assets/Art/Materials/Kit and a
MaterialKit asset that code reads them from (kit.bodyPrimary, kit.Get(role)). UI signal colours and world signal
colours come from the same set: kit.SignalColor(role) gives the HUD the colour the world uses.

URP Lit for most surfaces. URP Complex Lit only where clear coat shows on hero panels. The skill's own shaders
selectively: glass on a cockpit, a rim on a shield, bands on a conduit.

Shader work earns its place through state readability (shield ripple, heat, cloak, damage pulse), surface identity
(water, force field, hologram, energy core), cheap procedural variation that replaces textures, or separating
player, threat and reward from the background. Use the proven values in references/shader-cookbook.md rather than
improvising.

## Effects

Event-driven, tied to game state, pooled, with meshes and materials reused. Multi-phase combat, ability, spell,
weapon and explosion effects, depth-softened particles, flow-map shaders, trails, lightning and optical impact
passes belong to the unity3d-aaa-vfx-builder skill, which also sets the budgets for transparent overdraw and
effect lights.

Baseline gameplay state cues, small enough to build here:

- Pickup: ring contraction, shard burst, score trail, brief HUD echo.
- Hit or fail: impact ring, debris, damage flash, hit pause, camera impulse.
- Boost or speed: engine trail, lane streaks, FOV ease, side streaks, audio pitch.
- Near miss or combo: side spark, line snap, badge pulse, streak counter.
- Shield: refractive shell, rim pulse, absorbed-impact ripple, material swap.
- Spawn or despawn: anticipation pulse, telegraph, dissolve or scale snap.

Each effect points at the player, a threat, a reward or an impact, and stays clear of the collision volume, the HUD
and the next decision. Heavy shake, strobing impact frames and flashes need a reduced-motion fallback.

Threats read differently from rewards by shape and motion, not only hue; interactables separate from the background
by silhouette, value and material. Anything told by colour alone needs a shape, an icon or a motion as backup.

## LOD and culling

LOD earns its place when an object is seen across a large range of distances, when its silhouette matters only near
the camera, or when an imported model is heavier than its background role needs. Tools/Game/Graphics/Models/Add LOD
Group builds a LODGroup from children named _LOD0, _LOD1, _LOD2 (switching at 50 %, 20 % and 5 % of screen height),
or culls a single-level prop below 2 %. Cross-fade is on so levels do not pop; check transitions with the game's
camera moving, not from a still orbit. Occlusion culling (Window > Rendering > Occlusion Culling, bake) pays in
corridors and interiors with large static occluders, not in open arenas. A shorter camera far plane and
Camera.layerCullDistances for small props are the cheapest culling there is.

## Imported and generated models

For every imported or generated hero model, run Tools/Game/Graphics/Models/Report Models and read it: confirm
scale, pivot, forward and up, bounds, and the silhouette in active play; build a collision proxy apart from the
visual mesh (ModelKit.CapsuleProxy, BoxProxy, SphereProxy); look at triangles, meshes, materials, textures and
animation clips; cut down excessive materials and textures (remap them to the kit, lower Max Size in the texture
import settings); add a LOD or a simplified variant when it is reused many times; and judge its PBR response under
the game's own lighting, not in a model viewer. Generating, finishing and importing are the built-in tools
(generate_3d_model, process_model, import_generation); generation never runs from the game's runtime code, and no
key or temporary download address goes into a project file.

## Surface detail

Reusable systems beat one-off geometry: one generated trim sheet for panel lines, markings, arrows and numbers; thin
offset decal meshes (Game/Offset Decal) for hazard marks, faction symbols, lane glyphs and scuffs; small shared
noise and wear textures instead of unique full-size pictures; procedural detail that needs no UVs for repeated
hard-surface props (vertex colours, MeshBuilder.BakeVertexAO, bevels that catch the light).

Surface detail reinforces scale, function, faction, route or state.

## Other render pipelines

- Built-in: materials use Standard (the kit and LitMaterial handle it). Shadows are set in Quality Settings (shadow
  resolution, distance, cascades). Post-processing needs the Post Processing package (a Post-process Layer on the
  camera and a Post-process Volume) with the same values as the URP stack. There is no SRP Batcher, so static
  batching and instancing matter more. The Game/* shaders and the URP menu items do not apply; Look/* menu items,
  the mesh toolkit, the kit and both tests do.
- HDRP: guidance only. Use HDRP Lit (it has clear coat, real refraction and subsurface options built in), a Volume
  with HDRP's own overrides (Exposure, Tonemapping, Bloom, Vignette, Screen Space Ambient Occlusion, Contact
  Shadows, Fog, Visual Environment with a sky), physical light units, and the HDRP asset and Frame Settings for
  quality. The budgets, the kit roles, the modelling recipes and the scorecard hold; the shaders and URP menu items
  do not.
