# Game feel (three.js)

Feel is the response layer (contact, camera, sound) that turns correct mechanics into
satisfying ones. It tells the player what happened. Work in this order:

1. Response: the main verb shows a visible reaction within about 100 ms of the press.
2. Motion curves: acceleration, easing and overshoot on the player's own movement.
3. Contact: the moment of a hit, pickup or score (flash, squash, hitstop, shake).
4. Camera: shake, kick and field-of-view punch, never hiding the play.
5. Sound: on the same frame, with a little pitch and volume variety.

Feedback must make the game's state clearer, never hide the next decision. Scale everything
so the biggest events are unmistakable and the smallest stay subtle.

## Shake and hitstop: built in

```ts
import type { Game } from "../z3d";

export function onPlayerHit(game: Game, heavy: boolean): void {
  // The camera shakes by trauma squared and settles by itself.
  game.shake.add(heavy ? 0.6 : 0.3);
  // The game's clock stops for a moment; feedback on time.feelDelta keeps moving.
  game.clock.hitstop(heavy ? 0.09 : 0.05);
}

export function onNearMiss(game: Game): void {
  // Slow to a fifth for 0.3 s instead of stopping.
  game.clock.hitstop(0.3, 0.2);
}
```

- `game.shake` has `distance` (world units, 0.2 to 0.5), `roll` (radians), `speed`,
  `recovery` and `strength` (the players' "less motion" setting: offer it). z3d's tools see
  it as the camera's `Shake` component (`z3d query "Shake.trauma > 0.1"`).
- The shake is put on the camera only while drawing: camera-follow code sees the real camera.
- Reserve hitstop for heavy contact. In playtests a hitstop holds the game's time while the
  steps go on: shake settles further than the game's time suggests; check it loosely.

## Squash, stretch, punches: small timers

Feedback that lasts a moment is a timer the game counts down on `time.feelDelta`:

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";

// A short squash on landing: scale y by `amount` and x, z by 1/sqrt(amount), easing back.
export function squasher(game: Game, visual: THREE.Object3D) {
  let left = 0;
  let amount = 1;
  const length = 0.18;
  game.each((time) => {
    if (left <= 0) return;
    left = Math.max(0, left - time.feelDelta);
    const t = 1 - left / length;
    const back = 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2); // ease out, overshooting
    const y = amount + (1 - amount) * back;
    visual.scale.set(1 / Math.sqrt(y), y, 1 / Math.sqrt(y));
  });
  return (squash: number) => {
    amount = squash;
    left = length;
  };
}

// A field-of-view punch: a few extra degrees, decaying in about 0.2 s.
export function fovPunch(game: Game, base: number) {
  let extra = 0;
  game.each((time) => {
    extra *= Math.exp(-time.feelDelta / 0.2);
    game.camera.fov = base + extra;
    game.camera.updateProjectionMatrix();
  });
  return (degrees: number) => {
    extra = Math.min(10, extra + degrees);
  };
}
```

Squash the visual child, not the object collisions use. About 1.15 stretch on take-off and
0.85 to 0.9 squash on landing.

## Hit flash and pickup pop

```ts
import * as THREE from "three/webgpu";
import type { Game } from "../z3d";
import { easeOutCubic } from "../z3d/vfx";

// The hit thing flashes and fades back over 0.22 s. Its material must be its own (clone shared
// ones when spawning) and its emissive colour not black, or nothing shows.
export function hitFlash(game: Game, material: THREE.MeshStandardMaterial, peak = 2.4, length = 0.22) {
  const base = material.emissiveIntensity;
  let left = length;
  game.each((time) => {
    if (left <= 0) return;
    left = Math.max(0, left - time.feelDelta);
    material.emissiveIntensity = base + (peak - base) * (left / length);
  });
}

// A collected thing pops up, rises and fades instead of blinking out (0.28 s), then calls done.
export function pickupPop(game: Game, mesh: THREE.Mesh, material: THREE.MeshStandardMaterial, done: () => void) {
  const startY = mesh.position.y;
  material.transparent = true;
  let age = 0;
  game.each((time) => {
    if (age < 0) return;
    age += time.feelDelta;
    const t = easeOutCubic(age / 0.28);
    mesh.scale.setScalar(1 + 0.6 * (1 - t));
    mesh.position.y = startY + t * 1.2;
    material.opacity = 1 - t;
    if (age >= 0.28) {
      age = -1;
      mesh.visible = false;
      done();
    }
  });
}
```

Punch the HUD counter on the same event (a short scale up and back, driven from a system so
pictures repeat). For big events, flash the screen: z3d-threejs-vfx's `post.flash`.

## Rumble

```ts
// A gamepad's rumble, where the browser and pad support it.
export function rumble(duration: number, strong: number, weak: number): void {
  for (const pad of navigator.getGamepads()) {
    void pad?.vibrationActuator?.playEffect("dual-rumble", { duration: duration * 1000, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
  }
}
```

Light and short on pickups (0.18 s, 0.3), heavy on death or explosions (0.25 s, 0.9). Offer a
setting to turn it off.

## What each event gets

| Event | Feedback |
| --- | --- |
| Pickup | pop, HUD counter punch, pitch-varied chime; at most 0.2 trauma |
| Player hit | 0.07 s hitstop, 0.4 trauma, hit flash, rumble 0.18 s, HUD pulse |
| Enemy killed | 0.04 s hitstop, 0.3 trauma, hit flash, pitch-varied boom |
| Boost or dash | FOV punch +6°, stretch 1.15, whoosh, light rumble |
| Jump and land | stretch on take-off, squash 0.9 on landing, 0.2 trauma on a hard landing |
| Explosion | 0.09 s hitstop, 0.7 trauma, screen flash, FOV punch +8°, heavy rumble |

## Mistakes

Constant shake · hitstop on every small event · feedback that delays input · timers on
`performance.now()` instead of the game's clock · `Math.random` (pictures and playtests stop
repeating).

## Checking it

- A playtest that presses the verb and checks the reaction within a few steps.
- A picture sequence through the event: `z3d pause`, `z3d press jump`, then `z3d step 2` and
  `z3d shot -o design/shots/hop-01.png`, repeated; look at them in order.
- Then play it in a window: `z3d run`.
