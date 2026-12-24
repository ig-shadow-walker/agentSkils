---
name: z3d-project
description: How a z3d game project is laid out (Cargo.toml, z3d.toml, src/lib.rs, assets/, .z3d/) and how to run, check, stop and reload it, including headless background games, --json events, reading errors and z3d doctor. Use when starting work on a z3d game, running or building it, editing z3d.toml, or when a z3d command fails and you need to know why.
---

# z3d projects

A z3d game is a Rust crate that links the engine (`z3d_engine`, Bevy plus z3d's plugins), a
settings file (`z3d.toml`) compiled into the game, and an `assets/` folder whose scene files
describe what's in the world. The `z3d` command builds the game, runs it, looks into it while it
runs, changes it and tests it. Work from the game's folder: every command finds the project in
or above the current folder.

## Files

- `z3d.toml`: the game's settings. Compiled in with `include_str!`, so a change needs a rebuild
  (z3d does it). Checked before every build.
- `Cargo.toml`: the crate. z3d keeps `z3d_engine`'s features in step with `z3d.toml` (physics
  engine, raytracing, navigation, word lists); don't edit those features by hand. Nor
  `z3d_engine`'s version: the game stays on that engine until `z3d engine upgrade` (below).
- `src/lib.rs`: the game's code, starting at `pub fn main()` marked `#[z3d_engine::main]`.
- `src/main.rs`: starts the game on computers by calling `lib.rs`'s `main`. Leave it as it is.
- `assets/`: everything the game loads. `assets/scenes/main.bsn` is the start scene. Every
  asset path (in scenes, `z3d.toml`, code) is relative to `assets/`.
- `playtests/`: your playtest files (create it); see the z3d-testing skill.
- `.z3d/`: z3d's own notes, ignored by Git: `session.json` (how to reach the running game),
  `background.log` (the background game's output), `shots/` (pictures), `history.json` (for
  `z3d undo`), `data/` (save games, player bindings and volumes while developing).
- `.cargo/config.toml`: written by `z3d link`, points at the engine on this machine. Ignored.
- `dist/`: exported games (`z3d build --target <platform>`). `target/`: Cargo's build output.
- `AGENTS.md`, `.agents/skills/`, `.claude/skills/`: z3d's instructions for coding agents (these
  skills). `z3d skills` says whether they match the installed z3d; `z3d skills update` brings
  them up to date after an upgrade, keeping files you changed unless `--force`.

## How it works

`z3d.toml` sections, and the skill that covers each:

```toml
# z3d.toml
start_scene = "scenes/main.bsn"   # spawned when the game starts
seed = 7                          # same random numbers every run; leave out for new ones

[app]
display_name = "Coin Dash"
bundle_id = "com.example.coin-dash"

[window]
width = 1280
height = 720

[mobile]
orientation = "landscape"

[physics]                         # z3d-physics
engine = "jolt"
dimensions = 3

[render]                          # z3d-render
look = "toon"

[input.actions]                   # z3d-input
move = ["WASD", "Arrows", "gamepad:LeftStick"]
jump = ["Space", "gamepad:South"]
```

Also `[audio]` (z3d-audio), `[text]` (z3d-ui), `[navigation]` (z3d-navigation) and `[saves]`
(z3d-saves). `z3d docs settings` prints every setting.

A running game is reached through a port written in `.z3d/session.json`. Two kinds:

- `z3d run` builds the game and opens a window. It runs until you close it or `z3d stop`.
- Any other command that needs a game (`z3d describe <address>`, `z3d shot`, `z3d query <query>`, ...) starts one
  in the background, headless (no window), if none is running. That first command builds the
  game, which takes minutes for a new game and seconds after. A background game restarts by
  itself on the next command when `src/`, `Cargo.toml` or `z3d.toml` changed, and quits after
  10 minutes without a command.

Scene files and other assets reload live in both kinds; code and `z3d.toml` need a rebuild.

## Doing common things

1. Start: `z3d check` (builds, loads every scene, checks assets). Then `z3d shot` and look
   at the picture, or `z3d run` to open a window for a person to play.
2. Change settings: edit `z3d.toml`, then `z3d check`. The next command restarts the
   background game with the new settings. A windowed game keeps the old ones: `z3d stop`,
   then `z3d run` again.
3. Change code: edit `src/lib.rs`, then `z3d check`. Read errors at the `-->` line. Then
   prove the change (step 5).
4. Change a scene: edit the `.bsn` file, or use `z3d set <address> <target> <value>` and
   `z3d spawn <parent> <entity>` (z3d-scenes). The running game reloads it; `z3d reload`
   reloads every scene file and drops changes made with `--live`.
5. Prove it: `z3d shot` and look at the PNG, `z3d query <query>` or `z3d describe <address>`
   for values, or a playtest (`z3d playtest <file>`).
6. Finish: `z3d stop` ends the running game (windowed or background).

Move to a newer engine: only when the person asks. After `z3d upgrade`, run `z3d engine upgrade` in
the game's folder. It moves the game, and the packs that have a version for that engine, builds it,
and puts everything back if it doesn't build, saying whether a pack or the game's code is why.
Then check the game (steps 1 and 5). `--undo` goes back later; `--keep` stays on the new engine
despite build errors, to fix the game's code there.

For tools, add `--json`: every command then prints JSON on stdout. `z3d run --json` prints
events as lines: `build_finished` (with `errors` and `warnings`, each with `file`, `line`,
`column`, `message`, `notes`), `game_started`, `scene_loaded` and `scene_error` (with `file`,
`line`, `column`, `message`, `help`) as scenes load or fail, and `game_exited` with its `code`.
The game's own log goes to stderr. `z3d run --headless` runs without a window in the
foreground. Arguments after `--` go to the game.

## Inspect and check

- `z3d check`: z3d.toml valid, code builds, every scene file loads with real components and
  fields, every asset file named exists, every `.anim.toml` and `.fx.toml` reads. Exit 1 on
  any problem. `z3d check --json` gives `ok`, `passed` and `problems` (each with `kind`:
  settings, build, pack, scene, asset, animation or effect, plus `file`, `line`, `column`).
- `z3d doctor`: what this machine is ready for (engine, Rust, this game, each export target),
  with the exact fix for anything missing. It changes nothing. `z3d doctor --json` for tools.
- `z3d docs <topic>`: the engine's public types and functions with their docs. Topics: engine,
  animation, audio, data, feel, input, light2d, navigation, particles, physics, presets, random,
  render, safe_area, saves, scene, settings, tags, text. `z3d docs <topic> <Item>` for one.
- `z3d types <filter>`: the running game's component types and fields.
- `z3d docs`: the list of topics; `z3d docs <topic> <Item>` one type or function in full.
- `z3d help <command>`: every flag of a command.
- `z3d call <method>`: one raw request (Bevy remote protocol or `z3d.*`), for what no command
  covers.

## Pitfalls

- Errors read like a compiler's: `scenes/main.bsn:4:9: message` then `help:` with the fix.
  Rust errors: `error[E0308]: ...` then `--> src/lib.rs:12:18` and `= help:` notes. Fix the
  first one first.
- "The game stopped before it could answer" means it crashed while starting: the end of its
  output follows (all of it is in `.z3d/background.log`). Mistakes inside `[input]`, `[audio]`,
  `[text]` and `[navigation]` are read by the game as it starts, and reported as z3d.toml
  problems at their line (`z3d.toml:52: [input.actions] jump: ...`).
- "The game doesn't build, so z3d can't look into it": fix the compile errors listed.
- A game opened with `z3d run` is used by every other command and is never restarted for
  code changes: after editing code, `z3d stop` and run again, or queries see the old code.
- `z3d playtest <file> --twice` needs to start games itself: `z3d stop` a windowed game first.
- Misspelled settings are refused (`unknown field`), with the right names listed.
- The first build of a game, and of a game using Jolt, PhysX or `[navigation]`, compiles
  C++ and takes several minutes. Run it in the background rather than timing out.
- Never pass `--accept-licenses` for a person; they accept licenses themselves.
