---
name: z3d-aaa-qa
description: Proving a z3d game works the way a player will meet it, and getting it ready to ship - the QA pass scaled to the change, playtests that play the loop through real input including failing and retrying, pictures of active play at every target size with z3d shot's measurements, picture sequences for motion, frame times, the exported build, and the evidence file. Use before saying a game or feature is done, finished, polished or ready to release.
---

# Proof and release (AAA)

Prove the game works the way a player will meet it, then get a build ready with its known risks
written down. The tools are z3d-testing's (playtests, `z3d shot`, `z3d profile`) and
z3d-export's; this skill is what proof a finished game needs.

## References

`references/evidence.md`: what goes in `design/evidence.md`, picture sequences for motion,
playtests that play like a player, phones, and the traps that ship broken games. Read it for a
full pass or a release.

## The pass, scaled to the change

A whole game gets everything below. A narrow change checks the behaviour, states and sizes it
affects. Reuse proof from the same version of the game; the lead (z3d-aaa-director) owns one
combined pass. Repeat a check only after a change that affects it, a failure or an open
question. A game that's desktop-only doesn't need phone checks.

1. `z3d check`: settings, code, every scene, every asset, every look and shader.
2. Errors: `z3d run --json` (or the background game's `.z3d/background.log`) has no errors,
   and every warning in it has been read and either fixed or understood (some come from the
   engine and aren't the game's to fix: say which in the evidence).
3. Pictures of active play, not the title screen, at every target size:
   `z3d shot --size 1920x1080`, `z3d shot --size 390x844` and `z3d shot --size 844x390` for
   phones. Look at every one, and read their measurements: a blank picture or very low numbers
   mean something isn't drawn.
4. Play the loop through real input: a playtest that presses the main verb, reaches the
   objective, fails and retries, plus what changed most recently (`references/evidence.md`).
   `z3d playtest playtests/loop.toml --twice` proves it repeats.
5. The interface: text fit, safe areas, touch targets, every state (z3d-aaa-ui).
6. When sound changed: it starts on the right events, music and ambience loop and stop, pause
   and restart clean it up, volumes work (`expect_sound` in playtests, z3d-audio).
7. When animation or signature effects changed: a picture sequence through the motion
   (`references/evidence.md`), looked at in order.
8. Frame times at the busiest moment: `z3d profile` on a window opened with
   `z3d run --release` (z3d-aaa-art's budgets), and the mobile level (`z3d render level mobile`).
9. For a release: the exported build (below).

Pictures alone don't cover gameplay changes, and passing playtests don't prove the game looks
right or is fun: only playing and looking do.

## Release

- Run the playtests as the export builds the game: `z3d playtest playtests/loop.toml --exported`.
- Debug overlays, cheats and test shortcuts are off in the player's build.
- Build it: `z3d build --target macos` (or the platform; z3d-export), run the exported game
  and play the loop once. `z3d doctor` says what each platform needs on this machine.
- Write the build command, the platforms checked and the known risks in `design/evidence.md`.
  Building is fine; uploading or publishing is the user's to do.

## Report

Lead with the result and the defects still open. Put the commands, playtests, pictures,
motion sequences, frame times, the controls exercised, what was fixed and the release notes in
`design/evidence.md` and point to it.
