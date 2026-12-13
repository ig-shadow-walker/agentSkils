// Checks every skill in this repository against the rules the Zetta server applies when it reads it.
// A skill that breaks one is left out of the catalog by the server, so CI runs this on every push.
//
//   npm run check
//
// No build step and nothing generated: the server reads the platform folders straight from GitHub.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The platform folders. Only `unity` is served so far; the others are checked the same way. */
const PLATFORMS = ['unity', 'unreal', 'blender'];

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
const FIELDS = ['name', 'author', 'description', 'version'];

const errors = [];
const warnings = [];
let count = 0;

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

function checkSkill(platform, folder) {
  const where = `${platform}/${folder}`;
  const dir = join(ROOT, platform, folder);
  const fail = (message) => errors.push(`${where}: ${message}`);

  if (!LIMITS.folder.test(folder))
    return fail('the folder name must be 2–48 lowercase letters, digits, - or _, starting with a letter.');

  const files = walk(dir).sort();
  if (!files.includes('skill.json')) return fail('no skill.json.');
  if (!files.includes('SKILL.md')) return fail('no SKILL.md.');

  let meta;
  try {
    meta = JSON.parse(readFileSync(join(dir, 'skill.json'), 'utf8'));
  } catch (cause) {
    return fail(`skill.json is not valid JSON (${cause.message}).`);
  }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return fail('skill.json must be an object.');
  for (const key of Object.keys(meta))
    if (!FIELDS.includes(key)) fail(`skill.json has "${key}", which is not one of ${FIELDS.join(', ')}.`);
  if (!text(meta.name, LIMITS.name)) fail(`skill.json "name" must be text of at most ${LIMITS.name} characters.`);
  if (!text(meta.author, LIMITS.author)) fail(`skill.json "author" must be text of at most ${LIMITS.author} characters.`);
  if (!text(meta.description, LIMITS.description))
    fail(`skill.json "description" must be text of at most ${LIMITS.description} characters.`);
  if (typeof meta.version !== 'string' || !LIMITS.version.test(meta.version))
    fail('skill.json "version" must look like 1.0.0.');

  if (files.length > LIMITS.files) fail(`${files.length} files; at most ${LIMITS.files}.`);
  const seen = new Set();
  let total = 0;
  for (const file of files) {
    if (!TEXT_FILE.test(file))
      fail(`${file}: only .md .txt .json .yaml .yml files, at most four folders deep, with plain names (put code in as .txt).`);
    const lower = file.toLowerCase();
    if (seen.has(lower)) fail(`${file}: another file has the same name but for upper/lower case.`);
    seen.add(lower);
    const bytes = statSync(join(dir, file)).size;
    if (bytes > LIMITS.file) fail(`${file}: ${bytes} bytes; at most ${LIMITS.file}.`);
    total += bytes;
    const content = readFileSync(join(dir, file));
    if (new TextDecoder('utf-8', { fatal: false }).decode(content).includes('�'))
      fail(`${file}: not UTF-8 text.`);
  }
  if (total > LIMITS.skill) fail(`${total} bytes in all; at most ${LIMITS.skill}.`);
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
    checkSkill(platform, entry.name);
  }
}

for (const warning of warnings) console.warn(`warning  ${warning}`);
if (errors.length) {
  for (const error of errors) console.error(`error    ${error}`);
  console.error(`\n${errors.length} problem${errors.length === 1 ? '' : 's'}. The server leaves out a skill that has one.`);
  process.exit(1);
}
console.log(`OK: ${count} skill${count === 1 ? '' : 's'} checked.`);
