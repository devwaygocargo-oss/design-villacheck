import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { createCurrentSourceManifest, writeCurrentSourceManifest } from './current-source-manifest.mjs';

function fixture(t) {
  const base = realpathSync(tmpdir());
  const root = mkdtempSync(join(base, 'vc-qa-manifest-'));
  t.after(() => {
    const resolved = realpathSync(root);
    assert.equal(dirname(resolved), base);
    assert.match(basename(resolved), /^vc-qa-manifest-[\w]+$/);
    rmSync(resolved, {recursive: true});
  });
  return root;
}

function write(root, file, body) {
  const target = join(root, file);
  mkdirSync(dirname(target), {recursive: true});
  writeFileSync(target, body);
}

function starterSources(root) {
  write(root, 'package.json', '{}\n');
  write(root, 'server/app.mjs', 'export default "original";\n');
}

function digest(body) {
  return createHash('sha256').update(body).digest('hex');
}

test('working tree manifest uses current bytes and refuses unplanned source omissions', t => {
  const root = fixture(t);
  const git = (...args) => execFileSync('git', ['-C', root, ...args], {stdio: 'pipe'});
  git('init', '-q');
  starterSources(root);
  write(root, 'src/old.ts', 'export default "old";\n');
  write(root, 'src/.env.local', 'SYNTHETIC_VALUE=do-not-include\n');
  write(root, '.gitignore', 'src/ignored.ts\n');
  git('add', '.');

  const changed = 'export default "ปัจจุบัน";\n';
  write(root, 'server/app.mjs', changed);
  write(root, 'app/search/page.tsx', 'export default null;\n');
  write(root, 'instrumentation.ts', 'export function register() {}\n');
  write(root, 'src/ignored.ts', 'export default "ignored";\n');
  const manifest = createCurrentSourceManifest(root);
  const files = new Map(manifest.files.map(({file, sha256}) => [file, sha256]));
  assert.equal(files.get('server/app.mjs'), digest(changed));
  assert.equal(files.get('app/search/page.tsx'), digest('export default null;\n'));
  assert.ok(files.has('instrumentation.ts'));
  assert.ok(files.has('src/old.ts'));
  assert.ok(!files.has('src/.env.local'));
  assert.ok(!files.has('src/ignored.ts'));
  assert.equal(manifest.sourceDigest, digest(JSON.stringify(manifest.files)));

  rmSync(join(root, 'src/old.ts'));
  assert.throws(() => createCurrentSourceManifest(root), /Expected QA source file is missing: src\/old\.ts/);
  git('rm', '-q', '--cached', '--', 'src/old.ts');
  assert.ok(!createCurrentSourceManifest(root).files.some(({file}) => file === 'src/old.ts'));
});

test('unpacked handover inventory catches missing sources and includes later additions', t => {
  const handover = fixture(t);
  const root = join(handover, 'source-code');
  starterSources(root);
  const required = 'src/required.ts';
  write(handover, 'MANIFEST.json', JSON.stringify({
    files: [{path: 'source-code/' + required}, {path: 'evidence/history.txt'}],
  }));
  assert.throws(() => createCurrentSourceManifest(root), /Expected QA source file is missing: src\/required\.ts/);
  write(root, required, 'export const required = true;\n');
  write(root, 'src/new.ts', 'export const later = true;\n');
  for (const file of ['src/.env.local', 'src/.envrc', 'src/secrets/sample.json', 'src/private.key', 'app/.next/build.js',
    'backend/.build/synthetic.mjs', 'src/node_modules/example.js']) {
    write(root, file, 'synthetic file excluded from evidence\n');
  }
  const filename = join(handover, 'current.json');
  assert.equal(writeCurrentSourceManifest(filename, root), filename);
  const manifest = JSON.parse(readFileSync(filename, 'utf8'));
  assert.deepEqual(manifest, createCurrentSourceManifest(root));
  assert.deepEqual(Object.keys(manifest), ['artifact', 'workingTreeSource', 'files', 'sourceDigest']);
  assert.equal(manifest.workingTreeSource, true);
  assert.deepEqual(manifest.files.map(({file}) => file), ['package.json', 'server/app.mjs', 'src/new.ts', required]);
});
