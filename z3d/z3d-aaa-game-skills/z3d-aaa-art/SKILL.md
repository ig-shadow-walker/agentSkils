---
name: z3d-aaa-art
description: Making a z3d game look premium - art direction, models (glTF and meshes made in scenes and code), material roles, lighting, shadows and sky, the look and its levels, render budgets, reused props, and the 10-category visual scorecard scored from pictures and z3d shot's measurements. Use when a game looks basic, needs art direction, better models, materials or lighting, or a quality score; hits, abilities and explosions are z3d-aaa-vfx.
---

# Art (AAA)

Turn basic pictures into authored, detailed visuals that still run on the target devices. How
to set the look, effects and settings is z3d-render; placing things is z3d-scenes; this skill is
what to make, in what order, and how to judge it.

## References

Read each one when that part of the work starts, not all at once:

| File | Read it when |
| --- | --- |
| `references/authoring-recipes.md` | making the hero, threats, rewards, the world's props; setting up lighting, sky and fog |
| `references/technical-art.md` | setting budgets, sharing materials, reusing props, checking imported models |
| `references/scorecard.md` | scoring pictures, or before saying anything is premium, AAA or showcase |

For a broad pass start with the first two, and read the scorecard when scoring. A narrow change
reads only what it needs. The user's style and scope always beat the recipes.

## The rule

Glow doesn't make primitives look good. Make the shapes first, then the materials, then the
lighting, then the effects, in that order.

## Workflow

1. Take pictures of active play at the target sizes (`z3d shot --size 1920x1080`,
   `z3d shot --size 390x844` for a phone), not the title screen. Look at every one.
2. In an existing game, score the views that matter (`references/scorecard.md`) and pick the
   weakest surfaces. In a new game, settle the art direction first: palette, material roles,
   camera distance and the hero; don't invent a "before" score.
3. Set up what the game is missing: a look (`z3d look new <name> --from realistic` or `toon`;
   z3d-render), shared material roles, prefabs for the world's pieces, the sky and lighting.
4. Pick a source for each important surface: models (glTF in `assets/models/`, checked with
   `z3d model assets/models/<file>.glb`), meshes made from Bevy's shapes in scene files, or
   meshes built in code for anything shaped by parameters. Finish one representative playable
   scene with real pieces before making more.
5. Upgrade every weak surface you can see, not only the hero: threats, rewards, ground, props
   near and far, warnings, material variety.
6. Then lighting (a sun with shadows, fill, rim), the sky and fog, and the look's tone, bloom
   and effects. Add effects only once the shapes are there.
7. Hits, abilities, explosions, shields and trails go to z3d-aaa-vfx (small pickup cues can
   stay here in a small game).
8. Score again with the scorecard, citing what `z3d shot` measured. Keep going until every
   category is at least 2, or name exactly what blocks it.

## Checking it

- `z3d shot` measures every picture: colour variety, main colour share, edges and contrast.
  Low numbers point at flat, empty or murky scenes; they're evidence, not a score.
- `z3d render level mobile` then `z3d shot`: what a phone gets. `z3d render level auto` after.
- `z3d profile` on a window opened with `z3d run --release`: frame times against the budget
  (`references/technical-art.md`).
- `z3d shot --from 0,30,-25 --at 0,0,0`: an overview to check the world's layout and density.

## Report

The score before and after with one line of evidence per category, the surfaces upgraded, the
files changed, the pictures (looked at), the frame times against the budget, and what's still
weak. For imported models: their size, scale, bounds, colliders and clips.
