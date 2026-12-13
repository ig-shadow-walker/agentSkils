# Zetta Agent Skills

Skills for the Zetta agents. A skill is a playbook for a whole kind of job, such as a save system, a dialogue
system or a menu flow. Users add skills to their project, and the agent follows them.

Skills are written here, apart from the plugins. To publish a skill, push it to `main`. The Zetta server reads this
repository straight from GitHub and picks up changes within about five minutes. There is no build step, no server
deploy and no plugin release.

## Layout

One folder per platform, and one folder per skill inside it:

```
unity/
  save-system/
    skill.json        name, author, description, version
    SKILL.md          the playbook the agent follows
    templates/…       any other files the playbook points to
unreal/               not served yet
blender/              not served yet
_template/            copy this to start a skill
```

The skill's folder name is its id, for example `save-system`. Use 2–48 lowercase letters, digits, `-` or `_`,
starting with a letter. Folders starting with `_` are skipped.

## skill.json

```json
{
  "name": "Save System",
  "author": "Zetta 3D",
  "description": "Saving and loading game state: slots, autosave and versioned JSON files, for \"add saving\", \"save and load the game\".",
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

1. In Unity, the user clicks **Skills** in the agent's chat box and sees every skill in `unity/`, with its name,
   author and description.
2. They click **Add to project**. The skill is downloaded into `Assets/Zetta3D/Skills/<folder>/`, so it goes into
   version control with the game and they can read or change it.
3. The agent is told which skills are installed on every message. It reads a skill's `SKILL.md` before the job the
   skill is for and follows it.

The agent can also search the catalog and install a skill itself when a job needs one.

## Writing a skill

```bash
cp -R _template unity/my-skill
```

1. Fill in `unity/my-skill/skill.json`.
2. Write the playbook in `SKILL.md`: what to look at first, what to build, how to check it works, what to tell the
   user. `unity/save-system` is a complete example.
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

- **One job, done well.** "Save system", not "game systems".
- **A description that names the requests.** The agent matches the user's words against it.
- **Steps, not essays.** Look first, build, check, tell the user, like `save-system`.
- **Check it works.** Say how the agent proves the result (a play test, the console, a capture).
- **No secrets, no personal data.** Everything here is public and served to every user.
