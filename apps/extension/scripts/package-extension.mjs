import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(extensionRoot, '../..');
const distDir = path.join(extensionRoot, 'dist');
const releaseDir = path.join(repoRoot, 'release');

if (!existsSync(distDir)) {
  throw new Error('Extension dist/ not found. Run the extension build first.');
}

const manifestPath = path.join(distDir, 'manifest.json');
if (!existsSync(manifestPath)) {
  throw new Error('dist/manifest.json not found. Run the extension build first.');
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const version = typeof manifest.version === 'string' ? manifest.version : '0.0.0';

function shouldExclude(relativePath) {
  const normalized = relativePath.split(path.sep).join('/');
  const segments = normalized.split('/');
  const base = segments[segments.length - 1] ?? '';
  if (normalized.endsWith('.map')) return true;
  if (base === '.env' || base.startsWith('.env.')) return true;
  if (segments.some((segment) => segment === '.env' || segment.startsWith('.env.'))) return true;
  return false;
}

function collectFiles(dir, prefix = '') {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const relative = path.join(prefix, entry);
    if (statSync(full).isDirectory()) {
      files.push(...collectFiles(full, relative));
    } else if (!shouldExclude(relative)) {
      files.push(relative);
    }
  }
  return files;
}

const files = collectFiles(distDir).sort();
if (files.length === 0) {
  throw new Error('No files found to package in dist/.');
}

rmSync(releaseDir, { recursive: true, force: true });
mkdirSync(releaseDir, { recursive: true });
const stagingDir = path.join(releaseDir, `.staging-${process.pid}`);
mkdirSync(stagingDir, { recursive: true });

try {
  for (const relative of files) {
    const destination = path.join(stagingDir, relative);
    mkdirSync(path.dirname(destination), { recursive: true });
    copyFileSync(path.join(distDir, relative), destination);
  }

  const zipName = `creatorpass-extension-v${version}.zip`;
  const zipPath = path.join(releaseDir, zipName);
  try {
    // -X omits extra OS attributes; "." zips dist/ contents at the archive root.
    execFileSync('zip', ['-X', '-r', '-q', zipPath, '.'], { cwd: stagingDir });
  } catch (err) {
    throw new Error(
      `Failed to create zip with the system "zip" command: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }

  console.log(`Packaged ${files.length} files from dist/ into ${zipPath}`);
} finally {
  rmSync(stagingDir, { recursive: true, force: true });
}
