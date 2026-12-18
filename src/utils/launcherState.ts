import { DEFAULT_LAUNCHER_CONFIG } from '../data/apps';
import type {
  ArtifactPlacement,
  EdgeControlStyle,
  HandleShape,
  InstalledApp,
  LauncherConfig,
  PieCenterContent,
  PieMotionStyle,
  PieSlice,
  RingTarget,
  SensuTheme,
} from '../types/launcher';

import type { ArtifactMorphology, ArtifactPaletteMode } from '../utils/artifactConfig';
import type { AuraBriefPriorityItem } from './auraOrbital';
import {
  DEFAULT_OUTER_RING_ACTION_IDS,
  type OuterActionId,
  buildOuterSliceFromId,
  sanitizeOuterRingActionIds,
  sanitizeSceneShizukuActions,
} from './shizukuBridge';
import {
  DEFAULT_INNER_SLICE_SPECS,
  resolveInnerSliceToPieSlice,
  sanitizeInnerSlices,
} from './slicesArchitect';
import {
  type ArcSkinId,
  LEGACY_SKIN_MIGRATION,
  LEGACY_STYLE_TO_SKIN,
  VALID_ARC_SKINS,
} from './arcSkins';
import {
  LEGACY_THEME_MIGRATION,
  VALID_VANE_STYLES,
  VALID_VANE_THEMES,
} from './vaneThemes';

export const MAX_RING1_APPS = 3;
export const MAX_SUBRING_APPS = 6;

const VALID_EDGE_CONTROL_STYLES: EdgeControlStyle[] = VALID_VANE_STYLES;
const VALID_THEMES: SensuTheme[] = VALID_VANE_THEMES;
const VALID_HANDLE_SHAPES: HandleShape[] = [
  'prism',
  'vernier',
  'meniscus',
  'pulse',
  'tab',
  'pill',
  'drop',
  'aurora',
  'thread',
  'glow',
  'beads',
  'moon',
];
const VALID_MOTION_STYLES: PieMotionStyle[] = ['fan', 'ripple', 'cascade', 'sweep'];
const VALID_CENTER_MODES: PieCenterContent[] = ['clock', 'cancel', 'empty'];
const VALID_MORPHOLOGIES: ArtifactMorphology[] = ['caustic-veil'];
const VALID_ARTIFACT_PALETTES: ArtifactPaletteMode[] = [
  'opal-pearl',
  'video-cycle',
  'rose-aurora',
  'glacial-caustic',
  'cobalt-star',
  'ultraviolet-silk',
  'emerald-veil',
];
const VALID_ARTIFACT_PLACEMENTS: ArtifactPlacement[] = [
  'docked',
  'top-ambient',
  'center',
  'edge-only',
];

export interface EdgeHandleAvailability {
  available: boolean;
  suppressedReason: string | null;
}

/**
 * Determines whether the system-wide Sensu edge handles should be active over the current context
 * (Home screen, any open app, App Drawer, Aura, or Settings), respecting per-app & Game Mode exclusions.
 */
export function evaluateEdgeHandleAvailability(params: {
  config: LauncherConfig;
  activeApp: InstalledApp | null;
  settingsOpen: boolean;
  screenLocked: boolean;
  pieOpen: boolean;
}): EdgeHandleAvailability {
  const { config, activeApp, settingsOpen, screenLocked, pieOpen } = params;

  if (!config.arcEnabled) return { available: false, suppressedReason: 'Arc off' };
  if (screenLocked) {
    return { available: false, suppressedReason: 'Lock screen' };
  }
  if (pieOpen) {
    return { available: false, suppressedReason: null };
  }
  if (settingsOpen && config.hideEdgeInSettings) {
    return { available: false, suppressedReason: 'Paused in Settings' };
  }
  if (activeApp) {
    if (config.excludedAppIds.includes(activeApp.id)) {
      return { available: false, suppressedReason: `Paused in ${activeApp.label}` };
    }
    if (config.hideEdgeInGames && activeApp.category === 'Games') {
      return { available: false, suppressedReason: 'Game Mode · Edge Paused' };
    }
    if (
      config.hideEdgeInFullscreenMedia &&
      (activeApp.id === 'video' || activeApp.id === 'camera')
    ) {
      return { available: false, suppressedReason: `Fullscreen · ${activeApp.label}` };
    }
  }
  return { available: true, suppressedReason: null };
}

/**
 * Builds the primary inner-ring Sensu Pie slices from the user's ordered Slices Architect
 * configuration (up to 7 wedges, top-to-bottom), supporting App Sub-Rings, System Navigation,
 * Individual Apps / Shizuku Toggles, AURA Smart Slice, and Dual-Action Hold alternates.
 */
export function buildPrimaryPieSlices(
  config: LauncherConfig,
  allApps: InstalledApp[],
  recentAppIds: string[],
  topAuraItem?: AuraBriefPriorityItem | null,
  groupContext?: import('./arcGroups').GroupContext
): PieSlice[] {
  const specs =
    Array.isArray(config.innerSlices) && config.innerSlices.length > 0
      ? config.innerSlices
      : DEFAULT_INNER_SLICE_SPECS;

  return specs.slice(0, 7).map((spec) =>
    resolveInnerSliceToPieSlice({
      spec,
      allApps,
      ring1AppIds: config.ring1AppIds,
      workRingAppIds: config.workRingAppIds,
      mediaRingAppIds: config.mediaRingAppIds,
      recentAppIds,
      topAuraItem, groupContext,
    })
  );
}

/**
 * Builds the 6 always-visible Outer Ring quick-action slices, supporting both standard controls
 * and privileged Shizuku Power Actions assigned by the user.
 */
export function buildOuterQuickSlices(
  actionIds: readonly OuterActionId[] = DEFAULT_OUTER_RING_ACTION_IDS
): PieSlice[] {
  const resolved = actionIds.length > 0 ? actionIds : DEFAULT_OUTER_RING_ACTION_IDS;
  return resolved.slice(0, 6).map((id) => buildOuterSliceFromId(id));
}

export function toggleAppInRing(
  config: LauncherConfig,
  appId: string,
  target: RingTarget
): LauncherConfig {
  const key =
    target === 'primary'
      ? 'ring1AppIds'
      : target === 'work'
        ? 'workRingAppIds'
        : 'mediaRingAppIds';
  const limit = target === 'primary' ? MAX_RING1_APPS : MAX_SUBRING_APPS;
  const current = config[key];

  if (current.includes(appId)) {
    return {
      ...config,
      [key]: current.filter((id) => id !== appId),
    };
  }

  const next = [appId, ...current].slice(0, limit);
  return {
    ...config,
    [key]: next,
  };
}

export function pinAppToRing(
  config: LauncherConfig,
  appId: string,
  target: RingTarget
): LauncherConfig {
  const key =
    target === 'primary'
      ? 'ring1AppIds'
      : target === 'work'
        ? 'workRingAppIds'
        : 'mediaRingAppIds';
  const limit = target === 'primary' ? MAX_RING1_APPS : MAX_SUBRING_APPS;
  const current = config[key];
  const next = [appId, ...current.filter((id) => id !== appId)].slice(0, limit);
  return {
    ...config,
    [key]: next,
  };
}

export function moveAppInRing(
  config: LauncherConfig,
  target: RingTarget,
  index: number,
  direction: 'up' | 'down'
): LauncherConfig {
  const key =
    target === 'primary'
      ? 'ring1AppIds'
      : target === 'work'
        ? 'workRingAppIds'
        : 'mediaRingAppIds';
  const list = [...config[key]];
  const swapWith = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= list.length || swapWith < 0 || swapWith >= list.length) {
    return config;
  }
  const tmp = list[index];
  list[index] = list[swapWith];
  list[swapWith] = tmp;
  return {
    ...config,
    [key]: list,
  };
}

export function recordRecentApp(recentAppIds: string[], appId: string, maxItems = 6): string[] {
  return [appId, ...recentAppIds.filter((id) => id !== appId)].slice(0, maxItems);
}

export function filterAppsByQuery(apps: InstalledApp[], query: string): InstalledApp[] {
  const q = query.trim().toLowerCase();
  if (!q) return apps;
  return apps.filter(
    (app) =>
      app.label.toLowerCase().includes(q) ||
      app.category.toLowerCase().includes(q) ||
      app.packageName.toLowerCase().includes(q)
  );
}

export function extractScrubberLetters(apps: InstalledApp[]): string[] {
  const seen = new Set<string>();
  const letters: string[] = [];
  for (const app of apps) {
    const ch = (app.label[0] ?? '#').toUpperCase();
    if (!seen.has(ch)) {
      seen.add(ch);
      letters.push(ch);
    }
  }
  return letters;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.min(max, Math.max(min, val))
    : fallback;
}

export function sanitizeStoredConfig(raw: unknown): LauncherConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LAUNCHER_CONFIG };
  }
  const obj = raw as Partial<LauncherConfig>;
  const rawStyle = typeof obj.edgeControlStyle === 'string' ? obj.edgeControlStyle : '';
  const rawSkin = typeof obj.arcSkin === 'string' ? obj.arcSkin : '';

  const migratedStyle: EdgeControlStyle = VALID_EDGE_CONTROL_STYLES.includes(
    rawStyle as EdgeControlStyle
  )
    ? (rawStyle as EdgeControlStyle)
    : rawStyle in LEGACY_STYLE_TO_SKIN
      ? 'orbit'
      : DEFAULT_LAUNCHER_CONFIG.edgeControlStyle;

  const migratedSkin: ArcSkinId =
    rawStyle in LEGACY_STYLE_TO_SKIN && (!rawSkin || rawSkin === DEFAULT_LAUNCHER_CONFIG.arcSkin)
      ? LEGACY_STYLE_TO_SKIN[rawStyle]
      : VALID_ARC_SKINS.includes(rawSkin as ArcSkinId)
        ? (rawSkin as ArcSkinId)
        : rawSkin in LEGACY_SKIN_MIGRATION
          ? LEGACY_SKIN_MIGRATION[rawSkin]
          : rawStyle in LEGACY_STYLE_TO_SKIN
            ? LEGACY_STYLE_TO_SKIN[rawStyle]
            : DEFAULT_LAUNCHER_CONFIG.arcSkin;

  return {
    panelSide: obj.panelSide === 'right' ? 'right' : 'left',
    auraAlignment: obj.auraAlignment === 'right' || obj.auraAlignment === 'left' ? obj.auraAlignment : 'center',
    auraPins: Array.isArray(obj.auraPins)
      ? [...new Set(obj.auraPins.filter(id => typeof id === 'string'))].slice(0, 4) : null,
    arcEnabled: typeof obj.arcEnabled === 'boolean' ? obj.arcEnabled : DEFAULT_LAUNCHER_CONFIG.arcEnabled,
    panelEnabled: typeof obj.panelEnabled === 'boolean' ? obj.panelEnabled : DEFAULT_LAUNCHER_CONFIG.panelEnabled,
    showClock: typeof obj.showClock === 'boolean' ? obj.showClock : DEFAULT_LAUNCHER_CONFIG.showClock,
    showDate: typeof obj.showDate === 'boolean' ? obj.showDate : DEFAULT_LAUNCHER_CONFIG.showDate,
    showDeviceLevels: typeof obj.showDeviceLevels === 'boolean' ? obj.showDeviceLevels : DEFAULT_LAUNCHER_CONFIG.showDeviceLevels,
    showSudoku: typeof obj.showSudoku === 'boolean' ? obj.showSudoku : DEFAULT_LAUNCHER_CONFIG.showSudoku,
    showMedia: typeof obj.showMedia === 'boolean' ? obj.showMedia : DEFAULT_LAUNCHER_CONFIG.showMedia,
    showFavorites: typeof obj.showFavorites === 'boolean' ? obj.showFavorites : DEFAULT_LAUNCHER_CONFIG.showFavorites,
    showRecent: typeof obj.showRecent === 'boolean' ? obj.showRecent : DEFAULT_LAUNCHER_CONFIG.showRecent,
    drawerRelease: obj.drawerRelease === true,
    showCategories: typeof obj.showCategories === 'boolean' ? obj.showCategories : DEFAULT_LAUNCHER_CONFIG.showCategories,
    clock12: typeof obj.clock12 === 'boolean' ? obj.clock12 : DEFAULT_LAUNCHER_CONFIG.clock12,
    handedness:
      obj.handedness === 'left' || obj.handedness === 'right' || obj.handedness === 'both'
        ? obj.handedness
        : DEFAULT_LAUNCHER_CONFIG.handedness,
    arcSkin: migratedSkin,
    edgeControlStyle: migratedStyle,
    theme:
      typeof obj.theme === 'string'
        ? VALID_THEMES.includes(obj.theme as SensuTheme)
          ? (obj.theme as SensuTheme)
          : obj.theme in LEGACY_THEME_MIGRATION
            ? LEGACY_THEME_MIGRATION[obj.theme]
            : DEFAULT_LAUNCHER_CONFIG.theme
        : DEFAULT_LAUNCHER_CONFIG.theme,
    wallpaperId:
      typeof obj.wallpaperId === 'string' && obj.wallpaperId.length > 0
        ? obj.wallpaperId
        : DEFAULT_LAUNCHER_CONFIG.wallpaperId,
    pieScale: clampNum(obj.pieScale, 0.85, 1.55, DEFAULT_LAUNCHER_CONFIG.pieScale),
    weatherEnabled:
      typeof obj.weatherEnabled === 'boolean'
        ? obj.weatherEnabled
        : DEFAULT_LAUNCHER_CONFIG.weatherEnabled,
    weatherStyle:
      obj.weatherStyle === 'ambient' || obj.weatherStyle === 'contained'
        ? obj.weatherStyle
        : DEFAULT_LAUNCHER_CONFIG.weatherStyle,
    weatherIntensity: clampNum(
      obj.weatherIntensity,
      0,
      1,
      DEFAULT_LAUNCHER_CONFIG.weatherIntensity
    ),
    deadZonePx: clampNum(obj.deadZonePx, 34, 62, DEFAULT_LAUNCHER_CONFIG.deadZonePx),
    cornerRadiusPx: clampNum(obj.cornerRadiusPx, 6, 20, DEFAULT_LAUNCHER_CONFIG.cornerRadiusPx),
    dimOpacityPct: clampNum(obj.dimOpacityPct, 10, 70, DEFAULT_LAUNCHER_CONFIG.dimOpacityPct),
    outerRingEnabled:
      typeof obj.outerRingEnabled === 'boolean'
        ? obj.outerRingEnabled
        : DEFAULT_LAUNCHER_CONFIG.outerRingEnabled,
    centerContent:
      typeof obj.centerContent === 'string' &&
      VALID_CENTER_MODES.includes(obj.centerContent as PieCenterContent)
        ? (obj.centerContent as PieCenterContent)
        : DEFAULT_LAUNCHER_CONFIG.centerContent,
    motionStyle:
      typeof obj.motionStyle === 'string' &&
      VALID_MOTION_STYLES.includes(obj.motionStyle as PieMotionStyle)
        ? (obj.motionStyle as PieMotionStyle)
        : DEFAULT_LAUNCHER_CONFIG.motionStyle,
    holdDelayMs: clampNum(obj.holdDelayMs, 300, 800, DEFAULT_LAUNCHER_CONFIG.holdDelayMs),
    subRingDwellMs: clampNum(
      obj.subRingDwellMs,
      300,
      1500,
      DEFAULT_LAUNCHER_CONFIG.subRingDwellMs
    ),
    quickActionArmMs: clampNum(
      obj.quickActionArmMs,
      120,
      400,
      DEFAULT_LAUNCHER_CONFIG.quickActionArmMs
    ),
    flickToSelect:
      typeof obj.flickToSelect === 'boolean'
        ? obj.flickToSelect
        : DEFAULT_LAUNCHER_CONFIG.flickToSelect,
    handleShape:
      typeof obj.handleShape === 'string' &&
      VALID_HANDLE_SHAPES.includes(obj.handleShape as HandleShape)
        ? (obj.handleShape as HandleShape)
        : DEFAULT_LAUNCHER_CONFIG.handleShape,
    handleLengthPx: clampNum(obj.handleLengthPx, 36, 220, DEFAULT_LAUNCHER_CONFIG.handleLengthPx),
    handleThicknessPx: clampNum(
      obj.handleThicknessPx,
      1,
      14,
      DEFAULT_LAUNCHER_CONFIG.handleThicknessPx
    ),
    handleVerticalPct: clampNum(
      obj.handleVerticalPct,
      18,
      84,
      DEFAULT_LAUNCHER_CONFIG.handleVerticalPct
    ),
    handleOpacityPct: clampNum(
      obj.handleOpacityPct,
      0,
      100,
      DEFAULT_LAUNCHER_CONFIG.handleOpacityPct
    ),
    hideEdgeInGames:
      typeof obj.hideEdgeInGames === 'boolean'
        ? obj.hideEdgeInGames
        : DEFAULT_LAUNCHER_CONFIG.hideEdgeInGames,
    hideEdgeInFullscreenMedia:
      typeof obj.hideEdgeInFullscreenMedia === 'boolean'
        ? obj.hideEdgeInFullscreenMedia
        : DEFAULT_LAUNCHER_CONFIG.hideEdgeInFullscreenMedia,
    hideEdgeInSettings:
      typeof obj.hideEdgeInSettings === 'boolean'
        ? obj.hideEdgeInSettings
        : DEFAULT_LAUNCHER_CONFIG.hideEdgeInSettings,
    excludedAppIds: Array.isArray(obj.excludedAppIds)
      ? obj.excludedAppIds.filter((x): x is string => typeof x === 'string')
      : [...DEFAULT_LAUNCHER_CONFIG.excludedAppIds],
    sliderMode:
      obj.sliderMode === 'dual' ||
      obj.sliderMode === 'brightness' ||
      obj.sliderMode === 'volume' ||
      obj.sliderMode === 'off'
        ? obj.sliderMode
        : DEFAULT_LAUNCHER_CONFIG.sliderMode,
    hapticsEnabled:
      typeof obj.hapticsEnabled === 'boolean'
        ? obj.hapticsEnabled
        : DEFAULT_LAUNCHER_CONFIG.hapticsEnabled,
    artifactEnabled:
      typeof obj.artifactEnabled === 'boolean'
        ? obj.artifactEnabled
        : DEFAULT_LAUNCHER_CONFIG.artifactEnabled,
    artifactPlacement:
      typeof obj.artifactPlacement === 'string' &&
      VALID_ARTIFACT_PLACEMENTS.includes(obj.artifactPlacement as ArtifactPlacement)
        ? (obj.artifactPlacement as ArtifactPlacement)
        : DEFAULT_LAUNCHER_CONFIG.artifactPlacement,
    artifactMorphology:
      typeof obj.artifactMorphology === 'string' &&
      VALID_MORPHOLOGIES.includes(obj.artifactMorphology as ArtifactMorphology)
        ? (obj.artifactMorphology as ArtifactMorphology)
        : DEFAULT_LAUNCHER_CONFIG.artifactMorphology,
    artifactPalette:
      typeof obj.artifactPalette === 'string' &&
      VALID_ARTIFACT_PALETTES.includes(obj.artifactPalette as ArtifactPaletteMode)
        ? (obj.artifactPalette as ArtifactPaletteMode)
        : DEFAULT_LAUNCHER_CONFIG.artifactPalette,
    artifactFluidity: clampNum(
      obj.artifactFluidity,
      0.5,
      1.5,
      DEFAULT_LAUNCHER_CONFIG.artifactFluidity
    ),
    artifactStarDensity: clampNum(
      obj.artifactStarDensity,
      0,
      1,
      DEFAULT_LAUNCHER_CONFIG.artifactStarDensity
    ),
    ring1AppIds: Array.isArray(obj.ring1AppIds)
      ? obj.ring1AppIds.filter((x): x is string => typeof x === 'string').slice(0, MAX_RING1_APPS)
      : [...DEFAULT_LAUNCHER_CONFIG.ring1AppIds],
    workRingAppIds: Array.isArray(obj.workRingAppIds)
      ? obj.workRingAppIds
          .filter((x): x is string => typeof x === 'string')
          .slice(0, MAX_SUBRING_APPS)
      : [...DEFAULT_LAUNCHER_CONFIG.workRingAppIds],
    mediaRingAppIds: Array.isArray(obj.mediaRingAppIds)
      ? obj.mediaRingAppIds
          .filter((x): x is string => typeof x === 'string')
          .slice(0, MAX_SUBRING_APPS)
      : [...DEFAULT_LAUNCHER_CONFIG.mediaRingAppIds],
    innerSlices: sanitizeInnerSlices(obj.innerSlices),
    shizukuConnected:
      typeof obj.shizukuConnected === 'boolean'
        ? obj.shizukuConnected
        : DEFAULT_LAUNCHER_CONFIG.shizukuConnected,
    outerRingActionIds: sanitizeOuterRingActionIds(obj.outerRingActionIds),
    sceneShizukuActions: sanitizeSceneShizukuActions(obj.sceneShizukuActions),
  };
}
