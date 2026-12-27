/**
 * index.js: the effects in this folder, for any three.js game.
 *
 * Added by Zetta 3D. The folders next to this file are the original library (see LICENSE.txt); its own demo app
 * wired them to a stage, a character and a camera rig. This file does that wiring for a game that already has a
 * renderer, a scene and a camera, and gives back every piece of the game it borrows while drawing.
 *
 *   const vfx = createVfx({ renderer, scene, camera });
 *   await vfx.load(['meteor']);
 *   vfx.cast('meteor', { from: player.position, to: target, onImpact: (hit) => damageAround(hit) });
 *   // every frame:
 *   vfx.update(dt);
 *   vfx.render();        // in place of renderer.render(scene, camera)
 */
import {
  Color,
  DataTexture,
  DirectionalLight,
  EquirectangularReflectionMapping,
  Group,
  LinearFilter,
  MeshDepthMaterial,
  Quaternion,
  RGBADepthPacking,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderTarget
} from 'three';
import { AbilityManager } from './abilities/AbilityManager.js';
import { AbilityPhase } from './abilities/Ability.js';
import { ABILITIES, getAbility } from './abilities/registry.js';
import { settings, resetSettings, zoneRadiusOf } from './config/settings.js';
import { CastShape } from './config/castShape.js';
import { LAYER, setLayerRecursive } from './core/Layers.js';
import { frame } from './core/FrameUniforms.js';
import { PostProcessing } from './postprocessing/PostProcessing.js';
import { ParticleEngine } from './particles/ParticleEngine.js';
import { LightPool } from './effects/LightPool.js';
import { DecalSystem } from './effects/GroundDecals.js';
import { FissureSystem } from './effects/GroundFissures.js';
import { BurstSystem } from './effects/BurstSphere.js';
import { CameraShake } from './effects/CameraShake.js';
import { ScreenFlash } from './effects/ScreenFlash.js';
import { AimIndicator } from './effects/AimIndicator.js';
import { ZoneIndicator } from './effects/ZoneIndicator.js';
import { sceneHooks, Hook } from './vfx/SceneHooks.js';
import { patchOnBeforeCompile } from './utils/shaderPatch.js';

export { settings, LAYER };

/** The longest step the effects take in one frame. A tab that was in the background must not skip a whole effect. */
const MAX_STEP = 1 / 20;

/** How many effects the library runs at once (`AbilityManager`). It has six lights to give them. */
const MAX_CASTS = 4;

/** A game keeps its own colours: bloom, heat haze and the flash stay, the original demo's film look goes. */
const NEUTRAL_LOOK = {
  vignette: 0,
  chromaticAberration: 0,
  contrast: 1,
  saturation: 1,
  temperature: 0,
  lift: 0,
  gain: 1,
  grain: 0
};

const _a = new Vector3();
const _b = new Vector3();
const _size = new Vector2();

/** The library keeps its clock, scene depth and scene hooks in modules, so two at once would fight over them. */
let live = null;

/** Every effect in this folder: id, label, school, shape ('line' or 'zone'), blurb, range, radius and cooldown. */
export function listEffects() {
  return ABILITIES.map((ability) => {
    const block = settings[ability.id];
    return {
      id: ability.id,
      label: ability.label,
      school: ability.school,
      shape: ability.cast === CastShape.ZONE ? 'zone' : 'line',
      blurb: ability.blurb,
      minRange: block.minRange,
      range: block.range,
      radius: zoneRadiusOf(ability.id),
      cooldown: block.cooldown
    };
  });
}

export function createVfx(options) {
  return new Vfx(options);
}

/** One effect in flight. `onImpact` is where a game applies damage; `position` is the travelling front until then. */
class Cast {
  constructor(vfx, ability, request) {
    this.id = ability.element;
    this.target = ability.pointAt(1, new Vector3());
    this.radius = zoneRadiusOf(ability.element);
    this.position = ability.position.clone();
    this.progress = 0;
    this.phase = 'travel';
    this._vfx = vfx;
    this._ability = ability;
    this._onImpact = request.onImpact;
    this._onEnd = request.onEnd;
  }

  get active() {
    return this._ability !== null;
  }

  /** Stop the effect now. `onEnd` still runs; `onImpact` does not. */
  cancel() {
    if (this._ability) this._vfx._drop(this._ability);
  }

  _follow() {
    const ability = this._ability;
    this.position.copy(ability.position);
    this.progress = ability.u;
    if (ability.phase === AbilityPhase.TRAVEL) return;
    const landed = this.phase === 'travel';
    this.phase = ability.phase === AbilityPhase.IMPACT ? 'impact' : 'fade';
    if (landed) this._onImpact?.(this);
  }

  _end() {
    this._ability = null;
    this.phase = 'done';
    this._onEnd?.(this);
  }
}

class Vfx {
  constructor({
    renderer,
    scene,
    camera,
    sun = null,
    ground = null,
    caster = null,
    environmentMap = null,
    post = true,
    look = 'game',
    samples = null
  } = {}) {
    if (!renderer || !scene || !camera) throw new Error('createVfx needs a renderer, a scene and a camera.');
    if (!renderer.isWebGLRenderer) throw new Error('These effects are GLSL shaders: they need a WebGLRenderer.');
    if (!camera.isPerspectiveCamera) throw new Error('These effects read depth from a PerspectiveCamera.');
    if (live) throw new Error('The effects are already running: call dispose() on them before creating them again.');

    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.settings = settings;
    this.elapsed = 0;
    if (look === 'game') Object.assign(settings.post, NEUTRAL_LOOK);

    // Everything the effects add hangs under one group, so dispose() leaves the game's scene as it was. A few
    // effects look the caster up in the scene by the name the original demo gave it; the group answers for it.
    this.root = new Group();
    this.root.name = 'Vfx';
    this.caster = caster;
    this.root.getObjectByName = (name) =>
      name === 'Character' ? (this.caster ?? undefined) : scene.getObjectByName(name);
    scene.add(this.root);

    this._ownEnvironment = null;
    frame.uEnvMap.value = environmentMap ?? equirectOf(scene) ?? (this._ownEnvironment = softSky());

    const wrapped = { gl: renderer };
    this._post = post ? new PostProcessing(wrapped, scene, camera) : new DepthOnly(renderer, scene, camera);
    if (post) {
      const edges = samples ?? (renderer.getContextAttributes()?.antialias ? 4 : 0);
      this._post.composer.renderTarget1.samples = edges;
      this._post.composer.renderTarget2.samples = edges;
    }
    this._width = 0;
    this._height = 0;
    this._pixelRatio = 0;

    this._rig = { shakeOffset: new Vector3(), shakeRoll: 0 };
    this._shake = new CameraShake(this._rig);
    this._flash = new ScreenFlash();
    this._particles = new ParticleEngine(this.root);
    this._lights = new LightPool(this.root);
    this._decals = new DecalSystem(this.root);
    this._fissures = new FissureSystem(this.root);
    this._bursts = new BurstSystem(this.root);

    // The key light the effects see. It stands in for the game's sun: an effect that takes hold of the light writes
    // here, and render() lends the result to the real one for that single frame.
    this._sky = {
      sun: { position: new Vector3(), color: new Color(), intensity: 1 },
      sunTarget: { position: new Vector3() },
      focus: new Vector3(),
      registerShadowCaster: (material) => material,
      registerShadowCasterWithPatch(material, patch) {
        patchOnBeforeCompile(material, patch);
        return material;
      }
    };
    this.sun = sun ?? findSun(scene);

    sceneHooks.install({
      scene: this.root,
      environment: this._sky,
      ground,
      grade: this._post.gradePass?.uniforms,
      renderer: wrapped
    });

    this._abilities = new AbilityManager({
      scene: this.root,
      camera,
      environment: this._sky,
      particles: this._particles,
      lights: this._lights,
      decals: this._decals,
      fissures: this._fissures,
      bursts: this._bursts,
      shake: this._shake,
      flash: this._flash
    });
    this._casts = new Map();

    this._line = new AimIndicator();
    this._zone = new ZoneIndicator();
    this.root.add(this._line.object3D, this._zone.object3D);

    camera.layers.enable(LAYER.VFX);
    this._readSun();
    this._resize();
    live = this;
  }

  /** Effects running now. Four at most: a fifth ends the oldest. */
  get casts() {
    return [...this._casts.values()];
  }

  /** The composer the effects draw through, to add a pass of the game's own. Null with `post: false`. */
  get composer() {
    return this._post.composer ?? null;
  }

  /** The screen flash, for a game that draws its own frame (`post: false`): `strength` 0..1 and `color`. */
  get flash() {
    return this._flash;
  }

  /**
   * Load effects before they are needed, and compile their shaders so that the first cast does not stall.
   * Resolves once all of them can be cast.
   */
  async load(ids) {
    const wanted = [ids].flat();
    wanted.forEach(known);
    const ready = await Promise.all(wanted.map((id) => this._abilities.warm(id)));
    const failed = wanted.filter((_, i) => !ready[i]);
    if (failed.length) throw new Error(`These effects did not load: ${failed.join(', ')}.`);
    if (live !== this) return; // disposed while loading
    // Shaders are compiled for the target they draw into, so compile against the composer's.
    const target = this.renderer.getRenderTarget();
    if (this.composer) this.renderer.setRenderTarget(this.composer.renderTarget1);
    const compiled = this.renderer.compileAsync(this.root, this.camera, this.scene);
    this.renderer.setRenderTarget(target);
    await compiled;
  }

  isLoaded(id) {
    return this._abilities.isReady(id);
  }

  /** Where an effect would go: `to` pulled into the effect's range, and whether it was close or far enough. */
  aim(id, from, to) {
    known(id);
    const block = settings[id];
    const direction = _a.subVectors(to, from).setY(0);
    const asked = direction.length();
    if (asked < 1e-4) this.camera.getWorldDirection(direction).setY(0);
    if (direction.lengthSq() < 1e-8) direction.set(0, 0, -1);
    direction.normalize();
    const least = Math.max(0.2, block.minRange);
    const distance = Math.min(Math.max(asked, least), Math.max(0.4, block.range));
    return {
      direction: direction.clone(),
      distance,
      point: new Vector3(from.x, 0, from.z).addScaledVector(direction, distance),
      inRange: asked >= block.minRange && asked <= block.range
    };
  }

  /** Draw the aiming marker for an effect: an arrow for a line, a circle for a zone. Call it each frame while aiming. */
  showAim(id, from, to) {
    const aim = this.aim(id, from, to);
    const yaw = Math.atan2(aim.direction.x, aim.direction.z);
    const origin = _b.set(from.x, 0, from.z);
    const zone = getAbility(id).cast === CastShape.ZONE;
    this._line.setVisible(!zone);
    this._zone.setVisible(zone);
    if (zone) {
      const block = settings[id];
      this._zone.update(origin, yaw, aim.distance, Math.max(0.05, zoneRadiusOf(id)), block.range, 1, aim.inRange);
    } else {
      this._line.update(origin, yaw, aim.distance, 1, aim.inRange);
    }
    return aim;
  }

  hideAim() {
    this._line.setVisible(false);
    this._zone.setVisible(false);
  }

  /**
   * Cast an effect along the floor. Returns the running cast, or null when the effect is not loaded yet (it starts
   * loading then, so a later cast works; call load() at the start of a level to avoid that).
   */
  cast(id, { from, to, onImpact, onEnd } = {}) {
    known(id);
    if (!from || !to) throw new Error(`cast('${id}') needs { from, to }: two points on the floor.`);
    const aim = this.aim(id, from, to);
    // Make room here rather than in the library: it reuses effect objects, and the oldest cast has to hear that it is
    // over before its object starts a new one.
    if (this.isLoaded(id) && this._casts.size >= MAX_CASTS) this._drop(this._abilities.active[0]);
    const ability = this._abilities.cast(from, aim.direction, aim.distance, id);
    if (!ability) return null;
    const cast = new Cast(this, ability, { onImpact, onEnd });
    this._casts.set(ability, cast);
    return cast;
  }

  /** Move the effects on by `dt` seconds. Pass 0 while the game is paused. */
  update(dt) {
    const raw = Math.min(Math.max(dt, 0), MAX_STEP);
    const step = raw * settings.global.timeScale;
    this.elapsed += step;

    frame.uTime.value = this.elapsed;
    frame.uDelta.value = step;
    frame.uShaderIntensity.value = settings.global.shaderIntensity;
    frame.uGlobalGlow.value = settings.global.glow;
    frame.uCameraNear.value = this.camera.near;
    frame.uCameraFar.value = this.camera.far;
    this._readSun();

    this._abilities.update(step);
    for (const cast of this.casts) if (this._abilities.active.includes(cast._ability)) cast._follow();
    this._settle();

    this._particles.flush();
    this._decals.update(step);
    this._fissures.update(step);
    this._bursts.update(step);
    this._lights.update(step);
    this._shake.update(raw);
    this._flash.update(raw);
  }

  /**
   * Draw the frame. With `post: false`, pass the function that draws the game: `vfx.render(() => composer.render())`.
   * The camera shake, the borrowed sun and the once-per-frame shadow map are all undone before this returns.
   */
  render(draw) {
    if (draw && this.composer) throw new Error('render(draw) is for a game with its own composer: create the effects with post: false.');
    this._resize();
    const { shadowMap, info } = this.renderer;
    const everyRender = shadowMap.autoUpdate;
    const resets = info.autoReset;

    // The scene is drawn two or three times a frame (depth, heat haze, picture). The shadows need drawing once.
    if (everyRender) {
      shadowMap.autoUpdate = false;
      shadowMap.needsUpdate = true;
    }
    if (resets) {
      info.autoReset = false;
      info.reset();
    }
    const steady = this._shakeCamera();
    this._post.sync(this.elapsed, this._flash);
    sceneHooks.apply();
    const giveBack = this._lendSun();
    try {
      this._post.render(draw);
    } finally {
      giveBack?.();
      steady?.();
      shadowMap.autoUpdate = everyRender;
      info.autoReset = resets;
    }
  }

  /** Use another camera from now on. */
  setCamera(camera) {
    if (!camera.isPerspectiveCamera) throw new Error('These effects read depth from a PerspectiveCamera.');
    this.camera = camera;
    camera.layers.enable(LAYER.VFX);
    this._abilities.ctx.camera = camera;
    this._post.camera = camera;
    if (this._post.renderPass) this._post.renderPass.camera = camera;
  }

  /**
   * Keep an object out of the scene depth. Effects fade where they meet what is in that depth, so anything see-through
   * (glass, water, sprites, the game's own particles) belongs here. It is still drawn; it stops casting shadows.
   */
  seeThrough(object) {
    return setLayerRecursive(object, LAYER.VFX);
  }

  /** End every effect at once and wipe the marks they left on the floor. */
  clear() {
    this._abilities.clear();
    this._settle();
    this._particles.reset();
    this._decals.clear();
    this._fissures.clear();
    this._bursts.clear();
    this._lights.reset();
    this._shake.reset();
    this._flash.reset();
    this.hideAim();
  }

  dispose() {
    if (live !== this) return;
    this.clear();
    sceneHooks.uninstall();
    this._abilities.dispose();
    this._particles.dispose();
    this._decals.dispose();
    this._fissures.dispose();
    this._bursts.dispose();
    this._line.dispose();
    this._zone.dispose();
    this._post.dispose();
    this._ownEnvironment?.dispose();
    frame.uEnvMap.value = null;
    frame.uSceneDepth.value = null;
    this.scene.remove(this.root);
    resetSettings();
    live = null;
  }

  /* ---- inside ---- */

  /** Close the casts whose effect is over, whoever ended it. */
  _settle() {
    for (const [ability, cast] of this._casts) {
      if (this._abilities.active.includes(ability)) continue;
      this._casts.delete(ability);
      cast._end();
    }
  }

  _drop(ability) {
    const index = this._abilities.active.indexOf(ability);
    if (index >= 0) {
      this._abilities.active.splice(index, 1);
      ability.destroy();
      this._abilities.pools.get(ability.element).release(ability);
    }
    this._settle();
  }

  _resize() {
    this.renderer.getSize(_size);
    const pixelRatio = this.renderer.getPixelRatio();
    if (_size.x === this._width && _size.y === this._height && pixelRatio === this._pixelRatio) return;
    this._width = _size.x;
    this._height = _size.y;
    this._pixelRatio = pixelRatio;
    this._post.setSize(_size.x, _size.y, pixelRatio);
  }

  /** The library reads its key light from settings, so the game's sun is written there every frame. */
  _readSun() {
    if (!this.sun) return;
    const { sun, sunTarget, focus } = this._sky;
    this.sun.getWorldPosition(sun.position);
    this.sun.target.getWorldPosition(sunTarget.position);
    focus.copy(sunTarget.position);
    const toSun = _a.subVectors(sun.position, sunTarget.position);
    if (toSun.lengthSq() < 1e-8) return;
    toSun.normalize();
    frame.uLightDir.value.copy(toSun);
    const e = settings.environment;
    e.sunElevation = Math.asin(toSun.y);
    e.sunAzimuth = Math.atan2(toSun.z, toSun.x);
    e.sunIntensity = this.sun.intensity;
    e.sunColor = `#${this.sun.color.getHexString()}`;
    sun.color.copy(this.sun.color);
    sun.intensity = this.sun.intensity;
  }

  /** An effect that holds the light moves the game's sun for this frame, at the distance the game set it up for. */
  _lendSun() {
    const light = this.sun;
    if (!light || !sceneHooks.isHeld(Hook.KEY_LIGHT)) return null;
    const { sun, sunTarget } = this._sky;
    const position = light.position.clone();
    const color = light.color.clone();
    const intensity = light.intensity;
    light.getWorldPosition(_a);
    light.target.getWorldPosition(_b);
    const reach = _a.distanceTo(_b);
    _a.subVectors(sun.position, sunTarget.position).setLength(reach).add(_b);
    light.position.copy(light.parent ? light.parent.worldToLocal(_a) : _a);
    light.color.copy(sun.color);
    light.intensity = sun.intensity;
    return () => {
      light.position.copy(position);
      light.color.copy(color);
      light.intensity = intensity;
    };
  }

  _shakeCamera() {
    const { shakeOffset, shakeRoll } = this._rig;
    if (shakeRoll === 0 && shakeOffset.lengthSq() === 0) return null;
    const { camera } = this;
    const position = camera.position.clone();
    const turn = new Quaternion().copy(camera.quaternion);
    camera.position.add(shakeOffset);
    camera.rotateZ(shakeRoll);
    return () => {
      camera.position.copy(position);
      camera.quaternion.copy(turn);
      camera.updateMatrixWorld();
    };
  }
}

/** For a game that draws its own frame: only the scene depth the effects fade against, then the game's drawing. */
class DepthOnly {
  constructor(renderer, scene, camera) {
    this.gl = renderer;
    this.scene = scene;
    this.camera = camera;
    this.depthTarget = new WebGLRenderTarget(2, 2);
    this.depthTarget.texture.generateMipmaps = false;
    this.depthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    this._clearColor = new Color();
    frame.uSceneDepth.value = this.depthTarget.texture;
  }

  sync() {}

  render(draw) {
    const target = this.gl.getRenderTarget();
    PostProcessing.prototype._renderDepth.call(this);
    this.gl.setRenderTarget(target);
    if (draw) draw();
    else this.gl.render(this.scene, this.camera);
  }

  setSize(width, height, pixelRatio) {
    const w = Math.floor(width * pixelRatio);
    const h = Math.floor(height * pixelRatio);
    this.depthTarget.setSize(Math.max(2, Math.floor(w / 2)), Math.max(2, Math.floor(h / 2)));
    frame.uResolution.value.set(w, h);
  }

  dispose() {
    this.depthTarget.dispose();
    this.depthMaterial.dispose();
  }
}

function known(id) {
  if (getAbility(id)) return;
  const have = ABILITIES.map((ability) => ability.id).join(', ');
  throw new Error(`There is no effect "${id}" in this game. It has: ${have}. add_effects.mjs adds more.`);
}

/** The game's sun: the directional light that casts shadows, else the first one. */
function findSun(scene) {
  const suns = [];
  scene.traverse((node) => {
    if (node instanceof DirectionalLight) suns.push(node);
  });
  return suns.find((light) => light.castShadow) ?? suns[0] ?? null;
}

/** Glass, ice and water reflect a flat panorama. A scene's own works while it is still one (not yet prefiltered). */
function equirectOf(scene) {
  return [scene.environment, scene.background].find(
    (texture) => texture?.isTexture && texture.mapping === EquirectangularReflectionMapping
  );
}

/** Something to reflect in a game without a panorama: a pale sky, a brighter horizon, a dark floor. */
function softSky() {
  const height = 32;
  const data = new Uint8Array(height * 4);
  for (let y = 0; y < height; y++) {
    const up = (y + 0.5) / height;
    const horizon = Math.exp(-((up - 0.54) ** 2) / 0.006);
    const base = up > 0.5 ? [96, 122, 158] : [38, 40, 46];
    base.forEach((value, i) => (data[y * 4 + i] = Math.min(255, value + horizon * 110)));
    data[y * 4 + 3] = 255;
  }
  const texture = new DataTexture(data, 1, height);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
