# Genre design

What each kind of game needs from its design, how to shape difficulty, and the tests that
separate a game from a scene you can move around in. The brief, loop contract and level plan
are in this skill's SKILL.md.

## Genres

**Endless runner.** Teach lanes or steering with a safe opening stretch. Alternate pressure
and release: dense groups of hazards, then windows of reward and visibility. Each kind of
obstacle gets its own silhouette and warning; how many kinds follows from the decisions
planned. Raise difficulty through speed, lane pressure, combinations and where rewards sit.

**Arcade racer.** Decide the handling fantasy first (drift, grip, hover, combat, rally). Tracks
need readable apexes, braking and drift cues, room to recover, landmarks and rhythm. Skill
shows in the racing line, boost timing, drift angle, threading traffic and risky shortcuts.

**Dogfight or space shooter.** Decide engagement range, turn rate, projectile speed, how leading
or lock-on works, and how to escape. Encounters need readable targets, markers for threats off
screen, and moments to find your bearings. Waves should force movement, not circling.

**Tower defence.** Decide the path's shape, chokepoints, build zones, enemy kinds, tower roles,
the economy's rhythm and how waves are announced. Good maps make placement a decision, not one
obvious best tile. Waves test different tower roles and show new enemy kinds before punishing
with them.

**Billiards, snooker, mini golf.** The physics and rules are the design. Readable aim, force,
spin, whose turn it is, legal targets, fouls and a camera that resets well. For mini golf each
hole has one clear read, one trick and one risky route; escalate with ramps, banks, moving
blockers and split paths. The first shot's outcome should be readable from the tee.

**Boss fight or action arena.** Decide phases, warnings, recovery windows, windows to punish,
arena hazards and how the camera locks on. Every attack needs a readable warning, a way to
avoid or block it, impact feedback and a cooldown. Later phases combine attacks or add arena
pressure, not just health.

**Platformer.** Jump height and distance are the level's ruler: build gaps and ledges from
them. Forgive at the edges (a few frames to jump after leaving a ledge, a press remembered a
few frames before landing). Teach each new element safely, then combine.

**Puzzle or physics puzzle.** Say what rule each puzzle teaches. The first teaches, the second
confirms, the third twists. Failure should reveal something; avoid chains of hidden steps that
need guessing.

## Difficulty and pacing

A curve, not random escalation: one new idea at a time, combine ideas once they're learnt,
and leave room to breathe after the hardest moments. Raise the challenge through timing,
density, speed, scarcity, the mix of threats or tighter space. Keep early failures recoverable
unless the genre is deliberately harsh. Keep tuning values in a component or `state()` (so
playtests and `z3d set --live` can reach them), and note what changed and why.

Block out first: plain shapes prove scale, routes, timing, sight lines, collisions and pacing
before art is worth making (z3d-threejs-render comes after).

## Is it fun?

Change something if any of these is true:

- The first 30 seconds have no real decision.
- The player can ignore the main mechanic and still progress.
- The objective is unclear without reading the code.
- Failure comes before the player can understand why.
- Challenge means more things, not better combinations.
- Rewards change nothing: not strategy, score, progress or feel.
- The space is decoration and shapes no decision.
- It's fun when explained but not when played.

If the intended feeling doesn't come from the mechanics, change the mechanics or the layout.
Graphics don't fix missing dynamics.

## Proving it plays

- A playtest for the loop: the verb pressed, the objective reached, a failure, a restart
  (z3d-threejs-qa). `--twice` proves it repeats.
- A playtest per difficulty step that matters: the wave or lap where pressure should rise
  checks that it did (`expect` on enemy counts, speeds or timers).
- Then play it with `z3d run`. A loop that passes playtests but isn't fun to play isn't done.
