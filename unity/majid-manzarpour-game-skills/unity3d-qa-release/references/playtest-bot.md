# Bot playtest

An automated playtest drives the game through scripted real input and measures whether it actually plays: objective
progression, the player answering input, soft-lock windows, and an error-free run. A game that renders beautifully but
cannot be progressed by a scripted sweep is not release-ready. Use the bot for release-ready gameplay claims and for
checking difficulty and fairness. The evidence run proves the game renders; the bot proves it plays.

## What it needs

- An `IBotProbe` in the scene, reading the game's real state every time it is asked: the player's position, a score
  or objective number that rises with progress, and whether the run is complete or failed. Without one the bot
  follows the object tagged `Player` and can measure movement only; the progress check then fails and says so.
- `IQaHooks` with at least `Seed` and `SetState`, so every run starts from the same place (see
  `evidence-manifest.md`).
- All gameplay randomness routed through the seeded generator. Otherwise the bot's numbers are noise.
- Hands. With the Input System package active, `InputSystemBotControls` is added automatically: it creates a
  keyboard, a mouse and a gamepad for the test and presses real keys and buttons, so the game's own input code is what
  runs. Its `actions` list maps the names the script uses (`jump`, `fire`, `dash`, `interact`, `pause`, `confirm`) to
  keys and buttons: change it to the game's bindings. With only the old Input Manager, input cannot be fed from code:
  the game implements `IBotControls` on an adapter over its own input layer.

## Setting it up

Write `templates/Testing/PlaytestBot.cs.txt` (with `QaContracts`, `QaSupport`, `QaMetrics`, `InputSystemBotControls`
and `TestRun`) into the project. Put `PlaytestBot` on the scene's `QA` object, as the only enabled test component, and
run `play_test` with `captures: 0` and `seconds` a little over the script's length (the default sweep is about 19
seconds; `play_test` runs for at most 60, so a longer playthrough is several runs from different start states).

Adapt `script` to the game's controls and level. Each step holds a move and some actions for a number of real seconds,
then the bot samples the probe:

- an endless runner bot holds forward and switches lanes on a cadence;
- an arena game sweeps the play space (the default: forward, then rows left and right);
- a tower defence bot presses a build action on a pad and starts waves.

Game-specific hooks (a `late-wave` state, for example) can set up later states, but exercise the actual player
controls separately, so a hook cannot hide broken input.

## The numbers and what they mean

The bot logs one `INFO: bot <label>: …` line and a PASS or FAIL per assertion.

- `framesAdvanced` — the loop survived the whole run. Must be over 100, or over 4 a second when the run is too
  short for that. A stall here is a crash or a frozen loop. Under 10 a second the bot also says Unity ran slowly
  (a hidden window or a sleeping display does that): run it again with Unity in front.
- `distanceTravelled` — the player answers input. Must be over 5 units. Near zero under held keys means the input
  mapping is broken, or input never reached the game.
- `scoreAfter` against `scoreBefore`, and `stepOfFirstScore` — objective progression, and how quickly a naive player
  finds it. The score must rise. If a scripted sweep never scores, the objective is unreachable, unreadable or broken.
- `softlockWindows` — steps in which frames advanced but held input produced neither motion (under 0.2 units) nor
  progress. At most 2. Repeated windows mean the player is stuck on geometry, an input state is dead, or a fail state
  never recovers.
- `lowestBelowStart` — how far under its starting height the player got. Over `maxFall` (20 units) fails "the
  player stays in the level": it walked, climbed or jumped out and fell. A long fall also inflates
  `distanceTravelled`, so read the two together. Set `maxFall` to the level's real drop for a game about descending,
  or to 0 to switch the check off.
- Time to first fail, for games that can be lost — run the bot again with `expectFail` on and a reckless script that
  seeks hazards. The fail state must trigger within `failWithin` seconds, and `retryAction`, pressed through the real
  controls, must restore play: the bot then holds forward and the player must move again. A game that cannot be lost
  has no pressure, and a fail state that cannot be retried is a release blocker.
- `errors` — errors, exceptions and failed asserts logged during the run. Must be 0.

## Caveats of playing in the Editor

- A play test runs with the chat focused, not the Game view, and the Input System normally keeps keyboard and
  pointer input away from an unfocused game. `InputSystemBotControls` switches two Input System settings for the run
  (all device input goes to the Game view; focus is ignored) and puts them back when it is disabled. If
  `distanceTravelled` is 0 with real devices, check that first, then the `actions` bindings, then whether the game
  reads a specific device or control scheme the test devices are not part of.
- Frame times in the Editor are not the player's. The bot's numbers are about function: the loop runs, input works,
  the objective moves. Do not quote Editor frame time as performance.
- Run one play test at a time, with one test component enabled. Two bots in a scene press each other's keys.
- A desktop Editor run is a desktop signal, not a phone. Validate mobile performance and real touch on real hardware,
  and say so when you have not.
- A `play_test` uses domain reload off: static state the game does not reset survives from the previous run and
  skews the next one. A bot whose second run behaves differently from its first has found exactly that bug.

## Difficulty and fairness

For a game with fail states, run the bot at two skill levels: `reactionDelay` 0 (label `fast`) and 0.3 seconds between
steps (label `slow`), same seed, same script. Compare `survivedSeconds` and the score.

- If the slow bot survives as long as the fast one, the difficulty pressure is decorative.
- If even the fast script cannot survive the first threat, the opening is unfair.

Report both runs when difficulty tuning is in scope.

## Adapters for the gameplay scaffold

A game built on `unity3d-gameplay-systems` exposes `Game.Core.GameFlow` and `Game.Core.InputReader`. With the Input
System active, keep the default real-device hands and add only a probe:

```csharp
using Game.Core;
using Game.Testing;
using UnityEngine;

public class GameBotProbe : MonoBehaviour, IBotProbe
{
    Transform player;

    public Vector3 Position
    {
        get
        {
            if (player == null)
            {
                var found = GameObject.FindWithTag("Player");
                if (found != null) player = found.transform;
            }
            return player != null ? player.position : Vector3.zero;
        }
    }

    public float Score => GameFlow.Instance.Score;
    public bool Complete => GameFlow.Instance.State == GameState.Won;
    public bool Failed => GameFlow.Instance.State == GameState.Lost;
}
```

With only the old Input Manager, also feed intents straight into the scaffold's input layer. This skips the device
bindings, so say in the report that the bindings themselves were not exercised:

```csharp
using System.Collections.Generic;
using Game.Core;
using Game.Testing;
using UnityEngine;

public class GameBotControls : MonoBehaviour, IBotControls, IIntentSource
{
    Vector2 move, look;
    readonly HashSet<string> held = new HashSet<string>();
    readonly HashSet<string> tapped = new HashSet<string>();

    void OnEnable()
    {
        InputReader.Instance.AddSource(this);
        InputReader.Instance.devicesEnabled = false;   // the bot alone drives this run
    }

    void OnDisable()
    {
        if (InputReader.Instance == null) return;
        InputReader.Instance.RemoveSource(this);
        InputReader.Instance.devicesEnabled = true;
    }

    public void SetMove(Vector2 value) => move = value;
    public void SetLook(Vector2 value) => look = value;
    public void Press(string action) => tapped.Add(action);
    public void SetHeld(string action, bool isHeld) { if (isHeld) held.Add(action); else held.Remove(action); }
    public void ReleaseAll() { move = look = Vector2.zero; held.Clear(); tapped.Clear(); }

    // InputReader asks every source for its part of this frame's intent.
    public void Contribute(ref PlayerIntent intent)
    {
        intent.Move += move;
        intent.Look += look;
        intent.Jump |= tapped.Contains("jump");
        intent.JumpHeld |= held.Contains("jump");
        intent.Fire |= tapped.Contains("fire");
        intent.FireHeld |= held.Contains("fire");
        intent.Dash |= tapped.Contains("dash") || held.Contains("dash");
        intent.Interact |= tapped.Contains("interact") || tapped.Contains("confirm");
        intent.Pause |= tapped.Contains("pause");
        tapped.Clear();
    }
}
```

A game with its own input and state code implements the same interfaces against that code.

## Reporting

Put in the QA evidence: the bot's INFO line for every run (steps, frames, score before and after, distance, soft-lock
windows, errors, survival time), the seed, and PASS or FAIL per assertion. Report the bot decision the way the visual
harness decision is reported: added, extended, or skipped with the reason.
