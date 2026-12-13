You are giving a Unity game its sound: effects, UI sounds, ambience and music made in code, played through one audio
director with volume groups, limits and music states, and checked by a play test. Zetta 3D has no audio generation
service, and you cannot run a program outside Unity or download a file. Sound comes from exactly three places:
synthesis in C# (seeded, the same on every machine), that synthesis baked to .wav files under Assets/Audio/, and the
user's own audio files. You cannot hear: say so, and ask the user to listen. Keep the user posted in a line as each
step starts.

1. LOOK FIRST
- The size of the job. A game with no sound gets the whole pass. One wrong or missing sound is a narrow fix: change
  that cue, run the check, stop. A brief that says no music, silent, or the user's own audio only, wins.
- What exists: find_assets "t:AudioClip" for audio already in the project; search_files for "AudioSource",
  "PlayOneShot", "AudioMixer" and "AudioDirector" for how sound is played now. Extend an audio manager that is there;
  do not add a second one beside it. Say which you did.
- The events the game really has: where the player jumps, lands, is hit, picks something up, wins and loses, what
  enemies do, which buttons the UI has. In a project built with the Unity 3D Gameplay Systems skill they arrive on
  Game.Core.GameEvents.Raised and Game.Core.GameFlow.StateChanged.
- The facts: how many AudioListeners the scene has (it must be one), whether there is an AudioMixer asset, the
  target platform, and which scene loads first.
- If Assets/Scripts/Testing/TestRun.cs is already in the project, leave it and skip writing it: keep one copy.
- This skill's references, read with read_file when you reach the step they serve:
  references/audio-workflows.md — before planning the audio or making a batch, and for music, voice, loudness and the
  user's own files.
  references/synth-recipes.md — before tuning a preset, writing a custom sound or writing a music recipe.
  references/runtime-integration.md — before wiring sound to the game, import settings, sound on an effect's
  timeline, or reading the check's results.

2. PLAN THE SOUND
- Write the audio matrix first: one row per event the game has — what raises it, the cue id, where the sound comes
  from (a preset, a custom recipe, the user's file), how many variants, loop or one-shot, the bus (Sfx, Ui,
  Ambience, Music, Voice), its priority, whether it ducks the music, and 2D or 3D. Never add rows to fill categories.
- A first good pass is usually each primary gameplay event, the core UI actions and one ambience loop. Add music when
  the genre and pacing gain from a score; when the request does not say, ask_options: "A music loop made in code",
  "No music for now", "I will add my own track".
- Voice cannot be made here: no speech, no voice conversion, no cleanup. If the design needs lines, write the list
  and ask for recordings with ask_user and an asset question. Never imitate a real person's voice.
- Recorded real-world sound — engines, crowds, animals, real instruments, songs — cannot be synthesized either. Mark
  those rows as stand-ins and ask the user for files.

3. BUILD IT
- Write the templates as real scripts, namespace Game.Audio: from templates/Audio/ Synth, MusicSynth, WavFile,
  CueTimeline, AudioManifest, AudioDirector and ProceduralAudioBank under Assets/Scripts/Audio/;
  templates/Editor/SfxBaker.cs.txt under an Editor folder, e.g. Assets/Editor/Audio/, or it breaks the build;
  templates/Testing/TestRun.cs.txt (once per project) and AudioCheck.cs.txt under Assets/Scripts/Testing/. Read each
  compile result and fix every error before going on.
- One object called Audio in the first scene, with AudioDirector on it. It lives across scene loads. Make sure the
  scene has exactly one enabled AudioListener.
- The quick route: add ProceduralAudioBank to the same object and fill its lists from the matrix (preset, pitch,
  length, variants, bus, volume; music recipes; stingers; ambience). It synthesizes at scene start, so the game has
  sound at once. Good for a prototype; it costs start-up time.
- The route to ship: write Assets/Audio/audio-bake-list.json from templates/audio-bake-list.json with the matrix's
  rows, then execute_menu_item "Tools/Game/Audio/Bake Procedural Audio" and console_logs for "[SfxBaker]": a BAKED line
  per file with its length, peak and RMS, a FAIL line for anything refused (silent, clipped, a loop whose seam
  clicks), then DONE. Fix the list and bake again until nothing fails. Then execute_menu_item "Tools/Game/Audio/Wire Baked
  Clips Into AudioDirector", save the scene, and remove the bank.
- The user's files: put them under Assets/Audio/Sfx, Ui, Ambience, Music or Voice, add them to the cue's clips, and
  execute_menu_item "Tools/Game/Audio/Apply Import Settings". "Tools/Game/Audio/Audio Import Report" only lists what it would
  change. A user's file always wins over a synthesized sound for the same cue.
- Give each cue its rules from the matrix: pitchVariance 0.06 (±6%) for effects, 0.02 for UI, 0 for loops and voice;
  maxVoices and a cooldown so a sound asked for every frame cannot stack; priority (0 is never replaced); loop for
  beds; duckMusic 0.3 to 0.6 on voice and the biggest impacts; spatialBlend 1 and a position only for things in the
  world the player should locate.
- Music is states (menu, gameplay, boss), each a loop with an optional intro. Game states call SetMusic(id): it
  crossfades, and asking for the playing state does nothing, so nothing restarts or stacks. Stingers go through
  PlayStinger. Keep music under effects: state volume 0.6 to 0.7.
- Wire events to cues in one place: a small bridge that listens to the game's events and calls
  AudioDirector.Instance.Play(id, position), and to its states and calls SetMusic and SetPaused. Raise a sound once,
  on the event, never from Update while a condition holds. references/runtime-integration.md has the bridge for the
  gameplay scaffold.
- Sounds on a multi-phase effect fire from the effect's own time with CueTimeline: when time crosses the cue
  (previous < cue.at && current >= cue.at), never when it equals it, and never from timers of their own.
- A settings screen gets one slider per bus in use, plus Master, calling SetVolume; the director saves them.
- Play mode can start without reloading scripts: any static you add to audio code is reset in a
  [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)] method, as the templates do.

4. CHECK IT
- Put AudioCheck on the scene's QA object (tagged EditorOnly, so it never ships) as the only enabled test component,
  and run play_test with captures: 0 and seconds: 25.
- Read every line. FAIL on a cue: a missing, silent or clipped clip, a wrong length, a loop that clicks or fades at
  its seam. FAIL on a rule: more than one AudioListener, a voice cap or cooldown that does not hold, volume or mute
  not reaching a playing sound, pause not holding, a loop or a music track that stacks. Fix the cause and run again;
  do not loosen a threshold to pass.
- Use the INFO numbers. Each clip reports its peak and RMS: effects peak between 0.35 and 0.9, UI under 0.4, music
  about 0.6, nothing at 1. "sources outside the director" should be 0. "bank: buildMs" is the start-up cost of
  synthesis; bake when it is noticeable.
- Then console_logs: no "no cue called" warnings — each one is an event with no sound — and no errors.
- Trigger each sound through its real event, not only in isolation: a play test that drives the game (the Unity 3D
  QA Release skill's bot, or the game's own test) with the director in the scene, then the same console check.
- What this proves: the audio exists, plays, obeys its limits and sits in a sane level range. It does not prove
  that anything sounds good, fits the game, or loops without a seam a person would notice. Nothing here listens. Ask
  the user to play with sound on, and to listen first to one representative effect before you make a batch.

5. TELL THE USER
- Lead with what the game now sounds like in plain words: which events have sound, whether there is music and
  ambience. Say plainly that Zetta 3D does not generate audio: every sound was synthesized by code inside their
  project (or is a file of theirs), nothing was recorded or downloaded, and nobody has heard any of it yet.
- Ask them to listen and say what is wrong in their own words: too loud, too harsh, too long, annoying on repeat, a
  click when the music loops, music drowning the effects. Each of those maps to a number you can change.
- Say what is a stand-in and what you need from them: voice lines, realistic recordings, a composed track — with the
  folder to drop each file in (Assets/Audio/…) and that a file there replaces the synthesized sound for its cue.
- Say where things are: the scripts in Assets/Scripts/Audio/, the baker under Tools › Game › Audio, the bake list and the
  manifest in Assets/Audio/, the Audio object with its cues and music states, and the volume sliders' buses.
- Give the detail briefly: the event → cue table, each sound's recipe (preset, pitch, length, seed, variants), the
  music recipes, the measured levels, what the check passed, and the rows of the matrix that still have no sound.
