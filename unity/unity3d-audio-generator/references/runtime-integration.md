# Runtime integration

Read this before wiring sound into the game, changing import settings, syncing sound to an effect's timeline, or
running the audio check.

## One director instead of scattered sources

Once a game has more than a few sounds, play them through one `AudioDirector` (`templates/Audio/AudioDirector.cs.txt`)
instead of AudioSources placed around the scene or `AudioSource.PlayClipAtPoint` calls:

- Put one on an object called `Audio` in the first scene. It survives scene loads (`keepAcrossScenes`); a second one
  loaded later removes itself.
- Sounds are **cues**: an id, one or more clips, and the rules for playing them. Gameplay asks for a sound by id:
  `AudioDirector.Instance.Play("jump")`, or `Play("explosion", position)` for a sound at a place in the world.
- Buses: `Master`, `Music`, `Sfx`, `Ui`, `Ambience`, `Voice`. `SetVolume(bus, 0..1)` and `Muted` reach every sound on
  the bus at once, playing or not, and are saved in PlayerPrefs under `audio.<Bus>` and `audio.muted`. Give the
  settings screen one slider per bus the game uses, plus Master.
- When the project has an AudioMixer, drag its groups into `musicGroup`, `sfxGroup`, `uiGroup`, `ambienceGroup` and
  `voiceGroup`: sounds are routed there so the mixer's effects apply. Volumes are still set by the director, so the
  mixer needs no exposed parameters. Without a mixer nothing else is needed.
- Exactly one enabled AudioListener, on the camera or the player. Two make Unity warn every frame; none means
  silence. The director warns at start when the count is not one.

The rules a cue carries, and the defaults:

| Field | Default | What it is for |
| --- | --- | --- |
| `clips` | — | the variants; one is picked each play, never the same twice in a row |
| `bus` | Sfx | which volume group |
| `volume` | 1 | the cue's place in the mix |
| `pitchVariance` | 0.06 | ±6% pitch each play, so repeats do not sound like a machine; 0.02 for UI, 0 for music, voice and loops |
| `maxVoices` | 4 | how many of this cue may sound at once; one more replaces the oldest |
| `cooldown` | 0.03 s | the least time between two starts; a sound asked for every frame plays once |
| `priority` | 128 | 0 is never replaced by a higher number; when all 24 voices are busy the least important, oldest one goes |
| `spatialBlend` | 0 | 0 the same everywhere; 1 from its position, fading between `minDistance` 2 and `maxDistance` 40 |
| `loop` | off | a looping cue plays once however often it is asked for; stop it with `Stop(id)` |
| `duckMusic` | 0 | how far music and ambience drop while it plays |

Choosing 2D or 3D: UI, music, ambience beds, stingers and the player's own sounds (their jump, their pickup) are 2D
(`spatialBlend` 0) and need no position. Sounds of things in the world the player should be able to locate — an enemy,
an explosion, a door — are 3D: `spatialBlend` 1, a position on every Play, and a mono clip. In a top-down or
side-on game where the listener sits on a far camera, 3D falloff makes everything quiet: keep `spatialBlend` at 0.3 to
0.5, or put the listener on the player.

Priorities to start from: music and stingers 0, voice 16, ambience 32, the player's own actions 64, hits and
explosions 96, everything else 128, footsteps and debris 200.

## Getting clips into the director

- **Quickest:** add `ProceduralAudioBank` beside the director. At scene start it synthesizes the sounds in its list
  and registers them as cues (and its music recipes as music states, its stingers as cues on the Music bus). A cue
  that already has clips is left alone.
- **To ship:** write `Assets/Audio/audio-bake-list.json` from `templates/audio-bake-list.json`, run
  "Tools/Game/Audio/Bake Procedural Audio", then "Tools/Game/Audio/Wire Baked Clips Into AudioDirector", save the scene, and
  remove the bank. The baker logs one `[SfxBaker] BAKED:` line per file with its length, peak and RMS, refuses a clip
  that is silent, clipped, or a loop whose seam would click, and writes `Assets/Audio/audio-manifest.json`.
- **The user's files:** add them to the cue's `clips` in the Inspector or with `Register(id, bus, clips)`.

Bake list fields. `sounds[]`: `id`, `preset` (a name from the preset table) or `custom` + `wave` + `recipe`, `pitch`,
`length`, `seed`, `variants` (1 to 6), `bus`, `volume`. `ambience[]`: `id`, `kind`, `seconds`, `seed`, `volume`.
`music[]`: `id` and the music recipe's fields. `stingers[]`: `id`, `kind`, `rootMidi`, `seed`. Top level:
`sampleRate` (22050, 32000, 44100 or 48000), `variation`, `importFolders`. Ids become file names: lower-case
letters, digits, `-` and `_`. The baker never deletes a file; remove files for entries you took out of the list.

## Import settings

"Tools/Game/Audio/Audio Import Report" lists every AudioClip under Assets with its settings and what should change;
"Tools/Game/Audio/Apply Import Settings" changes them for the folders in the bake list's `importFolders`
(`Assets/Audio` by default). The rule it applies:

| Clip length | Load type | Format | Why |
| --- | --- | --- | --- |
| up to 2.5 s | Decompress On Load | ADPCM | plays the instant it is asked for; costs memory, which short clips do not have much of |
| up to 30 s | Compressed In Memory | Vorbis, quality 0.6 | a 12 s bed decompressed is a megabyte a channel |
| longer | Streaming | Vorbis, quality 0.7, load in background | a music track must not sit in memory whole |

- Preload Audio Data on for everything that is not streamed, so the first play does not hitch.
- Short effects outside the Music, Ambience and Voice folders are folded to mono: a positioned sound has to be mono,
  and a stereo effect costs twice the memory for nothing.
- Clips kept encoded (Compressed In Memory, Streaming) cannot be measured in Play mode; the audio check says so and
  quotes the levels the baker measured.
- If the user hears a gap at a loop's seam on one platform only, switch that loop to Decompress On Load with PCM:
  some platforms' compressed formats pad the ends of a clip.
- A user's MP3 loop will gap. Ask for Ogg Vorbis or WAV.

## Music

Music is a set of **states** — `menu`, `explore`, `combat`, `boss` — each a loop clip, an optional intro, a volume and
the tempo. `SetMusic(id, fadeSeconds)` crossfades to a state on two dedicated sources:

- Asking for the state that is already playing does nothing. Call `SetMusic` from every game-state change without
  checking; it can never restart or stack a track.
- An intro and its loop are started with `PlayScheduled` on the audio clock (`AudioSettings.dspTime`), the loop on
  the exact sample the intro ends. Starting the loop from a coroutine or `Invoke` leaves an audible gap, because
  frames are milliseconds wide and samples are not.
- `SetMusic(id, fade, inStep: true)` starts the new loop at the place in the bar the old one has reached. Use it for
  two versions of one piece (calm and intense: same tempo, bars and seed, different energy), so the beat never slips.
- `PlayStinger(id)` or `PlayStinger(clip)` plays a short phrase over the music, started on the next beat when the
  state's `bpm` is set (`quantizeBeats` 1 = next beat, 4 = next bar in 4/4, 0 = at once), and ducks the music under it.
- `SetMusic("")` or `StopMusic(fade)` fades to silence.
- `musicPlaysWhilePaused` (on by default) keeps the music running under the pause menu.

## Ducking, pause, slow motion, restarts

- `Duck(depth, attack, hold, release)` pushes Music and Ambience down by `depth` and lets them back. A cue's
  `duckMusic` does it automatically while the cue plays. Starting points: voice lines 0.5 to 0.6, a big impact or
  hit-stop 0.3 to 0.5 for 0.2 to 0.4 s, a stinger 0.5.
- `SetPaused(true)` from the game's pause state holds every effect, ambience and voice line in place and
  `SetPaused(false)` carries them on. UI sounds keep playing. Do not use `AudioListener.pause` as well.
- `followTimeScale` (on) lowers the pitch of effects and ambience with `Time.timeScale` during slow motion and
  hit-stop, between 0.35× and 1.5×. Music and UI are left alone.
- On a scene load the director stops effects, ambience and voice (`stopSoundsOnSceneLoad`), so a restart never
  leaves the old run's loops playing under the new one. Music carries across.
- When a restart resets the scene in place instead of loading it, call `StopBus(AudioBus.Sfx)` and
  `StopBus(AudioBus.Ambience)` from the restart, then start the ambience again.
- The game losing focus: Unity silences audio when the application is not running in the background. Nothing to add
  unless the game sets Run In Background; then pause the game, and with it the director, in `OnApplicationFocus`.

## Sound on an effect's timeline

A multi-phase effect or ability — charge, launch, impact, tail — fires its sounds from the same clock that drives its
visuals, never from `Invoke`, `WaitForSeconds` or a timer of its own, which drift apart from the visuals as soon as
the game slows or hitches. `CueTimeline` (`templates/Audio/CueTimeline.cs.txt`) holds the cue sheet:

```csharp
var timeline = new CueTimeline();
timeline.Add("spell-charge", 0f);
timeline.Add("spell-launch", 0.35f);
timeline.Add("spell-impact", 0.62f);
timeline.Add("spell-tail", 0.7f);

// Every frame, with the effect's own time (the one its visuals read):
if (!timeline.Advance(effectTime, id => AudioDirector.Instance.Play(id, transform.position)))
{
    // Time jumped: stop what this effect started, so nothing stacks.
    foreach (var cue in timeline.Cues) AudioDirector.Instance.Stop(cue.id);
}
```

The rule inside `Advance`, and the one to keep if you write your own:

```csharp
if (previousTime < cue.at && currentTime >= cue.at) Fire(cue);
```

- Fire on **crossing**. Never `currentTime == cue.at`: a frame never lands exactly on a cue, so the sound would never
  play. Never `currentTime >= cue.at` alone: the sound would fire again every frame after it.
- A step backwards, or one longer than 0.25 s (`maxStep`), is a jump — a scrub, a restart, a hitch. Nothing fires on
  a jump; the cursor moves, and the caller stops the sounds the effect had started.
- Call `Reset()` when the effect is cast again, cancelled, or swapped for another ability.
- Short separate clips per beat (charge, launch, impact, tail), not one long file: a beat can then be retimed without
  making the sound again.
- Duck music and ambience on the impact beat (`duckMusic` on the impact cue), and let hit-stop slow the effects with
  the game (`followTimeScale`).

## Wiring the gameplay scaffold

A project built with the Unity 3D Gameplay Systems skill raises `Game.Core.GameEvents.Raised` for what happens in
play and `Game.Core.GameFlow.StateChanged` (from, to) for the game's state. Its feel layer answers the same events
with camera shake and hit-stop. One small bridge turns both into sound. It is not a template, because it depends on
that scaffold; write it into the project when the scaffold is there:

```csharp
using Game.Audio;
using Game.Core;
using UnityEngine;

public class GameAudioBridge : MonoBehaviour
{
    void OnEnable() => GameEvents.Raised += OnEvent;
    void OnDisable() => GameEvents.Raised -= OnEvent;

    void Start()
    {
        if (GameFlow.Instance == null) return;
        GameFlow.Instance.StateChanged += OnState;
        OnState(GameFlow.Instance.State, GameFlow.Instance.State);
    }

    void OnDestroy()
    {
        if (GameFlow.Instance != null) GameFlow.Instance.StateChanged -= OnState;
    }

    void OnEvent(GameEvent e)
    {
        var audio = AudioDirector.Instance;
        if (audio == null) return;
        // An event's tag names a more exact sound ("coin", "fireball") when a cue of that name exists.
        var id = !string.IsNullOrEmpty(e.Tag) && audio.Find(e.Tag) != null ? e.Tag : IdFor(e.Type);
        if (id != null) audio.Play(id, e.Position, Mathf.Clamp(e.Magnitude, 0.4f, 1.2f));
    }

    static string IdFor(GameEventType type)
    {
        switch (type)
        {
            case GameEventType.Jump: return "jump";
            case GameEventType.Land: return "land";
            case GameEventType.Pickup: return "pickup";
            case GameEventType.Boost: return "dash";
            case GameEventType.Cast: return "shoot";
            case GameEventType.Impact:
            case GameEventType.Hit: return "hit";
            case GameEventType.Kill: return "kill";
            case GameEventType.Explosion: return "explosion";
            case GameEventType.Fail: return "fail";
            default: return null; // winning and losing the run are answered from the game's state, below
        }
    }

    void OnState(GameState from, GameState to)
    {
        var audio = AudioDirector.Instance;
        if (audio == null) return;
        audio.SetPaused(to == GameState.Paused);
        switch (to)
        {
            case GameState.Menu: audio.SetMusic("menu"); break;
            case GameState.Playing: audio.SetMusic("gameplay"); break; // from Paused this is the same state: no restart
            case GameState.Won: audio.SetMusic("", 0.4f); audio.PlayStinger("win", 0); break;
            case GameState.Lost: audio.SetMusic("", 0.4f); audio.PlayStinger("lose", 0); break;
        }
    }
}
```

- That scaffold's `FeelDirector` can also play a clip per event (`sound` on a response). Use one or the other for
  each event, never both, or every hit plays twice. With an `AudioDirector` in the game, leave those `sound` fields
  empty.
- An event with no cue logs one warning naming the missing id, then stays quiet. That list of warnings is the audio
  matrix's to-do list.
- Without the scaffold, the same shape applies: gameplay code raises an event or calls one method on a small bridge;
  only the bridge knows cue ids. Do not scatter `Play("…")` calls through gameplay scripts.
- UI: call `AudioDirector.Instance.Play("ui-confirm")` from the button's click handler and `Play("ui-hover")` from
  its pointer-enter or select handler. One helper component on the canvas that hooks every Button is better than a
  call per button.

## The audio check

`templates/Testing/AudioCheck.cs.txt` is a play test (`Game.Audio.AudioCheck`, on `Game.Testing.TestRun`). Put it on
the scene's `QA` object, tagged `EditorOnly`, as the only enabled test component, and run `play_test` with
`captures: 0` and `seconds: 25`. What its lines mean:

- `exactly one AudioListener`.
- `cue <id>: n clip(s) present, audible, unclipped` — every clip of the cue exists, has an RMS level over 0.003, has
  no more than 0.1% of its samples at full scale, and is as long as the bank asked for or the baker recorded (within
  0.05 s). For a loop also: the step across the seam is no larger than the steps inside the clip, and neither end is
  under 5% of the clip's level (a fade or a gap).
- `music <id>: …` — the same for a music state, plus: the loop is a whole number of beats at its `bpm`.
- `INFO: clip <name>: seconds=… peak=… rms=… dc=… clipped=…` — the numbers for each clip, with a `note=` when a length
  is outside the usual range for its bus.
- `playing "<id>" starts a voice`, `20 more plays in the same frame add no voices`, `the voice cap holds`, `voices
  stay inside the pool` — the cooldown and the per-cue cap, tried on the one-shot cue with the longest clip (or
  `spamCue`).
- `<Bus> volume 0 silences a playing sound`, `mute silences … and unmute brings it back`, `pause holds a playing
  sound in place`, `resume carries the sound on` — tried on a loop or a sound of 1.5 s or more; skipped with an INFO
  line when the game has none.
- `loop "<id>" asked for three times plays once`, `stop ends loop "<id>"`.
- `music "<id>" plays as one track`, `asking for the music that is playing does not restart or stack it`, `the
  crossfade to "<id>" ends with one track`, `ducking pulls the music down and lets it back`.
- `StopAll leaves nothing playing`, and `timeline cues fire once as time crosses them, never on a jump`.

The check changes volumes while it runs and puts them back; it does not touch the player's saved settings. It
proves that audio exists, plays, obeys its limits and sits in a sane level range. It does not prove that anything
sounds right. Nothing in this pipeline listens.

## Failure modes

- Ambience or music loops stacking after a pause or a restart → loops are cues with `loop` on (played once however
  often asked), music goes through `SetMusic`, and restarts stop the Sfx and Ambience buses.
- A click at a music loop's seam → the loop must be a whole number of bars with no fade; check the baker's seam
  numbers; for a user's file, trim on a beat or use an intro + loop pair.
- Music masking gameplay effects → music state volume 0.6 to 0.7, effects 0.85 to 1, `duckMusic` on the events that
  matter.
- Silence at start → no AudioListener; cues set up on a second director in a later scene (it removes itself: put
  cues on the first one, or register them from code); Master at 0 from an earlier session's saved setting; or the
  Game view's mute button in the Editor.
- Mute or a volume slider reaching only some sounds → an AudioSource outside the director. The check's `sources
  outside the director` line counts them; move their sounds into cues.
- Nothing sounds until the first click, tap or key press in a WebGL build → that platform holds audio back until the
  player's first input. Start music from that input (a "press any key" title), never at load, and test it there.
- A missing clip failing silently → the director warns once per unknown id; read `console_logs` after a play test.
- The same loud effect every frame → `cooldown` and `maxVoices` on the cue; raise the event once, not while a
  condition holds.
- A hitch on the first play of a sound → Preload Audio Data off, or a long clip set to Decompress On Load.
- Sounds cutting each other off → the pool (24 voices) is full or the cue's `maxVoices` is too low; raise the cap for
  that cue, or lower the priority number of what must not be cut.
- Everything quiet in a top-down game → 3D sounds with the listener on a distant camera; lower `spatialBlend` or move
  the listener.
- Static state surviving between Play sessions (the Editor can enter Play mode without reloading scripts) → every
  static in these templates is reset in a `SubsystemRegistration` method; do the same in any audio code you add.
