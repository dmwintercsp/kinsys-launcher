import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_LAUNCHER_CONFIG } from '../data/apps';
import { ARC_SKIN_LIST } from './arcSkins';
import { VANE_THEME_CATALOG } from './vaneThemes';
import {
  ANDROID_STARTER_ROOT_FOLDER,
  ANDROID_STARTER_ZIP_FILENAME,
  buildAndroidStudioStarterFiles,
  buildAndroidStudioStarterZip,
  buildZipArchive,
  computeCrc32,
} from './androidProjectZip';

function countBracesOutsideStrings(source: string): { open: number; close: number } {
  let open = 0;
  let close = 0;
  let inString = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inString) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') open++;
    if (ch === '}') close++;
  }
  return { open, close };
}

test('computeCrc32 matches standard IEEE 802.3 CRC-32 check value', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(bytes), 0xcbf43926);
});

test('buildZipArchive produces valid PKZIP headers, central directory, EOCD, and lossless file payloads', () => {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const archive = buildZipArchive([
    { path: 'demo/hello.txt', data: encoder.encode('Hello Kinto!') },
    { path: 'demo/nested/utf8-✓.txt', data: encoder.encode('Arc · Tactical Uplink') },
  ]);

  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  assert.equal(view.getUint32(0, true), 0x04034b50);

  const eocdOffset = archive.byteLength - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 8, true), 2);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);

  const cdOffset = view.getUint32(eocdOffset + 16, true);
  assert.equal(view.getUint32(cdOffset, true), 0x02014b50);

  const extracted = new Map<string, string>();
  let cursor = 0;
  for (let i = 0; i < 2; i++) {
    assert.equal(view.getUint32(cursor, true), 0x04034b50);
    const crc = view.getUint32(cursor + 14, true);
    const size = view.getUint32(cursor + 18, true);
    const nameLen = view.getUint16(cursor + 26, true);
    const extraLen = view.getUint16(cursor + 28, true);
    const name = decoder.decode(archive.subarray(cursor + 30, cursor + 30 + nameLen));
    const dataStart = cursor + 30 + nameLen + extraLen;
    const payload = archive.subarray(dataStart, dataStart + size);
    assert.equal(computeCrc32(payload), crc);
    extracted.set(name, decoder.decode(payload));
    cursor = dataStart + size;
  }

  assert.equal(extracted.get('demo/hello.txt'), 'Hello Kinto!');
  assert.equal(extracted.get('demo/nested/utf8-✓.txt'), 'Arc · Tactical Uplink');
});

test('buildAndroidStudioStarterFiles creates full 26-file native Kinto Launcher project synced to active look', () => {
  const customConfig = {
    ...DEFAULT_LAUNCHER_CONFIG,
    arcSkin: 'tf141' as const,
    edgeControlStyle: 'spine' as const,
    theme: 'tf141' as const,
    handedness: 'left' as const,
  };

  const files = buildAndroidStudioStarterFiles(customConfig);
  assert.equal(files.length, 27, `Expected 27 project files, got ${files.length}`);

  const paths = new Set(files.map((f) => f.path));
  const ids = new Set(files.map((f) => f.id));
  assert.equal(ids.size, files.length, 'Every project file must have a unique id');

  const requiredPaths = [
    'README.md',
    'settings.gradle.kts',
    'build.gradle.kts',
    'gradle.properties',
    'gradle/wrapper/gradle-wrapper.properties',
    'app/build.gradle.kts',
    'app/proguard-rules.pro',
    'app/src/main/AndroidManifest.xml',
    'app/src/main/res/values/themes.xml',
    'app/src/main/res/values/strings.xml',
    'app/src/main/res/drawable/ic_launcher_background.xml',
    'app/src/main/res/drawable/ic_launcher_foreground.xml',
    'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
    'app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
    '.github/workflows/build-apk.yml',
    'app/src/main/java/com/kintolauncher/model/ArcModels.kt',
    'app/src/main/java/com/kintolauncher/model/ArcThemeConfig.kt',
    'app/src/main/java/com/kintolauncher/ui/arc/ArcGeometry.kt',
    'app/src/main/java/com/kintolauncher/ui/arc/ArcSliders.kt',
    'app/src/main/java/com/kintolauncher/ui/arc/ArcEdgeOverlay.kt',
    'app/src/main/java/com/kintolauncher/data/InstalledAppsRepository.kt',
    'app/src/main/java/com/kintolauncher/ui/home/AuraOrbHome.kt',
    'app/src/main/java/com/kintolauncher/ui/settings/KintoSettingsSheet.kt',
    'app/src/main/java/com/kintolauncher/ui/drawer/OneHandAppDrawer.kt',
    'app/src/main/java/com/kintolauncher/sudoku/SudokuEngine.kt',
    'app/src/main/java/com/kintolauncher/sudoku/SudokuCleanScreen.kt',
    'app/src/main/java/com/kintolauncher/MainActivity.kt',
  ];

  for (const required of requiredPaths) {
    assert.ok(paths.has(required), `Missing required Android Studio file: ${required}`);
  }

  // Verify every .kt file has exact package header, zero interpolation leaks, and balanced braces
  for (const file of files.filter((f) => f.path.endsWith('.kt'))) {
    const match = file.path.match(/^app\/src\/main\/java\/(.+)\/[^/]+\.kt$/);
    assert.ok(match, `Unexpected Kotlin path: ${file.path}`);
    const expectedPkg = match[1].replace(/\//g, '.');
    assert.ok(
      file.content.startsWith(`package ${expectedPkg}\n`),
      `Package mismatch in ${file.path}: expected package ${expectedPkg}`
    );
    assert.ok(
      !file.content.includes('undefined') && !file.content.includes('[object Object]'),
      `Template interpolation leak detected in ${file.path}`
    );
    const { open, close } = countBracesOutsideStrings(file.content);
    assert.equal(open, close, `Unbalanced braces in ${file.path}: {=${open}, }=${close}`);
  }

  // Verify all 15 skins & all 17 palettes + active Tactical Uplink / Curved Spine defaults are embedded
  const catalogFile = files.find((f) => f.id === 'arc-catalogs');
  assert.ok(catalogFile, 'Missing ArcThemeConfig.kt');
  for (const skin of ARC_SKIN_LIST) {
    assert.ok(
      catalogFile.content.includes(`id = "${skin.id}"`),
      `Missing Arc Skin "${skin.id}" in ArcThemeConfig.kt`
    );
  }
  for (const theme of VANE_THEME_CATALOG) {
    assert.ok(
      catalogFile.content.includes(`id = "${theme.id}"`),
      `Missing Color Palette "${theme.id}" in ArcThemeConfig.kt`
    );
  }
  assert.match(catalogFile.content, /skinId = "tf141"/);
  assert.match(catalogFile.content, /themeId = "tf141"/);
  assert.match(catalogFile.content, /layoutMode = ArcLayoutMode\.CURVED_SPINE/);
  assert.match(catalogFile.content, /handedness = Handedness\.LEFT/);

  // Verify Tactical Uplink oscilloscope + satellite grid, Frostbite HUD, Los Santos Wheel, AURA Orb & Sudoku exist
  const overlayFile = files.find((f) => f.id === 'arc-overlay');
  assert.ok(overlayFile);
  assert.match(overlayFile.content, /SAT-UPLINK \/\/ KH-11/);
  assert.match(overlayFile.content, /buildOscilloscopePoints/);
  assert.match(overlayFile.content, /SliceTopology\.MIL_SPEC_BRACKETS/);
  assert.match(overlayFile.content, /SliceTopology\.WEAPON_WHEEL/);
  assert.match(overlayFile.content, /SliceTopology\.FROSTBITE_ANGLED/);

  // Verify every enum reference (SliceTopology / SliderTrackStyle / OuterButtonShape / TelemetryStyle)
  // across ALL generated .kt files is actually declared in ArcModels.kt
  const modelsFile = files.find((f) => f.id === 'arc-models');
  assert.ok(modelsFile, 'Missing ArcModels.kt');
  const enumNames = ['SliceTopology', 'SliderTrackStyle', 'OuterButtonShape', 'TelemetryStyle'];
  for (const enumName of enumNames) {
    const declMatch = modelsFile.content.match(
      new RegExp(`enum class ${enumName}\\s*\\{([\\s\\S]*?)\\}`)
    );
    assert.ok(declMatch, `Enum ${enumName} declaration not found in ArcModels.kt`);
    const declaredMembers = new Set(
      declMatch[1]
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter((s) => /^[A-Z0-9_]+$/.test(s))
    );
    for (const ktFile of files.filter((f) => f.path.endsWith('.kt'))) {
      const refRegex = new RegExp(`${enumName}\\.([A-Z0-9_]+)`, 'g');
      let m: RegExpExecArray | null;
      while ((m = refRegex.exec(ktFile.content)) !== null) {
        assert.ok(
          declaredMembers.has(m[1]),
          `Unresolved enum member ${enumName}.${m[1]} referenced in ${ktFile.path}`
        );
      }
    }
  }

  const homeFile = files.find((f) => f.id === 'aura-home');
  assert.ok(homeFile);
  assert.match(homeFile.content, /AuraOrbHome/);

  const sudokuFile = files.find((f) => f.id === 'sudoku-ui');
  assert.ok(sudokuFile);
  assert.match(sudokuFile.content, /SudokuCleanScreen/);

  // Verify zip output structure
  const zip = buildAndroidStudioStarterZip(customConfig);
  assert.equal(zip.filename, ANDROID_STARTER_ZIP_FILENAME);
  assert.ok(zip.bytes.byteLength > 50_000, 'Full native launcher zip should exceed 50 KB');
  const decoder = new TextDecoder();
  const rawText = decoder.decode(zip.bytes);
  assert.ok(rawText.includes(`${ANDROID_STARTER_ROOT_FOLDER}/settings.gradle.kts`));
  assert.ok(rawText.includes(`${ANDROID_STARTER_ROOT_FOLDER}/app/src/main/java/com/kintolauncher/ui/home/AuraOrbHome.kt`));
  assert.ok(rawText.includes(`${ANDROID_STARTER_ROOT_FOLDER}/app/src/main/java/com/kintolauncher/sudoku/SudokuCleanScreen.kt`));
});
