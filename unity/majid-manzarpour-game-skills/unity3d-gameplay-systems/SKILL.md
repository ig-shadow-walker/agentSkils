You are building or changing a playable game loop in Unity: input, a player, a camera, things to do, pressure, a
score, a way to win and lose, and the feel that makes it satisfying. The measure is play, not code: at every step
something can be played, and the run is proven by a play test that plays it. Keep the user posted in a line as each
step starts.

This skill is for first playable slices, mechanics, levels and encounters, physics, and game feel. Art direction and
lighting, signature effects, HUD and menus, audio, profiling and release checks have their own skills
(unity3d-aaa-graphics-builder, unity3d-aaa-vfx-builder, unity3d-game-ui-designer, unity3d-audio-generator,
unity3d-debug-profiler, unity3d-qa-release); for a whole game, unity3d-game-director runs them in order.

Other files in this skill's folder (read them with read_file when the step says so):
- references/game-feel.md — when tuning feel, impact or "juice", or before calling gameplay polished.
- references/genre-design.md — when designing levels, arenas, tracks, waves, holes, puzzles, encounters or a
  difficulty curve.
- references/physics.md — before adding or changing physics, colliders, triggers, vehicles, rolling balls, character
  controllers or moving platforms.
- templates/design-brief.md — the three design notes to fill in.
- templates/ — the scripts listed in step 3.

1. LOOK FIRST
- The facts and the brief: render pipeline, which input handling is active (Input System package, old Input Manager
  or both — a script that reads the wrong one throws every frame), Unity version, the scenes, installed skills.
- What is already there: scene_hierarchy for the open scene; search_files for "MonoBehaviour" in Assets/**/*.cs and
  read the scripts that own the loop, the input, the player, the camera, the state and the UI. Extend what exists;
  never add a second player controller, a second game manager or a second input path beside a working one. Say which.
- What the user asked for. A narrow change ("make the jump higher", "add a dash") uses the existing design and leaves
  every unrelated system alone — skip step 2. A new game or a big design change starts at step 2.
- If the request leaves the genre, the camera or the win condition open and the project does not show it, ask_options
  with the two or three likely answers before writing code.

2. DESIGN FIRST
For a new game or a substantial change, write three short notes from templates/design-brief.md into the project
(Assets/Game/Docs/design-brief.md, or update the one that is there) and put the heart of it in the project brief with
update_project_brief so it survives the conversation:
- Design brief: the player promise in one sentence, the target feeling, the primary verb and the secondary ones, what
  the player repeats every 5–30 seconds, what changes across 1–5 minutes, how they lose, learn and restart, what is
  rewarded and what creates risk, what a better player does differently, how the next decision is shown, and what
  this slice leaves out.
- Core loop contract: "Player does [verb] to achieve [objective] while [pressure] creates risk; success gives
  [reward], failure causes [cost/retry]." Then every clause is proven in the game: the verb is on real input, the
  objective is visible in the world or the HUD, pressure exists inside the first playable minute, reward changes
  state and not only visuals, failure shows what happened, and restart is fast enough to invite another go.
- Level or encounter plan: the spatial format; what the camera can and cannot see; the player's start, first
  decision, first threat and first reward; landmarks; how challenge rises every 20–60 seconds or per wave, hole or
  lap; recovery beats; how hazards are telegraphed; which pieces are modular.
"Explore a cool scene" is not a design. A design has decisions, pressure, feedback and consequence. Read
references/genre-design.md for the genre's own vocabulary and its fun-factor tests.

3. BUILD IT
- Where things go: Assets/Scripts/Game/ (Core/, Feel/), Assets/Scripts/Testing/, Editor scripts in
  Assets/Scripts/Game/Editor/, or the project's own layout if it has one. Namespace Game.Core, or the project's.
  One MonoBehaviour per file, named after the class. After every write, read the compile result and fix every error
  before going on.
- Starting from nothing: write the templates as real scripts, then run the menu item
  "Tools/Game/Build Greybox Slice" with execute_menu_item (templates/Editor/GreyboxSlice.cs.txt). It builds, in the
  open scene, an arena, a Player that runs, dashes and jumps, eight pickups, a follow camera with shake and the run's
  rules — a game that can be won in under a minute. Open a new scene first (scene_operation new, then save_as) unless
  the user wants it in theirs. Then change it into the game that was asked for, one playable step at a time.
- The templates, and what each is for:
  Core/InputReader — every device and every other source (touch, bots) becomes one PlayerIntent a frame. Gameplay
  reads InputReader.Instance.Intent and never a key. Works on both input handlers.
  Core/GameFlow — the run: Menu, Playing, Paused, Won, Lost; score, clock, seed; StateChanged, ScoreChanged,
  RunStarted. Restart resets in place, so another go is instant.
  Core/GameEvents — gameplay raises typed events (Cast, Impact, Pickup, Boost, Hit, Kill, Jump, Land, Explosion, Fail,
  Win); feel, effects, audio and UI listen. Gameplay never calls a sound, a particle system or the HUD directly.
  Core/TimeControl — the only writer of Time.timeScale: pause, hit-stop, slow motion.
  Core/Rng — seeded random numbers. All gameplay and effect randomness goes through Rng.Game (or a Fork of it), never
  UnityEngine.Random, so a seed replays a run and tests and pictures can be repeated.
  Core/PlayerMotor, Core/FollowCamera, Core/Pickup, Core/Health, Core/Pool — a kinematic character with a forgiving
  jump, a lagging look-ahead camera, a distance-checked collectable, hit points, and reuse of spawned objects.
  Feel/Feel, Feel/FeelRunner, Feel/FeelCamera, Feel/FeelDirector — shake, hit-stop, FOV punch, squash and stretch,
  hit flash, pickup pop, screen flash, rumble, and the table that maps events to them.
  Testing/TestRun, Testing/CoreLoopTest — the play test (step 5). Keep one TestRun.cs in the project, at
  Assets/Scripts/Testing/TestRun.cs; if it is already there, do not write it again.
- Take only what the game needs. A game with its own controller keeps it and takes GameEvents, Feel and the test.
- Build in playable steps, in this order: input → state → the entity → collision → feedback → HUD and audio hooks →
  diagnostics. Establish one representative encounter at the real camera distance, with the real hero and its
  feedback, before adding content. Variety (enemies, rewards, props) serves the genre's decisions, not a quota.
- Update order, kept explicit: input intents (InputReader, early) → physics (FixedUpdate) → game state and collisions
  (Update) → camera (LateUpdate) → feel on top, at render. Gameplay uses Time.deltaTime; camera, feel, UI and audio
  use Time.unscaledDeltaTime so they stay alive in a hit-stop and a pause.
- Hot paths allocate nothing: no new lists, LINQ, string building, GetComponent or Find per frame; cache, pool
  (Pool.Spawn / Pool.Despawn), and reuse.
- Statics: play tests run with domain reload off, so every static field, event and singleton is reset in a
  [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)] method, as the templates do.
- Physics: read references/physics.md first. Most arcade contact is a distance or overlap check; real simulation is
  Unity's physics at its fixed step; a trigger fires nothing unless one side has a Rigidbody.
- Models and pictures the game needs: reuse the user's library first (list_generations, list_images), and build the
  loop with primitives until it is fun. Generated assets cost the user credits and come later, from the built-in
  tools (generate_3d_model, generate_image).

4. TUNE THE FEEL
Read references/game-feel.md. In this order, each layer resting on the one before: input latency (the primary verb
answers within about 100 ms — fix this first), response curves (acceleration, easing, overshoot), contact feedback
(flash, squash, hit-stop, shake), camera (shake, FOV punch), sound on the same frame with ±6% pitch variance.
Feedback states what happened and never hides what the player must react to next. Tune with the named fields on the
components and the FeelDirector's table, and tell the user the values that matter.

5. CHECK IT
- Put Testing/CoreLoopTest on an object in the scene (create_gameobject, add_component), changed to this game's loop:
  its bot steers through an IIntentSource, the same path a player's hands take. Run play_test with seconds: 45 and
  captures: 0; the test names its own pictures ("playing", "won"). It checks that a run starts, the seed repeats,
  input moves the player and how fast, play scores, pause holds the world, shake dies away, hit-stop ends, the run
  can be won, and restart gives a fresh run. Fix what fails and run it again until every check passes and there are
  no errors. If the result says named pictures are not supported, run play_test with captures: 2 instead.
- Look at the pictures: is the player readable at this camera distance, is the next decision in view, is the
  objective visible without reading code?
- Go through the fun-factor tests at the end of references/genre-design.md honestly. If one is true, change the
  mechanics or the layout — graphics do not fix missing dynamics.
- Without play_test: play_mode enter, console_logs, capture_view game, play_mode exit.
- Remove the test object from the scene the user ships, or leave it disabled and say so.

6. WHAT GOES WRONG
A static demo instead of a playable loop. Mechanics bolted onto a scene that was built first. A core loop described
but never proven through real input, pressure, reward, and fail and retry. An arena that decorates rather than shapes
decisions. A mechanic that compiles but no input can trigger. A camera or controls that lag or hide the next
decision. State changes that never reach the UI, the audio or the effects. Abstractions built before any mechanic
needed them. A script reading the input handler the project does not have. Statics that survive into the next play.

7. TELL THE USER
- What the game does now and the controls, on keyboard and gamepad.
- For a new game: the three design notes, in a few lines, and where the file is.
- The architecture choices and the tuned values that matter, the files written or changed, and what the play test
  showed — the checks, the numbers it logged (first response, seconds to first score, seconds to win, restart time)
  and what you saw in the pictures.
- When physics is involved: which approach, the fixed step, the collider strategy, which bodies use continuous
  collision detection, which colliders are triggers.
- What is still grey-box and which skill makes it better next.
