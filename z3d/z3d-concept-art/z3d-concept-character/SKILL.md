---
name: z3d-concept-character
description: Designing a game character, creature or enemy before making it - its role in play, silhouette at the game's camera distance, shape language, palette, proportions and how it moves - as a written brief and rounds of concept pictures, then turnaround views and a 3D model ready to animate (Zetta 3D generation, retopology and rigging). Use when the game needs a hero, NPC, enemy, boss, creature or mascot designed or made. The shared look is z3d-concept-style; making and importing is z3d-zetta.
---

# Character concept

A character that reads in play beats a detailed one that doesn't. Design for the camera the
game has, agree it with the person in pictures, and only then spend on a model.

## 1. Ask

Ask the person, a few at a time, and offer choices when they're unsure:

- Role: player, ally, enemy (which kind, how dangerous), boss, shopkeeper. What does the player
  need to know at a glance (friend or foe, weak or strong, which attack is coming)?
- Silhouette: at the game's camera distance (often 60–150 px tall on screen), what makes it
  recognisable in black alone? One big defining shape: horns, a hood, a huge weapon, a hunch.
- Shape language: round (friendly, soft), square (sturdy, slow), triangular (dangerous, fast).
- Proportions: realistic, heroic, chibi, exaggerated hands and heads for readability.
- Palette: from the style bible (z3d-concept-style); a value contrast between body, clothes and
  the parts that matter; team or faction colours.
- Materials: cloth, armour, fur, skin, metal, glowing parts.
- Movement: what animations it needs (walk, run, attack, hit, die); parts that move on their own
  (tail, cape, wings); body plan for rigging (biped, quadruped, avian, serpentine, …).
- Variants: colourways, damage states, levels (one model retextured, or several).
- Budget: faces for the game's look and target devices (characters to rig: 6–10k quads typical).

## 2. Write the brief

`art/concepts/<name>.md`, short:

```markdown
# Goblin scout

Role: weak, fast enemy in packs of 3-5; the player must spot it among bushes.
Read at 80 px: big ears, hunched, a bright yellow lantern on its back.
Shapes: triangles (ears, nose, dagger), small round body. Proportions: head 1.5x.
Palette: moss green skin, brown rags, yellow lantern (the accent).
Moves: biped; walk, sneak, stab, hit, die; the lantern swings.
Variants: red-rag archer (retexture).
Budget: 7k quads, rigged biped, GLB.
Status: brief agreed / concept picked: art/concepts/goblin-3.png / model #1234
```

Keep the status line current: it's how the next person (or agent) knows where it stands.

## 3. Concept rounds

With Zetta 3D connected (z3d-zetta). Pictures are cheap next to models, but they still cost:
say how many you'll draw and get a yes. On a free account they come out of its 10 free pictures
(z3d-zetta, references/images.md): draw two takes, not four, and keep edits for the turnaround.

```bash
z3d zetta image generate -p "goblin scout, hunched, huge ears, lantern on its back, full body, front view, <style suffix>" --for-3d --style art/style/ref-1.png --out art/concepts
```

- Draw three or four different takes on the brief; show them side by side; let the person pick
  or mix ("the ears of 2 on the body of 3": `z3d zetta image edit`).
- Check each at play size: shrink it to the on-screen height and see if it still reads.
- Full body, front view, arms slightly away from the body (A-pose), plain background: what the
  3D engines build best from.

Without a connection, write the brief and describe the picks in words; the person or an artist
draws them, and the rest still applies.

## 4. Turnarounds

From the picked picture, edit in the other sides, keeping the design:

```bash
z3d zetta image edit art/concepts/goblin-3.png -p "the same character seen from the back, same pose, same lighting, plain background" --for-3d --out art/concepts
z3d zetta image edit art/concepts/goblin-3.png -p "the same character seen from the left side, same pose, plain background" --for-3d --out art/concepts
```

Check they agree (same colours, same parts). Two or three good views beat one.

## 5. The model

Price it all first and get one yes for the whole chain (z3d-zetta, references/refining.md):

```bash
z3d zetta generate --view front=art/concepts/goblin-3.png --view back=art/concepts/goblin-back.png --view left=art/concepts/goblin-left.png --quality high --dry-run
z3d zetta refine retopo 1234 --faces 7000 --quads --dry-run
z3d zetta asset rig-check 1235
z3d zetta refine rig 1235 --rig-type biped --dry-run
```

Then run them with `--max-credits`, waiting for each (`z3d zetta asset wait <id> --timeout 90s`).

## 6. Into the game

`z3d zetta import <id> --name goblin --size 1.1` (the rigged model's id; its height in metres), then place it and
animate it (z3d-scenes, z3d-animation; three.js: z3d-threejs-render). Look at it in play with
`z3d shot`, next to the player and the other characters: does it read, does it belong? Note the
model's id and file in the brief.
