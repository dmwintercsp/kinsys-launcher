import fs from 'node:fs';
import path from 'node:path';
import { buildZipArchive, type ZipEntry } from './zipBuilder.ts';

export interface WorkspaceExportFile {
  /** Forward-slash relative path from workspace root (e.g. src/App.tsx) */
  path: string;
  filename: string;
  sizeBytes: number;
  category: 'components' | 'utils' | 'data-types' | 'assets' | 'config-server';
  isText: boolean;
}

const EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  'dist-android',
  'build',
  '.git',
  '.aistudio',
  '.playwright-cli',
  '.cache',
  '.vite',
  'coverage',
  'tmp',
]);

const ALLOWED_HIDDEN_FILES = new Set(['.env.example', '.gitignore']);

const BLOCKED_SECRET_FILE_RE =
  /(^|\/)(\.env($|\.(?!example$).*)|.*\.(pem|key|p12|pfx|jks|keystore|crt|secret|credentials)|id_rsa.*|firebase-adminsdk.*\.json)$/i;

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.html',
  '.css',
  '.md',
  '.txt',
  '.yml',
  '.yaml',
  '.xml',
  '.svg',
  '.kt',
  '.kts',
  '.pro',
  '.properties',
  '.gitignore',
  '.example',
]);

const MAX_EXPORT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB safety cap per file

function classifyCategory(relPath: string): WorkspaceExportFile['category'] {
  if (relPath.startsWith('src/components/')) return 'components';
  if (relPath.startsWith('src/utils/')) return 'utils';
  if (relPath.startsWith('src/data/') || relPath.startsWith('src/types/')) return 'data-types';
  if (relPath.startsWith('src/assets/') || relPath.startsWith('public/')) return 'assets';
  return 'config-server';
}

function isTextFile(relPath: string): boolean {
  const base = path.basename(relPath);
  if (ALLOWED_HIDDEN_FILES.has(base)) return true;
  const ext = path.extname(base).toLowerCase();
  return TEXT_EXTENSIONS.has(ext);
}

/**
 * Safely enumerates all downloadable source, config, and asset files inside `workspaceRoot`.
 * Strictly skips symlinks, hidden/system folders, build outputs, dependencies, and secrets.
 */
export function collectWorkspaceExportFiles(workspaceRoot: string): WorkspaceExportFile[] {
  const rootReal = fs.realpathSync(workspaceRoot);
  const results: WorkspaceExportFile[] = [];

  function walk(currentDir: string): void {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;

      const absPath = path.join(currentDir, entry.name);
      const relNative = path.relative(rootReal, absPath);
      if (!relNative || relNative.startsWith('..') || path.isAbsolute(relNative)) {
        continue;
      }
      const relPosix = relNative.split(path.sep).join('/');

      if (entry.isDirectory()) {
        if (relPosix === 'app/src/main/assets/www') continue;
        if (EXCLUDED_DIRS.has(entry.name) || entry.name.startsWith('.')) {
          continue;
        }
        walk(absPath);
        continue;
      }

      if (!entry.isFile() || ['local.properties', 'keystore.properties'].includes(entry.name)) continue;

      // Reject hidden files unless explicitly allowlisted (.env.example, .gitignore)
      if (entry.name.startsWith('.') && !ALLOWED_HIDDEN_FILES.has(entry.name)) {
        continue;
      }

      // Reject any private key, credential, or real .env file
      if (BLOCKED_SECRET_FILE_RE.test(relPosix)) {
        continue;
      }

      // Skip huge lockfiles if present
      if (entry.name === 'bun.lock' || entry.name === 'package-lock.json') {
        continue;
      }

      const stat = fs.lstatSync(absPath);
      if (stat.isSymbolicLink() || !stat.isFile() || stat.size > MAX_EXPORT_FILE_BYTES) {
        continue;
      }

      results.push({
        path: relPosix,
        filename: entry.name,
        sizeBytes: stat.size,
        category: classifyCategory(relPosix),
        isText: isTextFile(relPosix),
      });
    }
  }

  walk(rootReal);
  results.sort((a, b) => a.path.localeCompare(b.path));
  return results;
}

/**
 * Resolves a user-requested relative path strictly against the enumerated workspace allowlist
 * AND enforces a canonical path-confinement boundary check.
 */
export function resolveSafeExportFile(
  workspaceRoot: string,
  requestedPath: string
): { file: WorkspaceExportFile; absolutePath: string } | null {
  if (typeof requestedPath !== 'string' || !requestedPath.trim() || requestedPath.includes('\0')) {
    return null;
  }

  const normalizedRel = requestedPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');

  const catalog = collectWorkspaceExportFiles(workspaceRoot);
  const match = catalog.find((item) => item.path === normalizedRel);
  if (!match) return null;

  const rootReal = fs.realpathSync(workspaceRoot);
  const candidate = path.resolve(rootReal, match.path);
  if (!candidate.startsWith(rootReal + path.sep)) {
    return null;
  }

  let candidateReal: string;
  try {
    candidateReal = fs.realpathSync(candidate);
  } catch {
    return null;
  }

  if (!candidateReal.startsWith(rootReal + path.sep)) {
    return null;
  }

  return { file: match, absolutePath: candidateReal };
}

export function sanitizeDownloadFilename(filename: string): string {
  const base = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base || 'download.txt';
}

export const WORKSPACE_ZIP_ROOT_FOLDER = 'kinto-studio-workspace';
export const WORKSPACE_ZIP_FILENAME = 'kinto-studio-workspace.zip';

/**
 * Builds a complete, lossless PKZIP archive of all safe workspace project files.
 */
export function buildWorkspaceZipArchive(workspaceRoot: string): {
  filename: string;
  bytes: Uint8Array;
  fileCount: number;
} {
  const rootReal = fs.realpathSync(workspaceRoot);
  const catalog = collectWorkspaceExportFiles(rootReal);
  const entries: ZipEntry[] = [];

  for (const item of catalog) {
    const abs = path.resolve(rootReal, item.path);
    if (!abs.startsWith(rootReal + path.sep)) continue;
    const raw = fs.readFileSync(abs);
    entries.push({
      path: `${WORKSPACE_ZIP_ROOT_FOLDER}/${item.path}`,
      data: new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength),
    });
  }

  return {
    filename: WORKSPACE_ZIP_FILENAME,
    bytes: buildZipArchive(entries),
    fileCount: entries.length,
  };
}
