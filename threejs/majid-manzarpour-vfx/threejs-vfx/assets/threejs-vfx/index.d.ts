import type {
  Color,
  DirectionalLight,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector3,
  WebGLRenderer
} from 'three';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';

type Point = { x: number; y: number; z: number };

export interface VfxOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  /** The game's sun. Left out: the directional light in the scene that casts shadows. */
  sun?: DirectionalLight | null;
  /** The floor's mesh (one MeshStandardMaterial), for the effects that age the floor. */
  ground?: Mesh | null;
  /** The player's rigged character, facing +Z, for Echo Step and Mirage, which run copies of it. Set it before load(). */
  caster?: Object3D | null;
  /** A flat (equirectangular) panorama for glass, ice and water to reflect. */
  environmentMap?: Texture | null;
  /** false: the game draws its own frame, inside `vfx.render(() => composer.render())`. Default true. */
  post?: boolean;
  /** 'game' leaves the game's colours alone (default); 'original' adds the demo's film look. */
  look?: 'game' | 'original';
  /** Edge smoothing samples of the built-in composer. Default 4 when the renderer was made with antialias. */
  samples?: number | null;
}

export interface EffectInfo {
  id: string;
  label: string;
  school: string;
  shape: 'line' | 'zone';
  blurb: string;
  minRange: number;
  range: number;
  /** Radius of a zone's circle in metres; 0 for a line. */
  radius: number;
  /** Seconds, as a suggestion: the game keeps the cooldowns. */
  cooldown: number;
}

export interface Aim {
  direction: Vector3;
  distance: number;
  point: Vector3;
  inRange: boolean;
}

export interface Cast {
  readonly id: string;
  /** Where it lands. */
  readonly target: Vector3;
  /** Radius of a zone's circle in metres; 0 for a line. */
  readonly radius: number;
  /** The travelling front; the landing point once it has landed. */
  readonly position: Vector3;
  /** 0..1 along the way. */
  readonly progress: number;
  readonly phase: 'travel' | 'impact' | 'fade' | 'done';
  readonly active: boolean;
  cancel(): void;
}

export interface CastRequest {
  from: Point;
  to: Point;
  /** Runs once, on the frame the effect lands. */
  onImpact?: (cast: Cast) => void;
  /** Runs once, when the effect is gone or was cancelled. */
  onEnd?: (cast: Cast) => void;
}

/** A tree of numbers, switches and '#rrggbb' colours: `global`, `post`, `aim`, `zone` and one block per effect. */
export type VfxSettings = Record<string, Record<string, any>>;

export interface Vfx {
  readonly settings: VfxSettings;
  readonly casts: Cast[];
  readonly composer: EffectComposer | null;
  readonly flash: { readonly strength: number; readonly color: Color };
  sun: DirectionalLight | null;
  caster: Object3D | null;
  load(ids: string | string[]): Promise<void>;
  isLoaded(id: string): boolean;
  aim(id: string, from: Point, to: Point): Aim;
  showAim(id: string, from: Point, to: Point): Aim;
  hideAim(): void;
  cast(id: string, request: CastRequest): Cast | null;
  update(dt: number): void;
  render(draw?: () => void): void;
  setCamera(camera: PerspectiveCamera): void;
  seeThrough<T extends Object3D>(object: T): T;
  clear(): void;
  dispose(): void;
}

export function createVfx(options: VfxOptions): Vfx;
export function listEffects(): EffectInfo[];
export const settings: VfxSettings;
/** The camera layers in use: the world is 0, effects 1, heat haze 2. Keep 1 to 3 free of the game's own things. */
export const LAYER: Readonly<{ WORLD: 0; VFX: 1; DISTORTION: 2; CONTACT: 3 }>;
