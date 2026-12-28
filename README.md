# Zetta Agent Skills

Skills for the Zetta agents. A skill is a playbook for a whole kind of job, such as spell effects, a dialogue
system or a menu flow. Users add skills to their project, and the agent follows them.

Skills are written here, apart from the plugins. To publish a skill, push it to `main`. The Zetta server reads this
repository straight from GitHub and picks up changes within about five minutes. There is no build step, no server
deploy and no plugin release.

## Layout

One folder per platform, and one folder per skill inside it. Skills that belong together go in a **set** folder:

```
unity/
  my-skill/                          a skill on its own
    skill.json        name, author, description, version
    SKILL.md          the playbook the agent follows
    templates/…       any other files the playbook points to
  majid-manzarpour-vfx/              a set
    set.json          name, author, description, version of the set
    unity3d-vfx/      a skill, laid out like my-skill
  majid-manzarpour-game-skills/      another set
    set.json
    unity3d-game-director/
    unity3d-gameplay-systems/
    …
z3d/                  for Z3D engine games: z3d's own skills (z3d-engine) and craft sets, installed by z3d
  z3d-engine/                        z3d's own skills, matched to its version (tag z3d-v<version>)
  z3d-aaa-game-skills/               the craft set every new Z3D game gets
  z3d-concept-art/                   designing assets before making them
threejs/              for three.js games, of two kinds told apart by their names
  z3d-threejs-engine/                z3d-…: for three.js games made with z3d, installed by z3d
  z3d-threejs-game-skills/           the craft set every new z3d three.js game gets
  z3d-concept-art/
  threejs-game-skills/               any other name: for any three.js game, no z3d needed
  majid-manzarpour-vfx/
  threejs-terrain/                   a skill on its own
unreal/               not served yet
blender/              not served yet
_template/            copy this to start a skill
```

The skill's folder name is its id, for example `unity3d-vfx`. Use 2–48 lowercase letters, digits, `-` or `_`,
starting with a letter. Folders starting with `_` are skipped.

## three.js skills

Skills in `threejs/` whose names don't start with `z3d-` are for any three.js game, with no connection to z3d. They
work in any coding agent (Claude Code, Codex, Cursor, …):

```bash
npx skills add https://github.com/ig-shadow-walker/agentSkils/tree/main/threejs/threejs-game-skills
npx skills add https://github.com/ig-shadow-walker/agentSkils/tree/main/threejs/majid-manzarpour-vfx
npx skills add https://github.com/ig-shadow-walker/agentSkils/tree/main/threejs/threejs-terrain
```

- **`threejs-game-skills`**: ten skills for building a whole game. By Majid Manzarpour
  ([threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills)), modified by Zetta 3D: 3D models come
  from the Zetta 3D API, and pictures from the Zetta 3D API or Gemini.
- **`majid-manzarpour-vfx`**: a hundred spell and ability effects. By mohamedachrefelouafi
  ([LinearAbiltyCastingThreeJS](https://github.com/achrefelouafi/LinearAbiltyCastingThreeJS)) and Majid Manzarpour
  ([threejs-vfx](https://github.com/majidmanzarpour/threejs-vfx)), modified by Zetta 3D: a script copies the chosen
  effects into a game, and one call casts them.
- **`threejs-terrain`**: big landscapes from a recipe or a heightmap, with ground textures, scattered grass and rocks,
  and ground for physics. A port of [Terrain3D](https://github.com/TokisanGames/Terrain3D) by Cory Petkovsek, Roope
  Palmroos and contributors, by Zetta 3D: scripts make the terrain's files and copy its code into a game.

Each skill's `LICENSE.txt` has the full credit and what changed. Keep it, and the credit line in `SKILL.md`, when you
change a skill.

These skills may bring code: scripts the agent runs, and modules it copies into the game. The Zetta server lists the
skills on the website and never serves their code. A set's or skill's name must not start with `z3d-` unless z3d
installs it; z3d leaves out the ones that don't.

## z3d skills

`z3d/` and the `z3d-…` folders of `threejs/` hold every skill z3d puts in a game:

- **z3d's own skills**, the `z3d-engine` and `z3d-threejs-engine` sets: how to use each part of z3d
  (`z3d-render`, `z3d-physics`, `z3d-threejs-cloth`, …) and making assets with Zetta 3D, Meshy or Tripo.
  Every game gets them, and they describe one z3d version: a released z3d reads them from this repository's tag
  `z3d-v<version>` (`z3d release` prints the tag command), and from `main` when there's no tag yet. Change them
  together with the engine, and tag at each release. `z3d skills search` and `add` leave these sets out.
- **Game-making craft and anyone's sets**, read from `main`. `z3d new` adds the platform's default sets to every new
  game (`z3d-aaa-game-skills` or `z3d-threejs-game-skills`, and `z3d-concept-art`). `z3d skills search [words]`
  lists the rest, `z3d skills add <id>` adds a skill or a whole set to a game (into `.agents/skills/` and
  `.claude/skills/`), `z3d skills update` takes newer versions.

A skill in both folders (`z3d-zetta`, `z3d-meshy`, `z3d-tripo`, the concept skills) must be the same in both.
Skill ids must not clash with z3d's own or start `z3d-pack-` (packs' skills): z3d refuses them.

These skills name z3d commands and APIs. The engine's skill tests check all of them, and their three.js samples
compile, when this checkout sits beside the engine's (`../Z3D-Engine`): run
`cargo test -p z3d_cli --bin z3d skills_check` there before pushing a change. Skills in `z3d/` and `threejs/` may carry
`.jpg` and `.png` pictures (a reference look); the Zetta server serves text files only.

The SKILL.md keeps its own frontmatter (`name`, `description`), which coding agents read; skill.json is for the
catalog. z3d adds its version and a hash to the SKILL.md it writes, so an edit in a game shows.

## Sets

A set groups skills that belong together, such as a port of someone's whole skill pack. Its folder holds a
`set.json` (the same four fields as `skill.json`) and one folder per skill; nothing else but an optional `README.md`.

- The website lists the set as one block, with text users copy and paste into the agent's chat in Unity to install
  every skill in it. They can still install any one skill on its own.
- A skill in a set is installed exactly like any other, into `Assets/Zetta3D/Skills/<folder>/`. So **skill ids are
  unique across the whole platform**, in a set or not; the server leaves out two skills with the same id.
- A folder is a skill (`SKILL.md`) or a set (`set.json`), never both. Sets do not nest.

## skill.json

```json
{
  "name": "Dialogue System",
  "author": "Zetta 3D",
  "description": "Branching conversations with characters: lines, choices and conditions in text files, for \"add dialogue\", \"NPCs that talk\".",
  "version": "1.0.0"
}
```

| Field         | What it is                                                                     | Limit                |
| ------------- | ------------------------------------------------------------------------------ | -------------------- |
| `name`        | The name users see in the Skills list.                                         | 80 characters        |
| `author`      | Who wrote it.                                                                  | 60 characters        |
| `description` | The jobs it is for. The agent picks skills by this line, so name the requests. | 300 characters       |
| `version`     | Raise it on every change. Users see **Update** when it goes up.                | `x.y.z`, e.g. `1.2.0` |

No other fields.

## How it reaches users

1. In Unity, the user clicks **Skills** in the agent's chat box and sees every skill in `unity/` (sets included),
   with its name, author and description.
2. They click **Add to project**. The skill is downloaded into `Assets/Zetta3D/Skills/<folder>/`, so it goes into
   version control with the game and they can read or change it.
3. The agent is told which skills are installed on every message. It reads a skill's `SKILL.md` before the job the
   skill is for and follows it.

The agent can also search the catalog and install a skill itself when a job needs one. To install a whole set, the
user pastes the set's install text from zetta3d.ai/agent-skills into the agent's chat, and the agent installs each of
its skills.

## Writing a skill

```bash
cp -R _template unity/my-skill
```

For a skill in a set, copy it into the set folder instead (`unity/my-set/my-skill`), and give a new set a `set.json`.

1. Fill in `unity/my-skill/skill.json`.
2. Write the playbook in `SKILL.md`: what to look at first, what to build, how to check it works, what to tell the
   user. `unity/majid-manzarpour-vfx/unity3d-vfx` is a complete example.
3. Add any files the playbook points to beside it.
4. Run `npm run check`, then push.

Rules, which the server enforces too:

- **Text files only:** `.md .txt .json .yaml .yml`. Code goes in as `.txt` (`templates/Player.cs.txt`), so the engine
  never compiles a skill. The agent reads it and writes real scripts from it.
- At most 30 files, 100 KB each and 300 KB per skill, at most four folders deep.
- In `threejs/`, code too: `.js .mjs .ts .py .sh .html .css`, at most 400 files, 200 KB each and 9 MB per skill, at
  most six folders deep. It is counted apart from the text.
- Hidden files (starting with `.`) are ignored.

`npm test` runs the scripts that skills bring along, offline and without spending anything. Run it after changing one.

`npm run check` runs on every push (GitHub Actions). A skill that fails it is left out of the catalog by the server,
and the other skills still load.

## Good skills

- **One job, done well.** "Dialogue system", not "game systems".
- **A description that names the requests.** The agent matches the user's words against it.
- **Steps, not essays.** Look first, build, check, tell the user, like `unity3d-vfx`.
- **Check it works.** Say how the agent proves the result (a play test, the console, a capture).
- **No secrets, no personal data.** Everything here is public and served to every user.

## License

MIT (see `LICENSE`). Skills adapted from other people's work also keep their credit and licence, in the skill's
`LICENSE.txt` or, for the z3d craft sets, the director skill's `references/license.md`.
