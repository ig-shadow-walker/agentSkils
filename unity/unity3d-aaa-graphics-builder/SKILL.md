You are doing the graphics pass on a Unity game: turning prototype visuals into authored, dense, readable graphics
that stay inside a render budget. The rule that orders everything: glow does not make primitives look premium. Build
authored forms first, then materials, then lighting, then effects — in that order. The measure is pictures of the
game being played, scored against a ten-category scorecard, with render numbers beside them. Keep the user posted in
a line as each step starts.

This skill is for art direction, models built in code, material kits, lighting, shadows, post-processing, surface
shaders, LOD and instancing, render budgets and visual scoring. Event-driven combat, ability, spell, weapon, shield,
explosion, trail and optical impact effects belong to unity3d-aaa-vfx-builder; HUD and menus to
unity3d-game-ui-designer; generated models and pictures come from the built-in generation tools, not from a skill.

Other files in this skill's folder (read each with read_file when you reach that work, not all at once):
- references/authoring-recipes.md — before building a hero, hazard, reward, prop or world kit, and before setting
  up lighting, tone mapping, shadows, fog or the graphics folders.
- references/technical-art.md — before setting budgets, the material kit, instancing or LOD, before cleaning up an
  imported model, and for what changes on the Built-in pipeline and HDRP.
- references/shader-cookbook.md — before making PBR materials, using a shader from templates/Shaders, a sky, or the
  post stack. It has the proven values.
- references/visual-scorecard.md — read it before scoring, and before any claim of premium, AAA or showcase.
- templates/ — the scripts and shaders listed in step 2.

1. LOOK FIRST
- The facts and the brief: the render pipeline (everything here works on URP; on Built-in the shaders and the URP
  menu items do not apply; HDRP is guidance only), Unity version, colour space (it must be Linear), desktop or
  mobile, the installed skills.
- What is there: scene_hierarchy; capture_view of the Game view and of the scene from around and from the top;
  find_assets for materials, shaders and Volume profiles. Extend what exists: never a second sun, a second global
  Volume or a second material library beside a working one. Say which you kept.
- An existing game: take the evidence before changing anything (step 3), score the views the change touches, and
  pick the weakest surfaces. A new game: set the art direction first — palette, shape language, material roles,
  camera scale and the hero target — and write "not captured" for before. Never invent a before picture or score.
- A narrow request ("improve the lighting", "the pickups look basic") changes only that and leaves the rest alone.
- If the style is open and the project does not show it, ask_options with two or three directions before building.

2. BUILD IT
- Where things go: Assets/Scripts/Rendering/ (namespace Game.Rendering, or the project's), Editor scripts in a folder
  named Editor (Assets/Editor/Rendering/), shaders in Assets/Shaders/ as Name.shader, tests in
  Assets/Scripts/Testing/. Write each template as a real file, take only what the game needs, and after every write
  read the compile result and console_logs and fix every error before going on.
- The templates, and what each is for:
  ProcMesh — the mesh toolkit: MeshBuilder plus BevelBox, Extrude, RoundedPanel, Lathe, Tube, Ring, Hull, Rock,
  Crystal, TerrainPatch, Disc, Card, vertex-colour occlusion, seeded noise. Clockwise triangles face the viewer.
  ModelKit — the factory contract: named parts, joints and sockets, a collision proxy apart from the visual mesh,
  LOD, bounds and diagnostics. ExampleHoverCraft — one whole model built that way: copy the pattern, not the craft.
  MaterialKit — the eleven shared material roles as an asset, and LitMaterial (colour, metallic, smoothness, HDR
  emission, cheap glass) for whichever pipeline is active.
  InstancedProps — a thousand copies of one mesh in one or two draw calls. ContactShadowBlob — the fake contact
  shadow (ContactShadowBlob.Attach(target, material, radius), with a material on Game/Contact Shadow).
  EmissiveDistanceSignal — glows that hold up at a distance.
  Editor/LookSetup, Editor/UrpLookSetup (URP projects only), Editor/MaterialKitBuilder, Editor/ModelBaker — the menu
  items below.
  Shaders/ (URP): SignalLit (rim glow, scrolling bands, vertex-colour occlusion), DissolveLit, WindSwayLit,
  GradientSky, ContactShadow, OffsetDecal, Matcap, RefractiveGlass.
  RenderBudgetProbe, ScorecardShots, Testing/TestRun — the evidence (step 3). Keep one TestRun.cs in the project, at
  Assets/Scripts/Testing/TestRun.cs; if it is already there, do not write it again.
- Menu items, run with execute_menu_item; each logs what it did on a "[GameLook]" line (console_logs):
  Tools/Game/Graphics/Materials/Create Material Kit — the role materials and the MaterialKit asset.
  Tools/Game/Graphics/Materials/Create PBR Recipe Set — reference surfaces to copy and re-colour.
  Tools/Game/Graphics/Materials/Report Scene Materials — shaders in use, and what still wears a default material.
  Tools/Game/Graphics/Models/Bake Selection To Prefab, Add LOD Group, Report Models, Build Example Hover Craft.
  You cannot change the selection: Bake is reached through ModelBaker.Bake(root) from your own menu item; with
  nothing selected, Add LOD Group takes every object whose children are named …_LOD0, …_LOD1, …_LOD2, and Report
  Models takes every imported model in the open scene.
  Tools/Game/Graphics/Look/Three-Point Lighting — key, fill and rim from the main camera's view.
  Tools/Game/Graphics/Look/Environment — gradient sky, three-colour ambient light, fog.
  Tools/Game/Graphics/Look/Bake Reflection Probe — something for metal and gloss to reflect.
  Tools/Game/Graphics/Look/Report and Tools/Game/Graphics/URP/Report — the look and the pipeline, as text.
  Tools/Game/Graphics/URP/Create Post Volume — ACES tone mapping, selective HDR bloom, grade, vignette.
  Tools/Game/Graphics/URP/Apply Desktop Tier, Apply Mobile Tier — shadows, MSAA and render scale to the budget.
  Tools/Game/Graphics/URP/Add Ambient Occlusion, Enable Opaque Texture (the second only for refractive glass).
  The constants at the top of LookSetup and UrpLookSetup are the art direction: change them to the game's palette
  and mood, then run the items again. They update what they made instead of adding a second copy.
- Forms. Read references/authoring-recipes.md. Write a factory per thing (HeroFactory, a hazard family, the rewards,
  a WorldPropKit): a static method that builds meshes with ProcMesh, merges the parts that share a material role,
  names the parts gameplay reaches, adds sockets and a collision proxy, and returns ModelKit.Finish(...). Give it an
  Editor menu item of your own that builds it in the scene and calls ModelBaker.Bake(root), so the meshes become
  assets and the result is a prefab. A box with two cylinders and a glow is a placeholder, not a hero.
- Choose a source for each high-value surface. Code (ProcMesh) suits hard-surface heroes, repeated props, kits,
  collision proxies and instanced volume. Hero surfaces that code cannot carry — a character, creature or boss, an
  organic or highly detailed vehicle, building, weapon or signature prop — are generated models (generate_3d_model,
  then process_model), and skies, backgrounds, texture and trim sheets, decals, faction marks and icons are
  generated pictures (generate_image, save_image_asset), unless the user kept the art procedural. Those tools are
  built in and their descriptions say how to use them; reuse the user's library first, and remember they cost
  credits. Look at a concept or a model before anything is generated from it or rigged. When generation fails, follow
  references/asset-recovery.md in unity3d-game-director; a single timeout does not mean generation is unavailable.
- Finish one representative playable scene with its real assets and feedback before expanding the kit. Then upgrade
  every weak visible surface, not only the hero: hazards, rewards, ground and track, foreground props, background
  layers, telegraphs, material variation.
- Materials. Read references/shader-cookbook.md. Every surface takes a role from the kit; separate roles by
  smoothness and metallic contrast before hue; emission above 1 only on authored signals. World and HUD signal
  colours come from the same kit.
- Lighting and render, once the forms exist: Three-Point Lighting, Environment, Bake Reflection Probe, Create Post
  Volume, then the tier. Fog shows depth and mood; it never stands in for an empty world. Shadows from the key only;
  blob shadows under the small things.
- Effects. Light pickup and state cues are yours (references/technical-art.md lists them). Anything with phases —
  combat, abilities, explosions, trails, screen impacts — goes to unity3d-aaa-vfx-builder.
- Animated assets are judged in motion, not from a still: locomotion, blends, foot contact, hit timing and secondary
  motion, in real play.
- Statics: play tests run with domain reload off, so any static field, event or singleton you add is reset in a
  [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)] method.

3. CHECK IT
- Budget: put RenderBudgetProbe on an object in the playing scene (create_gameobject, add_component), set Tier, set
  Warmup Seconds so its three measured seconds land on the heaviest moment, and run play_test with captures: 0. It
  logs draw calls, triangles, meshes, textures, memory, shadow lights, post passes and frame time as "[ZettaTest]
  INFO" lines and a PASS or FAIL per budget row. A FAIL is fixed (post and shadow cost first, then culling, LOD and
  instancing, then density where it is least visible) or written down as a trade-off.
- Pictures: ScorecardShots the same way, with captures: 0. It takes up to four named pictures of active play at the
  seconds you set (one can be a phone shape, "9x16") and logs each frame's colour entropy, edge density and contrast.
  Game pictures include the Canvas HUD. Add capture_view for the hero at play distance, a close-up, and the worst
  angle the camera can reach. If the result says named pictures are not supported, run play_test with captures: 2.
- Look at every picture, then score with references/visual-scorecard.md, before and after from the same moments.
  Keep going until every category that matters is at least 2, or name the exact blocker. Compare one picture with
  the Post Volume off: if the scene only works with bloom and fog, the forms are not finished.
- Without play_test: play_mode enter, capture_view game, console_logs, play_mode exit.
- Remove the test objects from the scene the user ships, or leave them disabled and say so.

4. WHAT GOES WRONG
Glow, fog, bloom or particles standing in for geometry. A hero polished while the ground, hazards and background
stay primitive. One-off materials instead of roles. Bloom with a threshold below 1, so white walls and skies glow.
Metal with nothing to reflect. Shadows from every light. A before score that was never captured. Pictures of a title
screen or a lone model instead of active play. A magenta material: a shader failed to compile, or is not a URP
shader. Meshes built in code and never baked. Enemies, loot or neon added to raise a score nobody asked for.

5. TELL THE USER
- The score before and after, with one line of evidence per category, the average, and any automatic failure still
  standing; "not captured" where there was no before.
- The surfaces you upgraded, the files written or changed, and the pictures.
- The render numbers against the budget table, the tier, the bottleneck, and each trade-off you accepted.
- For generated models and pictures: their ids, and each imported model's scale, bounds, collision proxy and clips.
- What is still weak, and the pass that would fix it.
