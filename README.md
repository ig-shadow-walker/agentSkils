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
unreal/               not served yet
blender/              not served yet
_template/            copy this to start a skill
```

The skill's folder name is its id, for example `unity3d-vfx`. Use 2–48 lowercase letters, digits, `-` or `_`,
starting with a letter. Folders starting with `_` are skipped.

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
- Hidden files (starting with `.`) are ignored.

`npm run check` runs on every push (GitHub Actions). A skill that fails it is left out of the catalog by the server,
and the other skills still load.

## Good skills

- **One job, done well.** "Dialogue system", not "game systems".
- **A description that names the requests.** The agent matches the user's words against it.
- **Steps, not essays.** Look first, build, check, tell the user, like `unity3d-vfx`.
- **Check it works.** Say how the agent proves the result (a play test, the console, a capture).
- **No secrets, no personal data.** Everything here is public and served to every user.
