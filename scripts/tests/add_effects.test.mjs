// The script that copies three.js effects into a game (threejs/majid-manzarpour-vfx/threejs-vfx/scripts).
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SKILL = fileURLToPath(new URL('../../threejs/majid-manzarpour-vfx/threejs-vfx', import.meta.url));
const SCRIPT = join(SKILL, 'scripts/add_effects.mjs');
const base = mkdtempSync(join(tmpdir(), 'threejs-vfx-'));
after(() => rmSync(base, { recursive: true, force: true }));

const run = (...args) => execFileSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
const files = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

/** Every relative import in `dir` that names a file that is not there. */
const missing = (dir) =>
  files(dir)
    .filter((file) => file.endsWith('.js'))
    .flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/^\s*(?:import|export)\b[^'"]*?from\s*['"](\.[^'"]+)['"]/gm)]
        .map((match) => resolve(dirname(file), match[1]))
        .filter((target) => !existsSync(target)),
    );

test('copies one effect with everything it imports, the licence and the wrapper', () => {
  const to = join(base, 'one');
  run('--to', to, 'ice');
  assert.deepEqual(missing(to), []);
  for (const file of ['index.js', 'index.d.ts', 'LICENSE.txt', 'own-effects.js', 'abilities/registry.js'])
    assert.ok(existsSync(join(to, file)), file);
  assert.ok(files(to).length < 60, 'only what the effect needs');
});

test('copies all hundred', () => {
  const to = join(base, 'all');
  run('--to', to, '--all');
  assert.deepEqual(missing(to), []);
});

test('adds to what is there, removes, and keeps a file the user changed', () => {
  const to = join(base, 'more');
  run('--to', to, 'ice');
  const changed = join(to, 'config/abilities/ice.js');
  writeFileSync(changed, `${readFileSync(changed, 'utf8')}\n// mine\n`);
  run('--to', to, 'meteor');
  const registry = readFileSync(join(to, 'abilities/registry.js'), 'utf8');
  assert.match(registry, /ice/);
  assert.match(registry, /meteor/);
  assert.match(readFileSync(changed, 'utf8'), /\/\/ mine/);
  run('--to', to, '--remove', 'meteor');
  assert.doesNotMatch(readFileSync(join(to, 'abilities/registry.js'), 'utf8'), /meteor/i);
  assert.deepEqual(missing(to), []);
});

test('refuses an effect that does not exist', () => {
  const result = spawnSync(process.execPath, [SCRIPT, '--to', join(base, 'none'), 'nope'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /nope/);
});

test('the lists in the skill name exactly the effects there are', () => {
  const ids = [...new Set(readdirSync(join(SKILL, 'assets/threejs-vfx/config/abilities')))]
    .filter((name) => name.endsWith('.js') && name !== 'index.js')
    .map((name) => name.slice(0, -3))
    .sort();
  const table = readFileSync(join(SKILL, 'references/effects.md'), 'utf8');
  assert.deepEqual([...table.matchAll(/^\| `([a-z]+)` \|/gm)].map((match) => match[1]).sort(), ids);
  const page = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  const rows = [...page.matchAll(/^\| [a-z]+ \| ([a-z]+(?:, [a-z]+)+) \|$/gm)].flatMap((match) => match[1].split(', '));
  assert.deepEqual(rows.sort(), ids);
  assert.equal(ids.length, 100);
});
