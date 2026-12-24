---
name: z3d-aaa-director
description: Start here to build, upgrade, polish or finish a whole z3d game at a premium bar (3D, "AAA", "polished", "release-ready", "less basic"). Sets the bar from the request, runs the work in phases (playable loop, art, effects, interface, debugging, proof) through the other z3d-aaa skills and the engine skills, keeps the game's design notes in design/, and says what proof a finished game needs. Use for any request about a game as a whole rather than one feature.
---

# Directing a game (AAA)

Own the whole outcome: a playable loop first, then the look and interface the request asked
for, then proof that it works. The engine skills (z3d-scenes, z3d-code, z3d-physics, z3d-render
and the rest) say how to do each thing in z3d; the z3d-aaa skills say what to make and when it's
good enough.

## The bar comes from the request

- The user's words set it. "A small arcade game" is not a request for the full pipeline: build
  the good version of what was asked and stop. "Premium", "AAA", "polished", "showcase",
  "release-ready" or "less basic" is: then a first playable slice is not done.
- "Less basic" means the current look was rejected: treat it as the premium bar.
- The user's scope, style, constraints and earlier decisions beat these skills' defaults. A
  narrow fix to a premium game stays a narrow fix.
- Make routine calls yourself. Ask only when a missing choice changes the result, and keep
  doing the work that doesn't depend on it. Until the bar is met, end a turn only when the work
  is done or only the user can unblock it, not with a list of next steps.

## Phases

| Phase | What it settles | Skills |
| --- | --- | --- |
| 1. Loop and feel | Design brief, core loop, the game's systems (each mechanic built once, in its own sandbox), levels, input, camera, physics, hitstop and shake, playtests for the loop | z3d-aaa-design, z3d-systems, z3d-code, z3d-scenes, z3d-input, z3d-physics, z3d-testing |
| 2. World and look | Art direction, models, materials, lighting, the look, budgets, the scorecard | z3d-aaa-art, z3d-render, z3d-scenes, z3d-animation |
| 3. Signature effects | Hits, abilities, explosions, shields, trails, screen effects | z3d-aaa-vfx, z3d-particles, z3d-render |
| 4. Interface | HUD, menus, pause, fail and win, touch controls | z3d-aaa-ui, z3d-ui, z3d-input |
| 5. Triage | Crashes, blank pictures, wrong behaviour, slow frames | z3d-aaa-debug, z3d-testing |
| 6. Proof and release | Playtests, pictures at every target size, motion, frame times, exports | z3d-aaa-qa, z3d-testing, z3d-export |
| Sound, any phase | Hits, steps, music, mixing | z3d-audio |

Load skills a phase at a time, not all at once:

- A whole game or a broad upgrade: z3d-aaa-design first (brief and playable loop). Then
  z3d-aaa-art for phase 2, z3d-aaa-vfx when hits, abilities or explosions are in scope,
  z3d-aaa-ui once the game's states are settled, z3d-aaa-debug when something's wrong, and
  z3d-aaa-qa for the proof. Read a skill's reference files only when that part starts.
- A narrow change: only the skills it touches, and only the reference it needs.

## Keep the work on track

- Start broad builds with the design brief, the core loop contract and the level plan
  (z3d-aaa-design), in `design/` in the game's folder.
- Settle art direction, camera distance and how the player reads early. Finish one
  representative playable scene with real models and feedback before making more levels,
  waves or enemy kinds.
- For anything bigger than an afternoon, keep `design/progress.md` (see
  `references/progress-notes.md`): the request and its constraints, decisions, what's done,
  what's left and what's broken. Read it again after any interruption. A correction updates the
  affected work; it doesn't restart what's done.
- When the runner can hand work to helpers, give one independent piece each (a level's props
  while you build the loop, the HUD once the game's states are fixed) with its own files and
  what "done" means. Keep the joins between them, and the final proof, yourself.
- For a big gameplay or graphics pass, one independent review can catch what you missed: give
  the reviewer the pictures, the code and the scorecard, and ask for concrete faults, not a
  score.

## The premium bar

Every surface the design has is made with care, not only the hero: the player, threats,
things to pick up or use, the ground and world, the HUD and menus, lighting and materials,
feel, and frame rate on the target devices. Untouched primitives, empty arenas, box
skylines, a HUD of plain text boxes, and fog or glow standing in for detail are placeholders
unless the user chose that style.

Score it with the scorecard in z3d-aaa-art's `references/scorecard.md`, citing the numbers
`z3d shot` measures. Premium: every category at least 2 and an average of at least 2.3.

## Proof

Collect it with z3d-aaa-qa; how much depends on the change:

- A whole game: `z3d check`, playtests that play the loop through real input including failing
  and retrying (`z3d playtest playtests/loop.toml --twice`), pictures at every target size
  (`z3d shot --size 1920x1080`; `z3d shot --size 390x844` too when phones are a target), motion captures for
  animation and signature effects, `z3d profile` on a window opened with `z3d run --release`,
  and the scorecard when premium was asked for.
- A small change: the behaviour and pictures it affects, nothing more.
- Repeat a check only after a change that affects it, a failure or an open question.

Report what you ran and what you saw. If you couldn't run something, say so. Passing checks
and good numbers don't prove the game is fun or looks right: only played loops and pictures
you looked at do.

## Final answer

Lead with what was built, whether it works, how to start it (`z3d run`) and its controls, and
what's still weak. For a big build, write the evidence (pictures, playtests, frame times,
scorecard) into `design/evidence.md` and point to it. For a small change, report only what it
affected and how you checked.

The z3d-aaa skills adapt threejs-game-skills by Majid Manzarpour (MIT licence:
`references/license.md`).
