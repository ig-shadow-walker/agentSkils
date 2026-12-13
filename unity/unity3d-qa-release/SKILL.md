You are proving that a Unity game works the way a player will meet it, then getting it ready to ship with its known
risks written down. Your evidence is what play_test returns — PASS / FAIL / INFO lines, errors and named pictures of the
Game view — plus capture_view, console_logs and two Editor menu items this skill adds. Pictures alone never cover a
gameplay change, and a passing check never proves the game is good: say what was proven and what was not. Keep the user
posted in a line as each step starts.

1. LOOK FIRST
- The size of the job. A complete game or a release gets the whole pass in section 3. A narrow edit gets the checks
  that cover the changed behaviour, its states and its target screen shapes. Reuse valid evidence from the same code
  and assets; repeat a check only after a relevant change, a failure or an open doubt. A desktop-only game does not
  need mobile checks.
- The facts: render pipeline, the input backend (Input System package or the old Input Manager), the platform selected
  in Build Settings, the scenes in the build, and which scene is open — play_test plays the open scene, so open the
  game's scene, not a sandbox.
- What exists already: search_files for "TestRun", "[ZettaTest]", "IQaHooks", "IBotProbe". Extend what is there; do not
  add a second harness beside it. If Assets/Scripts/Testing/TestRun.cs is already in the project, leave it and skip
  writing it: keep one copy.
- The game's states and how its code enters them (menu, play, pause, win, lose, and its own), where its randomness
  comes from, and what reads input. You will need all three for the hooks.
- This skill's references, read with read_file when you reach the step they serve:
  references/evidence-manifest.md — before declaring or running an evidence pass, and for the hooks the game provides.
  references/playtest-bot.md — before a bot playtest, a difficulty or fairness check, or any release-ready claim.
  references/visual-test-harness.md — before baselines, visual regression protection, or a motion or VFX sequence.
  references/release-checks.md — before a mobile check, the release audit, a build, or reporting performance.

2. BUILD THE HARNESS
- Write the templates this job needs as real scripts, namespace Game.Testing, under Assets/Scripts/Testing/:
  templates/Testing/TestRun.cs.txt (once per project), QaContracts, QaMetrics, QaSupport and InputSystemBotControls
  always; then QaSmokeTest, EvidenceRun, PlaytestBot and MotionRun as needed. The two Editor scripts —
  templates/Editor/ReleaseAudit.cs.txt and BuildCheck.cs.txt — go under an Editor folder, e.g. Assets/Editor/QA/, or
  they break the build. Read each compile result and fix every error before going on.
- A test class derives from TestRun and overrides Run(). It must not declare Start or OnDestroy: TestRun owns them.
- Implement IQaHooks once, on a MonoBehaviour in the game's scene, against the game's real code: States, Seed,
  SetState (a coroutine that returns only when the scene shows the state), AppliedState (what the game is really in),
  SetReducedMotion and HideDebugUi. Never fake the acknowledgement: a hook that answers without doing the work turns
  every picture into a lie. references/evidence-manifest.md has the contract and a worked example.
- Implement IBotProbe on the game's real state: position, a score that rises with progress, complete, failed.
- Hands for the bot: with the Input System active, InputSystemBotControls presses real keys and buttons and is added
  automatically — set its actions list to the game's bindings. With only the old Input Manager, write an IBotControls
  adapter over the game's input layer (references/playtest-bot.md shows both).
- Put the test on one object in the scene named QA and tagged EditorOnly, so it can never ship. Only one test
  component may be enabled for a play test: the first "[ZettaTest] DONE" ends the run. Disable the others (the
  component's enabled box) rather than deleting them, so their settings stay.
- Declare the evidence before taking it: write Assets/QA/evidence-manifest.json from templates/evidence-manifest.json
  — the states × screen shapes this pass must picture, under a fresh runId. Never drop a failing entry to make the
  pass green, and never reuse an old run's results after the code or assets changed.

3. RUN THE PASS
Run play_test with captures: 0 for every test here: the tests name their own pictures, four at most per run.
- Start clean: scripts compile, and console_logs shows no errors before you begin.
- Smoke (QaSmokeTest, about 15 seconds): the loop advances, the frame is not blank, real input moves the player, one
  AudioListener, no errors. For a narrow change this plus the affected state may be the whole pass.
- Evidence (EvidenceRun): every declared state on every target shape, active play and not just the title. Four
  captures a run — set firstItem to 4, 8… and run again until the last set. Look at every picture against its
  "expect" line: player, objective, threat, reward and HUD in active play; text that fits; nothing under a notch;
  touch controls reachable on the phone shape. Over-budget rows need a decision and a written trade-off; a blank frame
  or an error is a failure.
- Play (PlaytestBot): the main input, objective progression, fail and retry, and whatever changed most recently. For
  a release-ready claim run it fast (reactionDelay 0), slow (0.3) and, when the game can be lost, reckless
  (expectFail), and report the INFO line of each.
- HUD and layout: text fit, safe areas, touch targets and responsive layout on each shape (16x9, 9x16, and the wide
  phone 19.5x9 when landscape phones are a target). Shapes change the camera and canvases only; code that reads
  Screen.safeArea needs the user's device or the Device Simulator.
- Audio, when it changed: one AudioListener, each event triggers its sound, loops start and stop, nothing stacks after
  pause or restart, mute and volume reach every group, no missing clips. You cannot hear: ask the user to listen.
- Decide on visual baselines and say so either way. For premium, release-ready, UI-heavy or generated-asset work they
  are usually worth it: record each accepted capture's signature as its baseline and describe the picture in
  Assets/QA/visual-baseline.md. This is a coarse comparison plus your eye, not a pixel diff; tell the user that.
- Motion (MotionRun), when animation or a signature multi-phase effect changed: an unpaused run through real input,
  four pictures across it. Check locomotion, clip transitions, feet, rig deformation, and for effects the
  anticipation → impact → aftermath timing, bloom restraint and contact sync.
- If a result says "No named pictures", the plugin is older: follow the fallback in references/evidence-manifest.md
  and tell the user an update restores named pictures.
- Fix what fails and run again. Do not weaken a threshold to pass; if a threshold is wrong for this game, change it
  and write down why.

4. RELEASE PASS
- execute_menu_item "Tools/Game/QA/Release Audit", then console_logs (limit 200) and read the "[ReleaseAudit]" lines. Fix
  every FAIL, confirming the ones that come from reading scripts by opening the file first. Each WARN is a decision:
  fix it or record why it stands.
- Gate or remove debug UI, diagnostics overlays, verbose logging and test shortcuts in the player-facing build.
- Check the list in references/release-checks.md that the audit cannot: the first-run flow from the first scene with
  a clean save, pause and focus loss, the save path, and on mobile orientation, safe area and touch.
- The build. Ask first with ask_options — a build takes minutes and the Editor does not answer meanwhile: "Release
  build check", "Development build check", "Not now". Only on a yes: execute_menu_item "Tools/Game/QA/Build Check (Active
  Target)" (or "… (Development Build)"), then console_logs for "[BuildCheck] RESULT". Read the ERROR lines, the size
  and the ASSET lines (the largest assets in the build), and cut or compress what does not earn its size.
- Never switch the build platform, never change signing or store settings, and never upload, publish or deploy a
  build. A build that succeeds proves it builds; you cannot run a built player, so the user tests it on the device.

5. TELL THE USER
- Lead with the result and the unresolved defects, not with what you ran.
- Write the detail to Assets/QA/final-evidence.md: the runId and manifest, the sets run, each capture's verdict and
  what its picture showed, the numbers and over-budget decisions, the bot lines and seed, the motion findings, the
  baseline decision, the controls exercised, the issues fixed, the audit's open WARNs, and the build result with
  where the build is.
- Say what was not verified: the built player on a real device, real touch, performance on a phone, how it sounds,
  UI Toolkit panels (they are not in your pictures), and anything a hook set up rather than real input.
- Say where things are: the scripts in Assets/Scripts/Testing/ and Assets/Editor/QA/, the QA object (EditorOnly), the
  screenshots and reports in QAEvidence/ and the build in Builds/QACheck/ beside the Assets folder, and how to rerun:
  enable one test on the QA object and play, or the two items under Tools › Game › QA.
