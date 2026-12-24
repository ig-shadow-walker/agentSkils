# Visual scorecard

Score pictures of active play, not title screens or a model on its own. Desktop and phone sizes
when phones are a target. Look at every picture before scoring it.

## The levels, in words

- **1, basic.** The player and pickups are plain shapes; the arena is flat and sparse; the HUD
  is plain text boxes. Colour and fog carry the theme.
- **2, premium.** The world is built from a designed kit; the hero is an authored model with
  a readable silhouette; the HUD is designed for the genre; the lighting is deliberate (a key
  light with shadows, fill, contact).
- **3, showcase.** A dense, layered world during play; a hero you'd remember; effects tied to
  events; one cohesive HUD; light that's cinematic but still readable.

If a surface looks closer to the first description than the third, it's a 1 or 2 however much
code went into it.

## Categories

Scale: **0** placeholder or no evidence · **1** basic · **2** premium · **3** showcase.

| Category | 1 | 2 | 3 |
| --- | --- | --- | --- |
| Art direction | the theme is mostly colours and fog | the theme drives shapes, materials, UI, world and feedback | a distinct identity in every surface |
| Hero or player | a basic shape with glow or a few attachments | an authored silhouette, trim, state cues, its own collider | a memorable, layered model with expressive feedback |
| Threats | roles are hard to tell apart | readable shapes per role, warnings, material cues | expressive challenge shapes, a varied family that winds up before acting |
| Rewards and interactables | important interactions have generic or no feedback | authored shapes, readable states, HUD feedback | purpose and value stay clear while moving |
| World | themed but sparse repeated blocks | a layered kit, near, middle and far, cues for scale | a dense authored world that helps reading the play |
| Materials | basic roughness and metal, or glow colour | shared roles, decals, trim, panel lines, wear | a rich, consistent material language at a measured cost |
| Lighting | fog and bloom are the style | deliberate tone, exposure, key, fill, rim, contact, depth | cinematic but readable, with restrained effects |
| Effects and motion | generic particles, spinning rings, glow blobs | event-driven effects with clear shapes, in step with the game | layered effects with wind-up, impact and aftermath, distinct shapes, grounded contact, restrained bloom |
| UI and HUD | plain text boxes | genre states, meters and icons, text that fits | one cohesive interface, strong hierarchy, polished transitions |
| Performance evidence | "seems fine" | frame times, pictures at the target sizes, budget notes | before and after numbers, the bottleneck named, trade-offs written down |

Keep all ten, but say what each means for the genre before scoring. In pool, the hero can be
the table, cue and balls; threats the rails, pockets and the shot's limits; interactables the
balls, aim and contact. In a puzzle game they may be the board, its constraints and the pieces.
Don't invent enemies, loot or props to raise a score. Repeated identical shapes can be right
for the rules: score their making and readability, not how many kinds there are. Deliberately
minimal art can score well when its composition, materials and feedback are finished.

## Thresholds

- **Premium:** every category at least 2, average at least 2.3, frame times reported after
  graphics work.
- **Showcase:** no category below 2, at least six at 3, average at least 2.7, frame times
  before and after.

## Automatic fails

Any one of these means it isn't premium yet, whatever the scores say:

- A picture of active play is mostly plain shapes or empty space the design doesn't call for.
- The hero is a plain shape plus glow. Roles can't be told apart without a design reason.
- The HUD is mostly rectangles of text.
- Fog, darkness, bloom or particles stand in for missing shapes.
- The UI covers the play, clips text, or ignores the safe area at a target size.
- The game can't be played with real input, or there's no picture of active play.
- No frame times after major graphics work.

## Measured evidence

Every `z3d shot` (and every playtest `shot` step) measures its picture. Cite the numbers next to
the scores. They're signals, not scores: a low one needs an explanation, not a higher number.
Don't add noise, clutter or particles to raise them; a deliberately clean composition can
measure low.

As a guide, reference pictures of a 3D game measured: basic 1.9 bits, main colour 63%, edges
4%, contrast 84; premium 2.9 bits, 49%, 11%, 135; showcase 4.1 bits, 39%, 12%, 127. Pictures
are measured at 640 pixels wide, so the size you take them at doesn't change the numbers.

- Colour variety under about 2.5 bits, or a main colour over about 55%: a sparse, flat
  scene. Evidence against World and Materials above 2.
- Edges under about 6%: mostly plain shapes, or an empty frame. Evidence against World and
  Hero above 2.
- Contrast under about 70: fog or darkness flattening the picture. Evidence against Lighting
  above 2.
- Blank: nothing was drawn (the game hadn't loaded, or the camera points at nothing).

Score the whole set of pictures the change needs, at every target size, including the states
that matter mid-game (late waves, failure, the busiest moment). Animation and effects also
need a sequence of pictures through the motion (z3d-aaa-qa): a still can't show timing.

## Reporting

Each category: before and after, with one line of evidence. Then the average and any automatic
fail still standing. For a new game with no "before", write "not captured"; never invent one.
For a category below the bar, name the next pass that fixes it. A narrow fix doesn't need the
whole game scored again.
