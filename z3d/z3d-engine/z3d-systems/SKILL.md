---
name: z3d-systems
description: Building a z3d game's features as reusable systems - a mechanic or rule set (telekinesis, health and damage, doors and keys, pickups, inventory, interaction, spawners, checkpoints, abilities, dialogue) designed once with a clear contract (the components that use it, the events it announces, its tuning), given its own module in src/systems/, its own sandbox scene opened with z3d open, its own playtest and its own effects and sounds, then used anywhere by adding its components in scene files and prefabs; systems talking through Bevy messages, the game's systems.md catalogue, and growing a system into a pack. Use before building any feature that more than one level, object or character will use, or when a feature's code is spreading through the game.
---

# Systems in z3d games

A system is one feature built once and used everywhere: telekinesis, health, doors, pickups,
an interaction prompt, a spawner. It has its own code, its own scene to build it in, its own
proof, and a small surface the rest of the game uses: components to put on things, events it
announces, values to tune. Levels never contain its logic; they only add its components. This
is how a designer works in any engine (build the mechanic in a test level, then place it
everywhere), and how an agent keeps a game from turning into one tangle.

Make a system for anything more than one place will use, or anything with rules of its own.
A one-off moment in one level can stay in that level.

## Files

- `src/systems/mod.rs`: lists the game's systems and adds them all in one plugin.
- `src/systems/<name>.rs` (or a folder `src/systems/<name>/` once it grows): the system's
  components, events, plugin and Bevy systems. Its first lines say how to use it.
- `assets/scenes/systems/<name>.bsn`: its sandbox, the system alone with test objects.
- `assets/prefabs/systems/<name>_*.bsn`: its look and sound (a glow, a burst, a sound), which
  every use shares.
- `playtests/systems/<name>.toml`: its proof, run in the sandbox (`scene = ...`).
- `systems.md` (the game's root): the catalogue, one entry per system.
- `z3d.toml` `[input.actions]`: the actions it reads, with a comment naming the system.

## How it works

1. **The contract first.** Before code, write the system's first comment: what it does, the
   components a scene puts on things to use it (who casts, what can be lifted), the events it
   announces for other systems, its tuning values, the input actions it reads. Keep the
   surface small; everything else stays private to the module.
2. **Components are the way in.** A scene uses the system by writing its components on
   entities: TelekinesisCaster on the player's camera, Telekinetic on a crate (the game's own
   types, which `z3d types my_game` lists once built, with the game's crate name). Tuning lives in those components'
   fields, with defaults that work, so it changes per object and live (`z3d set`).
3. **One plugin, added once.** The system's plugin registers its messages and systems;
   `src/systems/mod.rs` adds every system's plugin; `main` adds that one. Nothing else in the
   game calls into the system's functions.
4. **Events are the way out.** The system writes a Bevy `Message` when something happens
   (grabbed, thrown, died, opened). Other systems read it with `MessageReader`; the system
   never knows who listens. Sound, damage, quests and UI hang off these events.
5. **Its own sandbox scene.** Build and tune it in `scenes/systems/<name>.bsn`, never in a
   level: a floor, a light, a camera, and objects that cover its cases (normal, heavy, can't be
   used). `z3d open scenes/systems/<name>.bsn` plays it in place of the start scene in the
   running game; `z3d open` goes back.
6. **Its own playtest.** `playtests/systems/<name>.toml` with `scene =` its sandbox proves
   every rule (it works, it refuses what it should, events and values are right). Run it after
   any change to the system or to what it uses: the game's other playtests can't catch a
   broken system in a level they don't visit.
7. **Its own look and sound.** Effects, lights and sounds are prefabs the system spawns, under
   `prefabs/systems/`, so every use looks the same and changing one file restyles all of them.
8. **Used everywhere.** In levels and prefabs, add the components: make the crate prefab
   telekinetic once and every crate in the game is. When a level needs it to behave
   differently, change the component's fields there, not the code.
9. **Catalogued.** Add the system to `systems.md`: what it does, its components and fields,
   its events, its actions, its sandbox and playtest. Read `systems.md` before building any
   feature: the next agent reuses a system instead of writing a second one.

The complete telekinesis system (code, sandbox, glow prefab, playtest, settings) is in
`references/telekinesis.md`: a working example to copy the shape of.

## Doing common things

1. A new system: write its contract comment, then the module (components with
   `#[derive(Component, Reflect)]` and `#[reflect(Component, Default)]`, a `Message`, a
   plugin), add it to `src/systems/mod.rs`, add its actions to z3d.toml, write the sandbox
   scene and the playtest, then the loop:
   ```bash
   z3d check
   z3d open scenes/systems/telekinesis.bsn
   z3d playtest playtests/systems/telekinesis.toml --twice
   z3d open
   ```
   Then add it to `systems.md` and put its components on the game's objects.
2. A playtest for a system's sandbox:
   ```toml
   # playtests/systems/telekinesis.toml
   description = "Telekinesis lifts the crate the caster looks at and throws it"
   scene = "scenes/systems/telekinesis.bsn"

   [[steps]]
   press = "grab"

   [[steps]]
   seconds = 1.0

   [[steps]]
   expect = "name:Crate && Held && Transform.translation.z > 0.8"
   message = "the crate floats towards the caster, held"

   [[steps]]
   expect_none = "name:HeavyBlock && Held"
   message = "only what's aimed at is lifted"
   ```
   A playtest without `scene` plays the start scene, whatever an earlier one opened.
3. Another system reacting to this one's events (here a sound on every throw):
   ```rust
   fn throw_sound(mut events: MessageReader<TelekinesisEvent>, mut audio: Audio) {
       for event in events.read() {
           if let TelekinesisEvent::Thrown { .. } = event {
               audio.play("audio/whoosh.ogg");
           }
       }
   }
   ```
   It lives in the reacting system's module (here the game's sound system), not in telekinesis.
4. Using it in a level, from a prefab the whole game shares:
   ```bsn
   #Crate
   Mesh3d(Cuboid { half_size: Vec3 { x: 0.4, y: 0.4, z: 0.4 } })
   MeshMaterial3d(Color::srgb(0.6, 0.45, 0.3))
   RigidBody::Dynamic
   Collider::Cuboid { half_size: Vec3 { x: 0.4, y: 0.4, z: 0.4 } }
   Telekinetic { heft: 1.0 }
   ```
5. Change how it feels: `z3d set Caster TelekinesisCaster.throw_speed 25` while the sandbox
   runs, then the playtest. Defaults change in the component's `Default`.
6. State a playtest or another system must see (what's held, health left): a component on the
   entity (`Held { by }` on what's held, readable with `z3d query Held`), not a hidden field.
7. A system grown into something other games want: make it a pack (`z3d pack new
   packs/telekinesis`), moving the module into the pack's crate and the sandbox, prefabs and
   skill with it. Games then get it with `z3d pack add`.

## The catalogue

`systems.md` at the game's root, one section per system, kept current with every change:

```markdown
## Telekinesis (src/systems/telekinesis.rs)
Lift what the player looks at, hold it, throw it.
- Components: TelekinesisCaster (reach, hold_distance, pull, throw_speed) on the caster;
  Telekinetic (heft: 0 can't lift, 1 normal, 2 heavy) on what can be lifted; Held (by) on
  what's held.
- Events: TelekinesisEvent::Grabbed, Dropped, Thrown { velocity }.
- Actions: grab, throw.
- Look: prefabs/systems/telekinesis_glow.bsn. Sandbox: scenes/systems/telekinesis.bsn.
  Proof: playtests/systems/telekinesis.toml.
```

## Inspect and check

- `z3d open scenes/systems/telekinesis.bsn`, then `z3d pause`, `z3d press grab`, `z3d step 60`
  and `z3d shot`: the system by hand. `z3d open` goes back to the start scene.
- `z3d query Held` and `z3d describe Caster`: the system's state as it runs.
- `z3d types my_game`: the system's components, as scene files can write them.

## Pitfalls

- A system that reaches into another's components to change them makes the two one tangle:
  announce an event, and let the other system act on it.
- Logic in a level (a system that queries `name:Crate` in level 3) can't be reused: put a
  component on the crate, and query the component.
- A system tuned with constants in code can't differ per object or change while the game runs:
  put tuning in its components' fields.
- A system nobody registered does nothing and shows no error: add its plugin to
  `src/systems/mod.rs`, and its playtest fails until you do.
- A sandbox that uses a level's objects breaks when the level changes: give it its own.
- Two systems doing the same thing (two health systems, two interaction prompts) drift apart:
  read `systems.md` first and extend the one there is.
- `z3d open` lasts until the game restarts or `z3d open` without a scene: a later `z3d shot`
  shows the sandbox, not the game.
