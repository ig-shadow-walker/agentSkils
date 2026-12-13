# Audio workflows

Read this before planning a game's audio, making a batch of sounds, or deciding where a sound comes from.

## Where sound comes from

There is no audio generation service in Zetta 3D and you have no way to fetch or download a file. Sound gets into the
project in exactly three ways:

1. **Synthesis in code.** `Synth` and `MusicSynth` build samples from oscillators, noise, filters and envelopes. Good
   at: jumps, pickups, hits, lasers, explosions, UI ticks, power-ups, whooshes, alarms, simple footsteps, retro and
   arcade tones, pulse-driven music loops, short stingers, wind, rain, hum, room tone, fire. Every sound is seeded: the
   same recipe and seed give the same samples on every machine.
2. **Baking.** The same synthesis run in the Editor, written as `.wav` files under `Assets/Audio/` with import
   settings applied. This is what ships: no start-up cost, and the user can open, replace or edit each file.
3. **The user's own files.** Recordings, purchased libraries, a composer's tracks. Find them with `find_assets`
   (`t:AudioClip`), or ask for them with `ask_user` using an asset question, then wire them into the same cues.

What synthesis cannot do, and you must not pretend it can: a human voice, sung or spoken; recorded real-world sound
(an engine, a crowd, a door, an animal, footsteps on gravel); an orchestra, a guitar, a produced song. When the game
needs those, say so and ask the user for files. Use a synthesized stand-in until they arrive and label it as one.

## The audio matrix

Make the matrix before making a sound. One row per event the game really has:

| Category | Events | Clips | Loop? | Bus |
| --- | --- | ---: | --- | --- |
| UI | hover, confirm, cancel, pause, fail | 3-8 | no | Ui |
| Movement | jump, dash, boost, landing, drift | 3-10 | sometimes | Sfx |
| Interaction | pickup, hit, shield, score, checkpoint | 4-12 | no | Sfx |
| Threat | enemy attack, warning, impact, boss cue | 4-12 | no | Sfx |
| Ambience | room tone, wind, engines, crowd, weather | 1-4 | yes | Ambience |
| Music | menu, gameplay, boss, win and lose stingers | 1-5 | tracks yes, stingers no | Music |
| Voice | announcer, boss, tutorial, combat barks | optional | no | Voice |

For each row write: the event and what raises it in code, the cue id, where the sound comes from (preset, custom
recipe, or the user's file), how many variants, loop or one-shot, the bus, priority, whether it ducks the music, and
whether it plays at a place in the world or the same everywhere.

For a first good pass, fill the rows the game's events actually produce: usually one ambience loop, the core UI
actions, and each primary gameplay event. Do not add dialogue, weapons, music or ambience layers to fill categories.

Music and voice are optional. Add a gameplay loop when the genre and pacing gain from a score, and voice when the
design gains from dialogue or callouts. A brief that says no music, or silent, wins. A narrow sound fix does not need a
new soundtrack. Respect accessibility constraints: nothing the player must know may be carried by sound alone.

## Describing a sound

A sound is specified by six things. Name all six before choosing numbers, the same way for a preset, a custom recipe
or a request to the user for a file:

- **Source**: what makes it — a material, a machine, a spell, a creature.
- **Transient**: how it starts — a click, a thump, a soft swell.
- **Tail**: how long it rings and how it dies.
- **Mix density**: how much room it takes — thin and bright, or wide and heavy.
- **Genre**: arcade, sci-fi, fantasy, horror, cozy.
- **Gameplay use**: which event, how often, and what the player must still hear over it.

The pattern:

```text
short [event] sound for [genre], [material or source], clear transient, [tail length], no music, no voice,
readable under the gameplay mix
```

Worked examples, with the recipe each turns into:

- "short shield absorb impact for a sci-fi boss fight, glassy plasma hit, bright transient, low thump underneath,
  0.8 s tail" → preset Shield, length 1.9 (0.42 s × 1.9 = 0.8 s), plus `subMix` 0.4 and `punch` 0.5 as a custom recipe.
- "looping abandoned cathedral ambience for a dark fantasy arena, distant wind through stone arches, subtle torch
  crackle, no melody, seamless" → ambience Wind, 20 s, at volume 0.3, layered with ambience Fire at volume 0.12.
- "tiny menu confirm click, soft mechanical latch, warm tail, no harsh beep" → preset UiConfirm, pitch 0.8, with the
  wave changed to Sine and `lowpassStartHz` 3000 as a custom recipe.

A description that is only mood words ("epic", "AAA", "cool") specifies nothing. Name the gameplay event.

## Making sounds

- Make short effects one at a time, one clip per event, never one long mixed file.
- Make loops deliberately — an ambience kind or a music recipe, both built to loop — and test them looping in the
  game. A one-shot with `loop` ticked is not a loop.
- Keep music out of effects unless the user asked for music.
- Keep UI sounds quieter and shorter than gameplay effects.
- Make variants for anything heard many times a minute (footsteps, shots, hits, pickups): 3 or more, so the ear never
  hears the same file twice in a row. The director also shifts pitch by ±6% on every play.
- Set the mix with cue and bus volumes, not by editing every file during early iteration.
- Have the user listen to one representative effect before making a batch. Then test each sound through its real
  game event, not in isolation.

Usual lengths. Outside them is allowed, with a reason:

- Effects: 0.1 to 30 s, typically 0.5 to 2.5 s. A synthesized arcade effect is often shorter (0.1 to 0.6 s).
- UI: 0.15 to 0.8 s at the longest, with a clear transient. A synthesized tick can be as short as 0.03 s.
- Ambience: 8 to 30 s, looping.
- Music loops: 30 to 90 s. Stingers: 3 to 8 s, not looped.

## Loudness

You cannot hear the mix, so set it by numbers and let the user correct it by ear.

- Every synthesized effect is scaled so its peak equals its recipe's `volume`. Stay at or under 0.9: a clip that
  touches full scale distorts once two play together.
- Starting peaks: UI 0.2 to 0.4, footsteps 0.35, movement 0.5 to 0.6, pickups and rewards 0.45 to 0.6, hits and shots
  0.6 to 0.7, the biggest event in the game (explosion, death) 0.8, ambience 0.2 to 0.5, music 0.6.
- Starting cue volumes: gameplay effects 0.85 to 1, UI 0.5 to 0.6, ambience 0.3 to 0.4, music states 0.6 to 0.7.
- Music sits below effects. Duck it under voice (0.5 to 0.6), and under big impacts and hit-stop (0.3 to 0.5).
- The level check reports RMS as well as peak. A gameplay effect far under -30 dB RMS will not be heard under music;
  a loop over -9 dB RMS will mask everything else.

## Music

A music recipe names the tempo (bpm), the root note and scale, the chord progression, the energy (0 to 1: how busy
the drums, bass and arpeggio are), which layers play, and the moment of the game it is for. "Tense boss loop, 140 bpm,
Phrygian, low root, relentless energy" is bpm 140, scale Phrygian, rootMidi 40, energy 1.

- Gameplay and menu loops: 30 to 90 s. At 120 bpm that is 16 to 32 bars. Constant energy, no intro, no outro, no
  fade, so the ends meet. The procedural loop is built that way: whatever rings past the last bar is mixed into the
  first.
- An intro belongs in a separate clip: a music state has an optional `intro`, and the loop starts on the exact
  sample the intro ends.
- Stingers (victory, defeat, level-up, boss reveal): 3 to 8 s, not looped, played over the music on a beat.
- Intensity layers (explore → combat): bake the same recipe twice with one thing changed — energy 0.4 and energy 0.9,
  same bpm, root, scale, progression and seed — register them as two music states and crossfade between them from
  game state. Because tempo and harmony match, the crossfade stays in time.
- Instrumental only. Vocals fight effects and dialogue, and cannot be synthesized here anyway.
- Keep the music bus below effects; duck it under dialogue and during hit-stop or big impacts.

Have the user listen to the loop seam in the game before making variants. If it clicks or jumps, do not bake again
blindly: check the seam numbers the baker logged, make the loop a whole number of bars, or for a user's file trim it
on a beat boundary or crossfade two sources.

For a user's music file, ask for: a loop with no intro or fade, its tempo if they know it, and Ogg Vorbis or WAV (an
MP3 has silence at its start that gaps every loop).

## Voice

There is no speech synthesis, voice conversion or noise cleanup here. Voice lines exist only as files the user
supplies.

- Decide with the user whether the game needs voice at all. Most do not. On-screen text carries the same information
  and has to exist anyway for players with the sound off.
- If it does: write the lines (id, text, event, maximum length), give the list to the user, and tell them where to put
  the recordings (`Assets/Audio/Voice/<id>.wav`, mono, as dry and clean as they can record). Wire each as a cue on
  the Voice bus with `duckMusic` 0.5 to 0.6, `maxVoices` 1, `pitchVariance` 0 and priority 16.
- A scratch performance recorded by the user is a fine placeholder: timing, breath and delivery are what matter
  first. A noisy recording stays noisy; say so instead of promising a cleanup.
- Never use or imitate the voice of a real person without that person's permission, and never present a voice as
  someone it is not. For characters, the user casts or records a fictional voice, or uses files they hold a licence
  for.
- Until recordings exist, a short synthesized bark (preset Alarm or Checkpoint, pitched per character) can mark where
  a line will play. Label it as a placeholder.

## The user's own audio files

- Look first: `find_assets` with `t:AudioClip`. Match what exists to the matrix before making anything.
- When a row needs a real recording, ask with `ask_user` and an asset question, naming the event, the length and the
  character of the sound in the six terms above.
- Put files under `Assets/Audio/Sfx`, `Ui`, `Ambience`, `Music` or `Voice`, then run "Tools/Game/Audio/Apply Import
  Settings" (see `runtime-integration.md` for what it sets and why).
- Do not use audio the user has no right to ship. If a file's origin is unclear, ask.
- A user's file always wins over a synthesized one for the same cue: put it in the cue's clips and remove the
  synthesized entry from the bake list.

## When something goes wrong

- Keep what was made, and the event → cue mapping, before trying again. Never delete a batch to start over.
- Tell the causes apart: a script that does not compile, a bake list that is not valid JSON, an unknown preset name,
  a clip the baker refused (silent, clipped, a clicking seam), a clip that imported with the wrong settings, a cue id
  the game calls but nobody registered. Each has its own line in the log; read it before changing anything.
- Keep the rest of the game moving while audio is blocked on the user's files. A synthesized stand-in with an honest
  label is better than silence or a stall.
- Do not commit or publish audio unless the user asks.

## What to report

The files made and where, with the recipe behind each (preset or custom values, pitch, length, seed, variants), the
music recipes (bpm, bars, scale, root, progression, energy, seed), loop flags and lengths, the event → cue mapping
with buses, priorities and ducking, the measured peak and RMS of each clip, what the check proved, the gaps (rows of
the matrix with no sound, placeholders waiting for the user's files), and a plain statement that nobody has listened
to any of it yet.
