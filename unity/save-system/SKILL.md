You are adding a save system: game state written to JSON files in Application.persistentDataPath, with slots, a
version number for old saves, and a small API the rest of the game calls. Keep the user posted in a line as each
step starts.

1. LOOK FIRST
- What has to be saved: ask yourself from the scene and scripts (search_files for "PlayerPrefs", "Save", "Load",
  "Serializable") — the player's position and health, inventory, unlocked levels, settings. If the request does not
  say and the project does not show it, ask_options with the likely choices before writing code.
- An existing save system or PlayerPrefs use: extend or replace it, do not add a second one beside it. Say which.
- The project's conventions (namespace, folders) from the facts and the brief. Default namespace: Game.Saving.

2. BUILD IT
- Start from templates/SaveSystem.cs.txt and templates/ISaveable.cs.txt in this skill's folder (read them with
  read_file). Write them as real scripts under the project's scripts folder — e.g. Assets/Scripts/Saving/ — changing
  the namespace to the project's.
- SaveData is a plain [Serializable] class: a version int and one field per kind of state. No UnityEngine.Object
  references in it — save ids, names and numbers, and look things up again on load.
- Each thing that saves implements ISaveable: a stable string id, Capture() and Restore(). Give scene objects a
  stable id field set in the Inspector (never GetInstanceID(), which changes every run).
- Write files atomically: write slot_N.json.tmp, then replace slot_N.json, so a crash mid-save never leaves a broken
  file. Catch and log IO errors; a failed load starts fresh rather than throwing.
- Use JsonUtility for plain data. Only if the project already has Newtonsoft (com.unity.nuget.newtonsoft-json in
  the facts) and the data needs dictionaries, use it instead.
- Autosave only if asked: on a timer and on OnApplicationPause(true)/OnApplicationQuit.
- After writing scripts, read the compile result and fix every error before going on.

3. CHECK IT
- Use the sandbox and play test the facts describe if the System Creator is available: a test MonoBehaviour that
  changes state, saves, changes it again, loads, and logs "[ZettaTest] PASS: …" / "FAIL: …" for each check, then
  "[ZettaTest] DONE". Check: a round trip restores every field; a missing slot loads as empty; a corrupted file
  (write "{oops" to it) does not throw; an older version number is upgraded.
- Without play_test: play_mode enter, call the API from a test component, console_logs, play_mode exit.

4. TELL THE USER
- The scripts and where they are, how to make something saveable (implement ISaveable, give it an id), how to call
  Save(slot) / Load(slot), where the files live on their machine (Application.persistentDataPath), and that the
  version number must go up when SaveData changes shape.
