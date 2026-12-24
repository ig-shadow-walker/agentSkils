---
name: z3d-threejs-director
description: Start here to build, upgrade, polish or finish a whole three.js web game made with z3d at any bar ("small", "polished", "premium", "release-ready"). Sets the bar from the request, runs the work in phases (playable loop, art, effects, interface, sound, proof) through the other z3d-threejs skills, keeps the design notes in design/, and says what proof a finished game needs. Use for any request about the game as a whole rather than one feature.
---

# Directing a three.js game

Own the whole outcome: a playable loop first, then the look and interface the request asked
for, then proof that it works in a browser. z3d runs, checks, tests and exports the game; the
z3d-threejs skills say how to make each part and when it's good enough.

## The bar comes from the request

- The user's words set it. "A small arcade game" is not a request for the full pipeline: build
  the good version of what was asked and stop. "Premium", "AAA", "polished", "showcase",
  "release-ready" or "less basic" is: then a first playable slice is not done.
- "Less basic" means the current look was rejected: treat it as the premium bar.
- The user's scope, style, constraints and earlier decisions beat these skills' defaults. A
  narrow fix stays a narrow fix.
- Make routine calls yourself. Ask only when a missing choice changes the result (and before
  adding an npm package: players download it), and keep doing the work that doesn't depend on
  it. End a turn when the work is done or only the user can unblock it.

## Phases

| Phase | What it settles | Skills |
| --- | --- | --- |
| 1. Loop and feel | Design brief, core loop, the game's systems (each mechanic built once, in its own sandbox), levels, input, camera, collisions, hitstop and shake, playtests | z3d-threejs-gameplay, z3d-threejs-systems, z3d-threejs-project, z3d-threejs-qa |
| 2. World and look | Art direction, models, materials, lighting, post-processing, budgets, the scorecard | z3d-threejs-render |
| 3. Signature effects | Hits, abilities, explosions, shields, trails, screen effects | z3d-threejs-vfx |
| 4. Interface | HUD, menus, pause, fail and win, touch controls | z3d-threejs-ui |
| 5. Sound | Hits, steps, music, mixing | z3d-threejs-audio |
| 6. Proof and release | Playtests, pictures at every target size, motion, frame times, the web build | z3d-threejs-qa |

Load skills a phase at a time, and a skill's reference files only when that part starts. A
narrow change reads only the skills it touches.

## Keep the work on track

- Start broad builds with the design brief, the core loop contract and the level plan
  (z3d-threejs-gameplay), in `design/`.
- Settle art direction, camera distance and how the player reads early. Finish one
  representative playable scene with real models and feedback before making more levels.
- For anything bigger than an afternoon, keep `design/progress.md` (see
  `references/progress-notes.md`): the request and its constraints, decisions, what's done,
  what's left, what's broken. Read it again after an interruption.
- Helpers, when the runner has them, get one independent piece each with its own files and
  what "done" means; keep the joins and the final proof yourself.

## The premium bar

Every surface the design has is made with care, not only the hero: the player, threats,
things to pick up, the ground and world, the HUD and menus, lighting and materials, feel, and
frame rate on the target devices. Untouched primitives, empty arenas, a HUD of plain text, and
fog or glow standing in for detail are placeholders unless the user chose that style.

Score it with the scorecard in z3d-threejs-render's `references/art.md`, citing the numbers
`z3d shot` measures. Premium: every category at least 2 and an average of at least 2.3.

## Proof

- A whole game: `z3d check`, playtests that play the loop through real input including failing
  and retrying (`z3d playtest playtests/loop.toml --twice`), pictures at the target sizes
  (`z3d shot --size 1920x1080`; `z3d shot --size 390x844` when phones are a target), motion
  sequences for animation and effects, draw calls and triangles (`z3d profile`), frame times
  in a window (`z3d run`, then `z3d profile`: the window opens on the person's screen, so ask
  them, or say frame times weren't measured), the WebGL2 fallback checked, and
  `z3d build --target web`.
- A small change: the behaviour and pictures it affects, nothing more.

Report what you ran and what you saw. Passing checks don't prove the game is fun or looks
right: only played loops and pictures you looked at do.

## Final answer

Lead with what was built, whether it works, how to start it (`z3d run`) and its controls, and
what's still weak. For a big build, write the evidence into `design/evidence.md` and point to
it.

The z3d-threejs skills adapt threejs-game-skills by Majid Manzarpour (MIT licence:
`references/license.md`).
