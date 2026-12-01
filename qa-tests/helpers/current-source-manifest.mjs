import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';

const productDirectories = new Set(['app', 'backend', 'pages', 'prisma', 'public', 'server', 'src', 'tools']);
const rootFiles = new Set([
  '.gitignore', '.vercelignore', 'eslint.config.mjs', 'next-env.d.ts', 'next.config.mjs',
  'package-lock.json', 'package.json', 'postcss.config.mjs', 'prisma.config.ts',
  'tsconfig.backend.json', 'tsconfig.json', 'vercel.json',
]);
const nextRootSource = /^(?:(?:middleware|proxy|instrumentation(?:-client)?)\.[cm]?[jt]s|next\.config\.[cm]?[jt]s)$/;
const excludedDirectories = new Set([
  '.agents', '.aws', '.build', '.cache', '.codex', '.git', '.next', '.vercel',
  'coverage', 'credentials', 'node_modules', 'qa-evidence', 'secrets',
]);
const requiredSources = ['package.json', 'server/app.mjs'];

function validRelativePath(file) {
  return !file.includes('\\') && !file.includes('\0') &&
    file.split('/').every(part => part && part !== '.' && part !== '..' && !part.includes(':'));
}

function productPath(file) {
  if (!validRelativePath(file)) return false;
  const parts = file.split('/');
  const last = parts.at(-1).toLowerCase();
  if (parts.some(part => excludedDirectories.has(part.toLowerCase()) || /^\.env/i.test(part))) return false;
  if (/^(?:\.npmrc|\.netrc|credentials(?:[.-]|$)|secrets?(?:[.-]|$)|service-account(?:[.-]|$))/.test(last)) return false;
  if (/\.(?:pem|key|p12|pfx|p8|kdbx|sqlite3?|db|sqlitedb|log|tsbuildinfo|bak|dump)$/.test(last)) return false;
  if (/^(?:backend\/generated|server\/data)(?:\/|$)/.test(file)) return false;
  return parts.length === 1 ? rootFiles.has(file) || nextRootSource.test(file) : productDirectories.has(parts[0]);
}

function includedDirectory(file) {
  return productPath(`${file}/placeholder.mjs`);
}

function exportedSourceInventory(artifact) {
  const inventoryFile = join(dirname(artifact), 'MANIFEST.json');
  if (basename(artifact) !== 'source-code' || !existsSync(inventoryFile)) return [];
  const {files} = JSON.parse(readFileSync(inventoryFile, 'utf8'));
  if (!Array.isArray(files) || files.some(entry => typeof entry?.path !== 'string')) throw Error('Invalid company ZIP source inventory');
  const entries = files.filter(entry => entry.path.startsWith('source-code/'));
  if (!entries.length) throw Error('Company ZIP inventory has no source-code entries');
  const sourcePaths = entries.map(entry => entry.path.slice('source-code/'.length));
  if (sourcePaths.some(file => !validRelativePath(file))) throw Error('Invalid path in company ZIP source inventory');
  return sourcePaths;
}

function listExportFiles(artifact) {
  const files = [];
  function visit(directory) {
    for (const entry of readdirSync(join(artifact, directory), {withFileTypes: true})) {
      const file = `${directory}/${entry.name}`;
      if (entry.isDirectory()) {
        if (includedDirectory(file)) visit(file);
      } else if (productPath(file)) files.push(file);
    }
  }
  for (const directory of productDirectories) {
    const fullPath = join(artifact, directory);
    if (!existsSync(fullPath)) continue;
    if (!lstatSync(fullPath).isDirectory()) throw Error(`QA source directory must not be a link: ${directory}`);
    visit(directory);
  }
  for (const entry of readdirSync(artifact, {withFileTypes: true})) {
    if (productPath(entry.name) && !entry.isDirectory()) files.push(entry.name);
  }
  return [...files, ...exportedSourceInventory(artifact)];
}

function hashProductFile(artifact, file) {
  const fullPath = join(artifact, file);
  let stat;
  try {
    stat = lstatSync(fullPath);
  } catch (error) {
    if (error.code === 'ENOENT') throw Error(`Expected QA source file is missing: ${file}`, {cause: error});
    throw error;
  }
  if (!stat.isFile()) throw Error(`QA source must be a regular file: ${file}`);
  const resolvedFile = relative(artifact, realpathSync(fullPath)).split(sep).join('/');
  const resolvedMatch = process.platform === 'win32' ? resolvedFile.toLowerCase() === file.toLowerCase() : resolvedFile === file;
  if (!resolvedMatch) throw Error(`QA source path resolves through a link: ${file}`);
  const sha256 = createHash('sha256').update(readFileSync(fullPath)).digest('hex');
  return {file, sha256};
}

export function createCurrentSourceManifest(root = process.cwd()) {
  const artifact = realpathSync(root);
  // Cached entries are required, so missing tracked files fail. Stage intentional removals.
  // Non-ignored additions contribute their actual working files before they are staged.
  const listed = existsSync(join(artifact, '.git'))
    ? execFileSync('git', ['-C', artifact, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], {encoding: 'utf8'}).split('\0')
    : listExportFiles(artifact);
  const paths = new Set(listed.filter(productPath));
  for (const file of requiredSources) if (!paths.has(file)) throw Error(`Expected QA source file is missing: ${file}`);
  const files = [...paths].sort().map(file => hashProductFile(artifact, file));
  const sourceDigest = createHash('sha256').update(JSON.stringify(files)).digest('hex');
  return {artifact, workingTreeSource: true, files, sourceDigest};
}

export function writeCurrentSourceManifest(filename, root) {
  writeFileSync(filename, JSON.stringify(createCurrentSourceManifest(root)));
  return filename;
}
