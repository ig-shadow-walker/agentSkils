# Synth recipes

Read this before tuning a preset, writing a custom recipe, or writing a music recipe. You cannot hear the result, so
work from what each number does, keep changes small and named, and let the user's ears decide.

## How an effect is built

`Synth.Render(recipe, seed)` runs one chain, sample by sample:

1. An oscillator (`wave`: Sine, Square, Saw, Triangle or Noise) at a pitch that slides from `startHz` to `endHz`
   (`slideCurve` under 1 gets there early, over 1 late), optionally jumping by `arpSemitones` every `arpSeconds`
   (`arpSteps` jumps, 0 = keep jumping) and wobbling by `vibratoSemitones` at `vibratoHz`.
2. `noiseMix` blends in white noise; `subMix` adds a sine one octave below for weight.
3. A low-pass filter sweeping from `lowpassStartHz` to `lowpassEndHz` with `resonance` (20000 = open), then a
   high-pass at `highpassHz` (0 = off).
4. `drive` (soft clipping: grit and density) and `crushHz` (sample-and-hold: crunchy, low-fi).
5. The envelope: `attack`, `decay` to the `sustain` level, and a `release` that ends exactly at `seconds`. `punch`
   adds level on the very start that falls away over the decay. `tremoloHz` / `tremoloDepth` pulse the level.
6. Finishing: any constant offset is removed, the last 5 ms close to zero so nothing clicks, and the whole sound is
   scaled so its peak equals `volume`.

The seed feeds only the noise. Two renders of the same recipe and seed are identical on every machine.

## The presets

`SfxPresets.Get(preset)` returns a recipe to use or to copy. Lengths and peaks as shipped:

| Preset | Length | Peak | What it is |
| --- | ---: | ---: | --- |
| Jump | 0.22 s | 0.55 | square wave sliding up, 300 → 640 Hz |
| Land | 0.16 s | 0.70 | low sine thump with noise, 150 → 55 Hz, punch |
| Dash | 0.20 s | 0.50 | noisy saw rising with the filter opening |
| Footstep | 0.07 s | 0.35 | short filtered noise tick |
| Pickup | 0.20 s | 0.60 | bright tone that jumps up a fifth |
| Coin | 0.30 s | 0.45 | two-note square chime, up a fourth |
| PowerUp | 0.60 s | 0.50 | square stepping up in thirds, with vibrato |
| Checkpoint | 0.55 s | 0.60 | three-step rising arpeggio |
| Hit | 0.13 s | 0.70 | noise burst over a falling tone, punch |
| Hurt | 0.26 s | 0.60 | driven saw falling |
| Shoot | 0.15 s | 0.60 | fast falling square with noise |
| Laser | 0.20 s | 0.50 | saw swept down |
| Explosion | 0.95 s | 0.80 | noise with a sub octave, filter closing 4200 → 180 Hz, crushed |
| Shield | 0.42 s | 0.55 | sine with fast tremolo and a sub |
| Whoosh | 0.38 s | 0.50 | noise through a resonant filter opening, slow attack |
| Alarm | 1.00 s | 0.40 | square at 740 Hz with a slow 3-semitone wobble |
| Fail | 0.55 s | 0.60 | saw falling 320 → 80 Hz with vibrato |
| UiHover | 0.035 s | 0.22 | tiny sine tick |
| UiClick | 0.05 s | 0.35 | triangle click with a little noise |
| UiConfirm | 0.16 s | 0.38 | two notes up a fifth |
| UiCancel | 0.16 s | 0.36 | two notes down a fourth |

Sounds not in the list are a preset bent to fit: a boost is Dash at length 2; a heavy landing is Land at pitch 0.7; a
score tick is Coin at length 0.5; a boss cue is Alarm at pitch 0.5 and length 1.5; a warning is Alarm at pitch 1.3; a
drift or engine bed is the Hum ambience; a creature bark is Hurt at pitch 0.6 to 1.6 by size.

## Fitting a preset: pitch and length

The two numbers that do most of the work, on a bake list entry or a bank entry:

- `pitch` — 1 as written, 2 an octave up, 0.5 an octave down. Bigger things are lower: a heavy character's jump is
  0.7, a small pickup is 1.4. Keep a family together: every sound of one character within about ±20% of a centre.
- `length` — 1 as written; stretches the sound and its envelope. Faster games want shorter sounds (0.7); weighty
  moments want longer ones (1.5).

`variants` makes siblings: variant 0 is the recipe as written, the others are nudged in pitch (up to ±1 semitone at
the default variation of 0.5, ±2 at 1), length (±6% at the default), filter and decay. Use 3 or more for anything
heard many times a minute, 1 for UI and one-off events.

## Changing a sound by what is wrong with it

| The user says | Change |
| --- | --- |
| too harsh, too bright | lower `lowpassStartHz` / `lowpassEndHz` (try 3000), or wave Square → Triangle → Sine |
| too thin, no weight | `subMix` 0.3 to 0.6, lower `pitch`, a little `drive` (0.2) |
| too soft, no impact | `punch` 0.5 to 1, shorter `attack` (0.001), more `noiseMix` on the start |
| too long, muddy | shorter `length`, shorter `release`, lower `sustain` |
| too retro, too "beepy" | Sine or Triangle instead of Square, add `noiseMix` 0.1 to 0.3, close the filter |
| not retro enough | Square, `crushHz` 6000 to 10000, an arpeggio |
| too loud, too quiet | the cue's `volume` first; the recipe's `volume` only if the clip itself is out of range |
| sounds the same every time | more `variants`, `variation` up to 0.8, cue `pitchVariance` up to 0.1 |
| annoying on repeat | shorter, quieter, lower in pitch, and a `cooldown` on the cue |

Change one or two numbers at a time and say which, so the user can tell what moved.

## A custom recipe

In code, start from a preset and change it:

```csharp
var thump = SfxPresets.Get(SfxPreset.Land);
thump.name = "door-thump";
thump.startHz = 180f;
thump.endHz = 50f;
thump.seconds = 0.3f;
thump.subMix = 0.5f;
var clip = Synth.Clip(thump, seed: 4);
```

In the bake list, set `custom` and give the recipe. Anything left out keeps the recipe's default; `wave` is written
as a word beside the recipe:

```json
{
  "id": "door-thump", "custom": true, "wave": "Sine", "seed": 4, "variants": 2, "bus": "Sfx", "volume": 0.9,
  "recipe": {
    "seconds": 0.3, "startHz": 180, "endHz": 50, "slideCurve": 0.5,
    "attack": 0.001, "decay": 0.08, "sustain": 0.2, "release": 0.12, "punch": 0.8,
    "noiseMix": 0.3, "subMix": 0.5, "lowpassStartHz": 1600, "lowpassEndHz": 300, "volume": 0.7
  }
}
```

Starting points by family: impacts are Noise or Sine with a fast falling pitch, `punch`, and a filter that closes;
lasers and zaps are Saw or Square falling fast; rewards rise in pitch or step up an arpeggio; failures fall; whooshes
are Noise through a moving resonant filter with a slow attack; UI is Sine or Triangle, under 0.2 s, quiet.

## Music loops

`MusicSynth.RenderLoop(recipe)` writes a drum line, a bass line, a pad and an arpeggio over a chord progression:

- `bpm` (50 to 200) and `bars` (1 to 32) with `beatsPerBar` (2 to 7). The loop is exactly bars × beats long, to the
  sample: 16 bars of 4 at 120 bpm is 32 s.
- `rootMidi` (28 to 60; 45 is A, 40 is E, 36 is C) and `scale`: Major (bright), Minor (serious), Dorian (cool,
  driving), Phrygian (dark, threatening), Mixolydian (heroic, open), Pentatonic (simple, friendly).
- `progression`: one chord per bar as steps of the scale from 0, repeated to fill the loop. `[0, 5, 3, 4]` is the
  default; `[0, 0, 3, 4]` is steadier; `[0, 6, 5, 6]` in Minor is tense; a single `[0]` is a drone.
- `energy` 0 to 1. Under 0.3: a kick on every other beat, no snare, one off-beat hat. From 0.3 a snare on the
  back beats; from 0.35 the bass plays eighths; from 0.45 the arpeggio joins; from 0.5 hats on eighths; from 0.6 a
  kick on every beat; from 0.75 the arpeggio runs in sixteenths; from 0.85 hats on every sixteenth. Menu 0.3, explore
  0.4 to 0.5, action 0.7, boss 0.9 to 1.
- `drums`, `bass`, `pad`, `arp`: switch layers off for a sparser piece. Pad only is an ambient bed.
- `swing` 0 to 0.3 delays every second 16th note for a looser feel.
- `seed` chooses the bass and arpeggio patterns. Change it for a different piece in the same key and tempo.
- `volume` scales the finished loop; its peak is 0.89 × volume.

Notes that ring past the last bar are mixed into the first, and the echo wraps the same way, so the loop has no seam
by construction. It is a sketch of music: enough to give a game a pulse and a mood, and honest to describe as a
placeholder a composer's track can replace through the same music state.

`MusicSynth.RenderStinger(kind, rootMidi, seed)`: Win (rising arpeggio into a major chord, 3.2 s), Lose (falling line
into a low minor chord, 3.4 s), LevelUp (fast rising fifths with a sparkle, 3 s), BossReveal (low cluster swell into
a hit, 4 s). Give a stinger the same `rootMidi` family as the music it plays over (the loop's root plus 12).

`MusicSynth.RenderAmbience(kind, seconds, seed)`: Wind (gusting band-passed noise), Rain (hiss with drops), Hum (two
detuned low saws: machines, engines, ships), Room (very quiet low noise: the sound of a space), Fire (rumble with
crackles). 8 to 30 s; the end is crossfaded into the start with equal power. Layer two beds at different lengths
(12 s and 20 s) so their repeats never line up.

## What it costs

Rendering happens on the main thread. As a rough guide in the Editor: an effect about a millisecond per variant, a
12 s ambience bed a few tens of milliseconds, a 32 s music loop a few hundred milliseconds. `ProceduralAudioBank` pays that at
scene start and reports it (`BuildMilliseconds`, and the `bank:` line of the audio check). A handful of effects is
fine to make at start-up; music and ambience belong in baked files before the game ships.

## Limits to say out loud

Synthesis here makes tones and noise, shaped. It does not make recordings. Footsteps are ticks, not shoes on gravel;
an explosion is a designed burst, not a recorded blast; there are no voices, animals, crowds, real instruments or
songs. For a stylised, arcade or minimal game that is often the right sound. For a realistic one, say plainly that
these are stand-ins and ask the user for recorded files.
