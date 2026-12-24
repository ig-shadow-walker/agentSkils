---
name: z3d-aaa-design
description: Designing a z3d game that plays well - the design brief, the core loop contract proved through real input, level and encounter plans, difficulty and pacing, fun tests, and game feel (hitstop, trauma camera shake, FOV punch, squash and stretch, hit flashes, rumble, sound timing) with Shake, Hitstop and tweens. Use for a first playable slice, new mechanics, levels, waves, difficulty, or when a game works but doesn't feel good.
---

# Designing the game (AAA)

Make a game loop that can be played, with clear decisions, responsive controls and a space that
shapes what the player does. Writing the code is z3d-code, z3d-input and z3d-physics; this skill
is what to build and how to know it plays.

## References

| File | Read it when |
| --- | --- |
| `references/game-feel.md` | tuning feel: hits, jumps, pickups, dashes, explosions; hitstop, shake, FOV punch, squash, flashes, rumble |
| `references/genre-design.md` | designing levels, arenas, tracks, waves, puzzles or bosses, difficulty curves, or checking it's fun |

## Start

`z3d new <name> --look toon` (or `realistic`, or `pixel` and `hd2d` for 2D) makes a game that
runs; z3d-project says what's in it. In an existing game, read `src/lib.rs`, the scenes and
`z3d.toml` first, and keep what works.

## Design first

For a new game or a big change, write three short files in `design/` (or update them). A
small mechanic fix uses the existing design and leaves the rest alone.

**`design/brief.md`.** The promise (the fantasy, in one sentence) · the feeling it aims for ·
the main verb · other verbs · what the player repeats every 5 to 30 seconds · what changes over
1 to 5 minutes · how they lose, learn and restart · what's rewarded and what's risky · what a
better player does differently · how the next decision is shown · what this slice leaves out.

**`design/loop.md`, the core loop contract.** "The player does [verb] to reach [objective]
while [pressure] makes it risky; success gives [reward], failure costs [cost] and they retry."
Then prove every clause in the game:

- the verb is bound to real input (an action in z3d.toml's `[input]`);
- the objective is visible in the world or the HUD;
- pressure exists within the first minute of play;
- the reward changes the game's state, not just how it looks;
- failure shows what happened;
- restarting is quick enough to invite another try.

Each clause gets a playtest step that proves it (z3d-testing): press the verb and `expect` the
result, wait for the pressure, check failure and the restart.

**`design/levels.md`.** The space's shape · what the camera can and can't see · the player's
start, first decision, first threat, first reward · landmarks · how the challenge grows every
20 to 60 seconds (or each wave, hole or lap) · moments to recover · how dangers are warned of ·
which pieces are reused or made from parameters.

"Explore a cool scene" isn't a brief: a brief has decisions, pressure, feedback and consequence.

## Build

1. Keep the code in small parts with clear owners: input, player, threats, rules and score,
   camera, feedback, HUD. Plugins per part in `src/` (z3d-code); scenes and prefabs in
   `assets/scenes/` (z3d-scenes). Every mechanic more than one place uses (an ability, health,
   doors, pickups) is a system: built once in `src/systems/` with its own sandbox scene and
   playtest, then used by adding its components (z3d-systems; `systems.md` lists them).
2. Build in playable steps (input, state, entity, collision, feedback, HUD, sound) so the game
   plays after each one. Prove each step with `z3d check` and a playtest or `z3d shot`.
3. Build one representative encounter at the real camera distance with the real hero and real
   feedback before adding more. Variety in threats, rewards and props serves the genre's
   decisions; there's no quota.
4. Tune the feel: movement, acceleration, camera follow and field of view, hitstop, impact
   feedback, cooldowns, difficulty, restart (`references/game-feel.md`).
5. Keep systems that run every frame free of allocation, and their order fixed (`.chain()`,
   `.before()`).
6. Every random choice comes from `Random`, so playtests repeat.

Gameplay code sends typed events (cast, hit, pickup, boost, fail) as Bevy messages or
observers. Effects (z3d-aaa-vfx), sound (z3d-audio) and the HUD (z3d-aaa-ui) react to them,
rather than the rules reaching into each.

When requirements change, update the brief and what's left instead of starting again.

## Camera

The camera is part of the design: it decides what the player can see coming.

- Follow the player smoothly: each frame, move the camera part of the way toward a target
  point (`Vec3::lerp`, by a rate times `time.delta_secs()`), a little ahead in the direction of
  movement, never so slowly that threats arrive unseen.
- Frame the next decision, not just the player: in a runner, more road ahead than behind; in an
  arena, the threats and the exits.
- Add a `Shake` to the camera for hits and explosions; the game's code keeps moving the camera as
  usual (the shake is taken off before it runs).

## Physics

Use physics where the game needs real simulation (rolling, stacking, vehicles, ragdolls),
and the character controller for players who should feel precise (z3d-physics). Rules that
only need overlaps (pickups, trigger zones) use sensors. Say which engine, the timestep and
the collider shapes in the design notes.

## What goes wrong

A scene to look at instead of a loop to play · mechanics added to a scene built first · a loop
described but never proved through real input, pressure, reward, failure and retry · a level
that decorates instead of shaping decisions · a mechanic that builds but that no input
triggers · a camera that lags or hides the next decision · state changes that never reach the
HUD, sound or effects · abstractions built before any mechanic needed them.

## Report

What plays and how (controls), the three design files for a broad build, the tuned values that
matter, the files changed, the playtests that prove the loop, and what you saw when you played
it (pictures you looked at). When physics is in scope: the engine, timestep and colliders.
