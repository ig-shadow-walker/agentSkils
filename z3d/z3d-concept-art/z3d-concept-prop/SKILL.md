---
name: z3d-concept-prop
description: Designing a game prop or object before making it - weapons, pickups, furniture, vehicles, tools, doors, chests, crates - its function in play, size against the player, readability, the parts that move or break, and its polygon budget, then a concept picture and a game-ready 3D model (Zetta 3D generation, parts, retexture variants). Use when the game needs an item, object, weapon, pickup, vehicle or piece of furniture designed or made. The shared look is z3d-concept-style; whole places are z3d-concept-environment; making and importing is z3d-zetta.
---

# Prop concept

A prop has a job in the game. Design for the job and the camera, then make it at the size and
budget the game needs. Props are often many: plan them as a set.

## 1. Ask

- Function: decoration, pickup, weapon, cover, something to open, break, climb or push. What
  must the player understand from it at a glance (take me, avoid me, use me)?
- Size: in metres, against the player's height. Pickups often read better slightly oversized.
- Readability: the accent colour from the style bible (z3d-concept-style) for anything
  interactive; plain colours for set dressing.
- Parts: does anything move or come apart (a lid, a door, wheels, a breakable crate's planks)?
  Those become separate parts.
- Variants: colourways, worn and new, broken and whole: one model and retextures.
- How often it's on screen and how close: a single hero sword, or forty crates (z3d-zetta,
  references/generating.md: budgets).

## 2. Brief

`art/concepts/<name>.md`, a few lines: function, size, read, parts, variants, budget, status
(brief / concept picked / model id / imported). For a set of props, one file with a table.

## 3. Concept picture

With Zetta 3D connected (z3d-zetta); say how many pictures you'll draw and get a yes:

```bash
z3d zetta image generate -p "a treasure chest, iron bands, a big gold lock, three-quarter view, <style suffix>" --for-3d --style art/style/ref-1.png --out art/concepts
```

Draw two or three takes, let the person pick, and adjust with `z3d zetta image edit`. One clear
three-quarter view on a plain background is enough for most props; add a back view for
asymmetric ones. On a free account the pictures come out of its 10 free ones: draw fewer takes.

The prop's inventory icon or pickup sprite comes from the chosen concept:
`z3d zetta image tool cutout art/concepts/chest-2.png --target "the chest"` (a transparent PNG).

## 4. The model

Price, ask, then make (z3d-zetta):

```bash
z3d zetta generate -i art/concepts/chest-2.png --engine n2.5 --quality lowpoly --faces 3000 --dry-run
```

- Parts that move: `z3d zetta refine segment <id> --smart --prompt "lid, body, lock"`, or
  generate with `--parts`.
- Variants: `z3d zetta refine texture <id> --prompt "rusted iron, rotten wood"` instead of a new
  model.
- Too heavy: `z3d zetta refine retopo <id> --faces 2000`.

## 5. Into the game

`z3d zetta import <id> --name chest --size 0.8`, then place it (z3d-scenes, or
z3d-threejs-render for three.js) and give it its job (a collider, a pickup, an animation for the
lid). Check it in play with `z3d shot`, at the distance the player sees it: does it read as what
it is, and does it match what's around it?
