# Telekinesis: a complete system

A working system to copy the shape of: the camera lifts a Telekinetic object it looks at, holds
it in front and throws it. It's built and proven in a three.js game exactly as written here (its
playtest passes twice). Each file below is the whole file; the first line names it.

## src/game/systems/index.ts

```ts
// src/game/systems/index.ts
// The game's systems: self-contained features (telekinesis, health, doors, ...) built once and
// used anywhere by giving objects their components. systems.md lists them.
import type { Game } from "../../z3d";
import { telekinesis } from "./telekinesis";

// Every system of the game, started once (the game and every sandbox call this).
export function systems(game: Game): void {
  telekinesis(game);
}
```

## src/game/systems/telekinesis/index.ts

```ts
// src/game/systems/telekinesis/index.ts
// Telekinesis: the caster lifts a Telekinetic object it looks at, holds it in front of itself
// and throws it.
//
// - Use it: a TelekinesisCaster component on whoever casts (the camera: it aims where the camera
//   looks), a Telekinetic component on anything that can be lifted.
// - Input: the `grab` action lifts what's aimed at (or drops what's held), `throw` throws it.
// - Tuning: the caster's component (`z3d set Camera TelekinesisCaster.throwSpeed 25`).
// - Announces: onTelekinesis(...) gets "grabbed", "dropped" and "thrown", for other systems.
// - Its look: a cold glow on what's held (glow.ts).
// - Sandbox: sandbox.ts (`z3d open systems/telekinesis`); proof: playtests/systems/telekinesis.toml.
//
// It moves what it throws itself (gravity, landing on the ground at y 0). In a game with a
// physics engine, write the body's velocity instead.
import * as THREE from "three/webgpu";
import { component, get, type Game } from "../../../z3d";
import { addGlow, removeGlow } from "./glow";

export interface Telekinetic {
  // How hard it is to move: 1 follows and flies normally, 2 lags and flies half as fast, 0 can't be lifted.
  heft: number;
}

export interface TelekinesisCaster {
  reach: number; // metres
  holdDistance: number; // how far in front the held thing floats
  pull: number; // how quickly it catches up with that place
  throwSpeed: number; // metres a second (divided by heft)
  held: string | null; // the held object's name
}

// On what's held (z3d query "Held"), and on what's flying after a throw.
interface Held {
  by: string;
}
interface Flying {
  velocity: { x: number; y: number; z: number };
}

export type TelekinesisEvent =
  | { kind: "grabbed"; object: THREE.Object3D }
  | { kind: "dropped"; object: THREE.Object3D }
  | { kind: "thrown"; object: THREE.Object3D; velocity: THREE.Vector3 };

const listeners = new Set<(event: TelekinesisEvent) => void>();

// Hears what telekinesis does; returns a function that stops listening.
export function onTelekinesis(listener: (event: TelekinesisEvent) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function announce(event: TelekinesisEvent): void {
  for (const listener of listeners) listener(event);
}

export function makeTelekinetic(object: THREE.Object3D, heft = 1): Telekinetic {
  return component<Telekinetic>(object, "Telekinetic", { heft });
}

export function makeCaster(object: THREE.Object3D, tuning: Partial<TelekinesisCaster> = {}): TelekinesisCaster {
  return component<TelekinesisCaster>(object, "TelekinesisCaster", { reach: 12, holdDistance: 3, pull: 10, throwSpeed: 18, held: null, ...tuning });
}

const GRAVITY = 9.81;
// How quickly a landed throw slides to a stop (per second).
const FRICTION = 2;

// Starts the system (once: src/game/systems/index.ts does).
export function telekinesis(game: Game): void {
  const ray = new THREE.Raycaster();
  const forward = new THREE.Vector3();
  const origin = new THREE.Vector3();

  function release(object: THREE.Object3D): void {
    delete object.userData.Held;
    removeGlow(object);
  }

  game.each((time) => {
    const casters: THREE.Object3D[] = [];
    const liftable: THREE.Object3D[] = [];
    game.scene.traverse((o) => {
      if (get(o, "TelekinesisCaster")) casters.push(o);
      if (get(o, "Telekinetic")) liftable.push(o);
    });
    if (!casters.length && get(game.camera, "TelekinesisCaster")) casters.push(game.camera);

    for (const caster of casters) {
      const tk = get<TelekinesisCaster>(caster, "TelekinesisCaster")!;
      caster.getWorldPosition(origin);
      caster.getWorldDirection(forward);
      const held = tk.held ? (game.scene.getObjectByName(tk.held) ?? null) : null;

      if (game.input.justPressed("grab")) {
        if (held) {
          tk.held = null;
          release(held);
          announce({ kind: "dropped", object: held });
        } else {
          ray.set(origin, forward);
          ray.far = tk.reach;
          const hit = ray.intersectObjects(liftable, true)[0];
          let object: THREE.Object3D | null = hit?.object ?? null;
          while (object && !get(object, "Telekinetic")) object = object.parent;
          const t = object ? get<Telekinetic>(object, "Telekinetic")! : null;
          if (object && t && t.heft > 0) {
            tk.held = object.name;
            delete object.userData.Flying;
            component<Held>(object, "Held", { by: caster.name });
            addGlow(object);
            announce({ kind: "grabbed", object });
          }
        }
      } else if (game.input.justPressed("throw") && held) {
        const t = get<Telekinetic>(held, "Telekinetic")!;
        const velocity = forward.clone().multiplyScalar(tk.throwSpeed / Math.max(t.heft, 0.1));
        tk.held = null;
        release(held);
        component<Flying>(held, "Flying", { velocity: { x: velocity.x, y: velocity.y, z: velocity.z } });
        announce({ kind: "thrown", object: held, velocity });
      }

      // Float what's held towards its place in front of the caster.
      const current = tk.held ? game.scene.getObjectByName(tk.held) : undefined;
      if (current) {
        const t = get<Telekinetic>(current, "Telekinetic")!;
        const target = origin.clone().addScaledVector(forward, tk.holdDistance);
        const k = 1 - Math.exp((-tk.pull / Math.max(t.heft, 0.1)) * time.delta);
        current.position.lerp(target, k);
      }
    }

    // What was thrown flies, lands and slides to a stop.
    for (const object of liftable) {
      const flying = get<Flying>(object, "Flying");
      if (!flying) continue;
      const v = flying.velocity;
      v.y -= GRAVITY * time.delta;
      object.position.x += v.x * time.delta;
      object.position.y += v.y * time.delta;
      object.position.z += v.z * time.delta;
      const bottom = new THREE.Box3().setFromObject(object).min.y;
      if (bottom <= 0) {
        object.position.y -= bottom;
        v.y = 0;
        const slow = Math.exp(-FRICTION * time.delta);
        v.x *= slow;
        v.z *= slow;
        if (Math.hypot(v.x, v.z) < 0.05) delete object.userData.Flying;
      }
    }
  });
}
```

## src/game/systems/telekinesis/glow.ts

```ts
// src/game/systems/telekinesis/glow.ts
// Telekinesis's look on what's held: a cold glow underneath it, lighting the ground below.
import * as THREE from "three/webgpu";

export function addGlow(object: THREE.Object3D): void {
  const glow = new THREE.PointLight(new THREE.Color().setRGB(0.45, 0.7, 1.0, THREE.SRGBColorSpace), 6, 4);
  glow.name = "TelekinesisGlow";
  glow.position.set(0, -0.6, 0);
  object.add(glow);
}

export function removeGlow(object: THREE.Object3D): void {
  const glow = object.getObjectByName("TelekinesisGlow");
  if (glow) glow.removeFromParent();
}
```

## src/game/systems/telekinesis/sandbox.ts

```ts
// src/game/systems/telekinesis/sandbox.ts
// Telekinesis's sandbox: the system alone, to build and prove it (`z3d open
// systems/telekinesis`; playtests/systems/telekinesis.toml). A floor, light, the caster (the
// camera, aiming at the crate) and things to lift: a crate, a heavy block and a boulder that
// can't be lifted.
import * as THREE from "three/webgpu";
import { setSky, type Game } from "../../../z3d";
import { systems } from "..";
import { makeCaster, makeTelekinetic } from ".";

export function setup(game: Game): void {
  systems(game);
  const { scene, camera } = game;
  setSky(scene);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.name = "Sun";
  sun.position.set(-3, 10, 4);
  sun.castShadow = true;
  scene.add(sun);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x40424a, roughness: 0.9 }));
  floor.name = "Floor";
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  camera.position.set(0, 1.6, 4);
  camera.lookAt(0, 0.4, 0);
  makeCaster(camera);

  const box = (name: string, size: number, color: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
    mesh.name = name;
    mesh.position.set(x, size / 2, z);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  };
  makeTelekinetic(box("Crate", 0.8, 0x9a7350, 0, 0));
  makeTelekinetic(box("HeavyBlock", 1.0, 0x666873, -2.5, -1), 3);
  const boulder = new THREE.Mesh(new THREE.SphereGeometry(0.6, 32, 16), new THREE.MeshStandardMaterial({ color: 0x59544d, roughness: 0.8 }));
  boulder.name = "Boulder";
  boulder.position.set(2.5, 0.6, -1);
  boulder.castShadow = true;
  scene.add(boulder);
}
```

## playtests/systems/telekinesis.toml

```toml
# playtests/systems/telekinesis.toml
description = "Telekinesis lifts the crate the camera looks at, holds it in front, and throws it far"
scene = "systems/telekinesis"

[[steps]]
wait = 10

[[steps]]
expect = "name:Crate && Transform.translation.y < 0.5"
message = "the crate starts on the floor"

[[steps]]
press = "grab"

[[steps]]
seconds = 1.0

[[steps]]
expect = "name:Crate && Held && Transform.translation.y > 0.6 && Transform.translation.z > 0.8"
message = "the crate floats up towards the caster, held"

[[steps]]
expect_none = "name:HeavyBlock && Held"
message = "only what's aimed at is lifted"

[[steps]]
shot = "telekinesis-held.png"

[[steps]]
press = "throw"

[[steps]]
seconds = 0.6

[[steps]]
expect_none = "name:Crate && Held"
message = "the throw lets go"

[[steps]]
expect = "name:Crate && Transform.translation.z < -5.0"
message = "the crate flies away from the caster"
```

## src/main.ts

The game's actions (with the system's), and the lines that play a sandbox in place of the game
(new games have them; add them to a game made before):

```
// Starts the game. The game itself is in src/game/.
import { Game } from "./z3d";
import { setup } from "./game/game";

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
const game = await Game.create(canvas, {
  // What the player does, and what does it (see src/z3d/input.ts for every binding).
  input: {
    move: ["WASD", "Arrows", "gamepad:LeftStick"],
    jump: ["Space", "gamepad:South"],
    pause: ["Escape", "gamepad:Start"],
    // Telekinesis (src/game/systems/telekinesis).
    grab: ["E", "mouse:Left", "gamepad:West"],
    throw: ["Q", "mouse:Right", "gamepad:East"],
  },
});
// `z3d open systems/<name>` (or a playtest's `scene = "systems/<name>"`) plays that system's
// sandbox (src/game/systems/<name>/sandbox.ts) in place of the game, while it's developed.
const sandbox = import.meta.env.DEV ? new URLSearchParams(location.search).get("z3d-scene") : null;
if (sandbox) {
  const sandboxes = import.meta.glob<{ setup: (game: Game) => void }>("./game/systems/*/sandbox.ts");
  const open = sandboxes[`./game/${sandbox}/sandbox.ts`];
  if (!open) throw new Error(`there's no src/game/${sandbox}/sandbox.ts`);
  (await open()).setup(game);
} else {
  setup(game);
}
game.start();
```

The game's own setup starts the systems first: `systems(game);` at the top of `setup` in
`src/game/game.ts`.

## Notes on the design

- The caster aims along its own forward direction, so on the camera it aims where the player
  looks: the same system could serve an enemy facing the player.
- It moves what it throws itself (gravity, landing and sliding on the ground at y 0) because
  this game has no physics engine. In a game with one, write the body's velocity instead and
  drop the Flying part.
- Held is a component, so playtests, `z3d query Held` and other systems can all see what's held.
- The glow lives in the system's folder and is added and removed by the system: restyling
  telekinesis is editing one file.
- Every rule has a sandbox object: the crate (lifts), the heavy block (heft 3: slower), the
  boulder (no Telekinetic: never lifts).
