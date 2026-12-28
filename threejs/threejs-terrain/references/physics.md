# Physics and speed

## Rapier

```js
import RAPIER from "@dimforge/rapier3d-compat";
import { rapierGround } from "./terrain/rapier.js";

await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
rapierGround(terrain, RAPIER, world, player.position);
```

It makes a triangle mesh for each piece of ground, with its holes. They follow the drawn triangles exactly, which
Rapier's own heightfield doesn't. A 256 region takes about 25 ms to make on a fast laptop, once. `terrain.update()` and `terrain.refresh()` keep them in step, and `terrain.dispose()` removes them.
Bodies that move fast (bullets, falling debris) need `setCcdEnabled(true)`, or they can pass through the ground.

`terrain.height()` rounds the corners between vertices, so on steep, rough ground it can be some centimetres off the
triangles, and tens of centimetres on a cliff. Use one or the other for a character: `snap`, or a physics body.

## Settings

```toml
[collision]
mode = "full"        # every region; "dynamic": only around the target; "off"
radius = 64          # dynamic: how far around the target, in vertices (16 to 256)
shape_size = 16      # dynamic: vertices a piece (8 to 64, in eights)
friction = 1.0
restitution = 0.0
member_of = 1        # collision groups, as bits (Rapier uses the lowest 16)
collides_with = 65535
```

`"full"` is simplest, and right for most games. `"dynamic"` starts faster and saves memory in
bigger worlds, but only what is near the target has ground: anything else that falls (animals, vehicles, loot) needs to
sleep or snap to the ground. Pass the player's spawn point as the last argument so there is ground before the first frame.

## Other physics libraries

`terrain.collide` hands over each piece of ground, and takes it back when it goes:

```js
import { pieceTriangles } from "./terrain/index.js";

terrain.collide({
  add(piece) {
    const { vertices, indices } = pieceTriangles(piece); // around piece.center, holes left out
    return physics.addStaticMesh(vertices, indices, piece.center, piece.friction);
  },
  remove: (body) => physics.remove(body),
}, player.position);
```

A piece also has its `heights` (`count` × `count`, rows from north to south, each from west to east, `spacing` metres
apart, `width` metres a side) for a library with heightfields. Two things go wrong there: whether it wants rows or columns
first, and which way it splits each square. The drawn ground splits from the north-west corner to the south-east one.
Check by dropping a ball on a slope and comparing with `terrain.height`. Triangles always fit.

## Keeping it fast

With the default mesh, the ground and 42,000 scattered meshes (7,000 of them in view) took 4 ms a frame on WebGPU and 7 ms on WebGL2 on an
M4 Pro at 1024 × 768. Phones have far less. In order of what usually helps:

1. **Shadows.** The sun draws the land again. `[mesh] cast_shadows = false` if hills needn't shade each other, and
   `cast_shadows = false` on grass always.
2. **Scattered meshes.** Short `lod_ranges` for grass (40 to 80 m), real LODs for trees and rocks.
3. **The mesh.** `[mesh] size = 32` and `lods = 5` on phones.
4. **The shader.** `projection`, `macro_variation`, `dual_scaling` and `world_background = "noise"` cost nothing when off.
5. **Textures.** 512 is plenty for most web games: 1024 takes four times the memory. Every texture listed is loaded.

Download: a 256 region is 0.5 MB. Compression on the server shrinks the control half a lot and the heights only a little. Regions load together. For land
bigger than about 2 km, use `vertex_spacing = 2` rather than more regions: everything loads at the start.

When measuring, look at a real build with the page in front: browsers slow a hidden page down.
