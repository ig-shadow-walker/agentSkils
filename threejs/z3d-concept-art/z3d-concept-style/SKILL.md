---
name: z3d-concept-style
description: A game's style bible - the look every asset must share (shape language, palette, materials, detail level, line and texture treatment) written down in art/style/ with a few style reference pictures, so concept art, generated models and hand-made assets all match. Use before designing or generating the first assets, when assets look like they come from different games, or when the person describes the look they want. Characters, places and props are z3d-concept-character, z3d-concept-environment and z3d-concept-prop.
---

# Style bible

Forty assets made one prompt at a time look like forty games. Settle the look once, write it
down, and give it to every picture and model that follows. Do this before the first concept,
and keep it short enough to be read every time.

## What it is

- `art/style/STYLE.md`: the rules, one page.
- `art/style/ref-1.png` … `ref-3.png`: up to three style reference pictures that show the look
  (not the subject). Every concept picture gets them as `--style` references.

## Questions to settle with the person

Ask, don't decide alone. Offer two or three directions when they're unsure.

1. The game's look in a sentence: "chunky low-poly toy diorama", "painterly dark fantasy",
   "clean sci-fi with soft light". Which z3d look fits (pixel, toon, realistic or the game's own;
   z3d-render)?
2. Camera and distance: top-down, third person at 6 m, first person. This sets how much detail
   is worth making.
3. Shape language: round and soft, blocky, sharp and angular; big simple shapes or busy ones;
   exaggerated proportions or real ones.
4. Palette: three to five main colours plus an accent for what matters (pickups, threats, the
   player). Warm or cool, saturated or muted.
5. Materials and surfaces: flat colour, painted texture, stylised PBR, realistic PBR. Worn or
   clean. Outlines or not.
6. Detail and budget: low-poly (1–5k faces per prop), mid (5–20k), high. Phones and the web sit
   at the low end.
7. What it must never look like (the person's "not this" is as useful as their "this").

## Write it down

```markdown
# Style: <game name>

Look: chunky low-poly toy diorama, toon look, warm afternoon light.
Camera: third person, 6-8 m away. Readable silhouettes at 120 px tall.
Shapes: rounded blocks, bevelled edges, heads and hands 1.3x real size. No thin parts.
Palette: cream #F2E6CF, terracotta #C8643B, moss #6E8B3D, slate #3D4A5C; accent gold #F5C542
  only on pickups and interactive things.
Materials: flat colour with soft gradients, no photo textures, no metal shine except gold.
Budget: props 1.5-4k faces, characters 6-8k quads, buildings 8-15k.
Never: realistic grime, neon, thin spikes, black outlines.
Prompt suffix: "chunky low-poly toy style, rounded bevelled shapes, flat warm colours, soft
  light, plain background".
```

The prompt suffix goes at the end of every concept prompt.

## Making the style references

With Zetta 3D connected (z3d-zetta), draw candidates and let the person pick:

```bash
z3d zetta image generate -p "a small market square, chunky low-poly toy style, rounded bevelled shapes, flat warm colours, soft light" --aspect-ratio 16:9 --out art/style
```

Keep the two or three the person likes best as `art/style/ref-1.png` …. Without a connection,
the person can drop pictures they like into `art/style/` instead; the rules still work.

## Using it

- Every concept picture: the prompt suffix, and `--style art/style/ref-1.png --style art/style/ref-2.png`.
- Every model: the budget and look decide the engine, quality and face count (z3d-zetta).
- Every new asset is checked against the page before it goes in: does it belong next to the
  last one? Look at them together with `z3d shot` in the game.
- Change the bible deliberately, with the person, and redo what no longer fits.
