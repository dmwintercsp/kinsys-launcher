import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {
  WORKSPACE_ZIP_FILENAME,
  WORKSPACE_ZIP_ROOT_FOLDER,
  buildWorkspaceZipArchive,
  collectWorkspaceExportFiles,
  resolveSafeExportFile,
  sanitizeDownloadFilename,
} from './workspaceExport';

const WORKSPACE_ROOT = path.resolve(process.cwd());

test('collectWorkspaceExportFiles includes project source & assets and excludes dependencies, build artifacts, and secrets', () => {
  const files = collectWorkspaceExportFiles(WORKSPACE_ROOT);
  const paths = new Set(files.map((f) => f.path));

  assert.ok(files.length >= 25, `Expected at least 25 workspace files, got ${files.length}`);
  assert.ok(paths.has('package.json'), 'Missing package.json');
  assert.ok(paths.has('server.ts'), 'Missing server.ts');
  assert.ok(paths.has('src/App.tsx'), 'Missing src/App.tsx');
  assert.ok(paths.has('src/components/KotlinSourcePanel.tsx'), 'Missing KotlinSourcePanel.tsx');
  assert.ok(paths.has('.env.example'), 'Expected safe .env.example to be included');

  for (const file of files) {
    assert.ok(!file.path.startsWith('node_modules/'), `Should exclude node_modules: ${file.path}`);
    assert.ok(!file.path.startsWith('dist/'), `Should exclude dist: ${file.path}`);
    assert.ok(!file.path.startsWith('.git/'), `Should exclude .git: ${file.path}`);
    assert.ok(!file.path.startsWith('.aistudio/'), `Should exclude .aistudio: ${file.path}`);
    assert.ok(!file.path.startsWith('.playwright-cli/'), `Should exclude .playwright-cli: ${file.path}`);
    assert.notEqual(file.path, '.env', 'Must never export real .env');
    assert.ok(!file.path.endsWith('.env.local'), 'Must never export .env.local');
  }
});

test('resolveSafeExportFile blocks path traversal, absolute escapes, secrets, and excluded directories', () => {
  const valid = resolveSafeExportFile(WORKSPACE_ROOT, 'src/App.tsx');
  assert.ok(valid, 'Expected src/App.tsx to resolve safely');
  assert.equal(valid.file.path, 'src/App.tsx');

  const maliciousInputs = [
    '../package.json',
    '../../etc/passwd',
    '/etc/passwd',
    'src/../../etc/passwd',
    '.env',
    '.env.local',
    'node_modules/express/package.json',
    'dist/index.html',
    'src/App.tsx\0.txt',
    '',
    '   ',
  ];

  for (const bad of maliciousInputs) {
    assert.equal(
      resolveSafeExportFile(WORKSPACE_ROOT, bad),
      null,
      `Expected path "${bad}" to be rejected`
    );
  }
});

test('sanitizeDownloadFilename strips directory separators and unsafe header characters', () => {
  assert.equal(sanitizeDownloadFilename('../../evil"name\r\n.txt'), 'evil_name__.txt');
  assert.equal(sanitizeDownloadFilename('ArcEdgeOverlay.kt'), 'ArcEdgeOverlay.kt');
});

test('buildWorkspaceZipArchive produces a valid PKZIP archive containing all workspace files', () => {
  const zip = buildWorkspaceZipArchive(WORKSPACE_ROOT);
  assert.equal(zip.filename, WORKSPACE_ZIP_FILENAME);
  assert.ok(zip.fileCount >= 25);
  assert.ok(zip.bytes.byteLength > 100_000);

  const view = new DataView(zip.bytes.buffer, zip.bytes.byteOffset, zip.bytes.byteLength);
  assert.equal(view.getUint32(0, true), 0x04034b50); // Local file header
  const eocdOffset = zip.bytes.byteLength - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50); // EOCD
  assert.equal(view.getUint16(eocdOffset + 10, true), zip.fileCount);

  const rawText = new TextDecoder().decode(zip.bytes);
  assert.ok(rawText.includes(`${WORKSPACE_ZIP_ROOT_FOLDER}/server.ts`));
  assert.ok(rawText.includes(`${WORKSPACE_ZIP_ROOT_FOLDER}/src/App.tsx`));
});
