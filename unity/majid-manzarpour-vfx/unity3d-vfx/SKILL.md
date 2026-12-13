You are giving a Unity game its spells and abilities from a library of one hundred finished effects in fifteen
schools, and from the kit that draws them. An ability here is a few lines of text — a recipe — played by one small
runtime: cast it by id from a point toward a point, aim it with an arrow or a circle on the floor, hang damage on the
moment it lands. Changing an ability, or writing a new one, is editing text; there is no effect graph to build and
nothing to simulate. Keep the user posted in a line as each step starts.

This skill is the ready-made library. One bespoke effect with shaders of its own belongs to unity3d-aaa-vfx-builder;
damage rules, cooldown design, enemies and the events that decide when something is cast to unity3d-gameplay-systems;
ability bars and cooldown icons to unity3d-game-ui-designer; sounds to unity3d-audio-generator.

Other files in this skill's folder (read them with read_file when the step says so):
- references/recipe-format.md — every word and number a recipe line can use. Read it before changing or writing an
  ability.
- references/techniques.md — how the kit draws, what it costs, its limits, and how to add a new style, solid or hook.
  Read it before touching a shader, and when the user asks about performance or phones.
- templates/ — the kit: scripts, six shaders, the hundred recipes, an Editor tool and a play test.

The abilities, by school. A line cast runs from the caster toward the aim; a zone cast lands on a circle at the aim.
- frost — line: ice, avalanche, shatterlance, rime · zone: glacier, blackice, hail
- storm — line: thunder, stormwall, railcoil, chainarc, balllightning · zone: snare, sheetlightning, thunderclap
- flame — line: meteor, firewalk, dragonbreath, sunspear, firewhip, emberflock · zone: wildfire, magma, pyroclasm
- arcane — line: beam, glyphstorm, prismlance, arcanevolley · zone: astralgate, spellbreak, runeseal, starfall,
  chronofracture
- tide — line: torrent, brinelock, tiderush · zone: geyser, undertow, bubblecage
- forge — line: pistondrive, sawline · zone: shrapnel, gearlock, quench, anvilfall
- chrono — line: rewind, afterimage, echostep · zone: entropy, hourglass, stasisfield
- blood — line: hemolance, crimsontide · zone: bonecage, sanguinepact, plaguebloom
- hive — line: locusttide, webline · zone: broodburst, waspfunnel, carapace, hivecolumn
- stone — line: boulder, stonespine, petrify · zone: obsidian, tectonic, sinkhole
- void — line: unmake, soulchain, umbralspears, voidrift · zone: silence, nightfall, singularity
- lumen — line: refractcascade, godspear · zone: photonlattice, solarlens, dawnbreak, eclipse
- ink — line: splatterbrand, origami, sumistroke · zone: sealscript, scrollward, inkbloom
- verdant — line: mycelium, vinelash, thornwake · zone: bloomburst, sporefall, grovecall
- aether — line: mirage, skyfracture, resonance, slipstream · zone: featherfall, cyclone, aurora
What each one looks like is in the catalog that step 3 writes.

1. LOOK FIRST
- The render pipeline. The six shaders are written for the Universal Render Pipeline. On the Built-in or High
  Definition pipeline say so before writing anything: the scripts work, the shaders would have to be rewritten.
- What is there already: search_files for "AbilityRunner", "AbilityCatalog", "IVfxEffect" and "ParticleSystem";
  scene_hierarchy for the open scene. If the kit is in the project, add to it. Never put a second ability system
  beside one the game already has: say what you found and ask which one stays.
- Where abilities are seen from: capture_view game. They are sized in metres on a flat floor, for a camera that
  sees the ground between the caster and the target (top-down, isometric, third person).
- Who casts, from where and at what: the player's object and its input, enemies, traps.
- If the user has not said which abilities, offer four to eight from the list that fit the game's theme and say what
  each does; ask_options when the theme is open.

2. HOW IT WORKS, IN SHORT
- A recipe names the cast (range, speed, windup, hold, fade) and lists layers: marks on the ground, volumes,
  ribbons, solid geometry, particles, distortion, and hooks on the lights, the camera, the picture, the sun and the
  clock.
- A cast is drawn from its recipe, its seed and its clock alone. It can be paused, scrubbed and pictured without
  playing; the same seed draws the same cast.
- One shader and one material per layer family, one draw call per layer, no memory allocated per frame.
- Everything a hook touches is put back when the cast ends.

3. SET UP ONCE
- Write the kit as real files. A .cs.txt becomes a .cs, a .shader.txt a .shader, a .hlsl.txt a .hlsl, with the same
  name; namespace Game.Abilities. Under Assets/Scripts/Abilities/ (or the project's layout): AbilityRecipe,
  AbilityMeshes, AbilityCast, AbilityStage, AbilityRunner, AbilityCaster and the four AbilityLibrary files.
  The seven files of templates/Resources/Abilities/ go together into a folder named exactly Resources/Abilities
  (Assets/Resources/Abilities/): the runtime loads the shaders from there, which is also what puts them in a build.
  templates/Editor/AbilityTools goes in a folder named Editor, or it breaks the build.
  templates/Testing/AbilityShowcaseTest goes to Assets/Scripts/Testing/. Keep one TestRun.cs in the project, at
  Assets/Scripts/Testing/TestRun.cs; if it is already there, do not write it again.
  Read each compile result and fix every error before going on.
- Run execute_menu_item with "Tools/Game/Abilities/Report Catalog", then console_logs for the "[Abilities]" lines:
  it must say 100 abilities and 0 problems. It writes QAEvidence/Abilities/catalog.txt in the project folder — every
  ability with its school, cast shape, range, cooldown, what it does, and a bracketed note where it only
  approximates the original. read_file it before choosing.
- To try abilities outside the game: a new empty scene, then "Tools/Game/Abilities/Build Sandbox". It makes a floor,
  a Caster with eight slots, three target dummies, a camera, a sun and a bloom and tone-mapping look, and saves three
  assets under Assets/Game/Abilities/Sandbox. Not for the game's own scene.
- The look. The abilities are tuned for HDR with bloom (threshold about 1) and a filmic tone curve. Check the game's
  scene has a global Volume with Bloom and that the camera has post-processing on. If it has not, say that the
  effects will look flat and offer to add it; do not change an existing look without saying so.
- The runner switches on the camera's depth texture, opaque texture and post-processing while it runs (prepareCamera
  on AbilityRunner). Tell the user. It needs no object in the scene: the first cast makes it.

4. CAST FROM THE GAME
- A player with a loadout: add_component AbilityCaster on the player, set loadout to up to eight ids
  (set_properties). Hold Q E R F V X Z T (or 1–8) to aim — an arrow for a line, a circle for a zone — let go to
  cast, Escape or right mouse to call it off. It handles both input backends and a cooldown per slot.
  With the game's own input code: readInput off, and call Arm(slot), Aim(worldPoint), Release() or Cancel().
- Enemies, traps, cutscenes: AbilityRunner.Play("meteor", fromPoint, toPoint), or caster.CastNow(slot, point) to
  respect the cooldown. Both points are on the floor; the cast is flat, at the height of the first.
- Damage belongs to the game. Subscribe once and unsubscribe in OnDestroy:
  AbilityRunner.Impacted += cast => { foreach (var e in enemies) if (cast.Covers(e.transform.position)) e.Hit(...); };
  cast.Covers(point) is true inside the lane of a line (its width) or the circle of a zone. cast.Recipe.id says
  which ability; keep damage numbers in the game's own table by id. For a line that should hurt as its front
  passes, read cast.Front(cast.Clock) — metres down the line — each frame. Began and Finished are there for
  animation and sound; the caster raises Fired(slot, cast).
- For the HUD: caster.CooldownLeft(slot), and RecipeIn(slot) for the label, accent colour and cooldown.
- On AbilityRunner: screenHooks off when the game has its own camera shake, time control or split screen (lights
  stay); maxCasts (12) is how many casts show at once before the oldest is retired.

5. CHANGE OR WRITE AN ABILITY
- Read references/recipe-format.md first.
- A game's own abilities go in a text file under a folder named Resources/AbilityRecipes (any file name), or
  through AbilityCatalog.Register(text) at startup. An id that already exists replaces the built-in one, so the
  library files can stay untouched.
- Start from the nearest built-in ability: copy its lines out of the AbilityLibrary file, give it a new id and
  label, then change the tone line, the sizes and the timing. Six to ten lines is a whole ability.
- Give each ability one idea — its own shape, placement and motion — a mark on the floor that outlives the rest,
  and a light. A recoloured copy of another ability reads as the same ability.
- After every change: Report Catalog must show 0 problems, then picture it (step 6).
- A look no style gives — a new shader style, solid or hook — is in references/techniques.md.

6. CHECK IT
- create_gameobject "Ability Test", add_component AbilityShowcaseTest, and set its ids (set_properties): up to four
  abilities for one picture of each as it lands, or a single id to see that ability at four moments (travelling,
  landing, standing, fading). Run play_test with seconds: 30 and captures: 0.
- It logs PASS or FAIL for: every recipe reads cleanly, the six shaders load, every ability in the catalog draws
  something as it lands, each id cast through the runner is on screen, Began, Impacted and Finished fire once per
  cast, the last cast ends by itself, and afterwards nothing is left on screen, no ability light is on, and the
  clock, the camera and the sun are as they were. Fix what fails and run again until all pass with no errors.
- Look at the pictures as a player would. Does the ability read at this camera distance? Is where it lands clear?
  Is anything blown out to white, or hiding the player or a target? Does it sit on the floor?
- "Tools/Game/Abilities/Contact Sheets" pictures every ability at three moments in Edit mode into
  QAEvidence/Abilities, one sheet per school with an index.txt: for the user to browse. It uses the open scene's
  lighting and an object named "Caster" as the origin.
- Without play_test: play_mode enter, cast with the keys or a short script, console_logs, capture_view game,
  play_mode exit.
- Remove the test object from the scene the user ships, or leave it disabled and say so.

7. WHAT GOES WRONG
The shaders anywhere but a Resources/Abilities folder, or without AbilityCommon.hlsl beside them: nothing draws, and
the console says which shader is missing. A project not on URP. No bloom, so nothing glows; a bloom threshold far
under 1, or colour gains over about *3, so everything is white. A layer that belongs where the cast lands drawn at
the caster, because it has no on=impact or at=target. Particle speed written as out= (that is the fade-out; the
speed is push=). A number in zone radii (1.5z) on a line cast. Targets on another height than the caster: casts are
flat. A second ability system beside the game's own. A handler left on AbilityRunner.Impacted after its object is
destroyed. Hit-stop and shake fighting the game's own: screenHooks off. Hundreds of particles and three distortion
layers on a phone.

8. TELL THE USER
- Which abilities are in, on which keys or slots, who casts them, and what the game does when they land.
- What changed in the project: the files written, the camera's depth and opaque textures and post-processing, any
  Volume added, the sandbox assets if you built it.
- The evidence: the checks that passed, and what the pictures show.
- For each ability changed or written: its recipe file, and how to tune it (the tone line, sizes, timings).
- The limits that matter for this game, from references/techniques.md: URP only, a flat floor, what phones leave out,
  and that the catalog marks the abilities that approximate the original.
- The effects are a port of the Elemental Sandbox (threejs-vfx), used under the MIT licence in this skill's
  LICENSE.txt.
