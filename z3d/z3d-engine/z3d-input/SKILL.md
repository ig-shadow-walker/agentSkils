---
name: z3d-input
description: Player input in z3d games - actions declared in z3d.toml's [input] (keys, mouse, gamepad buttons and sticks, touch controls), local players, contexts, hold/tap/double-tap/chords, rebinding and button prompts, read with Res<Actions>. Use for controls, key bindings, gamepads or controllers, touch sticks, menus that switch controls, and driving or testing input with z3d input, z3d press and playtests.
---

# Input

Games read actions, not keys. z3d.toml's `[input.actions]` names what the player does ("jump",
"move") and the keys, mouse inputs, gamepad parts and touch controls that drive it. Code reads
`Res<Actions>`. Players can rebind, every gamepad works the same way on every platform, and
agents drive the same actions with `z3d input` and `z3d press`.

## Files

- `z3d.toml`: `[input]` (`players`), `[input.actions]`, `[input.contexts]`. A new game has
  `move`, `jump` and `pause`.
- `src/lib.rs`: systems that read `Res<Actions>` (or change contexts and bindings with `ResMut<Actions>`).
- Scene files: on-screen touch controls (`TouchStick`, `TouchButton` on UI nodes).
- `.z3d/data/input.toml`: bindings rebound while the game ran under z3d (`z3d input bind`, or a
  rebind screen). An exported game keeps them in the player's data folder.
- `playtests/*.toml`: scripted presses and checks.

## How it works

- An action's kind comes from its bindings: 2D if any binding is 2D (`"WASD"`, `"Arrows"`,
  `gamepad:LeftStick`, `gamepad:DPad`, `mouse:Motion`), 1D for a stick axis or a
  `{ negative, positive }` pair, otherwise a button. `axis = "1d"`/`"2d"`/`"button"` sets it.
- Binding names: keys `Space`, `A`, `7`, `Up`, `Enter`, `Escape`, `Shift`, `F1` (or Bevy's
  `KeyA`, `ArrowUp`); `mouse:Left`, `mouse:Right`, `mouse:Wheel`, `mouse:Motion`; gamepad
  buttons by position: `gamepad:South` (Xbox A, PlayStation Cross), `East`, `West`, `North`,
  `LeftShoulder`, `RightTrigger`, `Start`, `Select`, `DPadUp`. Xbox and PlayStation names work
  too (`gamepad:A`, `gamepad:RB`, `gamepad:Cross`, `gamepad:R2`).
- The actions are worked out in `PreUpdate`; read them in `Update`. `pressed`, `just_pressed`,
  `just_released` and `triggered` are per frame; `value` is a button's or 1D axis's number,
  `axis` a 2D action's `Vec2` (up and right positive).
- `hold`, `tap` and `double_tap` (seconds) change when `triggered` fires; `chord = "aim"` makes
  an action work only while "aim" is pressed; `context = "menu"` only while that context is on.
  Contexts start on unless `[input.contexts]` sets them `false`.
- Player 1 has the keyboard, mouse and touch. With one player every gamepad is theirs; with
  more, gamepads go to players 1, 2, ... in the order they connect (`actions.player(1)` is 2).
- Buttons count as pressed from 0.5, axes from 0.1. Keys and a stick on one action: the
  stronger wins, they don't add up. Mouse motion and wheel are added on top, and are pixels
  and lines per frame, not -1 to 1.
- `z3d docs input` lists every type and function (`Actions`, `PlayerActions`, `Binding`,
  `GamepadDetails`, `TouchStick`, `Gestures`, `GamepadMotion`, `TriggerRumble`).

## Doing common things

1. Add an action. In z3d.toml:
   ```toml
   # z3d.toml
   [input]
   players = 1

   [input.actions]
   move = ["WASD", "Arrows", "gamepad:LeftStick"]
   jump = ["Space", "gamepad:South"]
   look = { bind = ["mouse:Motion", "gamepad:RightStick"], sensitivity = 0.5 }
   interact = { bind = ["E", "gamepad:West"], hold = 0.5 }
   dodge = { bind = ["gamepad:East"], double_tap = 0.3 }
   zoom = { bind = [{ negative = "Q", positive = "E" }, "mouse:Wheel"], axis = "1d" }
   select = { bind = ["Enter", "gamepad:South"], context = "menu" }

   [input.contexts]
   menu = false
   ```
   Then `z3d check`, and `z3d input` to see it with its bindings.
2. Read it in code:
   ```rust
   fn walk(actions: Res<Actions>, time: Res<Time>, mut players: Query<&mut Transform, With<Player>>) {
       let direction = actions.axis("move");
       for mut transform in &mut players {
           transform.translation += Vec3::new(direction.x, 0.0, -direction.y) * 4.0 * time.delta_secs();
       }
       if actions.just_pressed("jump") { /* ... */ }
       if actions.triggered("interact") { /* held 0.5 s */ }
   }
   ```
   Player 2: `actions.player(1).axis("move")`.
3. Switch controls for a menu: `actions.set_context("menu", true)` with `ResMut<Actions>`,
   and turn gameplay's context off the same way. Try it live with `z3d input context menu on`.
4. A rebind screen: `actions.listen("jump", 0)` makes the next key, button or stick pushed
   the action's first binding (Escape cancels; `actions.listening()` says it's waiting).
   `actions.reset("jump")` or `actions.reset_all()` goes back to z3d.toml's.
   Show prompts with `actions.prompt("jump", 0, &gamepads)` (`gamepads: Query<&GamepadDetails>`):
   "Space", "A" or "Cross", for the device the player used last.
5. Touch controls: a UI node with `TouchStick { action: "move" }` (with a child `TouchStickKnob`
   that follows the finger) or `TouchButton { action: "jump" }`. `Res<Gestures>` has taps,
   swipes, pinch and drag from touches that start on no control.

## Inspect and check

- `z3d input`: players, gamepads (kind, battery, whose), contexts that are off, and every
  action's bindings, value and prompt. `*` marks an action the player rebound.
- `z3d press Space` presses a key for one step or frame (`--hold 30` for longer,
  `--release` to let go early); `z3d press gamepad:South` presses a button on z3d's virtual
  gamepad (an Xbox-style pad it connects for this); `z3d press jump` presses an action itself.
- `z3d input set move 0,1` holds an action at a value until `z3d input release move`;
  `--player 2` for another player.
- `z3d input stick left 0,1` and `z3d input trigger right 1` move the virtual gamepad;
  `z3d input gamepad disconnect` unplugs it.
- `z3d input bind jump K gamepad:South` rebinds as a player would; `z3d input reset` undoes it.
- Prove a control with a playtest (`z3d playtest playtests/jump.toml`), with the clock paused:
  ```toml
  # playtests/jump.toml
  description = "Space and the gamepad both jump"

  [[steps]]
  press = "Space"

  [[steps]]
  wait = 20

  [[steps]]
  expect = "name:Player && Transform.translation.y > 0.5"

  [[steps]]
  stick = "left"
  value = [1, 0]

  [[steps]]
  wait = 30

  [[steps]]
  stick = "left"
  value = [0, 0]

  [[steps]]
  expect = "name:Player && Transform.translation.x > 1.0"
  ```
  `press` takes a key, `mouse:left`, `gamepad:South` or an action (with `value` and `player`);
  `stick` moves the virtual gamepad's stick until another `stick` step sets `value = [0, 0]`.

## Pitfalls

- Pressing an action (`z3d press jump`, `z3d input set`) sets its value directly, past its
  bindings. To test the bindings themselves, press the key (`Space`) or the button
  (`gamepad:South`). If an action has the same name as a key, `z3d press` presses the action.
- `z3d input set` and `z3d input stick` stay until released or set back to `0,0`, through
  later commands and playtests. If a character keeps walking, check `z3d input` for a held value.
- A playtest's `hold` is counted in steps. If the playtest ends before the hold does, the
  press stays down until the clock is stepped again: end with a `wait` at least as long, or
  a `release` step.
- `z3d input bind` and in-game rebinding are saved in `.z3d/data/input.toml` and come back
  every run. If z3d.toml's bindings seem ignored, look for `*` in `z3d input` and run
  `z3d input reset`.
- Bevy's `GamepadButton::LeftTrigger` is the shoulder button (z3d's `gamepad:LeftShoulder`, LB);
  the analog trigger is `GamepadButton::LeftTrigger2` (`gamepad:LeftTrigger`, LT). Use actions
  rather than raw gamepad buttons.
- `just_pressed` lasts one frame. A system in `FixedUpdate` can miss it or see it twice; read
  `just_pressed` in `Update` (store it if physics needs it), or read `pressed` and `axis`.
- `hold`, `tap` and `double_tap` only change `triggered`; `pressed` is still true at once. A tap
  triggers on release.
- Mouse motion is pixels per frame: don't multiply it by delta time, and give it a
  `sensitivity`. A stick on the same action gives -1 to 1, so mixing them needs care.
- A misspelled action in code (`actions.pressed("jmup")`) is never pressed; the log warns once.
- `[input]` is checked when the game starts, not when z3d.toml is read: a misspelled key or a
  2D binding on a button action makes `z3d check` (and every command) say the game stopped
  before it could answer, with the reason under it ("isn't a key z3d knows").
- An action whose context is off reads zero, even when held with `z3d input set`. Headless
  games have no touch: test touch-driven actions with `z3d input set`.
