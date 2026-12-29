---
name: z3d-animation
description: Animation in z3d games - .anim.toml state machines (states, transitions, params, blend spaces, layers, clip events), the Animator component, glTF model clips, 2D sprite sheets, tweens on any field (doors, coins, UI fades), IK (LookAt, Reach), root motion, retargeting, and z3d anim. Use when something should walk, run, idle, jump, play a clip, flip frames, move or fade over time, or turn its head.
---

# Animation

An `Animator` plays an animation file (`.anim.toml` in assets/): a state machine whose states
play a model's clips (3D) or a sprite sheet's frames (2D), switched by params the game sets.
`Tween` takes any field of any component to a value over time. `LookAt` and `Reach` bend bones
after the animation. All of them can be written in scene files.

## Files

- `assets/animations/<name>.anim.toml`: a `model` (3D) or a `[sheet]` (2D), params, clip
  options, states, transitions, layers, `[root_motion]`, `[retarget]`.
- Scene files hold the components; `src/lib.rs` sets params and observes `AnimatorEvent`.
- `z3d docs animation` prints the types and the whole file format; `z3d docs animation Tween` one type.

## How it works

- Each frame (in `PostUpdate`) the animator copies `Animator.params` in, advances every layer,
  then takes at most one transition per layer: the first in the file whose `from` matches and
  whose `when` holds. Params set in `Update` act the same frame.
- A param's default sets its kind: a number, `true`/`false`, or `"trigger"` (used up by the
  transition that reads it, else cleared at the frame's end). `when` takes params, numbers,
  `< <= > >= == !=`, `and`, `or`, `not`, brackets, `time` (0 to 1 through the state) and `done`
  (played through once), the default. `from = "any"` matches every state but the target.
- A state is a clip's name, `{ clip, loop, speed }`, or a blend space over one param,
  `{ blend = "speed", clips = { walk = 1.5, run = 4.0 } }`, or two: `blend = ["x", "y"]` with
  `[x, y]` points.
- 3D clips are the glTF's animation names. `clips = ["animations/dance.glb"]` adds another
  file's (as `dance/<name>` or `<name>`), retargeted when its skeleton differs (`[retarget]`
  maps bone names). The Animator spawns the model itself. The model needs no clips of its own, and
  a clip file changed while the game runs shows at once. To make clips: the `z3d-animate` skill.
- 2D: `[sheet]` cuts `image` into `frame = [w, h]` cells, numbered from 0 row by row. Each
  `[clips.<name>]` needs `frames` and `fps`. The Animator adds the `Sprite`. Sprites don't
  blend: the clip with the most weight shows.
- Clip events (`events = { "0.25" = "footstep" }`: seconds for models, the clip's frame index
  for sprites) trigger `AnimatorEvent`; `"sound:audio/step.wav"` also plays that sound there.
- `[layers.<name>]` run their own states on `bones` (that bone and below), over the base, with
  a `weight` (a number or a param) and `mode` override or additive. They start in `none`.
- Tweens: `field` is a component's name and the path to a number, vector, colour or rotation
  in it (`Transform.translation.y`, `BackgroundColor.0`); `to` is a `TweenValue` of that kind.

## Doing common things

1. A character with idle, move and jump; then `Animator { file: "animations/hero.anim.toml" }`
   on its entity:
   ```toml
   # assets/animations/hero.anim.toml
   model = "models/hero.glb"
   start = "idle"
   transitions = [
       { from = "idle", to = "move", when = "speed > 0.1", fade = 0.2 },
       { from = "move", to = "idle", when = "speed <= 0.1" },
       { from = "any", to = "jump", when = "jump" },
       { from = "jump", to = "idle" },
   ]
   [params]
   speed = 0.0
   jump = "trigger"
   [clips.run]
   events = { "0.2" = "footstep", "0.6" = "footstep" }
   [states]
   idle = "idle"
   move = { blend = "speed", clips = { walk = 1.0, run = 4.0 } }
   jump = { clip = "jump", loop = false }
   ```
2. Drive it from code and react to its events; register with
   `.add_systems(Update, animate_player).add_observer(on_footstep)`:
   ```rust
   #[derive(Component, Reflect, Default)]
   #[reflect(Component, Default)]
   struct Player;

   fn animate_player(actions: Res<Actions>, mut players: Query<&mut Animator, With<Player>>) {
       for mut animator in &mut players {
           animator.set("speed", actions.axis("move").length() * 4.0);
           if actions.just_pressed("jump") {
               animator.trigger("jump");
           }
       }
   }

   fn on_footstep(event: On<AnimatorEvent>) {
       if event.name == "footstep" {
           info!("{} stepped ({} in state {})", event.entity, event.clip, event.state);
       }
   }
   ```
3. A 2D sprite: a `[sheet]` and no `model`; the rest is the same:
   ```toml
   # assets/animations/hero2d.anim.toml
   start = "idle"
   transitions = [{ from = "idle", to = "run", when = "running" }, { from = "run", to = "idle", when = "not running" }]
   [sheet]
   image = "sprites/hero.png"
   frame = [24, 24]
   [params]
   running = false
   [clips.idle]
   frames = "0"
   [clips.run]
   frames = "1-6"
   fps = 10
   [states]
   idle = "idle"
   run = "run"
   ```
4. Tweens in a scene file: a door that bobs; a coin that turns, and pulses four times:
   ```bsn
   #Door
   Transform::from_xyz(1.5, 0.5, -1.0)
   Tween { field: "Transform.translation.y", to: TweenValue::Float(2.0), duration: 1.5, ease: EaseFunction::CubicInOut, repeat: TweenRepeat::PingPong }
   --
   #Coin
   Transform::from_xyz(-0.5, 1.0, 1.0)
   Tweens([
       Tween { field: "Transform.rotation", to: TweenValue::Angles(Vec3 { x: 0.0, y: 90.0, z: 0.0 }), duration: 1.0, repeat: TweenRepeat::Loop },
       Tween { field: "Transform.scale", to: TweenValue::Vec3(Vec3 { x: 1.5, y: 1.5, z: 1.5 }), duration: 0.5, repeat: TweenRepeat::PingPong, times: 4, then: TweenEnd::Remove },
   ])
   ```
   From code: `commands.entity(door).insert(Tween { ease: EaseFunction::CubicOut, ..Tween::new("Transform.translation.y", TweenValue::Float(3.0), 0.8) })`;
   observe `TweenDone` for its end.
5. IK: a head that follows the player, a hand that reaches a lever (bone names: the `bones`
   list of `z3d anim show <address> --json`):
   ```bsn
   #Guard
   Animator { file: "animations/guard.anim.toml" }
   LookAt { bone: "b_Head_05", target: "Player", max_angle: 60.0 }
   Reach { bone: "b_RightHand_08", target: "Lever", weight: 0.8 }
   ```
6. Root motion: `[root_motion]` with `bone = "root"` moves the entity by the clips' movement;
   add `apply = "report"` to only fill `RootMotion` for your code to use.

## Inspect and check

- `z3d check` reads every .anim.toml (keys, params, state names, conditions) and checks the
  files it names exist. It doesn't open the model, so clip names are only checked as it plays.
- `z3d anim` shows every animator (params, each layer's state and how far through, clip
  weights, latest events, warnings, the clips there are), every tween and every IK solver.
- Drive one by hand (the running game only): `z3d anim set <address> speed 3`,
  `z3d anim trigger <address> jump`, `z3d anim go <address> run --fade 0.2` (whatever the
  transitions say), `z3d anim speed <address> 0.5`. Then `z3d pause`, `z3d step 20`, `z3d shot`.
- Prove it with a playtest (`anim` also takes `trigger = "jump"`, or `state` with `layer` and
  `fade`; `expect_state` takes `layer`), run with `z3d playtest playtests/hero-runs.toml --twice`:
  ```toml
  # playtests/hero-runs.toml
  description = "The hero runs when its speed goes up"
  [[steps]]
  anim = { address = "Hero", set = { speed = 3.0 } }
  [[steps]]
  wait = 30
  [[steps]]
  expect_state = { address = "Hero", state = "move" }
  ```

## Pitfalls

- Without `start`, a layer starts in its first state as the file lists them; layers stack in
  the file's order too. Writing `start` says it plainly.
- A transition without `when` waits for `done`: from a looping state it fires after one loop.
- "can't play: no clip called idle (there are: ...)" in `z3d anim`: clip names are
  case-sensitive, and `z3d check` passes them. Copy them from its `clips:` line.
- "loading" in `z3d anim`: its model or image hasn't loaded. With `AnimatorStatus.error` set it
  does nothing until the file is fixed. Params the file doesn't have are only warnings.
- Many glTFs (Mixamo's among them) are in centimetres and show up 100 times too big: scale
  the entity, `Transform::from_xyz(0.0, 0.0, 0.0).with_scale(Vec3::splat(0.01))`.
- `apply = "move"` writes `Transform` and fights physics bodies and character controllers; use
  `apply = "report"` and feed `RootMotion.velocity` to them.
- A tween that can't run stops with `Tween.error` ("has no `translation.q`", "is a number, but
  `to` is a Vec2"); `z3d anim` shows "can't run". Rotations take `TweenValue::Angles` in degrees
  and turn the short way, so one tween can't spin more than 180 degrees.
- Inserting a `Tween` replaces the entity's current one; `TweenEnd::Despawn` removes the entity.
