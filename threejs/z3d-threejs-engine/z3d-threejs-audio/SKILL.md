---
name: z3d-threejs-audio
description: Sound in a three.js game made with z3d - the Web Audio API with sounds in public/sounds, unlocking audio on the player's first input, buses for music and effects with volumes, one-shots with pitch and volume variety from the game's random numbers, music loops and crossfades, ducking during big hits, and counting plays so playtests can check them. Use for sound effects, music, ambience, volumes and audio settings.
---

# Sound (three.js)

Sound uses the browser's Web Audio API: one `AudioContext`, buses (gain nodes) for music and
effects, and decoded sounds from `public/sounds/`. Browsers start audio only after the
player's first input; the game unlocks it then.

## A small sound system

```ts
import { Random, state } from "../z3d";

export class Sound {
  readonly context = new AudioContext();
  readonly music = this.context.createGain();
  readonly effects = this.context.createGain();
  // How many times each sound has played: playtests check it (`Audio.played.hit > 0`).
  readonly counts = state("Audio", { played: {} as Record<string, number> });
  private readonly buffers = new Map<string, AudioBuffer>();
  private song: AudioBufferSourceNode | null = null;
  // Sound's own random numbers: whether audio is unlocked must not change the game's sequence.
  private readonly random = new Random(1);

  constructor() {
    this.music.connect(this.context.destination);
    this.effects.connect(this.context.destination);
    this.music.gain.value = 0.6;
    const unlock = () => void this.context.resume();
    addEventListener("pointerdown", unlock);
    addEventListener("keydown", unlock);
    addEventListener("gamepadconnected", unlock);
  }

  // Loads public/sounds/<file> as `name`. A missing or broken file is reported and skipped:
  // the game starts anyway, and `play` still counts the sound.
  async load(name: string, file: string): Promise<void> {
    try {
      const response = await fetch(`sounds/${file}`);
      // Vite's development server answers a missing file with the page itself.
      if (!response.ok || (response.headers.get("content-type") ?? "").includes("text/html")) {
        throw new Error("no such file");
      }
      this.buffers.set(name, await this.context.decodeAudioData(await response.arrayBuffer()));
    } catch (error) {
      console.warn(`sound ${name}: couldn't load sounds/${file} (${error})`);
    }
  }

  // Plays a sound once, a little different each time so repeats stay alive.
  play(name: string, volume = 1): void {
    this.counts.played[name] = (this.counts.played[name] ?? 0) + 1;
    const pitch = 1 + this.random.range(-0.06, 0.06);
    const loudness = volume * this.random.range(0.9, 1);
    const buffer = this.buffers.get(name);
    if (!buffer || this.context.state !== "running") return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    gain.gain.value = loudness;
    source.connect(gain).connect(this.effects);
    source.start();
  }

  // Loops a song, fading it in over `fade` seconds (and the old one out).
  playMusic(name: string, fade = 1): void {
    const buffer = this.buffers.get(name);
    if (!buffer) return;
    const now = this.context.currentTime;
    this.song?.stop(now + fade);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + fade);
    source.connect(gain).connect(this.music);
    source.start();
    this.song = source;
  }

  // Lowers the music for a moment (a big hit, a voice line).
  duck(amount = 0.4, seconds = 0.4): void {
    const now = this.context.currentTime;
    this.music.gain.cancelScheduledValues(now);
    this.music.gain.setTargetAtTime(0.6 * amount, now, 0.03);
    this.music.gain.setTargetAtTime(0.6, now + seconds, 0.15);
  }
}
```

Make one `Sound` at start, `await` its `load` calls in `src/main.ts` before `game.start()`, and
call `play` from the same gameplay events that trigger effects, on the same tick.

## Doing it well

- Every event that matters has a sound: the main verb, hits, pickups, failure, menus. Bigger
  events get bigger sounds, and the music ducks under them.
- Players get volume settings (music, effects) and a mute; save them in `localStorage`.
- Short sounds in `.ogg` or `.mp3`, small: everything in `public/` is downloaded by players.
- No sound files yet? Keep the calls anyway (`play` counts plays without a buffer), list every
  sound the game needs in `design/progress.md`, and say in the report that sound is missing.

## Checking it

- A playtest step after the event: `expect_sound = "jump"` (by the name given to `load`:
  passes when it played since the last check), or `expect = "Audio.played.jump >= 1"`.
- Restarting a run stops the music it should and doesn't double it; pausing quiets what should.
- Listen in a window (`z3d run`): z3d's headless browser plays sound silently.

## Pitfalls

- Audio that never starts: the context resumes only after the player's input (handled above).
- The same sample at the same pitch every time sounds cheap.
- Sound draws its pitch and volume variety from its own `Random`, never `game.random`: whether
  the browser has unlocked audio would otherwise change the game's random sequence (and where
  things spawn), and playtests would stop repeating.
