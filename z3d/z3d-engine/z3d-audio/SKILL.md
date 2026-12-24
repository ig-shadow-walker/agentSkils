---
name: z3d-audio
description: Sound in z3d games - the Sound component in scene files, the Audio param in code (one-shots, 3D sounds, music with crossfades), mixer buses with volumes, ducking and effects in z3d.toml's [audio], players' volume settings, and checking it all with z3d audio and expect_sound. Use for sound effects, music, ambience, footsteps, volume sliders, mute, or why a sound doesn't play.
---

# Audio

z3d plays sounds itself (Bevy's own audio is off). A sound is an entity with a `Sound`
component, written in a scene file or spawned by code with the `Audio` param. Every sound
plays on a bus (a mixer group) with its own volume, effects and ducking; `master` is above
them all. Games without a sound device, such as the headless game agents use, play sounds
silently on game time, so they start, run and finish just the same and can be checked.

## Files

- `assets/audio/`: sound files, OGG, WAV, MP3 or FLAC. Paths in code and scenes are relative
  to `assets/` (`"audio/jump.wav"`).
- Scene files: entities with `Sound` (ambience, a level's music, a waterfall).
- `src/lib.rs`: the `Audio` param for one-shots and music, `ResMut<AudioMixer>` for settings.
- `z3d.toml`: `[audio]` (`volume`, `silent_switch`) and `[audio.buses]`.
- `.z3d/data/audio.toml`: players' own volumes, saved while the game runs under z3d (an
  exported game keeps them in the player's data folder).

## How it works

- A `Sound` starts when its file has loaded (`autoplay` is on by default). Changing its
  `volume` or `speed` changes the playing sound; giving it another `file` plays that one;
  removing the component or the entity stops it. z3d adds `SoundStatus` with its `state`
  (Loading, Ready, Playing, Paused, Stopping, Finished, Failed), `position`, `duration` and
  `error`.
- `Audio::play(file)` plays a one-shot on the `effects` bus and despawns it when done;
  `play_on(bus, file)`, `play_at(file, position)` (3D), `play_music(file, crossfade)` (looping,
  on `music`, fading the old music out) and `stop_music(fade)`.
- Buses: without `[audio.buses]` there are four, `music`, `effects`, `voice` and `ui`.
  Listing buses replaces those four. A bus has `volume`, `ducked_by` and `duck` (lowered to that
  share while anything plays on the other bus), `reverb` (0 to 1), `lowpass` and `highpass` (Hz).
- A bus plays at z3d.toml's volume x the player's volume x ducking. `AudioMixer::set_volume`
  sets the player's and saves it; `set_muted` mutes a bus or `master` (not saved).
- 3D sounds (`spatial: true`) are heard from the entity with `AudioListener`, or else the
  active camera with the lowest order, and fade out to silence at `range` (game units, default 30).
- Code-only controls: insert `PlaySound` to start a sound with `autoplay: false` (or restart
  one), `StopSound { fade }` to fade one out, `PauseSound` to hold one (also usable in scenes).
- `z3d docs audio` prints every type and function with its documentation.

## Doing common things

1. A sound on an action:
   ```rust
   fn jump_sound(actions: Res<Actions>, mut audio: Audio) {
       if actions.just_pressed("jump") {
           audio.play("audio/jump.wav");
       }
   }
   ```
2. Ambience in a scene file, heard from where it is:
   ```bsn
   #Waterfall
   Transform::from_xyz(4.0, 0.0, -2.0)
   Sound { file: "audio/waterfall.ogg", looping: true, spatial: true, range: 20.0 }
   ```
3. Music: `audio.play_music("audio/level1.ogg", 2.0)` when a level starts crossfades from
   whatever played over 2 seconds. A scene's own music is a `Sound` on the music bus:
   ```bsn
   #Music
   Sound { file: "audio/theme.ogg", bus: "music", looping: true }
   ```
4. Mixer and ducking:
   ```toml
   # z3d.toml
   [audio]
   volume = 1.0

   [audio.buses]
   music = { volume = 0.8, ducked_by = "voice", duck = 0.4 }
   effects = { reverb = 0.1 }
   voice = { lowpass = 8000 }
   ui = {}
   ```
5. A volume slider in a settings menu: `mixer.set_volume("music", 0.5)` with
   `mut mixer: ResMut<AudioMixer>`; read it back with `mixer.volume("music")`.
6. A sound that waits: `Sound { file: "audio/door.wav", autoplay: false }` in the scene, then
   `commands.entity(door).insert(PlaySound)` when the door opens.

## Inspect and check

- `z3d audio`: whether there's a sound device, master and every bus (level, game and player
  volume, muted, ducked now, effects), and every sound with its state, position and length.
  `z3d audio --json` also has `played`: how many times each file has started.
- `z3d audio play audio/jump.wav` (`--bus ui`, `--at 0,1,0` for 3D, `--looping`),
  `z3d audio music audio/theme.ogg --crossfade 2`, `z3d audio stop music` (or an entity's
  address, or `all`; `--fade 1`) try sounds while the game runs.
- `z3d audio volume music 0.5`, `z3d audio mute music`, `z3d audio unmute music` (`master`
  for everything).
- `z3d describe <address>` shows a sound's `SoundStatus` (its error, if it failed).
- In a playtest, `expect_sound` checks a file started since the last check of it:
  ```toml
  # playtests/jump-sound.toml
  [[steps]]
  press = "Space"

  [[steps]]
  wait = 2

  [[steps]]
  expect_sound = "audio/jump.wav"
  ```

## Pitfalls

- `z3d check` finds a scene's `Sound` naming a file that isn't there; a file that's there but
  can't be read, or a sound played from code, shows as `Failed` with an error in `z3d audio`.
- A bus z3d.toml doesn't have stops the sound: `z3d audio` shows it `Failed` with "there's no
  bus ...". After listing your own `[audio.buses]`, keep `effects` and `music` (what
  `Audio::play` and `play_music` use), or use `play_on` with your names.
- Without a sound device (headless games, `z3d playtest`) nothing is heard, but states,
  timing, ducking and `played` counts behave as with one. Listen in `z3d run` for loudness.
- Silent sounds run on game time: while the clock is paused they move only with `z3d step`.
  Sounds from a real device play on, whatever the game's clock does; pause them with
  `PauseSound` in the game's pause menu.
- Only `volume`, `speed` and `file` affect a playing sound. Changing `bus`, `looping`,
  `spatial` or `range` takes effect the next time it starts (insert `PlaySound`).
- `range` is in game units. A 2D game measured in pixels needs ranges in the hundreds, or 3D
  sounds go silent a few pixels from the listener.
- A scene sound that isn't `despawn_when_done` stays as a `Finished` entity. `Audio::play`
  despawns its one-shots; don't keep their entities.
- `expect_sound` counts starts since the last `expect_sound` for that file, and the file is
  named exactly as the code or scene names it.
- `[audio]` is read by the game as it starts: `z3d check` reports a mistake there (`ducked_by`
  naming no bus, a volume above 1) as a z3d.toml problem at its line.
- `z3d audio volume` is saved as the player's volume and comes back on every run;
  `.z3d/data/audio.toml` holds it.
