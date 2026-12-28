#!/usr/bin/env node
/**
 * Copy the terrain code from this skill into a three.js game.
 *
 *   node add_terrain.mjs --to src/terrain             add it, or bring it up to date
 *   node add_terrain.mjs --to src/terrain --dry-run   say what would change
 *
 * It's plain JavaScript with TypeScript types beside it, so it suits either kind of game. Run it again at any
 * time: a file you changed is left alone and named, and --force overwrites it.
 * No dependencies: Node 18 or newer.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(HERE, '..', 'assets', 'threejs-terrain');
const MANIFEST = 'terrain-files.json';
const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);

function fail(message) {
  console.error(message);
  process.exit(1);
}

function parse(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--to') options.to = argv[++i];
    else if (arg === '--force') options.force = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else fail(`Unknown option ${arg}. Run it with --help.`);
  }
  return options;
}

const options = parse(process.argv.slice(2));
if (options.help) {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').match(/\/\*\*\n([\s\S]*?)\n \*\//)[1].replace(/^ \* ?/gm, ''));
  process.exit();
}
if (!options.to) fail('Say where the code goes: --to src/terrain');

const target = resolve(options.to);
const manifestPath = join(target, MANIFEST);
let before = {};
if (existsSync(manifestPath)) {
  try {
    before = JSON.parse(readFileSync(manifestPath, 'utf8')).files;
  } catch {
    fail(`${manifestPath} is damaged. Restore it, or delete that folder and run this again.`);
  }
} else if (existsSync(target) && readdirSync(target).length) {
  fail(`${target} already has files that did not come from here. Choose an empty or new folder.`);
}

const files = new Map([['LICENSE.txt', readFileSync(join(HERE, '..', 'LICENSE.txt'), 'utf8')]]);
for (const entry of readdirSync(SOURCE, { recursive: true }).map((path) => path.replaceAll('\\', '/')).sort())
  if (/\.(js|ts)$/.test(entry)) files.set(entry, readFileSync(join(SOURCE, entry), 'utf8'));

const after = {};
const kept = [];
let written = 0;
let removed = 0;
for (const [path, text] of files) {
  const full = join(target, path);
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
// Files an older version had. One that was changed in the game stays.
for (const [path, was] of Object.entries(before)) {
  const full = join(target, path);
  if (files.has(path) || !existsSync(full)) continue;
  if (hash(readFileSync(full, 'utf8')) !== was && !options.force) {
    kept.push(path);
    continue;
  }
  removed++;
  if (!options.dryRun) rmSync(full);
}
if (!options.dryRun) writeFileSync(manifestPath, `${JSON.stringify({ files: after }, null, 2)}\n`);
console.log(`${options.dryRun ? 'Would have' : 'In'} ${target}: ${files.size} files (${written} written, ${removed} removed).`);
if (kept.length) console.log(`Left alone because you changed them (--force overwrites): ${kept.join(', ')}`);
