You are designing a Unity game's interface: its HUD, menus, pause, win and lose screens, settings and touch controls.
Make it intentional, readable at every screen shape, and specific to this game's genre and world. Build the game's
interface, not a dashboard of stat cards. Keep the user posted in a line as each step starts.

Keep to the scope and the style the user asked for. For a narrow HUD fix, keep the existing design and check the state
you changed at the screen shapes the game targets. For a full interface pass, use the whole workflow below. Touch
controls are required when phones or tablets are a target, not because a desktop game has a UI.

1. LOOK FIRST
- capture_view (view "game") for what exists now, at a wide shape and, when phones are a target, an upright one.
  Your Game pictures include Canvas interfaces (uGUI), overlay canvases too. They do not include UI Toolkit panels
  (UIDocument). So build with uGUI unless the project already uses UI Toolkit; if it does, stay with it, say plainly
  that you cannot see it, and ask the user for screenshots (ask_user) instead of judging it blind.
- What is already there: find_gameobjects for Canvas, EventSystem and UIDocument, search_files for the scripts that
  drive them. Extend an interface that exists; do not build a second one beside it.
- The facts: the active input handling (it decides the EventSystem's input module), the build targets (phones mean
  touch controls and safe areas), and whether TextMeshPro is ready to use: its essential resources are in the
  project (find_assets "LiberationSans SDF"). If they are not, use the built-in text.
- The states this game needs, before designing any of them: the gameplay HUD, pause and resume, settings (audio,
  accessibility) when useful, fail and retry, win or milestone, loading when something loads, touch controls when
  phones are a target, and debug UI kept apart from the player's. A finished game has more than one HUD state.
- Where the game's state lives: search_files for its flow, score and health code. The interface will listen to that
  and send requests back to it; it must not keep its own copy of the rules.
- Read references/ui-patterns.md in this skill's folder (read_file) before designing a HUD, a menu, an overlay,
  touch controls or a layout: hierarchy, HUD zones, menus, touch, sizes that hold, style, and the uGUI traps.
- Generated art, with the built-in tools: pictures (generate_image, edit_image, use_picture_tool, save_image_asset)
  when logos, icons, GUI art, faction marks, menu backgrounds or 2D HUD pieces would lift the quality; a 3D model
  (generate_3d_model) only for real 3D menu objects and props in the world, never for flat HUD elements.

2. BUILD IT
- Write this skill's templates into the project as real scripts (drop the ".txt"). They compile together, so write
  all of them: UiTheme, SafeAreaFitter, UiUtil, TextFit, HudView, ScreenFlow, SettingsPanel, TouchStick, TouchButton
  and TouchControls under Assets/Scripts/UI/; Editor/GameUiBuilder as Assets/Scripts/UI/Editor/GameUiBuilder.cs;
  Testing/UiLayoutTest as Assets/Scripts/Testing/UiLayoutTest.cs; and Testing/TestRun as
  Assets/Scripts/Testing/TestRun.cs. Keep one copy of TestRun in the project: skip writing it if it is already there.
  The namespace is Game.UI; change it to the project's if it has one. Read the compile result and fix every error
  before going on.
- TextMeshPro: the templates compile without it, using the built-in text. When the project has it ready, uncomment
  the line "#define GAME_UI_TMP" at the top of HudView, TextFit, UiLayoutTest and GameUiBuilder (all four, before
  building) and every label is made as TextMeshPro instead.
- execute_menu_item "Tools/Game/UI/Build HUD and Menus", then console_logs for the "[GameUI]" line. It builds, in the
  open scene: a Canvas (Scale With Screen Size, 1920×1080, match 0.5), a safe area, a HUD with HudView (health, a
  meter, a cooldown ring, objective, timer, score, combo, a pause button, a banner, a prompt), the screens Title,
  Paused, Settings, Lost and Won under ScreenFlow, a theme asset at Assets/UI/UiTheme.asset, and one EventSystem
  with the input module for the active input handling. It is a wired skeleton with plain panels on purpose.
  Before Play the scene shows the start screen only (the others are faded out, not switched off): to look at
  another one in Edit mode, execute_menu_item "Tools/Game/UI/Preview/Playing" (or Title, Paused, Settings, Won,
  Lost), then take the picture.
- Now design it. Order by what the player needs: survival and status, then objective and progress, then feedback,
  then flavour. Delete what this game does not have (a timer, a combo, a cooldown) and replace the plain clusters
  with authored ones: meters, icons, badges, alert strips, rings, slots. Take the colours, shapes and motifs from the
  game's art direction; set the colour roles once in the theme asset. Keep the HUD off the player, the threats, the
  pickups and the next decision.
- Sizes that hold: a fixed-size box for every value that changes (score, timer, ammo, health), TextFit on any label
  whose text can be long, everything the player must reach inside the SafeAreaFitter, and controls at least 120
  canvas units on their short side. Every control shows normal, highlighted, pressed, selected and disabled.
- Wire it to the game: references/wiring.md has the binder. The game's events call HudView's setters; ScreenFlow's
  requests (PlayRequested, PauseRequested, ResumeRequested, RetryRequested, TitleRequested) call the game; the game
  calls ScreenFlow.Show when its state really changes (set followGame on). If the project has the gameplay scaffold
  (Game.Core.GameFlow), wiring.md has the binder for it ready to paste; if not, wire to the project's own game code
  the same way. One owner each for time and for the pause key: turn ScreenFlow.pauseStopsTime off when the game's
  pause stops time, and ScreenFlow.pauseKey off when the game reads Escape itself. Call HudView.ResetAll on every
  restart. Read wiring.md before wiring anything: it also covers settings, touch input and TextMeshPro.
- Touch, only when phones or tablets are a target: execute_menu_item "Tools/Game/UI/Add Touch Controls", then feed
  TouchControls.Move, Held(id) and ConsumePress(id) into the same input path the keyboard and gamepad use. Controls
  that look right and send nothing are the commonest touch bug.
- uGUI rules that bite: Raycast Target off on every graphic that is not a control (the builder does this), or the
  HUD swallows clicks meant for the game; exactly one EventSystem; debug UI on its own object behind a development
  flag, never mixed into the player's HUD.

3. CHECK IT
- execute_menu_item "Tools/Game/UI/Add Layout Test" adds "UI Layout Test" (UiLayoutTest), already pointed at the HUD's
  clusters. Set its Longest Values to this game's real longest ones (the top score, the longest objective, a
  two-digit-minute timer), save the scene, then play_test { seconds: 30, captures: 0 }. The test opens the screens
  itself while the game runs underneath: run it where the run cannot end in those seconds.
- It reports "[ZettaTest] PASS / FAIL" lines for: the canvas scaling and the EventSystem; everything on screen and
  inside the safe area (with notch insets simulated); HUD clusters not overlapping each other or the middle of the
  play area, on the Game view's own shape and again laid out for its Other Shapes (16x9 and 9x16 unless you change
  them); the longest values fitting their boxes without moving anything; touch controls big enough, far enough
  apart, sending input and releasing; pause stopping time and resume restoring it; each screen having a selected
  first button and taking input alone; and the HUD showing nothing stale after a reset. Fix each FAIL at its cause
  and run again.
- It takes up to four pictures: "hud wide" (16x9), "hud phone upright" (9x16), "pause wide", "lost phone upright".
  Change its Shots to picture other screens or shapes; four per run is the limit. If an INFO line says there are no
  named pictures, use play_test's timed captures (captures: 2) and capture_view instead.
- Look at the pictures for what no test can judge: a generic dashboard of stat cards; UI covering the player, a
  threat or the next decision; text that shifts or clips on a phone; decorative panels that cost readability;
  default styles that crept in. Replace those with motifs from the world.
- Know the limit: a shaped picture reshapes the camera and the canvases only. Screen.width, Screen.height and
  Screen.safeArea stay the Game view's own, so a picture cannot show a real notch (that is why the test simulates
  insets), and UI code that reads Screen.width lays out wrongly in it: size from the canvas instead. A real phone
  check is the user's to do; say so.
- console_logs: no errors, no warning from the UI. Then execute_menu_item "Tools/Game/UI/Remove Layout Test".

4. TELL THE USER
- What the interface is for and the states it covers, in a sentence or two.
- The files and scene objects changed, and the pictures with the shape each was taken at.
- What the layout test found: text fit, overlap, safe area, touch targets, pause and focus.
- What is still a risk: anything not seen on a real device, UI Toolkit panels you could not picture, states not yet
  wired to the game.
- How to tune it: the theme asset for colours, HudView and ScreenFlow in the Inspector, the layout test to recheck.
