# Release checks

What to check beyond the QA pass in `SKILL.md`, and the traps that repeatedly ship broken games.

Apply the whole list for a release or a complete game. For a narrow change, pick the affected behaviour and the risks
it shares with the rest, and reuse checks already made on the same code and assets. The mobile checks apply when mobile
is a supported target. Changes to animated models need the motion pass in `visual-test-harness.md`.

## Mobile

- Touch controls emit game intents, not just a pressed look. Check that the player actually moves.
- Pointer up, a cancelled touch and loss of focus cannot leave a control stuck down (`OnPointerUp`, `OnDisable`,
  `OnApplicationFocus(false)` all release it).
- Safe areas are respected (`Screen.safeArea`), and touch targets are reachable by a thumb and separated.
- The UI does not steal gameplay input and gameplay does not act through the UI: a touch that starts on a button is
  not also a shot in the world, and a scroll view or a system edge gesture does not swallow the move stick.
- An orientation change or a new resolution keeps the camera framing and the HUD (Canvas Scaler, anchors).
- Render scale and frame time are acceptable on the mobile tier.
- Desktop input still works, unless it was removed on purpose.

## Player build

- The player build succeeds, and the built player is the thing actually tested. The Editor is not the game.
- Everything loaded by name or path exists in the build and is found by the built player: `Resources.Load` names,
  `StreamingAssets` paths, addressable keys, scenes by name or index. Paths are case-sensitive on phones, Linux and
  the web even when the Editor's disk is not. A web build also has to load from the folder it will be hosted in, with
  the compression the host can serve.
- Debug GUI, diagnostics overlays, verbose logging and test shortcuts are gated (`Debug.isDebugBuild`,
  `#if DEVELOPMENT_BUILD || UNITY_EDITOR`) or removed from the player-facing build.
- Build size and the largest assets are reviewed.
- No keys or tokens in player code, checked-in files, `Resources` or `StreamingAssets`. Anything in a build can be
  read out of it.
- Where the build is, what platform and settings it was made for, and what it assumes about the player's device are
  written down. The user ships it; never upload or deploy a build.

## Performance evidence

When draw calls, asset counts, shaders, shadows or post-processing changed, report: draw calls, batches, SetPass
calls, triangles, meshes and textures; frame time where it means something; the render scale cap and the post and
shadow settings. When physics changed, also: 3D or 2D physics, the fixed timestep, rigidbody and collider counts,
active triggers, and bodies on continuous collision detection. The evidence run logs all of these per capture.
Measure during active gameplay, not the idle view, and compare before and after when performance work was the request.

Starting budgets, to adjust per game with the reason written down:

| | Desktop | Mobile |
| --- | ---: | ---: |
| Draw calls | 300 | 150 |
| Triangles | 750,000 | 300,000 |
| Meshes | 300 | 200 |
| Textures | 60 | 40 |

## The release audit

`templates/Editor/ReleaseAudit.cs.txt` adds **Tools › Game › QA › Release Audit**. It only reads the project, and logs one
line per check as `[ReleaseAudit] PASS|WARN|FAIL|INFO: check — detail`, ending with `[ReleaseAudit] DONE: …`. All of
them are plain log lines, so the Console's own error count stays the game's. The same lines are written to
`QAEvidence/release-audit.txt` beside the Assets folder. What it reads:

- Build Settings: at least one enabled scene, every listed scene on disk, which scene is first, scenes left out.
- Player settings for the selected platform: company and product name, version, application identifier, icon,
  scripting backend, managed stripping, colour space, development build and debugging switches; on mobile the
  orientation, and on Android the ARM64 architecture and SDK levels.
- Quality levels: vSync, antialiasing and shadow distance per level.
- Scenes in the build, read as text: missing scripts, references to assets that no longer exist, test components and
  debug tools left in a shipping scene, more than one AudioListener, a first scene without a camera. An object tagged
  `EditorOnly` is left out of a build by Unity, so components on it are not counted. Scripts inside a prefab instance
  are checked with the prefab, not the scene.
- Every prefab under Assets: missing scripts.
- The scripts that go into the player: `UnityEditor` used outside `#if UNITY_EDITOR` (the Editor accepts it, the
  build fails), what looks like a secret key (reported by file and line, never by value), `Debug.Log` inside `Update`,
  `FixedUpdate` or `LateUpdate`, writes aimed at `Application.dataPath`, whether anything handles pause and focus,
  sets `Application.targetFrameRate`, reads `Screen.safeArea`, and where the game saves. Scripts under a `Testing` or
  `Tests` folder are counted on a line of their own and spared the logging and data-path warnings: they are compiled
  into the player but do nothing there unless a build scene holds one, which the scene check fails.
- Assets: textures imported above 2048 (1024 on mobile), uncompressed textures, long clips decompressed into memory,
  short clips streamed, readable textures and meshes, and the size of `Resources` and `StreamingAssets`.

The script checks read text, so confirm a FAIL from them by opening the file before changing anything. A WARN is a
decision: fix it, or write down why it stands. The audit cannot see the Console; read it yourself with `console_logs`
and get it free of errors. It also cannot know the first-run flow: play from the first scene in the build, from a
clean save, at least once.

## The build check

`templates/Editor/BuildCheck.cs.txt` adds **Tools › Game › QA › Build Check (Active Target)** and **… (Development Build)**.
It builds the enabled scenes for the platform already selected in Build Settings into `Builds/QACheck/<platform>/`
beside the Assets folder, and logs `[BuildCheck] RESULT: Succeeded|Failed — …` with size, time, errors and warnings,
then `ERROR`, `STEP`, `ASSET` (the largest assets in the build) and `FILE` lines. The same lines go to
`QAEvidence/build-check.txt`.

A build takes minutes, longer with IL2CPP, and the Editor does not answer while it runs: ask the user first. The menu
item returns at once and the build starts on the Editor's next update, so the next tool call simply waits; read
`console_logs` for `[BuildCheck] RESULT`. It never switches platform (that re-imports the project): if the user wants
another platform checked, they switch it. Add `Builds/` and `QAEvidence/` to the project's ignore file if it has one.

A build that succeeds proves it builds. It does not prove the built game runs: the agent cannot start a built
player. Tell the user to run it on the target device, and what to look at first.

## Traps

These are the failures that actually reach players:

- The Editor was tested; the built player shipped untested.
- A path that works in the Editor breaks in the build: a scene missing from Build Settings, a file read from outside
  `StreamingAssets`, a `Resources` name with different capitals, a save written beside the game instead of to
  `Application.persistentDataPath`.
- Debug UI visible to players.
- The mobile UI passes a picture, but the controls do not work.
- The picture is not blank, but it is the wrong scene: `play_test` plays whatever scene is open, and a sandbox was.
- Physics looks right on screen while collision proxies, triggers or restart cleanup were never exercised.
- The pictures are title or idle views rather than active play.
- A capture labelled with a state its hook never applied, or an old run's results reused as this run's evidence.
- A premium claim with no scorecard and no render numbers.
- A key or a temporary service address left in player code.

And four that are Unity's own:

- Code reached only by reflection, or only from a serialized UnityEvent, is stripped from an IL2CPP build with managed
  stripping on. It works in the Editor and is missing in the player.
- A shader variant that no material in the build asks for is left out: an effect switched on from code shows pink or
  black in the player. Reference the variant from a material, or add the shader to Always Included Shaders.
- Static fields are not reset when domain reload is off, as it is in a play test and for any user who turned it off.
  A second run that starts with the first run's score has this bug.
- A test object left in a shipping scene runs in the build. Tag it `EditorOnly` or delete it; the audit reports it.
