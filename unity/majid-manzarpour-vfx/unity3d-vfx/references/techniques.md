# How the kit draws, what it costs, and how to add to it

## One rule

A cast is a function of three things: its recipe, its seed and its clock. `AbilityCast.Evaluate(t)` places every layer
for the instant `t` and fills its numbers; the shaders work out everything else from those numbers. Nothing is
simulated, nothing remembers the frame before. That is why a cast can be paused, scrubbed backwards, pictured in Edit
mode (the contact sheets) and replayed exactly from its seed, and why a thousand particles cost the CPU nothing.

So: never read `Time.time` or the shader's `_Time` in an ability, never keep state between frames, and take every
random number from a hash of the copy's number and the seed.

## What runs

- `AbilityCatalog` parses recipes once, on first use.
- `AbilityRunner` (one per scene, made on first use) keeps a pool of casts, adds `Time.deltaTime` to their clocks —
  so a paused game freezes them and a hit-stop slows them — fires `Began`, `Impacted`, `Finished`, and hands the frame's
  hooks to `AbilityStage`.
- `AbilityCast` owns one pooled GameObject with a MeshRenderer per drawn layer. Real renderers, not `Graphics.Draw…`:
  they show in every camera, in pictures taken outside the player loop, and they sort and cull like anything else.
- Each family has one shader and one shared material (`AbilityMaterials`). A layer's numbers travel in a
  MaterialPropertyBlock, so no material is ever cloned.
- `AbilityStage` applies the hooks and keeps a ledger: six pooled point lights, a camera offset that is taken back
  every frame, a global Volume of its own for flash and grade (priority 900, off when unused), the sun's turn and
  brightness, and the time scale. Each is restored only if nothing else has changed it meanwhile.
- `AbilityMeshes` builds every mesh once in code and keeps it: a quad, the seven volume shapes, strips for ribbons,
  batches of quads for particles, batches of the twelve solids.

## The numbers every shader receives (AbilityCommon.hlsl)

| name | holds |
|---|---|
| `_AbClock` | x seconds since the layer began · y its life 0…1 · z its fade envelope · w the cast's clock |
| `_AbCast` | x metres the front has run · y the whole distance · z travel 0…1 · w seconds since impact |
| `_AbSize` | xyz the layer's metres · w its length along the cast (at=line) |
| `_AbColorA/B/C` | c1 c2 c3, linear, may exceed 1 |
| `_AbP0 _AbP1 _AbP2` | the twelve free numbers a…l |
| `_AbMisc` | style · seed · additive (below 0 = the style's own) · opacity |
| `_AbMisc2` | n · speed · shape · the cast's reach in metres |
| `_AbWindow` | the layer's length · its start on the cast clock · when the front leaves · when it lands |
| `_AbExtra` | x the lob height |

Helpers: `AbOr(value, fallback)` (0 = "the style's own"), `AbNoise`, `AbFbm`, `AbRidged` (thin creases), `AbVoronoi`
(distance, cell number, distance to the cell wall), `AbDissolve`, `AbGradient`, `AbBurn`, `AbFresnel`, `AbSoft` (the
soft edge against scene depth) and `AbOut(colour, alpha, additive)`, which every fragment ends with.

## Adding a look

A new style: add its word at the END of the family's list in `AbilityVocab.Styles` (the position is the number the
shader tests), then add a branch to that family's shader — `else if (style < N + 0.5) { … }` — that sets `color`,
`alpha` and `additive` from the numbers above. Guard every `pow`, `normalize` and division. Name its numbers by
reusing the family's parameter names; say what they mean in the shader's comment and in recipe-format.md.

A new solid: add its word at the end of `AbilityVocab.Shapes[3]` and a builder in `AbilityMeshes.Solids` that makes
one copy standing on y = 0, one metre tall and about one metre in radius, flat shaded. A new placement is a new
branch in `Place()` of the solid shader. A new emitter is a branch in the particle shader's vertex stage.

A new hook is a new member at the end of `LayerFamily`, a case in `AbilityCast.Hook` that adds to `AbilityFrame`, and
the code in `AbilityStage.Apply` that carries it out and can put it back.

After any of these: Report Catalog, then picture it.

## What it costs

- One draw call per drawn layer that is live, up to two more for a solid (shadow and depth). An ability is 5–12 layers; the
  runner shows at most `maxCasts` casts (12).
- No per-frame allocation once an ability has been cast once; the first cast of a new mesh size builds that mesh.
- Vertices: a ribbon strip is 98, a particle 4, a solid a few dozen, a volume about 1000. Overdraw is the real cost:
  large additive volumes and smoke over the whole screen. On phones halve `n` on particles, drop distort layers
  (they need the camera's colour texture) and cap `maxCasts` at 4–6.
- The runner turns on the camera's depth and opaque textures (`prepareCamera`). Without them the soft edges and the
  distortion switch themselves off and everything else still draws.

## Limits to tell the user

- Universal Render Pipeline only. On another pipeline the C# works and the six shaders must be rewritten.
- Casts lie on a flat floor at the height of the cast's origin. On slopes and stairs, ground marks float or sink.
- Solids are lit by the sun and the ambient light, not by the pooled point lights; they do not receive shadows.
- Distortion bends the opaque scene only: other transparent effects in front of it are drawn unbent.
- The built-in abilities are tuned against HDR with bloom (threshold about 1) and a filmic tone curve. Without bloom
  they are flatter; with a low threshold they wash out.
- Recipes approximate what the original sandbox did with bespoke techniques (true mirrors, time control over other
  casts, fluid and ink simulation, a rigged character). Those abilities carry a `note` line saying so.
