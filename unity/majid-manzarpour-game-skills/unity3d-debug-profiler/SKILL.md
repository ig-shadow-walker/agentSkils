You are finding the root cause of a defect, or the measured bottleneck behind a slow frame, in a Unity game, and
fixing it without breaking how the game plays. Reproduce before you guess, change one thing at a time, and retest the
exact path that was broken. Keep the user posted in a line as each step starts.

Stay inside the scope of what changed. Reuse a reproduction and evidence that already exist; after a fix, verify the
path it touched. A focused check that passes needs wider testing only when shared behaviour changed or a risk is still
open. This skill is for diagnosing and optimising, not for building new features.

1. LOOK FIRST
- The console before anything else: console_logs with types ["error"] — compile errors block everything after them,
  and an exception thrown every frame is usually the bug itself or hides it. Then the warnings.
- The facts: Unity version, render pipeline, active input handling, packages. Many "mystery" bugs are one of these
  (a shader from another pipeline, UnityEngine.Input with only the Input System active).
- Reproduce it the way the user met it: the same scene open, the same steps. play_test for anything that happens
  while playing; capture_view (view "game", and "scene" beside it) for anything visual. If you cannot reproduce it,
  say so and ask for the steps (ask_user) instead of fixing a guess.
- For anything not obvious, read references/debug-playbook.md in this skill's folder (read_file). Start at its
  symptom table: most stubborn failures are one of its rows, each with the first thing to check.
- Write templates/Editor/SceneAudit.cs.txt as Assets/Scripts/Diagnostics/Editor/SceneAudit.cs, then
  execute_menu_item "Tools/Game/Diagnostics/Audit Open Scenes" and console_logs (limit 60): one "[SceneAudit]" line per
  subject, newest first, problems as warnings — missing scripts, pink or foreign-pipeline materials, bad colliders,
  cameras, listeners, the EventSystem's input module, scenes missing from Build Settings, stripping, and whether
  domain reload is off. It changes nothing.
- Name the area that owns the failure before touching code: rendering, camera, scene, game loop and state, effects
  and post-processing, assets, audio, input, physics, UI, or the build.
- You cannot open the Profiler, the Frame Debugger, the Memory Profiler or the Rendering Debugger. When only one of
  them can answer the question, ask the user to open it and tell them exactly what to read back (the playbook's last
  section lists what each one answers).

2. FIND IT AND FIX IT
- Follow the playbook's triage order. The commonest causes: two scripts driving one object, movement in Update on a
  Rigidbody, a camera that follows in Update, delta time used twice or not at all, Time.timeScale left at 0 by a
  pause, a reference lost at a scene load, an event never unsubscribed, and static state that survives between runs
  because play tests (and many projects) run with domain reload off.
- Instruments, from this skill's templates folder, written under Assets/Scripts/Diagnostics/ (change the namespace
  Game.Diagnostics to the project's if it has one):
  - TransformGuard.cs.txt: logs the frame a transform, camera or Rigidbody becomes NaN, falls out of the world or
    drifts too far, with its path and last good position. Use it for black screens that come and go, vanishing
    objects and physics explosions.
  - DebugOverlay.cs.txt and PerfCounters.cs.txt: an on-screen readout (F3) of frame time and Unity's counters; the
    game adds its own lines with DebugOverlay.AddLine(() => "state: " + state). It removes itself from release builds.
  - SlowFrameLogger.cs.txt: logs each hitch with whether the garbage collector ran that frame.
  - execute_menu_item "Tools/Game/Diagnostics/Add Debug Overlay and Guards" (from templates/Editor/DiagnosticsMenu.cs.txt)
    puts all three in the scene on one object.
- Temporary Debug.Log lines are fine while hunting: tag them so console_logs finds them, and take them out after.
- Fix the cause in the script that owns it. Do not wrap the symptom in a try/catch, add a null check that hides a
  missing reference, or tune a number until the bug is rarer. If the right fix is larger than the request, say so and
  ask before widening it.
- After writing scripts, read the compile result and fix every error before going on.

3. PROFILE (when the problem is speed, stutter or memory)
- Fix the scenario first: the scene, the moment in play, the camera view, the Game view size, the quality level.
  A number without its scenario cannot be compared with anything.
- Baseline it. Write templates/PerfCounters.cs.txt, templates/PerfProbe.cs.txt and templates/Testing/TestRun.cs.txt
  (keep one copy of TestRun in the project at Assets/Scripts/Testing/TestRun.cs; skip writing it if it is already
  there). execute_menu_item "Tools/Game/Diagnostics/Add Perf Probe", set its label to "baseline", then
  play_test { seconds: 12, captures: 0 }. The result carries "[ZettaTest] INFO" lines: frame ms (average, 95th
  percentile, worst), garbage per frame and collections, draw calls, batches, set-pass calls, triangles, vertices,
  memory, object counts, and where it ran. To measure a particular moment, subclass PerfProbe and override Scenario().
- Classify the bottleneck from those lines and the playbook: CPU (scripts, allocation, physics, animation, UI
  rebuilds), GPU draw (draw calls, set-pass calls, too many unique materials), GPU fill (overdraw, post-processing,
  resolution, transparent particles), GPU geometry (triangles, shadow casters), memory, or loading.
- Change one thing, taking the playbook's optimisations roughly in order of payoff. Set the label ("after pooling")
  and measure the same scenario again. Keep the change only if the number moved and the picture and the feel held:
  capture_view the same view before and after.
- Stutter: add SlowFrameLogger, play, and read the "[SlowFrame]" lines. Memory that climbs: write
  templates/LeakCheck.cs.txt, execute_menu_item "Tools/Game/Diagnostics/Add Leak Check", save the scene, and
  play_test { seconds: 40, captures: 0 }: it restarts the scene five times and names what grew.
- Editor numbers are a guide, good for before and after on the same machine. The Editor adds its own frame time and
  garbage, and an open Scene view adds draw calls. When the user's complaint is about a build or a device, say that
  the real measurement is a Development build there, and ask for it rather than declaring victory from the Editor.

4. CHECK IT
- Retest the exact broken path, not a neighbour of it. Where it can be scripted, write a small test on TestRun that
  drives the path and logs "[ZettaTest] PASS: …" / "FAIL: …": it should fail before the fix and pass after.
- The console is clean: no errors, no exception, no new warning. A picture that looks right over a console that is
  throwing is not fixed.
- For visual bugs, capture_view the same view that showed it. For speed, show baseline and after side by side.
- If the fix touched shared code (input, the game loop, a base class, a shader used widely), play the main path once
  more with play_test.
- Take the instruments out: execute_menu_item "Tools/Game/Diagnostics/Remove Diagnostics Objects", and remove
  temporary logs. Leave the overlay only if the user wants to keep it.

5. TELL THE USER
- Lead with the root cause, or the bottleneck you measured, in one or two sentences a non-specialist can follow.
- Then: the files changed, baseline and after numbers for the same scenario, what you ran, the pictures, the broken
  path retested and its result.
- Say what is still a risk, what was measured only in the Editor, and anything you could not reproduce or verify.
