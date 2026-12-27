// Packs the library the way `npm publish` would, installs the tarball into an
// empty project outside this repository, and runs the consumers there. This
// catches a file missing from the package, which the other consumer checks
// cannot, because they resolve the package from this folder. Run
// `npm run build` first.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const work = mkdtempSync(join(tmpdir(), 'apollonian-disks-pack-'));
const run = (command, args, cwd) =>
  execFileSync(command, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32' });

try {
  run('npm', ['pack', '--pack-destination', work], root);
  const tarball = readdirSync(work).find((name) => name.endsWith('.tgz'));
  assert.ok(tarball, 'npm pack produced no tarball');

  writeFileSync(join(work, 'package.json'), JSON.stringify({ name: 'pack-check', private: true }));
  run('npm', ['install', '--no-audit', '--no-fund', join(work, tarball)], work);

  const installed = join(work, 'node_modules', 'apollonian-disks');
  const shipped = [
    'dist/index.js',
    'dist/index.mjs',
    'dist/index.d.ts',
    'dist/index.d.mts',
    'README.md',
    'LICENSE',
    'CONTRIBUTING.md',
    'CHANGELOG.md',
    'docs/guide.md',
    'docs/getting-started.md',
  ];
  for (const file of shipped) {
    assert.ok(existsSync(join(installed, file)), `${file} is missing from the package`);
  }
  for (const path of ['src', 'test', 'docs/internal']) {
    assert.ok(!existsSync(join(installed, path)), `${path} must not be in the package`);
  }

  for (const consumer of ['consumer.cjs', 'consumer.mjs']) {
    cpSync(join(here, consumer), join(work, consumer));
    run(process.execPath, [consumer], work);
  }

  console.log('Packed install: ok');
} finally {
  rmSync(work, { recursive: true, force: true });
}
