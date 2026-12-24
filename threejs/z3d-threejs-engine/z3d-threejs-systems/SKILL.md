---
name: z3d-threejs-systems
description: Building a three.js game's features (made with z3d) as reusable systems - a mechanic or rule set (telekinesis, health and damage, doors and keys, pickups, inventory, interaction, spawners, checkpoints, abilities, dialogue) designed once with a clear contract (the components that use it, the events it announces, its tuning), given its own folder in src/game/systems/, its own sandbox opened with z3d open, its own playtest and its own effects and sounds, then used anywhere by giving objects its components; systems talking through events, the game's systems.md catalogue, and growing a system into a pack. Use before building any feature that more than one level, object or character will use, or when a feature's code is spreading through the game.
---

# Systems in three.js games

A system is one feature built once and used everywhere: telekinesis, health, doors, pickups,
an interaction prompt, a spawner. It has its own code, its own sandbox to build it in, its own
proof, and a small surface the rest of the game uses: components to give objects, events it
announces, values to tune. Levels never contain its logic; they only give objects its
components. This is how a designer works in any engine (build the mechanic in a test level,
then place it everywhere), and how an agent keeps a game from turning into one tangle.

Make a system for anything more than one place will use, or anything with rules of its own.
A one-off moment in one level can stay in that level.

## Files

- `src/game/systems/index.ts`: `systems(game)` starts every system, once. The game's `setup`
  and every sandbox call it.
- `src/game/systems/<name>/index.ts`: the system: its component types and helpers that give
  them (`makeTelekinetic(object)`), its event listeners (`onTelekinesis(...)`), and the function
  that starts it. Its first lines say how to use it.
- `src/game/systems/<name>/sandbox.ts`: its sandbox, a `setup(game)` with the system alone and
  test objects. `z3d open systems/<name>` plays it in place of the game.
- `src/game/systems/<name>/*.ts`: its look and sound (a glow, a burst), which every use shares.
- `playtests/systems/<name>.toml`: its proof, run in the sandbox (`scene = "systems/<name>"`).
- `systems.md` (the game's root): the catalogue, one entry per system.
- `src/main.ts`: the actions it reads (`input`), with a comment naming the system.

## How it works

1. **The contract first.** Before code, write the system's first comment: what it does, the
   components that use it (who casts, what can be lifted), the events it announces, its tuning
   values, the input actions it reads. Export only that surface; the rest stays in the module.
2. **Components are the way in.** The system finds what to act on by component (`get(object,
   "Telekinetic")`), never by name or level. Helpers give them with working defaults
   (`makeCaster(camera)`), and the values are tunable per object and live (`z3d set`).
3. **Started once.** `systems(game)` in `src/game/systems/index.ts` starts each system's
   `game.each(...)` once; nothing else calls into its internals.
4. **Events are the way out.** The system calls its listeners when something happens
   (grabbed, thrown, died, opened); other systems subscribe (`onTelekinesis(...)`). The system
   never knows who listens. Sound, damage, quests and HUD hang off these events.
5. **Its own sandbox.** Build and tune it in `sandbox.ts`, never in a level: a floor, light, a
   camera, and objects that cover its cases (normal, heavy, can't be used). `z3d open
   systems/<name>` loads it in the running game; `z3d open` goes back to the game.
6. **Its own playtest.** `playtests/systems/<name>.toml` with `scene = "systems/<name>"` proves
   every rule. Run it after any change to the system or to what it uses.
7. **Its own look and sound,** in the system's folder, so every use looks the same.
8. **Used everywhere.** Levels give objects the components (or make them with helpers that
   do); a level that needs it to behave differently changes the component's values there.
9. **Catalogued.** Add it to `systems.md`: what it does, its components and values, its events,
   its actions, its sandbox and playtest. Read `systems.md` before building any feature.

The complete telekinesis system (all four files, the playtest and the main.ts lines) is in
`references/telekinesis.md`: a working example to copy the shape of.

## Doing common things

1. A new system: write its contract comment, then its folder (`index.ts` with components,
   events and the start function; `sandbox.ts`), add it to `systems(game)`, add its actions to
   `src/main.ts`, write the playtest, then the loop:
   ```bash
   z3d open systems/telekinesis
   z3d playtest playtests/systems/telekinesis.toml --twice
   z3d open
   ```
   Then add it to `systems.md` and give the game's objects its components.
2. A playtest for a system's sandbox:
   ```toml
   # playtests/systems/telekinesis.toml
   description = "Telekinesis lifts the crate the camera looks at and throws it"
   scene = "systems/telekinesis"

   [[steps]]
   press = "grab"

   [[steps]]
   seconds = 1.0

   [[steps]]
   expect = "name:Crate && Held && Transform.translation.z > 0.8"
   message = "the crate floats towards the camera, held"
   ```
   A playtest without `scene` plays the game itself, whatever an earlier one opened.
3. Another system reacting to this one's events (a sound system playing a throw sound):
   ```ts
   // src/game/systems/sound-reactions.ts
   import { onTelekinesis } from "./telekinesis";

   export function soundReactions(play: (file: string) => void): void {
     onTelekinesis((event) => {
       if (event.kind === "thrown") play("sounds/whoosh.ogg");
     });
   }
   ```
4. Using it in the game: `makeTelekinetic(crate)` where crates are made (better: in the one
   function that makes every crate), `makeCaster(game.camera)` for the player.
5. Change how it feels: `z3d set Camera TelekinesisCaster.throwSpeed 25` while the sandbox runs,
   then the playtest. Defaults change in the helper.
6. State a playtest or another system must see (what's held, health left): a component on the
   object (`Held` on what's held, readable with `z3d query Held`).
7. A system grown into something other games want: make it a pack (`z3d pack new
   packs/telekinesis`), moving its folder into the pack's `threejs/src`. Games then get it with
   `z3d pack add`.

## The catalogue

`systems.md` at the game's root, one section per system, kept current with every change:

```markdown
## Telekinesis (src/game/systems/telekinesis)
Lift what the camera looks at, hold it, throw it.
- Components: TelekinesisCaster (reach, holdDistance, pull, throwSpeed) via makeCaster;
  Telekinetic (heft: 0 can't lift, 1 normal, 2 heavy) via makeTelekinetic; Held on what's held.
- Events: onTelekinesis: grabbed, dropped, thrown (velocity).
- Actions: grab, throw.
- Sandbox: systems/telekinesis (sandbox.ts). Proof: playtests/systems/telekinesis.toml.
```

## Inspect and check

- `z3d open systems/telekinesis`, then `z3d pause`, `z3d press grab`, `z3d step 60` and
  `z3d shot`: the system by hand. `z3d open` goes back to the game.
- `z3d query Held` and `z3d describe Crate`: the system's state as it runs.

## Pitfalls

- A system that reaches into another's components to change them makes the two one tangle:
  announce an event and let the other act on it.
- Logic keyed to names in one level (`scene.getObjectByName("Crate3")`) can't be reused: give
  the objects a component and look for the component.
- Tuning as constants in code can't differ per object or change while the game runs: put it in
  the components.
- A system started twice runs twice (double speed, double events): start it only in
  `systems(game)`, and let sandboxes call `systems(game)` rather than the system directly.
- A sandbox that builds on a level's objects breaks when the level changes: give it its own.
- Games made before sandboxes existed need main.ts's sandbox lines (the reference has them);
  without them `z3d open systems/<name>` loads the game, not the sandbox.
- `z3d open` lasts until the page reloads into the game (`z3d open` without a scene): a later
  `z3d shot` shows the sandbox.
