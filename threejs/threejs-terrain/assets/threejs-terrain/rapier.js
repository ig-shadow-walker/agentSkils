// The terrain's ground in Rapier (@dimforge/rapier3d or rapier3d-compat, whichever the game has):
//
//   import { rapierGround } from "./terrain/rapier.js";
//   rapierGround(terrain, RAPIER, world);
//
// `terrain.update()` and `terrain.refresh()` then keep it in step, and `terrain.dispose()` takes it away.

import { pieceTriangles } from "./collision.js";

/** Makes the terrain's static colliders in a Rapier world. `at`: where "dynamic" collision starts (the player's spawn). */
export function rapierGround(terrain, RAPIER, world, at) {
    return terrain.collide({
        add(piece) {
            // Triangles rather than Rapier's heightfield: that has no holes, and it splits each square along the
            // other diagonal than the drawn ground. (Turned a quarter to match, rays straight down miss its vertices.)
            const { vertices, indices } = pieceTriangles(piece);
            const [x, y, z] = piece.center;
            const shape = RAPIER.ColliderDesc.trimesh(vertices, indices);
            // Rapier has 16 collision groups: the lowest 16 bits of each.
            shape.setCollisionGroups((((piece.memberOf & 0xffff) << 16) | (piece.collidesWith & 0xffff)) >>> 0);
            return world.createCollider(shape.setTranslation(x, y, z).setFriction(piece.friction).setRestitution(piece.restitution));
        },
        remove: (collider) => world.removeCollider(collider, false),
    }, at);
}
