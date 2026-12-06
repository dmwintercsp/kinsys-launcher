import { DEFAULT_LAUNCHER_CONFIG } from '../data/apps';
import type { LauncherConfig } from '../types/launcher';
import { buildArcRendererFiles } from './androidStarter/arcRendererFiles';
import { buildGradleAndManifestFiles } from './androidStarter/gradleAndManifest';
import { buildHomeAndSettingsFiles } from './androidStarter/homeAndSettingsFiles';
import { buildModelsAndCatalogFiles } from './androidStarter/modelsAndCatalogs';
import { buildZipArchive, computeCrc32, type ZipEntry } from './zipBuilder';

export { buildZipArchive, computeCrc32, type ZipEntry };

export interface AndroidProjectFile {
  id: string;
  filename: string;
  /** Relative path inside the Android Studio project root (e.g. app/build.gradle.kts) */
  path: string;
  summary: string;
  content: string;
}

/**
 * Generates the complete, full-fidelity Android Studio Kotlin + Jetpack Compose + Gradle project
 * including all 15 Arc Skins, Kinetic Orbit + Curved Spine layouts, all 17 Color Palettes,
 * the AURA Opalescent Orb home screen, in-app Look & Aura Settings, real installed apps & hardware
 * controls, Recents sub-ring, and playable native Sudoku.
 */
export function buildAndroidStudioStarterFiles(
  config: LauncherConfig = DEFAULT_LAUNCHER_CONFIG
): AndroidProjectFile[] {
  return [
    ...buildGradleAndManifestFiles(config),
    ...buildModelsAndCatalogFiles(config),
    ...buildArcRendererFiles(),
    ...buildHomeAndSettingsFiles(),
  ];
}

export const ANDROID_STARTER_ROOT_FOLDER = 'kinto-android-starter';
export const ANDROID_STARTER_ZIP_FILENAME = 'kinto-android-starter.zip';

/**
 * Packages the complete Android Studio starter project into a downloadable .zip byte array.
 */
export function buildAndroidStudioStarterZip(
  config: LauncherConfig = DEFAULT_LAUNCHER_CONFIG
): { filename: string; bytes: Uint8Array; files: AndroidProjectFile[] } {
  const encoder = new TextEncoder();
  const files = buildAndroidStudioStarterFiles(config);
  const entries: ZipEntry[] = files.map((file) => ({
    path: `${ANDROID_STARTER_ROOT_FOLDER}/${file.path}`,
    data: encoder.encode(file.content),
  }));
  return {
    filename: ANDROID_STARTER_ZIP_FILENAME,
    bytes: buildZipArchive(entries),
    files,
  };
}
