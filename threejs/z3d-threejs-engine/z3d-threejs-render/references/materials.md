# Materials and shaders (three.js)

Recipes for surfaces, skies and finishing touches. Adapted from threejs-game-skills' shader
cookbook (MIT); its GLSL injections (`onBeforeCompile`) are rewritten as TSL node materials,
which `WebGPURenderer` needs, on WebGPU and the WebGL2 fallback alike. Each recipe says when to
use it, what it costs, and the rule: effects make the game clearer, they never hide missing
shapes.

**Invalid pixels:** a fractional power of a negative number (`pow(x, 0.5)` with `x < 0`), or
normalising a zero vector, gives an invalid value; with bloom, one such pixel can black out the
screen. Use `x.mul(x)` for squares, `pow(max(x, 0.0001), p)` for fractional powers.

## Light to reflect first

Metal and glossy surfaces look flat grey without an environment to reflect. Set one once:
z3d-threejs-render's SKILL.md has it (`PMREMGenerator` with `RoomEnvironment`, then
`scene.environmentIntensity`). One bake at start, nearly free each frame.

## Textures

Load material pictures with z3d's `setMaps` (in `src/z3d/textures.ts`): colour pictures as sRGB,
normal, roughness, metalness and occlusion pictures as raw numbers. A picture packing several
maps takes a channel list after `#` (the material reads those channels in its shader):

```ts
import * as THREE from "three/webgpu";
import { setMaps } from "../z3d";

const rock = new THREE.MeshStandardNodeMaterial({ roughness: 1 });
setMaps(rock, {
  map: "textures/rock_alb_ht.png",
  normalMap: "textures/rock_nrm_rgh.png",                 // OpenGL normal, +Y up
  roughnessMap: "textures/rock_nrm_rgh.png#roughness=a",  // roughness in the alpha (Terrain3D)
});
// An ORM picture: aoMap: "textures/crate_orm.png#occlusion=r,roughness=g,metallic=b"
```

## Surfaces by role

Tune `color` to the palette; tell roles apart by roughness and metalness, not hue alone. Plain
`MeshStandardMaterial` unless a `MeshPhysicalMaterial` feature (clearcoat, transmission, sheen)
shows during play.

```ts
import * as THREE from "three/webgpu";

export const surfaces = {
  // Painted metal (a car body, a hull panel): paint over metal, read through clearcoat.
  paintedMetal: new THREE.MeshPhysicalMaterial({ color: 0x1f6feb, metalness: 0, roughness: 0.5, clearcoat: 0.9, clearcoatRoughness: 0.15 }),
  // Bare brushed metal: needs the environment to look metallic.
  bareMetal: new THREE.MeshStandardMaterial({ color: 0xaeb4bd, metalness: 1, roughness: 0.4, envMapIntensity: 1.1 }),
  // Rubber: near black, barely reflecting.
  rubber: new THREE.MeshStandardMaterial({ color: 0x0a0a0b, metalness: 0, roughness: 0.92, envMapIntensity: 0.35 }),
  // Matte plastic: housings, crates.
  plastic: new THREE.MeshStandardMaterial({ color: 0xd23b3b, metalness: 0, roughness: 0.62, envMapIntensity: 0.6 }),
  // Glossy ceramic or a clean hull: sharp reflections, a wet-look coat.
  ceramic: new THREE.MeshPhysicalMaterial({ color: 0xf5f5f5, metalness: 0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
  // A signal (a beacon, a pickup's core): a dark base so only the glow reads; above 1 blooms.
  signal: new THREE.MeshStandardMaterial({ color: 0x101010, emissive: 0x18e0ff, emissiveIntensity: 2.5, roughness: 0.4 }),
  // Cloth: rough, with sheen for the soft edge.
  cloth: new THREE.MeshPhysicalMaterial({ color: 0x3a4a6b, roughness: 0.9, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x8899bb), envMapIntensity: 0.5 }),
  // Real glass (refraction): one or two hero surfaces up close only. Costs an extra render of
  // the scene every frame; never on repeated props.
  realGlass: new THREE.MeshPhysicalMaterial({ metalness: 0, roughness: 0.05, transmission: 1, thickness: 0.5, ior: 1.5 }),
  // Cheap glass (windows, visors, shields): one transparent draw, no extra render.
  cheapGlass: new THREE.MeshPhysicalMaterial({ color: 0x88ccff, roughness: 0.1, transparent: true, opacity: 0.25, clearcoat: 1, envMapIntensity: 1.5, depthWrite: false }),
};
```

Share these by role across every mesh that plays the part (art.md's material roles); a new
material per mesh costs a draw call and a shader each.

## Surfaces that react: TSL on the standard materials

Node materials (`MeshStandardNodeMaterial`, `MeshPhysicalNodeMaterial`) keep three.js's lighting
and add nodes: `colorNode`, `emissiveNode`, `positionNode`, `opacityNode`. Drive them with a
`uniform` set from the game's clock, never TSL's `time` (the wall clock: pictures and playtests
stop repeating).

```ts
import * as THREE from "three/webgpu";
import { color, cos, float, floor, fract, hash, instanceIndex, positionLocal, sin, smoothstep, uniform, uv, vec3 } from "three/tsl";
import type { Game } from "../z3d";
import { fresnel } from "../z3d/vfx";

export function reactiveMaterials(game: Game) {
  const clock = uniform(0);
  game.each((time) => {
    clock.value = time.elapsed;
  });

  // (a) A rim of light at the silhouette: shields, invulnerability, separating the player from
  // a busy background. A few operations, no extra pass. Off: rimStrength 0.
  const rimStrength = uniform(1.5);
  const shielded = new THREE.MeshStandardNodeMaterial({ color: 0x3a4a6b, roughness: 0.5 });
  shielded.emissiveNode = color(0x33ccff).mul(fresnel(3)).mul(rimStrength);

  // (b) Bands of light running along a panel: conduits, reactor walls, charge bars. The
  // direction and speed say the state (charging up, draining down).
  const conduit = new THREE.MeshStandardNodeMaterial({ color: 0x202631, roughness: 0.4, metalness: 0.6 });
  const scroll = fract(uv().y.mul(6).sub(clock.mul(0.5)));
  conduit.emissiveNode = color(0x18e0ff).mul(smoothstep(0.46, 0.5, scroll).mul(smoothstep(0.54, 0.5, scroll))).mul(2);

  // (c) Wind sway for grass cards, banners, antennae on an InstancedMesh: the base stays planted,
  // the tips move, each copy out of step. Background life only: never move what collides.
  const grass = new THREE.MeshStandardNodeMaterial({ color: 0x5a8a3a, roughness: 0.9, side: THREE.DoubleSide });
  const phase = hash(instanceIndex).mul(6.28);
  const height = positionLocal.y.max(0);
  grass.positionNode = positionLocal.add(vec3(sin(clock.mul(1.5).add(phase)).mul(0.08).mul(height), 0, cos(clock.mul(1.1).add(phase)).mul(0.05).mul(height)));

  // (d) Dissolve for spawning and dying: blocks of the surface vanish below `progress`, with a
  // glowing edge. progress 0 to 1 removes it; 1 to 0 brings it in. Spawning and dying should
  // look different (colour, direction).
  const progress = uniform(0);
  const dying = new THREE.MeshStandardNodeMaterial({ color: 0xb0b6c0, roughness: 0.5 });
  const cell = floor(positionLocal.mul(12));
  const n = fract(sin(cell.dot(vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
  dying.alphaTestNode = progress;
  dying.opacityNode = n;
  dying.emissiveNode = color(0xff6a00).mul(float(1).sub(smoothstep(progress, progress.add(0.08), n))).mul(3);

  return { clock, rimStrength, progress, shielded, conduit, grass, dying };
}
```

## A gradient sky

Cheaper than a sky texture for stylized scenes: an inside-out sphere with a horizon-to-top
blend and a sun disc with a halo. One draw call, no textures.

```ts
import * as THREE from "three/webgpu";
import { clamp, dot, max, mix, normalize, positionLocal, pow, uniform } from "three/tsl";
import type { Game } from "../z3d";

export function gradientSky(game: Game) {
  const top = uniform(new THREE.Color(0x3a6fb0));
  const horizon = uniform(new THREE.Color(0xcfe4f5));
  const sun = uniform(new THREE.Color(0xfff2cc));
  const sunDirection = uniform(new THREE.Vector3(0.4, 0.28, 0.6).normalize());
  const direction = normalize(positionLocal);
  const h = clamp(direction.y.mul(0.5).add(0.5), 0, 1);
  const toSun = clamp(dot(direction, sunDirection), 0, 1);
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
  material.colorNode = mix(horizon, top, pow(max(h, 0.0001), 0.6)).add(sun.mul(pow(max(toSun, 0.0001), 800).add(pow(max(toSun, 0.0001), 8).mul(0.25))));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), material);
  sky.name = "Sky";
  sky.frustumCulled = false;
  game.scene.add(sky);
  return { top, horizon, sun, sunDirection };
}
```

Keep the horizon's value distinct from the hazards seen against it. Node materials are tone
mapped with the scene, so colours read as authored.

## Finishing

- Bloom, vignette and impact effects: z3d's `vfxPost` (z3d-threejs-vfx), or a `RenderPipeline`
  of your own (SKILL.md). Bloom picks only HDR values above its threshold (about 1.0): authored
  emissive (`emissiveIntensity` 1.5 to 3.5) glows, lit walls and skies don't. Bloom never
  replaces shapes.
- `three/addons/tsl/display/` has more nodes: FXAA and SMAA, GTAO (ambient occlusion), depth of
  field, film grain, LUT colour grading, outlines, pixelation, chromatic aberration.
- On phones: cap the pixel ratio (1.25 to 1.5), drop post-processing passes first, compare
  pictures and frame times with it on and off.

## Cheap tricks

- **Vertex-colour occlusion:** darken creases and cavities in a `color` attribute
  (`vertexColors: true`). Static props and terrain; one attribute, no draw calls.
- **Decals without flicker:** a coplanar decal mesh with `polygonOffset: true`,
  `polygonOffsetFactor: -1`, `polygonOffsetUnits: -1`, transparent. Panel lines, numbers, marks;
  instance the repeats.
- **A soft contact shadow:** a flat plane under a hovering or moving thing with a radial-gradient
  `CanvasTexture`, transparent, `depthWrite: false`; fade and scale it with height. One draw
  call, no shadow pass:
  ```ts
  import * as THREE from "three/webgpu";

  export function contactShadow(size: number): THREE.Mesh {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d")!;
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(0,0,0,0.55)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = 0.01;
    return plane;
  }
  ```
- **Signals that survive distance:** swap a far pickup's material for a brighter emissive one,
  and add detail only up close; keep the signal's colour the same across the swap.
- **Matcap props:** `MeshMatcapMaterial` bakes lighting into one texture: the cheapest lit look
  for background props. It ignores the scene's lights: never where a light or a state glow must
  show.
