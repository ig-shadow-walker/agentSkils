// Checks every skill in this repository against the rules the Zetta server applies when it reads it.
// A skill that breaks one is left out of the catalog by the server, so CI runs this on every push.
//
//   npm run check
//
// No build step and nothing generated: the server reads the platform folders straight from GitHub.
//
// A platform folder holds skills (`unity/my-skill/`) and SETS of skills that belong together
// (`unity/majid-manzarpour-vfx/` with a set.json and one folder per skill inside). A skill's folder name is its id
// across the whole platform, in a set or not, so no two may share one.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * The platform folders. The Zetta server serves `unity`. `z3d` (Z3D engine games) is installed by z3d itself
 * (`z3d skills add`), and so are the skills in `threejs` whose names start with `z3d-`. The other skills in `threejs`
 * are for any three.js game and need no z3d: people add them to their coding agent with `npx skills add`.
 */
const PLATFORMS = ['unity', 'z3d', 'threejs', 'unreal', 'blender'];

// Keep in step with the server's checks.
const LIMITS = {
  folder: /^[a-z][a-z0-9_-]{1,47}$/,
  name: 80,
  author: 60,
  description: 300,
  version: /^\d{1,4}\.\d{1,4}\.\d{1,4}$/,
  file: 100_000,
  skill: 300_000,
  files: 30,
};
/** Plain-text files only, at most four folders deep. Code goes in as .txt (Template.cs.txt). */
const TEXT_FILE =
  /^(?:[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/){0,3}[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.(?:md|txt|json|ya?ml)$/;
/** Pictures a skill shows (a reference look, a scorecard): z3d and three.js skills only, which z3d
 * installs into games. The Zetta server serves text files only. */
const PICTURE_FILE = /^(?:[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/){0,3}[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.(?:jpg|png)$/;
const PICTURE_PLATFORMS = ['z3d', 'threejs'];
/** Code a three.js skill brings along: scripts the agent runs, and modules it copies into the game. It has limits of
 * its own, since a library of effects is far bigger than a playbook. The Zetta server lists such a skill and leaves
 * the code out of what it sends. */
const CODE_FILE =
  /^(?:[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/){0,5}[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.(?:js|mjs|ts|py|sh|html|css)$/;
const CODE_PLATFORMS = ['threejs'];
const CODE_LIMITS = { file: 200_000, skill: 9_000_000, files: 400 };
const FIELDS = ['name', 'author', 'description', 'version'];

const errors = [];
const warnings = [];
let count = 0;
let sets = 0;

/** Every file under `dir`, as paths relative to it with / separators. Hidden files and folders are skipped. */
function walk(dir, base = dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const rel = relative(base, full).split(sep).join('/');
    if (entry.name.startsWith('.')) {
      warnings.push(`${relative(ROOT, full)}: hidden, so the server ignores it.`);
      continue;
    }
    if (entry.isDirectory()) out.push(...walk(full, base));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

function text(value, max) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
}

/** A skill.json or set.json: an object with exactly name, author, description and version. */
function checkMeta(file, fail) {
  let meta;
  try {
    meta = JSON.parse(readFileSync(file, 'utf8'));
  } catch (cause) {
    return fail(`not valid JSON (${cause.message}).`);
  }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return fail('must be an object.');
  for (const key of Object.keys(meta))
    if (!FIELDS.includes(key)) fail(`has "${key}", which is not one of ${FIELDS.join(', ')}.`);
  if (!text(meta.name, LIMITS.name)) fail(`"name" must be text of at most ${LIMITS.name} characters.`);
  if (!text(meta.author, LIMITS.author)) fail(`"author" must be text of at most ${LIMITS.author} characters.`);
  if (!text(meta.description, LIMITS.description))
    fail(`"description" must be text of at most ${LIMITS.description} characters.`);
  if (typeof meta.version !== 'string' || !LIMITS.version.test(meta.version)) fail('"version" must look like 1.0.0.');
}

/** Skill ids seen on each platform: an id names one skill, in a set or not. */
const ids = new Map();

function checkSkill(platform, folder, set) {
  const where = set ? `${platform}/${set}/${folder}` : `${platform}/${folder}`;
  const dir = set ? join(ROOT, platform, set, folder) : join(ROOT, platform, folder);
  const fail = (message) => errors.push(`${where}: ${message}`);

  if (!LIMITS.folder.test(folder))
    return fail('the folder name must be 2–48 lowercase letters, digits, - or _, starting with a letter.');
  const seenOn = ids.get(platform) ?? new Map();
  ids.set(platform, seenOn);
  if (seenOn.has(folder)) return fail(`the id "${folder}" is taken by ${seenOn.get(folder)}; ids are unique per platform.`);
  seenOn.set(folder, where);

  const files = walk(dir).sort();
  if (!files.includes('skill.json')) return fail('no skill.json.');
  if (!files.includes('SKILL.md')) return fail('no SKILL.md.');

  checkMeta(join(dir, 'skill.json'), (message) => fail(`skill.json ${message}`));

  const isCode = (file) => CODE_PLATFORMS.includes(platform) && CODE_FILE.test(file);
  const code = files.filter(isCode).length;
  if (files.length - code > LIMITS.files) fail(`${files.length - code} files; at most ${LIMITS.files}.`);
  if (code > CODE_LIMITS.files) fail(`${code} code files; at most ${CODE_LIMITS.files}.`);
  const seen = new Set();
  let total = 0;
  let codeTotal = 0;
  for (const file of files) {
    const picture = PICTURE_PLATFORMS.includes(platform) && PICTURE_FILE.test(file);
    if (!TEXT_FILE.test(file) && !picture && !isCode(file))
      fail(
        CODE_PLATFORMS.includes(platform)
          ? `${file}: only .md .txt .json .yaml .yml .jpg .png files at most four folders deep, and .js .mjs .ts .py .sh .html .css files at most six, with plain names.`
          : `${file}: only .md .txt .json .yaml .yml files, at most four folders deep, with plain names (put code in as .txt).`,
      );
    const lower = file.toLowerCase();
    if (seen.has(lower)) fail(`${file}: another file has the same name but for upper/lower case.`);
    seen.add(lower);
    const bytes = statSync(join(dir, file)).size;
    const most = isCode(file) ? CODE_LIMITS.file : LIMITS.file;
    if (bytes > most) fail(`${file}: ${bytes} bytes; at most ${most}.`);
    if (isCode(file)) codeTotal += bytes;
    else total += bytes;
    const content = readFileSync(join(dir, file));
    if (!picture && new TextDecoder('utf-8', { fatal: false }).decode(content).includes('�'))
      fail(`${file}: not UTF-8 text.`);
  }
  if (total > LIMITS.skill) fail(`${total} bytes in all; at most ${LIMITS.skill}.`);
  if (codeTotal > CODE_LIMITS.skill) fail(`${codeTotal} bytes of code; at most ${CODE_LIMITS.skill}.`);
  count++;
}

for (const platform of PLATFORMS) {
  let entries;
  try {
    entries = readdirSync(join(ROOT, platform), { withFileTypes: true });
  } catch {
    continue;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const dir = join(ROOT, platform, entry.name);
    if (!existsSync(join(dir, 'set.json'))) {
      checkSkill(platform, entry.name);
      continue;
    }
    checkSet(platform, entry.name, dir);
  }
}

/** A set: set.json, then one skill per folder inside. Any other file beside set.json must be README.md. */
function checkSet(platform, name, dir) {
  const where = `${platform}/${name}`;
  const fail = (message) => errors.push(`${where}: ${message}`);
  if (!LIMITS.folder.test(name))
    return fail('the set folder name must be 2–48 lowercase letters, digits, - or _, starting with a letter.');
  if (existsSync(join(dir, 'SKILL.md')))
    return fail('a folder is a skill (SKILL.md) or a set (set.json), not both.');
  checkMeta(join(dir, 'set.json'), (message) => fail(`set.json ${message}`));
  let skills = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    if (entry.isDirectory()) {
      checkSkill(platform, entry.name, name);
      skills++;
    } else if (entry.name !== 'set.json' && entry.name !== 'README.md') {
      fail(`${entry.name}: a set holds set.json, README.md and skill folders only.`);
    }
  }
  if (!skills) fail('no skills in it.');
  sets++;
}

for (const warning of warnings) console.warn(`warning  ${warning}`);
if (errors.length) {
  for (const error of errors) console.error(`error    ${error}`);
  console.error(`\n${errors.length} problem${errors.length === 1 ? '' : 's'}. The server leaves out a skill that has one.`);
  process.exit(1);
}
console.log(`OK: ${count} skill${count === 1 ? '' : 's'} checked, ${sets} set${sets === 1 ? '' : 's'}.`);
