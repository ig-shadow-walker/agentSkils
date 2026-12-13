# Visual scorecard

Score pictures of the game being played — not a title screen, not a model alone on a turntable. Score the desktop
shape, and the phone shape too when mobile is a target.

## The evidence set

Take these before scoring, and again after the pass, from the same moments:

- Gameplay shots — templates/ScorecardShots.cs.txt on an object in the playing scene, then play_test with
  captures: 0. It names up to four pictures a run at the seconds you set (a calm moment, the busiest moment, a late
  moment, and one in a phone shape with shape "9x16") and logs each frame's measured numbers. The Game picture
  includes the Canvas HUD, so UI/HUD is scored from the same pictures. More moments or shapes: run it again.
- Hero shot and close-up — capture_view on the hero at its real play distance, and once close enough to read
  materials, trim and decals.
- Worst angle — capture_view from the least flattering place the game's camera can reach: behind the level, into
  the emptiest corner, down the longest sightline. A surface the player can see counts.

A picture you did not look at is not evidence. A state you asked for but could not reach (a late wave, the fail
screen) is not evidence either: drive the game there with the test, or say it was not captured. A still picture
cannot establish animation quality: animated work also needs motion seen in a running play_test — transitions and
the timing of contacts — before VFX/motion is scored above 1.

## Calibration anchors

Hold every picture against these four descriptions before scoring World, Hero, Materials or Lighting.

- 0 — placeholder. Default-material primitives on a flat plane under the default sky and one default light. No
  authored shape, no palette, no HUD, or nothing was captured at all.
- 1 — basic styled. A primitive player and primitive pickups (capsules, cubes, spheres with a colour or a glow), a
  flat, sparse arena of repeated blocks, a HUD of plain text or stat cards. There is a theme, but it lives in the
  colours and the fog.
- 2 — premium stylised. An authored kit for the track or arena (rails, plates, seams, markers), a hero that is a
  real model with a silhouette (built or imported), a HUD designed for the genre, lighting that was chosen: a key
  with a direction, a fill, a rim, tone mapping, grounded contact.
- 2.5 to 3 — showcase. A dense, layered world seen during active play (near, mid and far all doing work), a hero
  whose silhouette reads at once at play distance, effects fired by events, a cohesive HUD. Nothing in frame looks
  unconsidered.

If a surface reads closer to the 1 than to the 3, it is a 1 to 2, however much code went into it.

## Categories

Scale: 0 placeholder or no evidence · 1 basic styled · 2 premium stylised · 3 showcase.

| Category | 1 | 2 | 3 |
| --- | --- | --- | --- |
| Art direction | theme is mostly colours and fog | theme drives forms, materials, UI, world, feedback | distinct identity in every surface |
| Hero/player | basic object with glow or simple attachments | authored silhouette, decals and trim, state cues, collision proxy | memorable layered model with expressive feedback |
| Obstacles/enemies | gameplay roles are hard to tell apart | readable role-specific forms, telegraphs and material cues | expressive challenge geometry or a varied family with anticipation |
| Rewards/interactables | important interactions have generic or no feedback | authored forms, readable interaction states, UI feedback | purpose and value stay clear during motion |
| World/environment | themed but sparse repeated blocks | layered prop kit, foreground, midground and background, scale cues | dense authored world that aids readability |
| Materials/textures | basic smoothness and metallic values or an emissive colour | shared material roles, procedural decals, trim, panel lines, wear | rich cohesive material language, measured resource use |
| Lighting/render | fog and bloom used as the style | intentional tone mapping, exposure, key/fill/rim, contact, depth | cinematic but readable, disciplined post |
| VFX/motion | generic particles, spinning rings or glow blobs | event-driven effects with clear silhouettes, in step with game state | studio-grade layered effects: anticipation → impact → aftermath timing, distinct 3D shapes, depth-softened contact, disciplined HDR bloom |
| UI/HUD | generic stat-card dashboard | genre-specific states, meters and icons, text that fits every screen | cohesive interface, strong hierarchy, polished transitions |
| Performance evidence | informal "seems fine" | render counts, a play test, pictures in the target screen shapes, budget notes | before and after numbers, bottleneck notes, asset strategy, trade-offs |

Keep all ten categories, but name their equivalents in this genre before scoring. In pool, Hero can mean the
presentation of the table, cue and ball; Obstacles the rails, pockets and shot constraints; Interactables the balls
and the aim and contact feedback. In a puzzle game they may be the board, the constraints and the pieces. Do not
invent enemies, loot, neon trim or extra props to raise a score. Repeated identical forms can be right for the rules:
score their authorship and readability, not an arbitrary count of variants. Deliberately minimal art can score well
when its composition, material decisions and feedback are demonstrably finished.

## Thresholds

- Premium: every category at least 2, average at least 2.3, and render diagnostics reported after graphics changes.
- Showcase: no category below 2, at least six at 3, average at least 2.7, and performance evidence from before and
  after.

## Automatic failures

Any one of these means the work is not premium yet, whatever the individual scores say:

- The active-play picture is dominated by unrefined placeholders, or by empty space the design does not justify,
  rather than authored composition and readable gameplay.
- The hero is an unrefined primitive placeholder plus glow. Different gameplay roles cannot be told apart without a
  deliberate design reason.
- The HUD is mostly rectangular stat or debug cards.
- Fog, darkness, bloom or particles are standing in for missing authored geometry.
- UI overlaps the play path, clips text, or breaks the safe area in a target screen shape.
- The game cannot be played through real input, or no active-play picture exists.
- No render diagnostics after major graphics work.

## Measured evidence

ScorecardShots measures each frame on a 160 × 90 grid and logs "[ZettaTest] INFO" lines; RenderBudgetProbe logs the
render counts and a PASS or FAIL per budget row. Cite both. They are advisory: a low value needs an explanation, not
a higher score. Do not add noise, clutter or particles to raise a pixel number — an intentionally clean composition
may honestly measure low.

- colorEntropyBits below about 3.0, or dominantColorShare above about 0.6 — a sparse, flat scene. Evidence against
  World or Materials above 2.
- edgeDensity below about 0.04 — a frame of primitives or of nothing. Evidence against World and Hero above 2.
- luminanceContrast below about 60 (on a 0–255 scale, 95th percentile minus 5th) — fog or darkness is compressing
  the picture. Evidence against Lighting above 2.
- A budget row that FAILs needs a documented trade-off (references/technical-art.md).

Score the complete set of pictures declared for the change, in every target screen shape. Take the mid-run states
that matter — late waves, the fail state, the heaviest moment — by setting the shots' seconds or driving the game
there.

## Reporting

Give each category a before and an after number with one line of evidence, then the average and any automatic
failure still standing. For a new game with no baseline, write "not captured" for before; never invent a score. If a
category is below the threshold, name the next pass that fixes it. A narrow fix does not require re-scoring the
categories it did not touch, or re-establishing the whole game's premium status.
