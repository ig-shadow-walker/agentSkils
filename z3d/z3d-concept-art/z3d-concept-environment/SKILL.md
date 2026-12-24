---
name: z3d-concept-environment
description: Designing a game's places - levels, rooms, towns, dungeons, arenas, landscapes - before making them - mood, landmarks, paths and readability, broken into a modular kit of pieces with real sizes, and planned and priced as one batch before any 3D is generated (Zetta 3D). Use when the game needs a level, scene, world, biome or set of building pieces designed or made. The shared look is z3d-concept-style; single props are z3d-concept-prop; making and importing is z3d-zetta.
---

# Environment concept

A place is many assets that must fit together. Design the whole place, break it into a small
kit of reusable pieces, size them, and price the set as one batch. Never generate a level one
prompt at a time.

## 1. Ask

- What happens here: exploring, fighting, racing, hiding, a hub to come back to. Where does the
  player go, and how do they know?
- Mood and time: cosy, eerie, grand, ruined; day, dusk, night; weather.
- Landmarks: one or two things visible from everywhere, to steer by.
- Paths and space: open or tight, verticality, cover, where enemies come from, where the eye
  goes first.
- Scale: the player's height and speed decide door heights, corridor widths, jump gaps.
- The camera: top-down needs readable roofs and floors; first person needs detail at eye level.
- Budget: how much is on screen at once, and the target devices (z3d-render's budgets).

## 2. Concept pictures of the whole place

With Zetta 3D connected (z3d-zetta): a few establishing pictures (say how many, get a yes):

```bash
z3d zetta image generate -p "a goblin camp in a misty pine forest at dusk, tents and a watchtower, campfire glow, <style suffix>" --aspect-ratio 16:9 --style art/style/ref-1.png --out art/concepts
```

Show them, pick one, and refine it with `z3d zetta image edit` (move the landmark, add a path),
or with the exact tools: `z3d zetta image tool select … --action remove --target "<thing>"`,
`z3d zetta image tool reframe … --aspect-ratio 21:9` for a wider view. A painted backdrop or
skybox: `z3d zetta image tool layers` splits it into parallax layers, and
`z3d zetta image tool upscale … --size 4K` brings it to texture size.
Then a top-down layout picture or a sketch of where things go.

## 3. Break it into a kit

List the pieces, each with a real size and how many get used. Reuse beats variety: a dozen
pieces, rotated and recombined, make a whole level.

```markdown
# Goblin camp: kit

| Piece | Size (m) | Uses | Notes |
| --- | --- | --- | --- |
| Tent, small | 2.5 x 2 x 2 | 6 | two retextured colourways |
| Tent, chief's | 5 x 4 x 3.5 | 1 | landmark |
| Watchtower | 3 x 3 x 9 | 2 | landmark, climbable floor at 6 m |
| Palisade wall | 4 x 0.6 x 2.5 | 20 | tiles end to end |
| Palisade gate | 4 x 0.8 x 3 | 2 | gate as a separate part (refine segment) |
| Campfire | 1.2 x 1.2 x 0.5 | 3 | add a particle fire in the game |
| Crate, barrel, sack | 0.6-1 | 30 | props: z3d-concept-prop |
| Pine tree | 4 x 4 x 12 | 40 | 2 variants |
```

Write the brief and the kit to `art/concepts/<place>.md`, with a status line per piece (brief,
concept picked, model id, imported).

Ground, terrain and sky usually come from the engine (scene meshes, the look's sky), not from
generated models; generate the pieces that stand on the ground.

## 4. Plan and price the batch

For each piece: a concept picture (`--for-3d`, the style references), then the model settings
for its size and how often it's seen (z3d-zetta, references/generating.md: budgets). Price every
piece with `--dry-run` and add it up:

```markdown
| Piece | Settings | Credits |
| --- | --- | --- |
| Tent, small | n2.5 lowpoly 3000 faces | 30 |
| Watchtower | n2.5 lowpoly 8000 faces | 30 |
| ... | | |
| Total | 12 models, 3 retextures, 1 segment | 640 |
```

Show the person the plan and the total against their balance (`z3d zetta account credits`) and
get one yes. Same steps for many pieces fit a pipeline batch (z3d-zetta,
references/pipelines.md).

## 5. Make and import

Run the batch with `--max-credits` per step, wait for each, then
`z3d zetta import <id> --name <piece> --size <metres>` for every piece. Build the place from the
pieces in scene files (Z3D: prefabs per piece and levels that place them, z3d-scenes; three.js:
z3d-threejs-render). Check the whole place from the game's camera with `z3d shot`: the paths
read, the landmarks show, the pieces belong together. Fix the concept and regenerate a piece
rather than patching it in place.
