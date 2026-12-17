import type { SensuTheme } from '../types/launcher';
import type {
  ThemeFontVariant,
  ThemeOverlayEffect,
  ThemePalette,
  ThemeTelemetryStyle,
} from './vaneThemes';

export type ArcSkinCategory = 'core' | 'universe';
export type ArcSkinSubcategory = 'core' | 'games' | 'apps';

export type CoreArcSkinId =
  | 'graphite'
  | 'glass'
  | 'star-dust'
  | 'monolith'
  | 'faceted-aperture'
  | 'tactical-wheel'
  | 'chrono-dial';

export type UniverseArcSkinId =
  | 'pipboy'
  | 'sheikah'
  | 'cyberpunk'
  | 'omnitool'
  | 'tf141'
  | 'frostbite'
  | 'los-santos'
  | 'spatial-glass'
  | 'discord-blurple';

export type ArcSkinId = CoreArcSkinId | UniverseArcSkinId;

export type ArcSliceTopology =
  | 'segmented-wedges'
  | 'floating-nodes'
  | 'monolith-wheel'
  | 'faceted-blades'
  | 'tactical-sectors'
  | 'chrono-bezel'
  | 'terminal-bezel'
  | 'sheikah-slate'
  | 'cyber-clipped'
  | 'holo-plates'
  | 'mil-spec-brackets'
  | 'frostbite-angled'
  | 'weapon-wheel'
  | 'spatial-orbs'
  | 'squircle-cards';

export type ArcSurfaceMaterial =
  | 'graphite'
  | 'frosted-glass'
  | 'opalescent-liquid'
  | 'matte-monolith'
  | 'aperture-iris'
  | 'tactical-hull'
  | 'machined-bezel'
  | 'crt-bezel'
  | 'ancient-slate'
  | 'cyber-deck'
  | 'holo-carbon'
  | 'nvg-carbon'
  | 'frost-glass'
  | 'asphalt-wheel'
  | 'spatial-crystal'
  | 'squircle-slate';

export type ArcSliderTrackStyle =
  | 'pill-capsule'
  | 'dot-matrix'
  | 'hairline-gauge'
  | 'aperture-ribbon'
  | 'segmented-blocks'
  | 'chrono-needle'
  | 'nixie-tubes'
  | 'rune-track'
  | 'netrunner-bars'
  | 'ballistic-ticks'
  | 'dual-rail'
  | 'gta-stat-bars'
  | 'chunky-pill';

export type ArcOuterButtonShape =
  | 'arc-pills'
  | 'floating-pebbles'
  | 'flush-rim'
  | 'chamfered-badges'
  | 'bezel-keys'
  | 'diamond-frames'
  | 'squircle-badges';

/**
 * Pure structural, geometric & material definition for an Arc Skin.
 * Contains ZERO hardcoded theme colors — all colors are derived at render time
 * via resolveArcSkinSurface(skin, activeThemePalette).
 *
 * Universe Skins specify a `defaultPalette` that auto-loads when selected,
 * while remaining 100% overridable via the separate Color Palette picker.
 */
export interface ArcSkinConfig {
  id: ArcSkinId;
  name: string;
  category: ArcSkinCategory;
  subcategory: ArcSkinSubcategory;
  inspiration: string;
  tagline: string;
  /** Default color palette auto-loaded when a Universe Skin is clicked */
  defaultPalette?: SensuTheme;
  sliceTopology: ArcSliceTopology;
  surfaceMaterial: ArcSurfaceMaterial;
  sliderTrackStyle: ArcSliderTrackStyle;
  outerButtonShape: ArcOuterButtonShape;
  universeEffect: ThemeOverlayEffect;
  telemetryStyle: ThemeTelemetryStyle;
  fontVariant: ThemeFontVariant;
  wedgeGapDeg: number;
  wedgeCornerRadius: number;
  outerGapDeg: number;
  outerCornerRadius: number;
  wedgeStrokeWidth: number;
  wedgeActiveStrokeWidth: number;
  dotCount: number;
  blockCount: number;
  showRadialTicks: boolean;
  monochromeIcons: boolean;
  scrimBlurPx: number;
}

/**
 * Resolved color + material tokens produced by composing a structural ArcSkinConfig
 * with the active ThemePalette. Every single hue comes from the active Theme.
 */
export interface ResolvedArcSurface {
  skin: ArcSkinConfig;
  wedgeFill: string;
  wedgeHoverFill: string;
  wedgeSubFill: string;
  wedgeStroke: string;
  wedgeActiveStroke: string;
  dividerStroke: string;
  outerFill: string;
  outerHoverFill: string;
  outerToggleOnFill: string;
  outerToggleOnIcon: string;
  outerStroke: string;
  pivotFill: string;
  pivotStroke: string;
  pivotText: string;
  iconColor: string;
  iconHoverColor: string;
  primaryColor: string;
  secondaryColor: string;
  borderColor: string;
  glowColor: string;
  brightnessStart: string;
  brightnessEnd: string;
  volumeStart: string;
  volumeEnd: string;
  sliderTrackBg: string;
  sliderTrackBorder: string;
  hudBg: string;
  hudBorder: string;
  hudText: string;
  previewBg: string;
}

export const ARC_SKINS: Record<ArcSkinId, ArcSkinConfig> = {
  // =========================================================================
  // CORE STRUCTURAL SKINS (7)
  // =========================================================================
  graphite: {
    id: 'graphite',
    name: 'Graphite',
    category: 'core',
    subcategory: 'core',
    inspiration: 'Kinto Core',
    tagline: 'Charcoal tiles and dotted controls over a clear background',
    sliceTopology: 'segmented-wedges',
    surfaceMaterial: 'graphite',
    sliderTrackStyle: 'dot-matrix',
    outerButtonShape: 'arc-pills',
    universeEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    wedgeGapDeg: 2.8,
    outerGapDeg: 1.7,
    wedgeCornerRadius: 10,
    outerCornerRadius: 11,
    wedgeStrokeWidth: 0,
    wedgeActiveStrokeWidth: 0,
    dotCount: 32,
    blockCount: 10,
    showRadialTicks: false,
    monochromeIcons: false,
    scrimBlurPx: 0,
  },
  glass: {
    id: 'glass',
    name: 'Glass',
    category: 'core',
    subcategory: 'core',
    inspiration: 'Kinto Core',
    tagline: 'Frosted translucent capsules, soft specular rims & pill sliders',
    sliceTopology: 'segmented-wedges',
    surfaceMaterial: 'frosted-glass',
    sliderTrackStyle: 'pill-capsule',
    outerButtonShape: 'arc-pills',
    universeEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    wedgeGapDeg: 3.2,
    wedgeCornerRadius: 11,
    outerGapDeg: 3.4,
    outerCornerRadius: 12,
    wedgeStrokeWidth: 1.1,
    wedgeActiveStrokeWidth: 1.65,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: false,
    monochromeIcons: false,
    scrimBlurPx: 14,
  },

  'star-dust': {
    id: 'star-dust',
    name: 'Star-Dust',
    category: 'core',
    subcategory: 'core',
    inspiration: 'Celestial Field',
    tagline: 'Open negative space, floating circular nodes & 16-dot sliders',
    sliceTopology: 'floating-nodes',
    surfaceMaterial: 'opalescent-liquid',
    sliderTrackStyle: 'dot-matrix',
    outerButtonShape: 'floating-pebbles',
    universeEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    wedgeGapDeg: 0,
    wedgeCornerRadius: 999,
    outerGapDeg: 0,
    outerCornerRadius: 999,
    wedgeStrokeWidth: 0,
    wedgeActiveStrokeWidth: 1.2,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: false,
    monochromeIcons: false,
    scrimBlurPx: 10,
  },

  monolith: {
    id: 'monolith',
    name: 'Monolith',
    category: 'core',
    subcategory: 'core',
    inspiration: 'Precision Slab',
    tagline: 'Unified continuous slab, 1px hairline dividers & precision gauge',
    sliceTopology: 'monolith-wheel',
    surfaceMaterial: 'matte-monolith',
    sliderTrackStyle: 'hairline-gauge',
    outerButtonShape: 'flush-rim',
    universeEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    wedgeGapDeg: 0,
    wedgeCornerRadius: 2,
    outerGapDeg: 0,
    outerCornerRadius: 2,
    wedgeStrokeWidth: 1,
    wedgeActiveStrokeWidth: 1.35,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: false,
    monochromeIcons: false,
    scrimBlurPx: 6,
  },

  'faceted-aperture': {
    id: 'faceted-aperture',
    name: 'Faceted Aperture',
    category: 'core',
    subcategory: 'core',
    inspiration: 'Cinema Lens',
    tagline: 'Chamfered overlapping iris blades & angular notched ribbon sliders',
    sliceTopology: 'faceted-blades',
    surfaceMaterial: 'aperture-iris',
    sliderTrackStyle: 'aperture-ribbon',
    outerButtonShape: 'chamfered-badges',
    universeEffect: 'none',
    telemetryStyle: 'hud-slash',
    fontVariant: 'display',
    wedgeGapDeg: 2.2,
    wedgeCornerRadius: 3,
    outerGapDeg: 2.6,
    outerCornerRadius: 4,
    wedgeStrokeWidth: 1.15,
    wedgeActiveStrokeWidth: 1.85,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: false,
    monochromeIcons: false,
    scrimBlurPx: 8,
  },

  'tactical-wheel': {
    id: 'tactical-wheel',
    name: 'Tactical Wheel',
    category: 'core',
    subcategory: 'core',
    inspiration: 'Weapon Wheel',
    tagline: 'Segmented tactical sectors, target lock-on arcs & stepped blocks',
    sliceTopology: 'tactical-sectors',
    surfaceMaterial: 'tactical-hull',
    sliderTrackStyle: 'segmented-blocks',
    outerButtonShape: 'chamfered-badges',
    universeEffect: 'none',
    telemetryStyle: 'terminal-brackets',
    fontVariant: 'mono',
    wedgeGapDeg: 2.6,
    wedgeCornerRadius: 4,
    outerGapDeg: 2.8,
    outerCornerRadius: 4,
    wedgeStrokeWidth: 1.35,
    wedgeActiveStrokeWidth: 1.9,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: true,
    monochromeIcons: false,
    scrimBlurPx: 6,
  },

  'chrono-dial': {
    id: 'chrono-dial',
    name: 'Chrono Dial',
    category: 'core',
    subcategory: 'core',
    inspiration: 'Watch Ultra / OP-1',
    tagline: 'Rotary watch-bezel graduation marks & glowing sweeping needle',
    sliceTopology: 'chrono-bezel',
    surfaceMaterial: 'machined-bezel',
    sliderTrackStyle: 'chrono-needle',
    outerButtonShape: 'bezel-keys',
    universeEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'mono',
    wedgeGapDeg: 2.4,
    wedgeCornerRadius: 8,
    outerGapDeg: 2.6,
    outerCornerRadius: 8,
    wedgeStrokeWidth: 1.2,
    wedgeActiveStrokeWidth: 1.75,
    dotCount: 16,
    blockCount: 12,
    showRadialTicks: true,
    monochromeIcons: false,
    scrimBlurPx: 6,
  },

  // =========================================================================
  // GAME UNIVERSE SKINS (7) — Auto-load signature palette, fully overridable
  // =========================================================================
  pipboy: {
    id: 'pipboy',
    name: 'Pip-Boy CRT',
    category: 'universe',
    subcategory: 'games',
    inspiration: 'Fallout',
    tagline: 'Olive-gunmetal bezel with corner rivets, CRT vignette & vacuum-tube cells',
    defaultPalette: 'pipboy',
    sliceTopology: 'terminal-bezel',
    surfaceMaterial: 'crt-bezel',
    sliderTrackStyle: 'nixie-tubes',
    outerButtonShape: 'chamfered-badges',
    universeEffect: 'crt-scanlines',
    telemetryStyle: 'terminal-brackets',
    fontVariant: 'mono',
    wedgeGapDeg: 2.8,
    wedgeCornerRadius: 3,
    outerGapDeg: 3.0,
    outerCornerRadius: 3,
    wedgeStrokeWidth: 2.1,
    wedgeActiveStrokeWidth: 2.6,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: true,
    monochromeIcons: false,
    scrimBlurPx: 4,
  },

  sheikah: {
    id: 'sheikah',
    name: 'Sheikah Slate',
    category: 'universe',
    subcategory: 'games',
    inspiration: 'Zelda: BotW',
    tagline: 'Engraved stone bevels, constellation circuits, gold diamonds & rune slider',
    defaultPalette: 'sheikah',
    sliceTopology: 'sheikah-slate',
    surfaceMaterial: 'ancient-slate',
    sliderTrackStyle: 'rune-track',
    outerButtonShape: 'chamfered-badges',
    universeEffect: 'sheikah-filigree',
    telemetryStyle: 'rune-diamonds',
    fontVariant: 'display',
    wedgeGapDeg: 2.8,
    wedgeCornerRadius: 5,
    outerGapDeg: 3.0,
    outerCornerRadius: 6,
    wedgeStrokeWidth: 1.4,
    wedgeActiveStrokeWidth: 2.0,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: false,
    monochromeIcons: false,
    scrimBlurPx: 10,
  },

  cyberpunk: {
    id: 'cyberpunk',
    name: 'Night City Net',
    category: 'universe',
    subcategory: 'games',
    inspiration: 'Cyberpunk 2077',
    tagline: '45° chamfered cuts, NET.01 telemetry tags, chromatic offset & data blocks',
    defaultPalette: 'cyberpunk',
    sliceTopology: 'cyber-clipped',
    surfaceMaterial: 'cyber-deck',
    sliderTrackStyle: 'netrunner-bars',
    outerButtonShape: 'chamfered-badges',
    universeEffect: 'cyber-glitch',
    telemetryStyle: 'hud-slash',
    fontVariant: 'mono',
    wedgeGapDeg: 2.5,
    wedgeCornerRadius: 2,
    outerGapDeg: 2.8,
    outerCornerRadius: 2,
    wedgeStrokeWidth: 1.45,
    wedgeActiveStrokeWidth: 2.1,
    dotCount: 16,
    blockCount: 12,
    showRadialTicks: true,
    monochromeIcons: false,
    scrimBlurPx: 5,
  },

  omnitool: {
    id: 'omnitool',
    name: 'N7 Omni-Tool',
    category: 'universe',
    subcategory: 'games',
    inspiration: 'Mass Effect',
    tagline: 'Holographic amber grid projections, hex plate borders & N7 red/white stripe',
    defaultPalette: 'omnitool',
    sliceTopology: 'holo-plates',
    surfaceMaterial: 'holo-carbon',
    sliderTrackStyle: 'segmented-blocks',
    outerButtonShape: 'chamfered-badges',
    universeEffect: 'carbon-stripe',
    telemetryStyle: 'terminal-brackets',
    fontVariant: 'mono',
    wedgeGapDeg: 2.6,
    wedgeCornerRadius: 4,
    outerGapDeg: 2.8,
    outerCornerRadius: 4,
    wedgeStrokeWidth: 1.35,
    wedgeActiveStrokeWidth: 1.95,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: false,
    monochromeIcons: false,
    scrimBlurPx: 10,
  },

  tf141: {
    id: 'tf141',
    name: 'Tactical Uplink',
    category: 'universe',
    subcategory: 'games',
    inspiration: 'CoD: MW2 (2009)',
    tagline: 'Olive-black satellite telemetry, phosphor green uplink, oscilloscope trace & static rangefinder',
    defaultPalette: 'tf141',
    sliceTopology: 'mil-spec-brackets',
    surfaceMaterial: 'nvg-carbon',
    sliderTrackStyle: 'ballistic-ticks',
    outerButtonShape: 'chamfered-badges',
    universeEffect: 'nvg-carbon',
    telemetryStyle: 'hud-slash',
    fontVariant: 'mono',
    wedgeGapDeg: 2.2,
    wedgeCornerRadius: 1,
    outerGapDeg: 2.2,
    outerCornerRadius: 1,
    wedgeStrokeWidth: 1,
    wedgeActiveStrokeWidth: 1.25,
    dotCount: 16,
    blockCount: 16,
    showRadialTicks: true,
    monochromeIcons: true,
    scrimBlurPx: 8,
  },

  frostbite: {
    id: 'frostbite',
    name: 'Frostbite HUD',
    category: 'universe',
    subcategory: 'games',
    inspiration: 'Battlefield 3/4/2042',
    tagline: '18° slanted cyan glass, 45° objective diamonds, horizon reticle & beam sweep',
    defaultPalette: 'frostbite',
    sliceTopology: 'frostbite-angled',
    surfaceMaterial: 'frost-glass',
    sliderTrackStyle: 'dual-rail',
    outerButtonShape: 'diamond-frames',
    universeEffect: 'frost-grid',
    telemetryStyle: 'hud-slash',
    fontVariant: 'mono',
    wedgeGapDeg: 2.0,
    wedgeCornerRadius: 1,
    outerGapDeg: 2.8,
    outerCornerRadius: 1,
    wedgeStrokeWidth: 1.0,
    wedgeActiveStrokeWidth: 1.35,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: true,
    monochromeIcons: false,
    scrimBlurPx: 12,
  },

  'los-santos': {
    id: 'los-santos',
    name: 'Los Santos Wheel',
    category: 'universe',
    subcategory: 'games',
    inspiration: 'GTA V',
    tagline: '3.5px slate spokes, smoked asphalt, monochrome white icons & 5-bar stat meters',
    defaultPalette: 'los-santos',
    sliceTopology: 'weapon-wheel',
    surfaceMaterial: 'asphalt-wheel',
    sliderTrackStyle: 'gta-stat-bars',
    outerButtonShape: 'flush-rim',
    universeEffect: 'asphalt-wheel',
    telemetryStyle: 'clean',
    fontVariant: 'display',
    wedgeGapDeg: 1.2,
    wedgeCornerRadius: 2,
    outerGapDeg: 1.4,
    outerCornerRadius: 2,
    wedgeStrokeWidth: 3.5,
    wedgeActiveStrokeWidth: 3.5,
    dotCount: 16,
    blockCount: 5,
    showRadialTicks: false,
    monochromeIcons: true,
    scrimBlurPx: 12,
  },

  // =========================================================================
  // APP UNIVERSE SKINS (2)
  // =========================================================================
  'spatial-glass': {
    id: 'spatial-glass',
    name: 'Spatial Glass',
    category: 'universe',
    subcategory: 'apps',
    inspiration: 'Apple visionOS',
    tagline: 'Multi-layered frosted glass orbs, bright specular rims & pill sliders',
    defaultPalette: 'visionos',
    sliceTopology: 'spatial-orbs',
    surfaceMaterial: 'spatial-crystal',
    sliderTrackStyle: 'pill-capsule',
    outerButtonShape: 'floating-pebbles',
    universeEffect: 'spatial-specular',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    wedgeGapDeg: 3.4,
    wedgeCornerRadius: 16,
    outerGapDeg: 3.6,
    outerCornerRadius: 999,
    wedgeStrokeWidth: 1.25,
    wedgeActiveStrokeWidth: 1.8,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: false,
    monochromeIcons: false,
    scrimBlurPx: 22,
  },

  'discord-blurple': {
    id: 'discord-blurple',
    name: 'Discord Blurple',
    category: 'universe',
    subcategory: 'apps',
    inspiration: 'Discord / Steam',
    tagline: 'Rounded squircle containers, emerald status dots & chunky pills',
    defaultPalette: 'blurple',
    sliceTopology: 'squircle-cards',
    surfaceMaterial: 'squircle-slate',
    sliderTrackStyle: 'chunky-pill',
    outerButtonShape: 'squircle-badges',
    universeEffect: 'discord-pill',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    wedgeGapDeg: 3.0,
    wedgeCornerRadius: 14,
    outerGapDeg: 3.2,
    outerCornerRadius: 14,
    wedgeStrokeWidth: 1.15,
    wedgeActiveStrokeWidth: 1.85,
    dotCount: 16,
    blockCount: 10,
    showRadialTicks: false,
    monochromeIcons: false,
    scrimBlurPx: 10,
  },
};

export const CORE_ARC_SKINS: ArcSkinConfig[] = [
  ARC_SKINS.graphite,
  ARC_SKINS.glass,
  ARC_SKINS['star-dust'],
  ARC_SKINS.monolith,
  ARC_SKINS['faceted-aperture'],
  ARC_SKINS['tactical-wheel'],
  ARC_SKINS['chrono-dial'],
];

export const GAME_UNIVERSE_ARC_SKINS: ArcSkinConfig[] = [
  ARC_SKINS.pipboy,
  ARC_SKINS.sheikah,
  ARC_SKINS.cyberpunk,
  ARC_SKINS.omnitool,
  ARC_SKINS.tf141,
  ARC_SKINS.frostbite,
  ARC_SKINS['los-santos'],
];

export const APP_UNIVERSE_ARC_SKINS: ArcSkinConfig[] = [
  ARC_SKINS['spatial-glass'],
  ARC_SKINS['discord-blurple'],
];

export const UNIVERSE_ARC_SKINS: ArcSkinConfig[] = [
  ...GAME_UNIVERSE_ARC_SKINS,
  ...APP_UNIVERSE_ARC_SKINS,
];

export const ARC_SKIN_LIST: ArcSkinConfig[] = [...CORE_ARC_SKINS, ...UNIVERSE_ARC_SKINS];

export const VALID_ARC_SKINS: ArcSkinId[] = ARC_SKIN_LIST.map((s) => s.id);

export const DEFAULT_ARC_SKIN: ArcSkinId = 'graphite';

/** Maps legacy skin IDs from older saved configs onto the new 12-skin catalog. */
export const LEGACY_SKIN_MIGRATION: Record<string, ArcSkinId> = {
  blueprint: 'tactical-wheel',
  noir: 'monolith',
};

/** Maps retired Architecture IDs (moved into Core Skins) onto their exact Core Skin ID. */
export const LEGACY_STYLE_TO_SKIN: Record<string, ArcSkinId> = {
  aperture: 'faceted-aperture',
  wheel: 'tactical-wheel',
  dial: 'chrono-dial',
};

export function getArcSkinConfig(skinId: ArcSkinId | string | undefined): ArcSkinConfig {
  if (skinId && skinId in ARC_SKINS) {
    return ARC_SKINS[skinId as ArcSkinId];
  }
  if (skinId && skinId in LEGACY_SKIN_MIGRATION) {
    return ARC_SKINS[LEGACY_SKIN_MIGRATION[skinId]];
  }
  return ARC_SKINS[DEFAULT_ARC_SKIN];
}

/**
 * Resolves the active structural overlay & typography telemetry for a given Skin + Palette.
 * Universe Skins always own their structural overlay/frame/telemetry even when the user
 * overrides the Color Palette; Core Skins remain structurally clean.
 */
export function resolveEffectiveSkinAtmosphere(
  skin: ArcSkinConfig,
  palette: ThemePalette
): {
  overlayEffect: ThemeOverlayEffect;
  telemetryStyle: ThemeTelemetryStyle;
  fontVariant: ThemeFontVariant;
} {
  if (skin.category === 'universe') {
    return {
      overlayEffect: skin.universeEffect,
      telemetryStyle: skin.telemetryStyle,
      fontVariant: skin.fontVariant,
    };
  }
  return {
    overlayEffect: 'none',
    telemetryStyle:
      skin.telemetryStyle !== 'clean' ? skin.telemetryStyle : palette.atmosphere.telemetryStyle,
    fontVariant: skin.fontVariant !== 'sans' ? skin.fontVariant : palette.atmosphere.fontVariant,
  };
}

/**
 * Converts a hex color (#RGB or #RRGGBB) or rgba(...) string into an rgba() with
 * the requested alpha channel. Used so every skin material takes on the exact active Theme hue.
 */
export function withAlpha(color: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const trimmed = color.trim();
  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+)?\s*\)$/i
  );
  if (rgbaMatch) {
    return `rgba(${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}, ${clamped})`;
  }
  const hex = trimmed.replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    const r = parseInt(hex[0] + hex[0], 16);
    const g = parseInt(hex[1] + hex[1], 16);
    const b = parseInt(hex[2] + hex[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }
  return trimmed;
}

/**
 * Pure composition engine: combines a structural ArcSkinConfig with the active
 * ThemePalette so Architecture, Skin, and Color Palette are 100% decoupled and mixable.
 */
export function resolveArcSkinSurface(
  skin: ArcSkinConfig,
  palette: ThemePalette
): ResolvedArcSurface {
  const primary = palette.primary;
  const secondary = palette.secondary;
  const border = palette.border;
  const glow = palette.glow;
  const isLight = palette.isLight;

  switch (skin.surfaceMaterial) {
    // Star-Dust: Open transparent negative space + themed radial halos + 16-dot sliders
    case 'opalescent-liquid':
      return {
        skin,
        wedgeFill: 'transparent',
        wedgeHoverFill: withAlpha(primary, 0.22),
        wedgeSubFill: withAlpha(palette.surfaceTint, 0.34),
        wedgeStroke: 'transparent',
        wedgeActiveStroke: primary,
        dividerStroke: withAlpha(border, 0.24),
        outerFill: withAlpha(palette.surfaceTint, 0.56),
        outerHoverFill: withAlpha(primary, 0.34),
        outerToggleOnFill: primary,
        outerToggleOnIcon: palette.iconHoverColor,
        outerStroke: withAlpha(border, 0.48),
        pivotFill: withAlpha(palette.surfaceTint, 0.58),
        pivotStroke: withAlpha(border, 0.42),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: palette.iconHoverColor,
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: border,
        glowColor: glow,
        brightnessStart: palette.brightnessFillStart,
        brightnessEnd: primary,
        volumeStart: palette.volumeFillStart,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(border, 0.22),
        sliderTrackBorder: withAlpha(border, 0.44),
        hudBg: withAlpha(palette.hudBg, 0.78),
        hudBorder: withAlpha(border, 0.48),
        hudText: palette.hudText,
        previewBg: isLight ? '#181C24' : '#070A12',
      };

    // Monolith: Continuous solid matte slab + 1px themed hairline seams + dial-gauge
    case 'matte-monolith':
      return {
        skin,
        wedgeFill: isLight ? '#E6E9EF' : withAlpha(palette.sliceBg, 0.96),
        wedgeHoverFill: withAlpha(primary, isLight ? 0.24 : 0.28),
        wedgeSubFill: isLight ? '#EEF1F6' : withAlpha(palette.subSliceBg, 0.98),
        wedgeStroke: withAlpha(border, 0.42),
        wedgeActiveStroke: primary,
        dividerStroke: withAlpha(border, 0.36),
        outerFill: isLight ? '#DCE0E8' : withAlpha(palette.outerSliceBg, 0.95),
        outerHoverFill: withAlpha(primary, 0.30),
        outerToggleOnFill: primary,
        outerToggleOnIcon: palette.iconHoverColor,
        outerStroke: withAlpha(border, 0.38),
        pivotFill: isLight ? '#F1F3F7' : withAlpha(palette.holeBg, 0.96),
        pivotStroke: withAlpha(border, 0.44),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: isLight ? '#111318' : '#FFFFFF',
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: border,
        glowColor: glow,
        brightnessStart: palette.brightnessFillStart,
        brightnessEnd: primary,
        volumeStart: palette.volumeFillStart,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(palette.sliderChannelBg, 0.92),
        sliderTrackBorder: withAlpha(border, 0.42),
        hudBg: palette.hudBg,
        hudBorder: withAlpha(border, 0.50),
        hudText: palette.hudText,
        previewBg: isLight ? '#CBD2DC' : '#0A0D12',
      };

    // Faceted Aperture: Anodized camera-iris blades + sharp high-contrast edges
    case 'aperture-iris':
      return {
        skin,
        wedgeFill: withAlpha(palette.sliceBg, isLight ? 0.94 : 0.88),
        wedgeHoverFill: withAlpha(primary, 0.86),
        wedgeSubFill: withAlpha(palette.subSliceBg, 0.94),
        wedgeStroke: withAlpha(border, 0.58),
        wedgeActiveStroke: palette.activeBorder,
        dividerStroke: withAlpha(border, 0.40),
        outerFill: withAlpha(palette.outerSliceBg, 0.86),
        outerHoverFill: withAlpha(primary, 0.84),
        outerToggleOnFill: secondary,
        outerToggleOnIcon: palette.toggleOnIcon,
        outerStroke: withAlpha(border, 0.54),
        pivotFill: withAlpha(palette.holeBg, 0.94),
        pivotStroke: withAlpha(border, 0.62),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: palette.iconHoverColor,
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: border,
        glowColor: glow,
        brightnessStart: palette.brightnessFillStart,
        brightnessEnd: primary,
        volumeStart: palette.volumeFillStart,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(palette.sliderChannelBg, 0.92),
        sliderTrackBorder: withAlpha(border, 0.56),
        hudBg: withAlpha(palette.hudBg, 0.92),
        hudBorder: withAlpha(border, 0.60),
        hudText: palette.hudText,
        previewBg: isLight ? '#CFD6E0' : '#070A10',
      };

    // Tactical Wheel: High-clarity weapon-wheel sectors + target lock-on borders
    case 'tactical-hull':
      return {
        skin,
        wedgeFill: withAlpha(palette.sliceBg, isLight ? 0.92 : 0.84),
        wedgeHoverFill: withAlpha(primary, 0.34),
        wedgeSubFill: withAlpha(palette.subSliceBg, 0.90),
        wedgeStroke: withAlpha(border, 0.72),
        wedgeActiveStroke: primary,
        dividerStroke: withAlpha(border, 0.54),
        outerFill: withAlpha(palette.outerSliceBg, 0.80),
        outerHoverFill: withAlpha(primary, 0.36),
        outerToggleOnFill: primary,
        outerToggleOnIcon: palette.iconHoverColor,
        outerStroke: withAlpha(border, 0.68),
        pivotFill: withAlpha(palette.holeBg, 0.90),
        pivotStroke: withAlpha(border, 0.76),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: isLight ? '#111318' : '#FFFFFF',
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: border,
        glowColor: glow,
        brightnessStart: primary,
        brightnessEnd: palette.brightnessFillEnd,
        volumeStart: secondary,
        volumeEnd: palette.volumeFillEnd,
        sliderTrackBg: withAlpha(palette.sliderChannelBg, 0.90),
        sliderTrackBorder: withAlpha(border, 0.68),
        hudBg: withAlpha(palette.hudBg, 0.92),
        hudBorder: withAlpha(border, 0.72),
        hudText: palette.hudText,
        previewBg: isLight ? '#C6CED9' : '#060B14',
      };

    // Chrono Dial: Machined watch bezel surface + calibrated graduation ticks
    case 'machined-bezel':
      return {
        skin,
        wedgeFill: withAlpha(palette.sliceBg, isLight ? 0.95 : 0.90),
        wedgeHoverFill: withAlpha(primary, isLight ? 0.86 : 0.82),
        wedgeSubFill: withAlpha(palette.subSliceBg, 0.95),
        wedgeStroke: withAlpha(border, 0.54),
        wedgeActiveStroke: primary,
        dividerStroke: withAlpha(border, 0.38),
        outerFill: withAlpha(palette.outerSliceBg, 0.90),
        outerHoverFill: withAlpha(primary, 0.84),
        outerToggleOnFill: secondary,
        outerToggleOnIcon: palette.toggleOnIcon,
        outerStroke: withAlpha(border, 0.50),
        pivotFill: withAlpha(palette.holeBg, 0.95),
        pivotStroke: withAlpha(border, 0.64),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: palette.iconHoverColor,
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: border,
        glowColor: glow,
        brightnessStart: palette.brightnessFillStart,
        brightnessEnd: primary,
        volumeStart: palette.volumeFillStart,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(palette.sliderChannelBg, 0.92),
        sliderTrackBorder: withAlpha(border, 0.56),
        hudBg: withAlpha(palette.hudBg, 0.94),
        hudBorder: withAlpha(border, 0.60),
        hudText: palette.hudText,
        previewBg: isLight ? '#D4D9E2' : '#080B12',
      };

    // Pip-Boy CRT: Recessed dark terminal bezel + bright phosphor border + Nixie tubes
    case 'crt-bezel':
      return {
        skin,
        wedgeFill: withAlpha(palette.surfaceTint, 0.92),
        wedgeHoverFill: withAlpha(primary, 0.28),
        wedgeSubFill: withAlpha(palette.subSliceBg, 0.96),
        wedgeStroke: withAlpha(primary, 0.82),
        wedgeActiveStroke: primary,
        dividerStroke: withAlpha(primary, 0.56),
        outerFill: withAlpha(palette.outerSliceBg, 0.92),
        outerHoverFill: withAlpha(primary, 0.34),
        outerToggleOnFill: primary,
        outerToggleOnIcon: '#041208',
        outerStroke: withAlpha(primary, 0.74),
        pivotFill: withAlpha(palette.holeBg, 0.96),
        pivotStroke: withAlpha(primary, 0.88),
        pivotText: primary,
        iconColor: primary,
        iconHoverColor: '#FFFFFF',
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: primary,
        glowColor: withAlpha(primary, 0.55),
        brightnessStart: primary,
        brightnessEnd: palette.brightnessFillEnd,
        volumeStart: secondary,
        volumeEnd: palette.volumeFillEnd,
        sliderTrackBg: withAlpha(palette.holeBg, 0.96),
        sliderTrackBorder: withAlpha(primary, 0.78),
        hudBg: withAlpha(palette.hudBg, 0.96),
        hudBorder: withAlpha(primary, 0.85),
        hudText: primary,
        previewBg: '#040F08',
      };

    // Sheikah Slate: Dark engraved obsidian-stone wedges + luminous cyan/amber seams
    case 'ancient-slate':
      return {
        skin,
        wedgeFill: withAlpha(palette.sliceBg, 0.92),
        wedgeHoverFill: withAlpha(secondary, 0.28),
        wedgeSubFill: withAlpha(palette.subSliceBg, 0.95),
        wedgeStroke: withAlpha(primary, 0.64),
        wedgeActiveStroke: secondary,
        dividerStroke: withAlpha(primary, 0.42),
        outerFill: withAlpha(palette.outerSliceBg, 0.90),
        outerHoverFill: withAlpha(secondary, 0.32),
        outerToggleOnFill: secondary,
        outerToggleOnIcon: '#140D04',
        outerStroke: withAlpha(primary, 0.58),
        pivotFill: withAlpha(palette.holeBg, 0.94),
        pivotStroke: withAlpha(primary, 0.72),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: secondary,
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: primary,
        glowColor: glow,
        brightnessStart: palette.brightnessFillStart,
        brightnessEnd: primary,
        volumeStart: palette.volumeFillStart,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(palette.sliderChannelBg, 0.94),
        sliderTrackBorder: withAlpha(primary, 0.62),
        hudBg: withAlpha(palette.hudBg, 0.94),
        hudBorder: withAlpha(primary, 0.68),
        hudText: palette.hudText,
        previewBg: '#07101B',
      };

    // Night City Net: Clipped dark netrunner deck + electric primary/secondary chromatic strokes
    case 'cyber-deck':
      return {
        skin,
        wedgeFill: withAlpha(palette.sliceBg, 0.93),
        wedgeHoverFill: withAlpha(primary, 0.24),
        wedgeSubFill: withAlpha(palette.subSliceBg, 0.96),
        wedgeStroke: withAlpha(secondary, 0.72),
        wedgeActiveStroke: primary,
        dividerStroke: withAlpha(secondary, 0.48),
        outerFill: withAlpha(palette.outerSliceBg, 0.92),
        outerHoverFill: withAlpha(primary, 0.28),
        outerToggleOnFill: secondary,
        outerToggleOnIcon: '#FFFFFF',
        outerStroke: withAlpha(secondary, 0.68),
        pivotFill: withAlpha(palette.holeBg, 0.96),
        pivotStroke: withAlpha(primary, 0.80),
        pivotText: primary,
        iconColor: palette.iconColor,
        iconHoverColor: primary,
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: secondary,
        glowColor: glow,
        brightnessStart: primary,
        brightnessEnd: palette.brightnessFillEnd,
        volumeStart: secondary,
        volumeEnd: palette.volumeFillEnd,
        sliderTrackBg: withAlpha(palette.holeBg, 0.95),
        sliderTrackBorder: withAlpha(secondary, 0.70),
        hudBg: withAlpha(palette.hudBg, 0.96),
        hudBorder: primary,
        hudText: primary,
        previewBg: '#0B0715',
      };

    // N7 Omni-Tool: Translucent holographic tactical carbon plates + triple-stripe rim
    case 'holo-carbon':
      return {
        skin,
        wedgeFill: withAlpha(palette.surfaceTint, 0.78),
        wedgeHoverFill: withAlpha(primary, 0.34),
        wedgeSubFill: withAlpha(palette.subSliceBg, 0.86),
        wedgeStroke: withAlpha(primary, 0.74),
        wedgeActiveStroke: palette.activeBorder,
        dividerStroke: withAlpha(primary, 0.46),
        outerFill: withAlpha(palette.outerSliceBg, 0.76),
        outerHoverFill: withAlpha(primary, 0.38),
        outerToggleOnFill: primary,
        outerToggleOnIcon: palette.iconHoverColor,
        outerStroke: withAlpha(primary, 0.68),
        pivotFill: withAlpha(palette.holeBg, 0.86),
        pivotStroke: withAlpha(primary, 0.76),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: '#FFFFFF',
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: primary,
        glowColor: glow,
        brightnessStart: palette.brightnessFillStart,
        brightnessEnd: primary,
        volumeStart: palette.volumeFillStart,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(palette.surfaceTint, 0.82),
        sliderTrackBorder: withAlpha(primary, 0.68),
        hudBg: withAlpha(palette.hudBg, 0.90),
        hudBorder: withAlpha(primary, 0.76),
        hudText: palette.hudText,
        previewBg: '#120804',
      };

    // Tactical Uplink (2009 CoD: MW2): Deep olive-black surfaces + dusty tan seams + razor-sharp phosphor green highlights
    case 'nvg-carbon':
      return {
        skin,
        wedgeFill: withAlpha(palette.sliceBg, 0.88),
        wedgeHoverFill: withAlpha(primary, 0.20),
        wedgeSubFill: withAlpha(secondary, 0.30),
        wedgeStroke: withAlpha(border, 0.28),
        wedgeActiveStroke: palette.activeBorder,
        dividerStroke: withAlpha(border, 0.28),
        outerFill: withAlpha(palette.outerSliceBg, 0.88),
        outerHoverFill: withAlpha(primary, 0.20),
        outerToggleOnFill: withAlpha(secondary, 0.36),
        outerToggleOnIcon: palette.toggleOnIcon,
        outerStroke: withAlpha(border, 0.28),
        pivotFill: withAlpha(palette.holeBg, 0.92),
        pivotStroke: withAlpha(border, 0.28),
        pivotText: primary,
        iconColor: palette.iconColor,
        iconHoverColor: palette.iconHoverColor,
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: border,
        glowColor: glow,
        brightnessStart: primary,
        brightnessEnd: primary,
        volumeStart: primary,
        volumeEnd: primary,
        sliderTrackBg: withAlpha(palette.sliderChannelBg, 0.88),
        sliderTrackBorder: withAlpha(border, 0.28),
        hudBg: withAlpha(palette.hudBg, 0.92),
        hudBorder: withAlpha(border, 0.28),
        hudText: palette.hudText,
        previewBg: '#0E120C',
      };

    // Frostbite HUD (Battlefield 3/4/2042): Slate-blue tactical glass + 1px icy-cyan borders + squad-amber toggles + electric cyan focus
    case 'frost-glass':
      return {
        skin,
        wedgeFill: withAlpha(palette.sliceBg, isLight ? 0.84 : 0.78),
        wedgeHoverFill: withAlpha(primary, 0.26),
        wedgeSubFill: withAlpha(secondary, 0.28),
        wedgeStroke: withAlpha(primary, 0.35),
        wedgeActiveStroke: palette.activeBorder,
        dividerStroke: withAlpha(primary, 0.35),
        outerFill: withAlpha(palette.outerSliceBg, 0.78),
        outerHoverFill: withAlpha(primary, 0.26),
        outerToggleOnFill: withAlpha(secondary, 0.28),
        outerToggleOnIcon: palette.toggleOnIcon,
        outerStroke: withAlpha(primary, 0.52),
        pivotFill: withAlpha(palette.holeBg, 0.84),
        pivotStroke: withAlpha(primary, 0.45),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: '#FFFFFF',
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: primary,
        glowColor: withAlpha(primary, 0.55),
        brightnessStart: primary,
        brightnessEnd: secondary,
        volumeStart: primary,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(palette.sliderChannelBg, 0.76),
        sliderTrackBorder: withAlpha(primary, 0.48),
        hudBg: withAlpha(palette.hudBg, 0.88),
        hudBorder: withAlpha(primary, 0.38),
        hudText: palette.hudText,
        previewBg: '#060E18',
      };

    // Los Santos Wheel (GTA V): Deep smoked asphalt + thick 3.5px #0B0D10 spokes + pure-white icons + solid protagonist toggles
    case 'asphalt-wheel':
      return {
        skin,
        wedgeFill: withAlpha(palette.sliceBg, 0.88),
        wedgeHoverFill: 'rgba(255, 255, 255, 0.16)',
        wedgeSubFill: withAlpha(palette.subSliceBg, 0.94),
        wedgeStroke: palette.sliceBorder,
        wedgeActiveStroke: primary,
        dividerStroke: palette.sliceBorder,
        outerFill: withAlpha(palette.outerSliceBg, 0.88),
        outerHoverFill: 'rgba(255, 255, 255, 0.16)',
        outerToggleOnFill: primary,
        outerToggleOnIcon: '#0B0D10',
        outerStroke: palette.sliceBorder,
        pivotFill: withAlpha(palette.holeBg, 0.92),
        pivotStroke: palette.sliceBorder,
        pivotText: '#FFFFFF',
        iconColor: '#FFFFFF',
        iconHoverColor: '#FFFFFF',
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: border,
        glowColor: glow,
        brightnessStart: '#FFFFFF',
        brightnessEnd: '#FFFFFF',
        volumeStart: '#FFFFFF',
        volumeEnd: '#FFFFFF',
        sliderTrackBg: withAlpha(palette.sliderChannelBg, 0.92),
        sliderTrackBorder: palette.sliceBorder,
        hudBg: withAlpha(palette.hudBg, 0.85),
        hudBorder: 'transparent',
        hudText: '#FFFFFF',
        previewBg: '#0B0D10',
      };

    // Spatial Glass (visionOS): Multi-layered translucent crystal orbs + luminous white specular rims
    case 'spatial-crystal':
      return {
        skin,
        wedgeFill: withAlpha(palette.surfaceTint, isLight ? 0.62 : 0.42),
        wedgeHoverFill: withAlpha(primary, isLight ? 0.86 : 0.78),
        wedgeSubFill: withAlpha(palette.surfaceTint, 0.54),
        wedgeStroke: 'rgba(255, 255, 255, 0.56)',
        wedgeActiveStroke: '#FFFFFF',
        dividerStroke: 'rgba(255, 255, 255, 0.28)',
        outerFill: withAlpha(palette.surfaceTint, 0.46),
        outerHoverFill: withAlpha(primary, 0.80),
        outerToggleOnFill: primary,
        outerToggleOnIcon: palette.iconHoverColor,
        outerStroke: 'rgba(255, 255, 255, 0.52)',
        pivotFill: withAlpha(palette.surfaceTint, 0.52),
        pivotStroke: 'rgba(255, 255, 255, 0.58)',
        pivotText: '#FFFFFF',
        iconColor: '#FFFFFF',
        iconHoverColor: palette.iconHoverColor,
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: 'rgba(255, 255, 255, 0.64)',
        glowColor: withAlpha(primary, 0.45),
        brightnessStart: palette.brightnessFillStart,
        brightnessEnd: primary,
        volumeStart: palette.volumeFillStart,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(palette.surfaceTint, 0.48),
        sliderTrackBorder: 'rgba(255, 255, 255, 0.58)',
        hudBg: withAlpha(palette.hudBg, 0.72),
        hudBorder: 'rgba(255, 255, 255, 0.54)',
        hudText: '#FFFFFF',
        previewBg: isLight ? '#C8D3E4' : '#121A2B',
      };

    // Discord Blurple: Soft charcoal squircle containers + emerald/blurple status pills
    case 'squircle-slate':
      return {
        skin,
        wedgeFill: isLight ? '#E6E9F0' : withAlpha(palette.sliceBg, 0.95),
        wedgeHoverFill: primary,
        wedgeSubFill: isLight ? '#EEF1F7' : withAlpha(palette.subSliceBg, 0.97),
        wedgeStroke: withAlpha(border, 0.44),
        wedgeActiveStroke: palette.activeBorder,
        dividerStroke: withAlpha(border, 0.30),
        outerFill: isLight ? '#DCE0E8' : withAlpha(palette.outerSliceBg, 0.94),
        outerHoverFill: primary,
        outerToggleOnFill: secondary,
        outerToggleOnIcon: '#FFFFFF',
        outerStroke: withAlpha(border, 0.40),
        pivotFill: isLight ? '#F1F3F8' : withAlpha(palette.holeBg, 0.96),
        pivotStroke: withAlpha(border, 0.48),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: palette.iconHoverColor,
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: border,
        glowColor: glow,
        brightnessStart: palette.brightnessFillStart,
        brightnessEnd: primary,
        volumeStart: palette.volumeFillStart,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(palette.sliderChannelBg, 0.95),
        sliderTrackBorder: withAlpha(border, 0.46),
        hudBg: withAlpha(palette.hudBg, 0.96),
        hudBorder: withAlpha(border, 0.56),
        hudText: palette.hudText,
        previewBg: isLight ? '#CFD4DF' : '#141518',
      };

    case 'graphite': {
      const accent = palette.graphiteAccent ?? primary;
      return {
        skin, primaryColor: accent, secondaryColor: accent,
        wedgeFill: 'rgba(33,35,41,.97)', wedgeSubFill: '#23262C', wedgeHoverFill: accent,
        outerFill: 'rgba(26,28,34,.96)', outerToggleOnFill: '#F7F8FA', outerToggleOnIcon: '#17191E',
        outerHoverFill: accent, iconColor: '#F8F9FB',
        iconHoverColor: palette.graphiteAccent ? '#FFFFFF' : palette.iconHoverColor,
        pivotFill: 'rgba(15,17,21,.98)', pivotText: '#FFFFFF', pivotStroke: 'transparent',
        wedgeActiveStroke: 'transparent', wedgeStroke: 'transparent', outerStroke: 'transparent',
        dividerStroke: 'transparent', borderColor: '#AAAAAF', glowColor: 'transparent',
        brightnessStart: '#FFFFFF', volumeStart: '#FFFFFF', brightnessEnd: '#FFFFFF', volumeEnd: '#FFFFFF',
        sliderTrackBg: '#101217', sliderTrackBorder: 'transparent',
        hudBg: '#FAFAFA', hudText: '#14161A', hudBorder: 'transparent', previewBg: '#080C16',
      };
    }
    // Glass: Frosted translucent tinted glass capsules + themed specular rim + pill sliders
    case 'frosted-glass':
    default:
      return {
        skin,
        wedgeFill: withAlpha(palette.surfaceTint, isLight ? 0.84 : 0.64),
        wedgeHoverFill: withAlpha(primary, isLight ? 0.88 : 0.82),
        wedgeSubFill: withAlpha(palette.surfaceTint, isLight ? 0.90 : 0.74),
        wedgeStroke: withAlpha(border, 0.48),
        wedgeActiveStroke: palette.activeBorder,
        dividerStroke: withAlpha(border, 0.28),
        outerFill: withAlpha(palette.surfaceTint, isLight ? 0.80 : 0.56),
        outerHoverFill: withAlpha(primary, 0.82),
        outerToggleOnFill: secondary,
        outerToggleOnIcon: palette.toggleOnIcon,
        outerStroke: withAlpha(border, 0.44),
        pivotFill: withAlpha(palette.surfaceTint, isLight ? 0.88 : 0.72),
        pivotStroke: withAlpha(border, 0.50),
        pivotText: palette.holeText,
        iconColor: palette.iconColor,
        iconHoverColor: palette.iconHoverColor,
        primaryColor: primary,
        secondaryColor: secondary,
        borderColor: border,
        glowColor: glow,
        brightnessStart: palette.brightnessFillStart,
        brightnessEnd: primary,
        volumeStart: palette.volumeFillStart,
        volumeEnd: secondary,
        sliderTrackBg: withAlpha(palette.surfaceTint, 0.76),
        sliderTrackBorder: withAlpha(border, 0.48),
        hudBg: withAlpha(palette.hudBg, 0.82),
        hudBorder: withAlpha(border, 0.52),
        hudText: palette.hudText,
        previewBg: isLight ? '#D4DAE4' : '#080C16',
      };
  }
}

export interface DotMatrixPointSpec {
  index: number;
  frac: number;
  lit: boolean;
  isFrontier: boolean;
  radiusPx: number;
  opacity: number;
}

/**
 * Pure graduated 16-dot calculator for Star-Dust curved & vertical sliders.
 * Dots scale smoothly upward and illuminate strictly up to the current level.
 */
export function computeDotMatrixDots(
  value: number,
  dotCount = 16,
  compact = false
): DotMatrixPointSpec[] {
  const clamped = Math.max(0, Math.min(1, value));
  const count = Math.max(2, dotCount);
  const litExact = clamped * (count - 1);
  const frontierIdx = Math.round(litExact);

  return Array.from({ length: count }, (_, index) => {
    const frac = index / (count - 1);
    const lit = clamped > 0.015 && index <= frontierIdx;
    const isFrontier = lit && index === frontierIdx;
    const progressAlongLit = lit && frontierIdx > 0 ? index / frontierIdx : lit ? 1 : 0;

    const baseR = compact ? 1.3 : 1.8;
    const litMinR = compact ? 1.9 : 2.5;
    const litMaxR = compact ? 3.2 : 4.4;
    const frontierBonus = compact ? 0.55 : 0.85;

    const radiusPx = lit
      ? litMinR + progressAlongLit * (litMaxR - litMinR) + (isFrontier ? frontierBonus : 0)
      : baseR;

    const opacity = isFrontier ? 1 : lit ? 0.62 + progressAlongLit * 0.36 : 0.24;

    return {
      index,
      frac,
      lit,
      isFrontier,
      radiusPx,
      opacity,
    };
  });
}

export interface SegmentedBlockSpec {
  index: number;
  startFrac: number;
  endFrac: number;
  lit: boolean;
}

/**
 * Pure discrete block calculator for Tactical Wheel, Pip-Boy Nixie Tubes & Netrunner data-bar sliders.
 */
export function computeSegmentedBlocks(
  value: number,
  blockCount = 10,
  gapRatio = 0.22
): SegmentedBlockSpec[] {
  const clamped = Math.max(0, Math.min(1, value));
  const count = Math.max(2, blockCount);
  const step = 1 / count;
  const gap = step * gapRatio;
  const litBlocks = Math.round(clamped * count);

  return Array.from({ length: count }, (_, index) => {
    const startFrac = index * step + gap * 0.5;
    const endFrac = (index + 1) * step - gap * 0.5;
    return {
      index,
      startFrac,
      endFrac,
      lit: clamped > 0.015 && index < litBlocks,
    };
  });
}

/**
 * Pure mechanical motion specification for Tactical Uplink (2009 CoD: MW2).
 * Zero-overshoot cubic-bezier(0.16, 1, 0.3, 1) lock-on, 60ms instant collapse,
 * 0ms border snap + 45ms radial detent, 90ms double-blink, 90ms banner wipe,
 * 40ms CRT flash, 2Hz cancel strobe, 50ms oscilloscope radio-chatter spike burst,
 * and completely steady static rangefinder tracks (idleDriftDeg: 0).
 */
export const MW2_TF141_MOTION = {
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  innerRingDelayMs: 0,
  outerRingDelayMs: 25,
  sliderArcDelayMs: 40,
  ringExpandMs: 85,
  totalLockOnMs: 110,
  compassSpinDeg: 20,
  compassSpinMs: 120,
  collapseMs: 60,
  collapseScale: 0.94,
  hoverBorderSnapMs: 0,
  hoverDetentPx: 2.5,
  hoverDetentMs: 45,
  hoverGlowExitMs: 140,
  toggleDoubleBlinkMs: 90,
  bannerWipeMs: 90,
  bannerTextFlashMs: 40,
  bannerTextFlashBrightness: 1.3,
  cancelStrobeHz: 2,
  cancelReticleColor: '#F9BFB4',
  idleDriftDeg: 0,
  idleDriftIntervalMs: 0,
  oscilloscopeBurstMs: 50,
  phosphorBloomShadow: '0 0 8px rgba(163, 230, 53, 0.45)',
} as const;

/**
 * Generates a crisp 2009 MW2 satellite-uplink oscilloscope SVG polyline points string.
 * - `idle`: flat baseline with a tight rhythmic sonar/heartbeat blip in the center.
 * - `burst`: jagged vertical radio-chatter spikes seeded deterministically for 50ms activity bursts.
 */
export function buildTacticalOscilloscopePoints(
  mode: 'idle' | 'burst',
  seed: number = 0,
  width: number = 180,
  height: number = 12
): string {
  const midY = height * 0.56;
  if (mode === 'idle') {
    const cx = width * 0.5;
    const pts: [number, number][] = [
      [0, midY],
      [cx - 22, midY],
      [cx - 16, midY],
      [cx - 12, midY - height * 0.14],
      [cx - 9, midY],
      [cx - 5, midY + height * 0.16],
      [cx - 2, midY - height * 0.42],
      [cx + 1.5, midY + height * 0.28],
      [cx + 5, midY],
      [cx + 10, midY - height * 0.12],
      [cx + 14, midY],
      [width, midY],
    ];
    return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  }

  // Jagged radio-chatter vertical spikes across the trace
  const steps = 28;
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * width;
    if (i === 0 || i === steps) {
      pts.push([x, midY]);
      continue;
    }
    // Envelope keeps edges anchored cleanly while bursting spikes through the middle
    const env = Math.sin(t * Math.PI);
    const hash = Math.sin((i + 1) * 19.37 + (seed + 1) * 7.13) * 43758.5453;
    const frac = hash - Math.floor(hash);
    const sign = i % 2 === 0 ? -1 : 1;
    const amp = (0.28 + frac * 0.72) * env * (height * 0.48);
    const y = Math.max(0.8, Math.min(height - 0.8, midY + sign * amp));
    pts.push([x, y]);
  }
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

/**
 * Pure mechanical motion specification for Frostbite HUD (Battlefield 3 / 4 / 2042).
 * Anamorphic beam sweep open (110ms), 20ms border-lead glass fade, 3px vector hover slide (50ms),
 * 35ms vertical text scan-wipe, and 18° slanted parallelogram sector framing.
 */
export const FROSTBITE_HUD_MOTION = {
  easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)',
  openMs: 110,
  borderLeadMs: 20,
  hoverSlidePx: 3,
  hoverSlideMs: 50,
  textScanWipeMs: 35,
  slantDeg: 18,
  cancelAccentColor: '#EF4444',
  lensFlareShadow: '0 0 16px rgba(56, 189, 248, 0.55)',
} as const;

/**
 * Pure mechanical motion specification for Los Santos Wheel (GTA V).
 * Instant 75ms weapon-wheel pop (0.92 -> 1.0), 0ms outer arc rim snap,
 * 1.04x subtle wedge pop (40ms), 3.5px solid #0B0D10 radial spokes, and 5-segment 20% stat bars.
 */
export const LOS_SANTOS_MOTION = {
  easing: 'cubic-bezier(0.18, 1, 0.3, 1)',
  openPopMs: 75,
  openPopScaleFrom: 0.92,
  hoverRimSnapMs: 0,
  hoverPopScale: 1.04,
  hoverPopMs: 40,
  spokeWidthPx: 3.5,
  outerArcRimPx: 3,
  statSegments: 5,
  protagonistColors: ['#3B82F6', '#22C55E', '#F97316'] as const,
  backdropFilter: 'blur(12px) saturate(0.35) contrast(1.15) brightness(0.75)',
} as const;


