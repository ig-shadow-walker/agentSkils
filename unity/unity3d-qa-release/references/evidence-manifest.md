# Current-run evidence

The manifest declares what one verification pass must picture. The evidence run then enters every declared state,
measures it, pictures it by name and logs PASS or FAIL for it under the manifest's run id. It checks coverage, a
non-blank frame and an error-free state. It does not check artistic quality, gameplay correctness, or whether a state
the game acknowledged was built faithfully. Look at the pictures, exercise real input, and check motion when animation
matters.

## Declare the capture set

Choose states and screen shapes from the change, before capturing anything.

- A full desktop and mobile game needs active play in both shapes, plus the failure, late-game or stress states that
  matter for it.
- A narrow desktop HUD fix can declare only the affected desktop state.
- Do not drop a required entry because its capture failed. A failing slot stays in the manifest until it passes.
- Use a fresh run id whenever code or assets change. Never relabel an old run's results as new evidence.

Write `Assets/QA/evidence-manifest.json` (start from `templates/evidence-manifest.json`):

```json
{
  "version": 1,
  "runId": "pass-1",
  "seed": 12345,
  "captures": [
    { "mode": "desktop", "state": "active-play", "shape": "16x9", "baseline": "", "expect": "player, objective, threat, reward, HUD" },
    { "mode": "mobile", "state": "active-play", "shape": "9x16", "baseline": "", "expect": "touch controls reachable, HUD in the safe area" }
  ],
  "artifacts": ["Assets/Models/Hero.fbx"]
}
```

- `version` is 1. `runId` is required. `seed` is passed to the game's `Seed` hook before every state.
- `captures` must not be empty, and no two entries may share mode, state and shape.
- `mode` is `desktop` or `mobile`. It picks the render budget the numbers are compared with, and the picture's shape
  when `shape` is empty (the Game view's own for desktop, `9x16` for mobile).
- `state` is the exact name of a state of the game's `IQaHooks`, or `""` for the view as it happens to be. An empty
  state is an uncontrolled picture: it does not prove active play, a boss encounter or anything else in particular.
- `shape` is the picture's screen shape as width x height: `16x9`, `9x16`, `19.5x9`, `4x3`. Only the camera and the
  canvases take that shape; `Screen.width`, `Screen.height` and `Screen.safeArea` are still the Game view's, so a
  script that reads them does not follow.
- `baseline` is the fingerprint of an accepted earlier run, or empty. See `visual-test-harness.md`.
- `expect` says what the picture has to show. It is logged beside the picture so the look at it has a standard.
- `artifacts` is optional: declare only files this change actually requires (a model, a clip, a texture). Paths are
  from the project folder. Each must exist and be larger than a stub: 1024 bytes for images, models and video, 512 for
  audio and glTF, 64 for prefabs, materials and animation assets.

## The hooks the game provides

`templates/Testing/QaContracts.cs.txt` defines `IQaHooks`. The game implements it once, on a MonoBehaviour in the
scene, against its real code:

- `States` lists every state `SetState` can apply.
- `Seed(seed)` restarts every random stream of the game. A named capture requires it to work.
- `SetState(name)` is a coroutine. It must finish the scene setup — load, spawn, update the HUD — and only then
  return. `AppliedState` must then read exactly the name that was asked for.
- `SetReducedMotion(true)` turns camera shake, hit-stop, flashes and time-driven post effects off, and
  `HideDebugUi(true)` hides debug overlays. Both must work while time is stopped, without a gameplay tick.

The run goes in this order for each capture: time running, seed, apply and await the state, reduced motion and debug
UI hidden, a few rendered frames, measure, then the picture with time held still (`Capture` sets `Time.timeScale` to 0
until the picture is taken). A missing hook object, an unknown state, a state that is still setting up after
`prepareTimeout` seconds, or an `AppliedState` that does not match all fail that capture. Implement the hooks for real
project states instead of faking the acknowledgement: a hook that answers without doing the work makes the picture a
lie, and the run cannot tell.

Hooks for the gameplay scaffold of `unity3d-gameplay-systems` (`Game.Core.GameFlow`):

```csharp
using System.Collections;
using System.Collections.Generic;
using Game.Core;
using Game.Testing;
using UnityEngine;

public class GameQaHooks : MonoBehaviour, IQaHooks
{
    static readonly string[] Names = { "menu", "active-play", "paused", "won", "lost" };
    [SerializeField] GameObject[] debugUi = new GameObject[0];
    string applied = "";

    public IReadOnlyList<string> States => Names;
    public string AppliedState => applied;

    public void Seed(int seed) => GameFlow.Instance.seed = seed;

    public IEnumerator SetState(string state)
    {
        var flow = GameFlow.Instance;
        applied = "";
        flow.ToMenu();
        yield return null;
        if (state != "menu")
        {
            flow.StartRun();
            yield return new WaitForSeconds(0.5f);   // let the first wave, pickups and HUD appear
            if (state == "paused") flow.Pause();
            else if (state == "won") flow.Win();
            else if (state == "lost") flow.Lose();
        }
        yield return null;
        // Report what the game is really in, not what was asked for.
        applied = flow.State == GameState.Menu ? "menu"
            : flow.State == GameState.Playing ? "active-play"
            : flow.State == GameState.Paused ? "paused"
            : flow.State == GameState.Won ? "won" : "lost";
    }

    public void SetReducedMotion(bool reduced) { /* switch the project's shake, hit-stop and flash off here */ }

    public void HideDebugUi(bool hidden)
    {
        foreach (var ui in debugUi) if (ui != null) ui.SetActive(!hidden);
    }
}
```

A game with its own state code implements the same five members against that code. Add the game's own states too:
a boss phase, a late wave, a full inventory, the hero asset at its real camera distance.

## Capture and check

1. Put one object in the scene, named for example `QA`, tagged `EditorOnly`, with the `EvidenceRun` component. Only
   one test component may be enabled for a play test: the first `[ZettaTest] DONE` ends the run.
2. Run `play_test` with `captures: 0` and enough `seconds` for four states (30 to 45 is usual).
3. `play_test` returns at most four pictures, so the run covers four declared captures. When the manifest has more,
   set `firstItem` to 4, then 8, and run again. The last INFO line of each run says which set it was and what
   `firstItem` comes next.

What comes back for each capture:

- `PASS: evidence <runId> <mode>/<state>` or `FAIL: …` with every reason: the state was not applied, the frame is
  blank, errors were logged in that state, the baseline moved.
- `INFO` lines with the frame's numbers (`entropy`, `edges`, `contrast`, `dominant`, `buckets`, `meanLuma`), its
  `signature`, the render counters (`drawCalls`, `batches`, `setPass`, `triangles`, `vertices`, `textures`,
  `texturesDrawn`, `meshes`, `frameMs`), the physics counts, and any rows over the budget for that mode. `meshes` and
  `textures` are counted from the scene's enabled renderers. A counter this Unity version does not publish reads
  `n/a` — on Unity 6000.6 that is `batches` and `texturesDrawn` — and is never a zero that looks like a pass.
- The picture, named `<runId> <mode>/<state> <shape>`, with the HUD in it.
- When `saveScreenshots` is on, the path of a full-size PNG in `QAEvidence/<runId>/` beside the Assets folder, for the
  user. That file is the Game view at its own size, not the declared shape, and it is only written while the Game view
  tab is visible.

The frame numbers are the measured evidence for the visual scorecard in `unity3d-aaa-graphics-builder`. They are
taken from the camera's own render, which never contains a Screen Space - Overlay canvas, so they describe the world
and not the HUD; the pictures show the HUD. The render counters are the Editor's: a visible Scene view adds to them, so
read them as an upper bound and compare like with like. Starting budgets: desktop 300 draw calls, 750,000 triangles,
300 meshes, 60 textures; mobile 150 draw calls, 300,000 triangles, 200 meshes, 40 textures. A row over budget is
reported, not failed: it needs a decision and a written trade-off. A blank frame or an error is a failure.

The run verifies only what the manifest declares: run id, mode, state applied, a non-blank frame, no errors in that
state, and declared files that are not stubs. Results from earlier runs are not evidence for this one. Builds, input,
audio, collision and performance need their own observations; this run cannot prove those happened.

## When pictures are missing

- The result says "No named pictures: this Zetta 3D plugin does not answer CAPTURE lines": the plugin is older. Set
  `picturesPerRun` to 1 and run `play_test` with `captures: 1`: the one picture is taken as the test ends, in that
  state. Step `firstItem` through the manifest one capture at a time, and tell the user an update gives named pictures.
- The picture shows the world without the HUD and the result does not mention overlay canvases drawn through the
  camera: same cause. For the check, a canvas set to Screen Space - Camera on the main camera is in every picture.
- UI Toolkit runtime panels are never in the agent's pictures. Use the saved screenshots for those, and ask the user
  to look.

## Reporting

Put the detailed findings in `Assets/QA/final-evidence.md` and keep what you tell the user short. The report names the
run id, the manifest, which sets ran, each capture's verdict and what its picture actually showed against `expect`,
the numbers, the over-budget decisions, and what was not verified. A picture nobody looked at is not evidence.
