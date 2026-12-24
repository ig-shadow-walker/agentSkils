# Progress notes

`design/progress.md` keeps a long build on track across interruptions, corrections and
helpers. It's for whoever works on the game next (you, after a break, included), so keep it
short and true. Update it at the end of each phase and whenever a decision changes.

## What goes in it

```markdown
# Progress

## Request
What the user asked for, in their words, and the bar it sets (small / premium / showcase).
Constraints: platforms, style, things they ruled out, deadlines.

## Decisions
- Camera: third person, 6 m behind, 30° down. (why)
- Look: toon materials and an outline pass (src/game/look.ts). (why)
- Collisions: spheres and boxes in src/game/collide.ts; no physics package.

## Done
- Core loop playable: run, jump, collect cores, the storm closes in. playtests/loop.toml.
- Arena 1 with final props and lighting. Scorecard 2.1 (design/evidence.md).

## Left
- Arena 2 and 3 (reuse the kit in src/game/kit.ts).
- Pause and settings menus.

## Broken or weak
- Shadows flicker on the bridge at the mobile level.
- Enemy hit feedback has no sound yet.

## Next
The one thing to do next.
```

## Habits

- Write what's true now, not a diary: replace old lines instead of adding below them.
- A correction from the user goes into Request or Decisions first, then into the work it
  affects. Work it doesn't affect stays done.
- A question about progress is answered from this file and the game; it doesn't change the
  plan.
- When you hand a piece to a helper, add a line under Left with who has it, its files and what
  "done" means; move it to Done when you've checked their work in the game.
- `design/` holds the brief, the loop contract and the level plan (z3d-threejs-gameplay), this file,
  and `design/evidence.md` (z3d-threejs-qa). The web build leaves it out: only what src/ imports and public/ holds ships.
