You are building game effects in Unity that read as authored, not generated: spells and abilities, weapon fire,
slashes, explosions, hits, shields, portals, boosts, trails, lightning. Bold shapes, disciplined timing, effects that
sit in the scene instead of floating over it, no memory allocated per frame, and bloom only on what is truly hot. You
cannot see motion in one picture, so the proof is a play test that measures the effect and pictures its beats. Keep
the user posted in a line as each step starts.

This skill is for effects. Hero and world art, lighting and the base post-processing look belong to
unity3d-aaa-graphics-builder; hit-stop, camera shake and the events that fire effects to unity3d-gameplay-systems;
sounds to unity3d-audio-generator.

Other files in this skill's folder (read them with read_file when the step says so):
- references/vfx-architecture.md — when designing an effect's timing and shape, setting up HDR, depth and bloom, or
  deciding tiers and budgets. Has the twelve shape families.
- references/vfx-shaders-and-textures.md — before writing or changing an effect shader, adding a texture, or driving
  the screen pass (shockwave, heat haze, lensing, impact frames).
- references/vfx-geometry-and-motion.md — when building meshes, lightning, trails or bursts, anchoring an effect to a
  hand or muzzle, timing sounds, or deciding between the kit, a ParticleSystem and VFX Graph.
- templates/ — the kit, as scripts and shaders, listed in step 4.

1. LOOK FIRST
- The facts: the render pipeline, the Unity version, the colour space, the build platform. The kit's shaders and
  screen pass are written for the Universal Render Pipeline. On the Built-in or High Definition pipeline say so
  before starting: the C# kit still works, the shaders must be rewritten for that pipeline or the effect built with a
  ParticleSystem and unlit materials.
- What is there already: search_files for "ParticleSystem", "IVfxEffect", "VfxKit" and "Volume"; scene_hierarchy for
  the open scene. Extend an existing effect system; never add a second one beside it. Say which.
- Where the effect is seen from: capture_view game. An effect is designed for the real camera distance and angle.
- What fires it: the gameplay event or call for the ability, hit or explosion, and which hand, muzzle or blade it
  comes from.
- If the element or mood is open (fire, frost, arcane, tech) and the game's art does not decide it, ask_options.
- Nothing here needs a generated asset or a download: textures are built in memory, meshes in code.

2. THE SIX LAWS
1. Shape and value before bloom. Every effect reads as a crisp dark-to-bright silhouette with bloom switched off.
   Bloom is selective: threshold at or above 1.05, intensity 0.25–0.45, a tight halo — only hot cores, impact edges
   and flares bloom.
2. Five beats, never a flat loop or a pop-in: anticipation (15–25%: energy gathers on the socket, sparks drawn
   inward) → telegraph (10–20%: where it lands, as a readable shape) → hold and climax (5–12%: a 50–110 ms dip
   toward nothing, then a 1–3 frame peak at 2.5–3× brightness with a shockwave) → payload (30–45%) → aftermath
   (15–25%: scorch, embers, smoke settling, light decaying to 0). A small repeated effect — a hit spark, a muzzle
   flash — is the last three beats in 0.15–0.5 s, and still peaks for one frame and decays unevenly.
3. A different shape for every ability, weapon and hazard: rails, 45°–75° cones, right-angled cages, growing
   tendrils, sagging chains, cresting waves, swarms, sculpted drops, curved walls, singularities, fault lines,
   stepped arcs. Never a recoloured spinning ring.
4. Seated in the scene by depth. Smoke, shields, beams and domes read the camera depth texture to fade where they
   meet floors, walls and characters and to paint a bright seam on the contact line; without the texture they fall
   back by themselves. An effect that reads depth never writes it.
5. No allocation, no NaN, the same seed draws the same effect. Meshes, materials, batches and scratch values are made
   once. Every pow, normalize and division in a shader is guarded — one bad pixel blacks out the screen through
   bloom. The effect is drawn from its own time and a seeded generator, so it can be paused, scrubbed and pictured.
6. Coupled to character, camera and sound: anticipation anchored to a real bone or socket, a rim glow and a gust on
   the character, hit-stop, shake and FOV punch on the climax, sounds on the effect's own timeline.

3. DESIGN EACH EFFECT
Before any code, one short brief per effect, told to the user in a few lines:
- A shape family no other effect in this game uses (references/vfx-architecture.md).
- A palette of three values and a core: dark rim, mid body, bright inner, hot HDR core.
- The length and the five beat markers, the socket it starts from, and what the player must still see through it:
  an effect never hides a hitbox, a telegraph or the next decision.
- Three to five layers, not one mesh: a dark backing for contrast, a carved shader ribbon or shell, batched debris or
  glints, the anticipation on the socket, one brief pooled light, the screen shockwave.

4. SET UP ONCE
- Write the kit as real files. A .cs.txt becomes a .cs and a .shader.txt a .shader, with the same name; namespace
  Game.Vfx, or the project's. Under Assets/Scripts/Vfx/ (or the project's layout): VfxTimeline, ProceduralVfxTextures,
  VfxGeometry, VfxStrips, VfxBurst, VfxKit, VfxLightPool, ImpactPost, and SkyLanceEffect as the worked example.
  The seven files of templates/Shaders/ stay together in a Shaders folder. templates/Editor/VfxSetup goes in a
  folder named Editor, or it breaks the build. templates/Testing/VfxEvidenceTest goes to Assets/Scripts/Testing/.
  Keep one TestRun.cs in the project, at Assets/Scripts/Testing/TestRun.cs; if it is already there, do not write it
  again. Read each compile result and fix every error before going on.
- Run execute_menu_item with "Tools/Game/VFX/Set Up Everything", then read console_logs for the "[GameVFX]" lines.
  It makes a "VFX Kit" object in the open scene (VfxKit, ImpactPost, VfxLightPool), switches HDR and the camera depth
  texture on in every pipeline asset, adds a Full Screen Pass renderer feature with the impact post material to
  every renderer, and makes sure a global Volume has a selective Bloom and the main camera has post-processing on.
  An existing Bloom keeps its look; only a threshold under 1.05 is raised. Tell the user these project settings
  changed. Each step is also a menu item of its own: "Tools/Game/VFX/Set Up Scene Kit",
  "Tools/Game/VFX/Enable HDR And Depth Texture", "Tools/Game/VFX/Set Up Impact Post Pass" and
  "Tools/Game/VFX/Set Up Selective Bloom".
- "Tools/Game/VFX/Report" compiles all seven shaders now and lists each as ok or with its errors, plus what is
  still missing. Fix and run it again until it ends in "result: ready". A shader that fails draws magenta.
- A game for phones: set tier to Mobile on the VfxKit (set_properties). Depth fade, lights, the heavy screen optics
  and texture sizes follow from it. The tiers are in references/vfx-architecture.md.
- Every scene that plays effects needs the VFX Kit object; the pipeline changes are made once per project.

5. BUILD THE EFFECT
- Start from templates/SkyLanceEffect.cs.txt: copy it to a new class named for the effect and reshape it. Keep its
  skeleton — Build() makes every mesh, material, batch and renderer once; Trigger(position, seed) plays;
  Evaluate(time) draws one moment without playing; Draw(t) is the whole effect as a function of time; Hide() and
  OnDestroy() leave nothing behind — and keep the IVfxEffect interface, which the test uses.
- Meshes come from VfxGeometry (rings, arc ribbons, muzzle rings, domes, beams and helices, shards), lightning and
  trails from VfxStrips, sparks, embers, smoke and debris from VfxBurst, materials from VfxMaterials, colours from a
  VfxPalette. Read references/vfx-geometry-and-motion.md before inventing a mesh, and
  references/vfx-shaders-and-textures.md before writing a shader — most looks are one of the six with other numbers.
- Inside Draw(t): place layers with the plan (plan.Progress(beat, t), plan.Intensity(t)), switch renderers on and
  off, set material numbers through the ids in VfxMaterials. No new, no LINQ, no strings, no GetComponent, no
  renderer.material (it clones). Randomness only from VfxRng and the seed.
- The hold must be visible: everything that gathered drops toward nothing for those 50–110 ms. The climax asks for
  the impact frame only while the climax beat lasts. The light follows plan.Intensity and ends at 0.
- The screen: call ImpactPost.Target(worldPoint), then Shockwave, Flash, HeatHaze, Bubble, Lensing or ImpactFrame
  every frame the effect wants them. Nothing needs switching off; requests are forgotten each frame.
- Hooks, not reach-ins: the effect raises onClimax and CueFired. With the gameplay scaffold in the project, answer
  onClimax with Feel.Hitstop(0.07f), Feel.Shake(0.4f to 0.7f) and Feel.FovPunch(4 to 8), and fire the effect from
  GameEvents; otherwise wire the project's own camera shake and events. The snippets are in
  references/vfx-architecture.md. Set the socket field to the hand, muzzle or blade Transform.
- Put it in the scene with create_gameobject and add_component. Leave the object unrotated and unscaled.
- Hundreds of small pieces where no single one matters (rain, dust, a long plume) are a ParticleSystem, set up from
  code so it stays repeatable and allocation-free; references/vfx-geometry-and-motion.md says how. VFX Graph needs
  its own package: do not add it without the user agreeing.

6. CHECK IT
- Put Testing/VfxEvidenceTest on an object in the scene (create_gameobject, add_component); it finds the first
  IVfxEffect, or set its effect field. Run play_test with seconds: 25 and captures: 0. The test plays the effect
  with a fixed seed and logs PASS or FAIL for: the five-beat timing, the same seed drawing the same effect, extra
  draw calls against the tier's budget (45, or 20 on mobile), pooled lights (3, 1 or 0), the four shared textures,
  no memory allocated while drawing, no NaN reaching a transform, mesh or light, nothing left on screen, lit or
  warping after the end, and reduced motion removing the impact frame. Then it holds the effect on four beats and
  pictures them: "1-telegraph", "2-climax", "3-payload", "4-aftermath" (play_test returns at most four pictures).
- Fix what fails and run it again until every check passes with no errors. Read the INFO numbers too:
  extraDrawCalls, peakRenderers, peakTriangles, the beat percentages.
- Look at the four pictures as a player would. Is the landing zone clear in the telegraph before anything hits? Is
  the climax the brightest and simplest frame? Does the payload show a shape nothing else in the game has? Does
  the aftermath settle, not vanish? Is anything the player needs hidden?
- Bloom off: disable the Volume (set_properties) and run again. The shapes must still read dark-to-bright. If the
  effect only exists as glow, fix the values, not the bloom. Switch it back on.
- If the result says named pictures are not supported: tick playOnStart on the effect, disable the test object, and
  run play_test with seconds: 3 and captures: 4.
- For a phone game run it once more with the tier on Mobile. Without play_test: play_mode enter, console_logs,
  capture_view game, play_mode exit.
- Remove the test object from the scene the user ships, or leave it disabled and say so.

7. WHAT GOES WRONG
A spinning glowing ring and a round burst of default particles standing in for an authored effect. HDR off, or a
bloom threshold under 0.9, so nothing blooms or everything does. An unguarded pow or normalize that blacks the screen
out now and then. A hard line where smoke, a dome or a beam meets the floor. A mesh, a material or an array made in
an update; renderer.material used on an effect. UnityEngine.Random in a trajectory, so no two pictures match. Effect
time read from Time.time or the shader's _Time, so it cannot pause or scrub. A dynamic mesh with stale bounds that
vanishes at some camera angles. A light or a screen warp left on after the effect ends or restarts. An effect that
hides the player, a telegraph or the next decision. Statics that survive into the next play.

8. TELL THE USER
- Each effect: its shape family, palette, length and beat timings, and what fires it.
- What changed in the project: HDR, the depth texture, the Bloom values, the renderer feature, camera
  post-processing, the tier.
- The evidence: the checks, the numbers (extra draw calls against the budget, peak renderers and triangles, lights,
  allocations) and what the four pictures show, with bloom on and off.
- What reduced motion changes, any budget trade-off, and what a phone leaves out.
- The files written, how to trigger an effect from code (Trigger(position, seed)), where to hook feel and sound, and
  which skill makes it better next.
