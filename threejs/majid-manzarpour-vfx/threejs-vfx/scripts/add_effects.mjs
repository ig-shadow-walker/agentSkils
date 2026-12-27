#!/usr/bin/env node
/**
 * Copy effects from this skill into a three.js game: the ones you name and only the code they need.
 *
 *   node add_effects.mjs --list                         every effect, by school
 *   node add_effects.mjs --to src/vfx meteor glacier    add two effects
 *   node add_effects.mjs --to src/vfx --school frost    add a whole school
 *   node add_effects.mjs --to src/vfx --all             add all hundred (about 7.6 MB of source, loaded on demand)
 *   node add_effects.mjs --to src/vfx --remove meteor   take one out
 *
 * Run it again at any time: it keeps what is there and adds to it. A file you changed is left alone and named, so
 * your edits are safe; --force overwrites it. Effects of your own go in own-effects.js, which it never touches.
 * No dependencies: Node 18 or newer.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(HERE, '..', 'assets', 'threejs-vfx');
const LICENSE = join(HERE, '..', 'LICENSE.txt');
const MANIFEST = 'vfx.json';
const REGISTRY = 'abilities/registry.js';
const BLOCKS = 'config/abilities/index.js';
const OWN = 'own-effects.js';
const OWN_START = `/**
 * Effects made for this game. add_effects.mjs wrote this file once and never touches it again.
 *
 * Each entry: { id, label, school, accent, cast: CastShape.LINE or .ZONE, blurb, settings, load }, where \`settings\` is
 * the effect's own block of numbers and \`load\` is () => import('./own/MyAbility.js').then((m) => m.MyAbility).
 */
import { CastShape } from './config/castShape.js';

export const OWN_EFFECTS = [];
`;

const source = (path) => readFileSync(join(SOURCE, path), 'utf8');
const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const code = (text) => text.replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '');

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** The effects as the library declares them, each with the exact text of its entry. */
function readRegistry() {
  const text = source(REGISTRY);
  const start = text.indexOf('export const ABILITIES = [');
  const end = text.indexOf('\n];', start);
  const effects = [...text.slice(start, end).matchAll(/^ {2}\{\n[\s\S]*?^ {2}\}/gm)].map(([entry]) => {
    const field = (name) => {
      const found = entry.match(new RegExp(`\\b${name}:\\s*(?:'((?:[^'\\\\]|\\\\.)*)'|"([^"]*)")`));
      return found ? (found[1] ?? found[2]).replace(/\\'/g, "'") : '';
    };
    return {
      id: field('id'),
      label: field('label'),
      school: field('school'),
      shape: /CastShape\.ZONE/.test(entry) ? 'zone' : 'line',
      blurb: field('blurb'),
      file: posix.join('abilities', entry.match(/import\(\s*'([^']+)'/)[1]),
      entry,
    };
  });
  return { text, start, end, effects };
}

/** The library's list with only `ids` in it, then the game's own effects. The rest of the file stays as it is. */
function registryFor(registry, ids) {
  const entries = registry.effects.filter((effect) => ids.has(effect.id)).map((effect) => effect.entry);
  const list = [...entries, '  ...OWN_EFFECTS'].join(',\n\n');
  const before = registry.text.slice(0, registry.start).replace(/^import .*;\n/m, (line) => `${line}import { OWN_EFFECTS } from '../${OWN}';\n`);
  return `${before}export const ABILITIES = [\n${list}${registry.text.slice(registry.end)}`;
}

/** The import line, settings name and schema name of every effect's settings block. */
function readBlocks() {
  const blocks = new Map();
  for (const [line, name, schema, id] of source(BLOCKS).matchAll(/^import \{ (\w+), (\w+) \} from '\.\/(\w+)\.js';$/gm))
    blocks.set(id, { line, name, schema });
  return blocks;
}

function blocksFor(blocks, ids) {
  const used = [...ids].map((id) => [id, blocks.get(id)]);
  return `/** The settings of the effects in this game, and the ranges a debug panel can use. Written by add_effects.mjs. */
${used.map(([, block]) => block.line).join('\n')}
import { OWN_EFFECTS } from '../../${OWN}';

export const ABILITY_SETTINGS = {
${used.map(([id, block]) => `  ${id}: ${block.name}`).join(',\n')},
  ...Object.fromEntries(OWN_EFFECTS.map((effect) => [effect.id, effect.settings]))
};

export const ABILITY_SCHEMAS = {
${used.map(([id, block]) => `  ${id}: ${block.schema}`).join(',\n')}
};
`;
}

/**
 * Every file the chosen effects need, as path -> text. Imports are followed from index.js and from each effect. Some
 * shared parts read another effect's settings (the floor cracks use the meteor's), so those blocks come along too.
 */
function collect(registry, blocks, ids) {
  const files = new Map([
    [REGISTRY, registryFor(registry, ids)],
    ['index.d.ts', source('index.d.ts')],
    ['LICENSE.txt', readFileSync(LICENSE, 'utf8')],
  ]);
  const settingsIds = new Set(ids);
  const queue = ['index.js', ...registry.effects.filter((e) => ids.has(e.id)).map((e) => e.file)];
  const visit = (path) => {
    if (path === BLOCKS || path === REGISTRY) return;
    if (files.has(path)) return;
    const text = source(path);
    files.set(path, text);
    const plain = code(text);
    for (const [, target] of plain.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g))
      queue.push(posix.join(posix.dirname(path), target));
    for (const [, a, b] of plain.matchAll(/\bsettings(?:\.(\w+)|\['(\w+)'\])/g))
      if (blocks.has(a ?? b)) settingsIds.add(a ?? b);
  };
  while (queue.length) visit(queue.pop());
  for (const id of settingsIds) queue.push(`config/abilities/${id}.js`);
  while (queue.length) visit(queue.pop());
  files.set(BLOCKS, blocksFor(blocks, [...blocks.keys()].filter((id) => settingsIds.has(id))));
  return files;
}

function readManifest(target) {
  const path = join(target, MANIFEST);
  if (!existsSync(path)) return null;
  try {
    const manifest = JSON.parse(readFileSync(path, 'utf8'));
    if (Array.isArray(manifest.effects) && manifest.files) return manifest;
  } catch {}
  return fail(`${path} is damaged. Restore it, or delete that folder and add the effects again.`);
}

function parse(argv) {
  const options = { ids: [], schools: [], remove: [] };
  let list = options.ids;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--to') options.to = argv[++i];
    else if (arg === '--school') options.schools.push(argv[++i]);
    else if (arg === '--all') options.all = true;
    else if (arg === '--list') options.list = true;
    else if (arg === '--force') options.force = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--remove') list = options.remove;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg.startsWith('-')) fail(`Unknown option ${arg}. Run it with --help.`);
    else list.push(...arg.split(',').filter(Boolean));
  }
  return options;
}

function main() {
  const options = parse(process.argv.slice(2));
  const registry = readRegistry();
  const byId = new Map(registry.effects.map((effect) => [effect.id, effect]));
  const schools = [...new Set(registry.effects.map((effect) => effect.school))].sort();

  if (options.help) {
    const header = readFileSync(fileURLToPath(import.meta.url), 'utf8').match(/\/\*\*\n([\s\S]*?)\n \*\//)[1];
    return console.log(header.replace(/^ \* ?/gm, ''));
  }
  for (const school of options.schools)
    if (!schools.includes(school)) fail(`There is no school "${school}". The schools: ${schools.join(', ')}.`);
  for (const id of [...options.ids, ...options.remove])
    if (!byId.has(id)) fail(`There is no effect "${id}". Run it with --list to see them all.`);

  if (options.list) {
    for (const school of options.schools.length ? options.schools : schools) {
      console.log(`\n${school}`);
      for (const e of registry.effects.filter((effect) => effect.school === school))
        console.log(`  ${e.id.padEnd(16)} ${e.shape}  ${e.label}: ${e.blurb}`);
    }
    return;
  }

  if (!options.to) fail('Say where the effects go: --to src/vfx');
  const target = resolve(options.to);
  const manifest = readManifest(target);
  if (!manifest && existsSync(target) && readdirSync(target).length)
    fail(`${target} already has files that did not come from here. Choose an empty or new folder.`);

  const ids = new Set(manifest?.effects ?? []);
  if (options.all) byId.forEach((_, id) => ids.add(id));
  registry.effects.forEach((effect) => options.schools.includes(effect.school) && ids.add(effect.id));
  options.ids.forEach((id) => ids.add(id));
  options.remove.forEach((id) => ids.delete(id));
  if (!ids.size) fail('No effects chosen. Name some, or use --school or --all. --list shows them.');

  const files = collect(registry, readBlocks(), ids);
  const before = manifest?.files ?? {};
  const after = {};
  const kept = [];
  if (!options.dryRun && !existsSync(join(target, OWN))) {
    mkdirSync(target, { recursive: true });
    writeFileSync(join(target, OWN), OWN_START);
  }
  let written = 0;
  let bytes = 0;

  for (const [path, text] of files) {
    const full = join(target, path);
    bytes += Buffer.byteLength(text);
    after[path] = hash(text);
    if (existsSync(full)) {
      const current = hash(readFileSync(full, 'utf8'));
      if (current === after[path]) continue;
      if (current !== before[path] && !options.force) {
        kept.push(path);
        after[path] = before[path] ?? after[path];
        continue;
      }
    }
    written++;
    if (options.dryRun) continue;
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
  }

  // Files only a removed effect used. One that was changed in the game stays.
  let removed = 0;
  for (const [path, was] of Object.entries(before)) {
    const full = join(target, path);
    if (files.has(path) || !existsSync(full)) continue;
    if (hash(readFileSync(full, 'utf8')) !== was && !options.force) {
      kept.push(path);
      continue;
    }
    removed++;
    if (options.dryRun) continue;
    rmSync(full);
    const folder = dirname(full);
    if (folder !== target && !readdirSync(folder).length) rmdirSync(folder);
  }

  const effects = registry.effects.filter((effect) => ids.has(effect.id)).map((effect) => effect.id);
  if (!options.dryRun)
    writeFileSync(join(target, MANIFEST), `${JSON.stringify({ effects, files: after }, null, 2)}\n`);

  console.log(`${options.dryRun ? 'Would have' : 'In'} ${target}: ${effects.length} effect(s): ${effects.join(', ')}`);
  console.log(`${files.size} files, ${(bytes / 1024 / 1024).toFixed(1)} MB of source (${written} written, ${removed} removed).`);
  if (kept.length) console.log(`Left alone because you changed them (--force overwrites): ${kept.join(', ')}`);
}

main();
