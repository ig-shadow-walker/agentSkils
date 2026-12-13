# Recipe format

An ability is text. `AbilityCatalog` reads it from the `AbilityLibrary` files, from every `.txt` TextAsset under a
`Resources/AbilityRecipes/` folder, and from `AbilityCatalog.Register(text)`. An id read later replaces an earlier one.
`Tools ▸ Game ▸ Abilities ▸ Report Catalog` lists every problem with its line. A line starting with `#` is a comment.
ASCII only; no double quotes inside the library files (they are C# strings).

```
ability meteor | Cinder Fall | flame | ff8a3c | LINE     id | label | school | accent colour | LINE or ZONE
blurb A burning rock is lobbed downrange and tears the floor open where it lands.
note what is only approximated (optional)
cast range=16 min=3 speed=17 cd=1.2 hold=1.4 fade=1.6 width=1.6
tone ffe6a8*2.5 ff8a3c*1.6 5a1408                        the colours c1 c2 c3 of the layers below, until the next tone
volume fire on=impact dur=1 r=4.2 grow=0.13 pos=0,0.5,0  family style key=value …
light a=18 b=0.9 r=15 dur=1.1 c1=ffb060                  a hook: no style word
```

## The cast

LINE: a front leaves the caster after `windup` and runs toward the aim at `speed` metres a second; it lands at the aimed
distance, kept between `min` and `range`. ZONE: it lands on a circle of radius `zone` at the aim point when the windup
(0.35 unless set) ends; its front opens from the centre to the rim during the windup, or after it at `speed` if set.

| key | meaning | default |
|---|---|---|
| range, min | furthest and nearest aim, metres | 14, 2 |
| speed | metres a second of the front | 24 (LINE), 0 (ZONE) |
| windup, hold, fade | seconds before the front leaves, after it lands, and going | 0 (0.35 ZONE), 1.1, 1.2 |
| zone | radius of a ZONE, metres | 3 |
| width | half the width of a LINE's lane: the aim arrow and `cast.Covers` | 1.2 |
| cd | cooldown, seconds (used by AbilityCaster) | 1 |

Moments: 0 → windup → impact (windup + distance ÷ speed) → fade starts (impact + hold) → done (+ fade). The cast
lives until its last layer ends, which may be later.

## Keys every layer takes

| key | meaning | default |
|---|---|---|
| on | its window: cast (0…done), windup, travel, impact (impact…fade), fade, after (impact…done), lead (0…fade) | cast |
| delay, dur | seconds after the window opens; its own length instead of the window's | 0, window |
| in, out | fade-in and fade-out seconds | 0, a quarter of its length up to 0.15 |
| at | caster, line (at the caster, stretched along the cast), front (moves with the front), mid, target | line on LINE, target on ZONE; target when on= is impact, after or fade |
| pos | offset in metres: right, up, along the cast | 0,0,0 |
| drift | metres a second it moves while it lasts, same three: `drift=0,1.5,0` climbs away | 0,0,0 |
| lob | at=front: height of the arc the front flies | 0 |
| yaw, pitch, roll | degrees turned about the upright, tipped forward (pitch=-90 stands a line ribbon straight up, 90 strikes down), tipped sideways | 0 |
| spin | degrees a second about its own upright, after the tip: a wheel on edge (roll=90) spins on its axle | 0 |
| size, r | metres x,y,z; r=3 sets all three | 1 |
| grow | size it starts from, as a share: 0.13 swells from 13% | 1 |
| fit | front or extent: stretch to how far the front has run, or the whole cast | — |
| axis | fwd lays a column or cone along the cast | up |
| c1 c2 c3 | colours: `7fd0ff`, or `7fd0ff*2.5` to make it brighter than white (it blooms) | the tone |
| alpha, add | opacity; 1 adds light, 0 covers what is behind | 1, the style's own |
| speed, seed, n | how fast the style's own motion runs; a number that reshuffles it; how many (strips, copies, particles) | 1, 0, 1 |

A number ending in `z` is in zone radii and only legal on a ZONE: `r=1.2z`, `rad=1z`. Each family also has twelve
free numbers, named below; the letters `a`…`l` address the same twelve in order. 0 means the style's own value, so
write 0.001 where a true zero is meant (`kink=0.001` for a straight bolt). The library writes numbers the short way
(`.3` is 0.3, `-.5` is -0.5); either spelling reads the same.

## ground — marks on the floor

`r` is the radius (lane styles: half the width). Styles: scorch (burn with cooling embers), ripple (rings running
out), crack (glowing fractures), shockwave (one thin ring), dust, foam (a sheet draining to a ring), frost (lit
snow), arc (branching electric burn), pool (liquid; flow winds it, heat boils it), sigil (a seal that writes itself),
glow (soft light; warp=1 caustics), dark (the floor going out; kind=1 closes inward; heat lights stars), grid
(kind 0 lattice, 1 cell walls, 2 cells that catch as the front passes), track (a hot gouge down the lane), lane (a
band laid down the line; kind 1 plates, 2 a brush stroke running dry), arrow and zone (the aim indicators).
ripple, shockwave, dust and foam spread over their whole life: keep `dur` short. The others arrive in about half a
second and fade over the last 45% of `dur`. track and lane default to at=line; fit=front makes them follow the front.

`band` line or rim width · `grain` detail scale · `flow` motion or turn rate · `warp` raggedness · `heat` glow ·
`rings` ring count (ripple, sigil) · `kind` variant (sigil: sides of its polygon) · `fill` body opacity.

## volume — shells and bodies

`shape=` sphere dome column cone disc wall torus. Size: radius x,z and height y (a cone opens from its tip at the
anchor; a wall is 2x wide and y tall, facing back down the cast; a torus has ring radius x and thickness y).
Burst styles play once over `dur` (0.6–1.6 s with grow 0.13–0.2) and burn away: fire, water, air, dust, frost,
storm. Standing styles last their window and want in=/out=: energy (shields, pillars, beams), glass (facets that
crack then break), dark (takes the light away), mist, flame (tongues climbing the axis), liquid (water running along
it), light (shafts), film (soap film), aurora (curtains).

`fresnel` rim strength · `displace`, `turb` how far the surface billows · `flow` speed along the axis · `bands`
streak or cell count · `erode` how much it tears or when it breaks · `twist` radians wound round the axis ·
`swirl` turns a second · `hollow` 0 full, 1 only the rim · `soft` metres of soft edge against the scene.

## ribbon — lines of light and matter

`n` strips (up to 64). Line styles run from the anchor along the cast (at another anchor, size z is their length): bolt (kinked filaments that restrike), beam, vine,
helix, arc (the discharge hops along n spans), whip, chain (links; `arc` sags it, `taper` breaks it at the end).
Standing styles sit on the anchor: ring (hoops; fan widens and arc stacks each one), tendril (threads climbing from a
circle, size y tall), fall (rain of streaks over a disc), orbit (tilted hoops round a ball), helix without a length
(winds upward, size y tall).

`width` metres · `kink` sideways wander · `fan` spread between strips · `freq` kinks per metre · `strike`
restrikes a second · `crawl` motion · `taper` thinning · `turns` · `radius` · `lift` height above the floor ·
`core` width of the hot centre · `arc` arch or sag.

## solid — real geometry, lit by the sun, casting shadows

`shape=` crystal slab rock shard pane cube ball rib petal spear gear link; `n` copies (8–512); size = girth, height,
girth of one. c1 body, c2 rim and arrival glow, c3 its shaded inside. Style = how the copies are placed:
field (LINE: erupts down the lane behind the front, low near the caster and tall at the end), ring (round a circle
of radius wide, tops leaning in by lean), scatter (over a disc, rising in a wave from the middle), shatter (thrown
from the anchor, bouncing: wide = speed, tall = extra lift, low = gravity scale), orbit (hanging round the anchor,
turning; near > 0 flies in), fall (dropping from tall metres onto a disc of radius wide, one after another), shot
(flies with the front: use at=front, lob for an arc, twist=1 tip first, wide/near spread a flock), stack (builds
upward to tall).

`wide`, `near` extents · `tall`, `low` heights · `lean` radians · `twist` · `rise` seconds to come up ·
`stagger` seconds between first and last · `gloss` · `glow` · `rough` · `tumble`.

## particles — closed-form, nothing simulated

Style = silhouette: soft, smoke, streak (stretched along its velocity), leaf, chip, ring. `emit=` where they are
born: burst (a point), ring, disc, column, line (along the cast as the front passes; with on=after at=line, all down
the lane), rain (from `high` above a disc), inward (drawn to the anchor), cone (thrown down the cast). `n` 32–4096.

`push` speed outward · `up` speed upward · `grav` · `drag` · `life` seconds · `over` share of the window births
are spread over (0 all at once; column and rain start at 1) · `big` size · `end` size at death as a multiple · `turb` wobble · `stretch` ·
`rad`, `high` the emitter's radius and height.

## distort — bends the scene behind it

Shapes as volume. Styles: lens (bends most at the rim), ripple (a ring of bending running outward over `dur`),
heat (shimmer), slide (shifts what is inside sideways). `power` is a share of the screen at ten metres: 0.03–0.08.
`band` ripple width · `flow`, `grain` shimmer · `x1` rim light in c2 · `x2` a tint of c1 over the whole body (a bend
shows only where there is something behind it to bend). Only the opaque scene is bent, and a ground mark under a
strong bend is hidden there.

## Hooks — the stage, put back when the cast ends

light, shake, flash and stop default to on=impact at the target. No style word.

| hook | numbers |
|---|---|
| light | a brightness (4) · b 0 steady … 1 a punch that dies away · r range (8) · c1. Six at once; the brightest win |
| shake | a metres (0.12) · b rate (22) |
| flash | a strength (0.5) · c1 |
| grade | a saturation change (−1 drains) · b exposure in stops · c how strongly c1 tints the picture |
| sun | a degrees of yaw · b degrees of pitch · c brightness change (−1 puts it out) · d strobes a second · e=1 sweep across the window instead of holding |
| stop | a time scale (0.05) · dur real seconds (0.07). Heaviest hits only |

## Writing one

- Start from the closest ability in the library and change it. Six to ten lines is a full ability.
- A layer each for: the floor (a mark that stays), the body (volume, ribbon or solid), the debris (particles), the
  light. The floor mark is what makes it sit in the world; let it outlive the rest (`dur=6`).
- What happens where the cast lands needs `on=impact` or `on=after`; on a LINE everything else starts at the caster.
- Colours above about `*3` (cores `*5` to `*7`) turn flat white through bloom; dark marks want real darks (`0c0807`).
- Particle speed is `push`; `out` is always a fade-out time.
- Keep one idea per ability: a different placement, shape and motion from the others the game uses.
