import type { EdgeControlStyle, SensuTheme, WallpaperOption } from '../types/launcher';

export type ThemeCategory = 'games' | 'apps' | 'signature';

export type ThemeVisualMotif =
  | 'default'
  | 'phosphor-crt'
  | 'velvet-slash'
  | 'sheikah-rune'
  | 'cyber-deck'
  | 'holo-deck'
  | 'nvg-tac'
  | 'frost-hud'
  | 'ls-wheel'
  | 'studio-te'
  | 'vision-glass'
  | 'gaming-os';

export type ThemeOverlayEffect =
  | 'none'
  | 'crt-scanlines'
  | 'sheikah-filigree'
  | 'cyber-glitch'
  | 'carbon-stripe'
  | 'nvg-carbon'
  | 'frost-grid'
  | 'asphalt-wheel'
  | 'spatial-specular'
  | 'discord-pill';

export type ThemeTelemetryStyle =
  | 'clean'
  | 'terminal-brackets'
  | 'rune-diamonds'
  | 'hud-slash';

export type ThemeFontVariant = 'sans' | 'mono' | 'display';

export interface ThemeAtmosphere {
  overlayEffect: ThemeOverlayEffect;
  telemetryStyle: ThemeTelemetryStyle;
  fontVariant: ThemeFontVariant;
  /** [primaryHex, secondaryHex, coreGlowHex] used to tint AURA orb & star-dust specks */
  auraParticlePalette: [string, string, string];
}

export interface VaneStyleMeta {
  id: EdgeControlStyle;
  label: string;
  shortSub: string;
  detail: string;
  inspiration: string;
}

export interface VaneThemeMeta {
  id: SensuTheme;
  label: string;
  category: ThemeCategory;
  inspiration: string;
  shortDesc: string;
  detail: string;
  swatch: string;
  accent: string;
  secondarySwatch: string;
  /** Optional recommended Arc layout when previewing or pairing */
  featuredStyle: EdgeControlStyle;
  atmosphere: ThemeAtmosphere;
}

export interface ThemePalette {
  // Canonical decoupled theme tokens consumed by every Arc Skin & Arc Layout
  primary: string;
  graphiteAccent?: string;
  secondary: string;
  surfaceTint: string;
  border: string;
  borderMuted: string;
  glow: string;
  atmosphere: ThemeAtmosphere;

  // Derived semantic palette slots
  sliceBg: string;
  sliceHoverBg: string;
  outerSliceBg: string;
  toggleOnBg: string;
  toggleOnIcon: string;
  subSliceBg: string;
  sliceBorder: string;
  activeBorder: string;
  holeBg: string;
  holeText: string;
  iconColor: string;
  iconHoverColor: string;
  sliderTrack: string;
  sliderChannelBg: string;
  sliderChannelBorder: string;
  brightnessFill: string;
  brightnessFillStart: string;
  brightnessFillEnd: string;
  volumeFill: string;
  volumeFillStart: string;
  volumeFillEnd: string;
  dotHeadColor: string;
  hudBg: string;
  hudText: string;
  hudBorder: string;
  railStroke: string;
  tetherColor: string;
  secondaryAccent: string;
  glowColor: string;
  motif: ThemeVisualMotif;
  isLight: boolean;
  monoHud: boolean;
  gapDeg: number;
  cornerBias: number;
  noirMode: boolean;
  dotMatrixSlider: boolean;
  blurBg: boolean;
}

export const DEFAULT_ARC_THEME: SensuTheme = 'opalescent';

/**
 * Maps legacy structural theme IDs ('dot', 'glass', 'monolith', 'noir') from
 * older saved configs to their closest pure color-palette Signature theme.
 */
export const LEGACY_THEME_MIGRATION: Record<string, SensuTheme> = {
  dot: 'obsidian-ice',
  glass: 'opalescent',
  monolith: 'solar-amber',
  noir: 'obsidian-ice',
};

export const VANE_STYLE_CATALOG: VaneStyleMeta[] = [
  {
    id: 'orbit',
    label: 'Kinetic Orbit',
    shortSub: 'Radial semi-circular fan',
    detail: 'Inner pie ring, concentric outer button arc & curved outer sliders radiating from the screen edge',
    inspiration: 'Radial Edge Arc',
  },
  {
    id: 'spine',
    label: 'Curved Spine',
    shortSub: 'Vertical bezel ribbon',
    detail: 'Vertical stack of slice nodes along the bezel with parallel vertical slider capsules & floating outer column',
    inspiration: 'Vertical Bezel',
  },
];

export const THEME_ATMOSPHERES: Record<SensuTheme, ThemeAtmosphere> = {
  // Games
  pipboy: {
    overlayEffect: 'crt-scanlines',
    telemetryStyle: 'terminal-brackets',
    fontVariant: 'mono',
    auraParticlePalette: ['#39FF88', '#16A34A', '#B7FFD3'],
  },
  phantom: {
    overlayEffect: 'none',
    telemetryStyle: 'hud-slash',
    fontVariant: 'display',
    auraParticlePalette: ['#E60012', '#FACC15', '#FFE4E6'],
  },
  sheikah: {
    overlayEffect: 'sheikah-filigree',
    telemetryStyle: 'rune-diamonds',
    fontVariant: 'display',
    auraParticlePalette: ['#22D3EE', '#F59E0B', '#CFFAFE'],
  },
  cyberpunk: {
    overlayEffect: 'cyber-glitch',
    telemetryStyle: 'hud-slash',
    fontVariant: 'mono',
    auraParticlePalette: ['#FCEE0A', '#FF2A6D', '#22D3EE'],
  },
  omnitool: {
    overlayEffect: 'carbon-stripe',
    telemetryStyle: 'terminal-brackets',
    fontVariant: 'mono',
    auraParticlePalette: ['#FF7A00', '#EF4444', '#FFE0B2'],
  },
  tf141: {
    overlayEffect: 'nvg-carbon',
    telemetryStyle: 'hud-slash',
    fontVariant: 'mono',
    auraParticlePalette: ['#A3E635', '#76B900', '#E4F5C8'],
  },
  frostbite: {
    overlayEffect: 'frost-grid',
    telemetryStyle: 'hud-slash',
    fontVariant: 'mono',
    auraParticlePalette: ['#38BDF8', '#F97316', '#7DD3FC'],
  },
  'los-santos': {
    overlayEffect: 'asphalt-wheel',
    telemetryStyle: 'clean',
    fontVariant: 'display',
    auraParticlePalette: ['#3B82F6', '#22C55E', '#F97316'],
  },
  // Apps & Hardware
  'te-field': {
    overlayEffect: 'none',
    telemetryStyle: 'terminal-brackets',
    fontVariant: 'mono',
    auraParticlePalette: ['#FF4F00', '#2563EB', '#FDE68A'],
  },
  visionos: {
    overlayEffect: 'spatial-specular',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    auraParticlePalette: ['#F8FAFC', '#BAE6FD', '#FFFFFF'],
  },
  blurple: {
    overlayEffect: 'discord-pill',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    auraParticlePalette: ['#5865F2', '#23A55A', '#C7D2FE'],
  },
  // Signature Pure Palettes
  opalescent: {
    overlayEffect: 'spatial-specular',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    auraParticlePalette: ['#A78BFA', '#7DD3FC', '#F5F3FF'],
  },
  'solar-amber': {
    overlayEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'display',
    auraParticlePalette: ['#F59E0B', '#FDE68A', '#FFFBEB'],
  },
  'obsidian-ice': {
    overlayEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    auraParticlePalette: ['#38BDF8', '#94A3B8', '#E0F2FE'],
  },
  'sakura-pulse': {
    overlayEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'display',
    auraParticlePalette: ['#F472B6', '#FDBA74', '#FDF2F8'],
  },
  expressive: {
    overlayEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'sans',
    auraParticlePalette: ['#9EC5FE', '#C4B5FD', '#EFF6FF'],
  },
  retro: {
    overlayEffect: 'none',
    telemetryStyle: 'clean',
    fontVariant: 'display',
    auraParticlePalette: ['#F2B59B', '#FB923C', '#FFF3EC'],
  },
};

export const VANE_THEME_CATALOG: VaneThemeMeta[] = [
  // ---- Video Games ----
  {
    id: 'pipboy',
    label: 'Pip-Boy CRT',
    category: 'games',
    inspiration: 'Fallout',
    shortDesc: 'Phosphor green CRT & terminal gold',
    detail: 'CRT scanline surface, phosphor emerald glow & bracketed terminal telemetry',
    swatch: '#07170C',
    accent: '#39FF88',
    secondarySwatch: '#FBBF24',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES.pipboy,
  },
  {
    id: 'phantom',
    label: 'Phantom Thief',
    category: 'games',
    inspiration: 'Persona 5',
    shortDesc: 'Rebel crimson & stark comic ink',
    detail: 'High-impact crimson primary, velvet gold accents & sharp HUD slash telemetry',
    swatch: '#14080A',
    accent: '#E60012',
    secondarySwatch: '#FACC15',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES.phantom,
  },
  {
    id: 'sheikah',
    label: 'Sheikah Slate',
    category: 'games',
    inspiration: 'Zelda: BotW',
    shortDesc: 'Ancient obsidian, cyan & Zonai gold',
    detail: 'Constellation filigree circuits, cyan-to-amber transitions & rune-diamond HUD',
    swatch: '#0D1724',
    accent: '#22D3EE',
    secondarySwatch: '#F59E0B',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES.sheikah,
  },
  {
    id: 'cyberpunk',
    label: 'Night City Net',
    category: 'games',
    inspiration: 'Cyberpunk 2077',
    shortDesc: 'Cyber yellow & hot magenta HUD',
    detail: 'Chromatic glitch border offsets, electric cyber-yellow & netrunner slash HUD',
    swatch: '#120C1E',
    accent: '#FCEE0A',
    secondarySwatch: '#FF2A6D',
    featuredStyle: 'spine',
    atmosphere: THEME_ATMOSPHERES.cyberpunk,
  },
  {
    id: 'omnitool',
    label: 'N7 Omni-Tool',
    category: 'games',
    inspiration: 'Mass Effect',
    shortDesc: 'Holographic amber & N7 crimson',
    detail: 'Translucent holo-amber grid, angled hex plates & N7 red/white tactical stripe',
    swatch: '#1D1008',
    accent: '#FF7A00',
    secondarySwatch: '#EF4444',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES.omnitool,
  },
  {
    id: 'tf141',
    label: 'Tactical Uplink',
    category: 'games',
    inspiration: 'CoD: MW2 (2009)',
    shortDesc: 'Deep olive-black, tan seams & phosphor green uplink',
    detail: '2009 MW2 satellite uplink HUD: deep olive-black surfaces, dusty tan seams, phosphor green telemetry & oscilloscope trace',
    swatch: '#10140E',
    accent: '#A3E635',
    secondarySwatch: '#76B900',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES.tf141,
  },
  {
    id: 'frostbite',
    label: 'Frostbite HUD',
    category: 'games',
    inspiration: 'Battlefield 3/4/2042',
    shortDesc: 'Slate-blue glass, electric cyan & squad amber',
    detail: '18° slanted sectors, 1px icy-cyan borders, 45° objective diamonds & dual-rail telemetry',
    swatch: '#08121C',
    accent: '#38BDF8',
    secondarySwatch: '#F97316',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES.frostbite,
  },
  {
    id: 'los-santos',
    label: 'Los Santos Wheel',
    category: 'games',
    inspiration: 'GTA V',
    shortDesc: 'Smoked asphalt & Michael/Franklin/Trevor triad',
    detail: 'Smoked asphalt weapon-wheel with 3.5px slate spokes, monochrome white icons & 5-bar stats',
    swatch: '#101216',
    accent: '#22C55E',
    secondarySwatch: '#3B82F6',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES['los-santos'],
  },

  // ---- Apps & Hardware ----
  {
    id: 'te-field',
    label: 'Field Synth',
    category: 'apps',
    inspiration: 'Teenage Engineering',
    shortDesc: 'Anodized silver & studio orange',
    detail: 'Light machined aluminum tint, international-orange primary & monospace brackets',
    swatch: '#E5E7EB',
    accent: '#FF4F00',
    secondarySwatch: '#2563EB',
    featuredStyle: 'spine',
    atmosphere: THEME_ATMOSPHERES['te-field'],
  },
  {
    id: 'visionos',
    label: 'Spatial Crystal',
    category: 'apps',
    inspiration: 'Apple VisionOS',
    shortDesc: 'Luminous pearl white & ice rim',
    detail: 'Multi-layered white specular rim highlights & deep frosted spatial glass blur',
    swatch: '#273449',
    accent: '#F8FAFC',
    secondarySwatch: '#BAE6FD',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES.visionos,
  },
  {
    id: 'blurple',
    label: 'Discord Blurple',
    category: 'apps',
    inspiration: 'Discord / Steam',
    shortDesc: 'Charcoal slate & electric blurple',
    detail: 'Deep gaming-OS charcoal tint, rounded blurple pill accents & emerald toggles',
    swatch: '#1E1F22',
    accent: '#5865F2',
    secondarySwatch: '#23A55A',
    featuredStyle: 'spine',
    atmosphere: THEME_ATMOSPHERES.blurple,
  },

  // ---- Signature Color Palettes (100% Decoupled from Arc Skins) ----
  {
    id: 'opalescent',
    label: 'Kinto Opalescent',
    category: 'signature',
    inspiration: 'Kinto Aura',
    shortDesc: 'Pearl violet, sky & rose shimmer',
    detail: 'Iridescent violet-pearl primary paired with luminous ice-blue secondary glow',
    swatch: '#151229',
    accent: '#A78BFA',
    secondarySwatch: '#7DD3FC',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES.opalescent,
  },
  {
    id: 'solar-amber',
    label: 'Solar Amber',
    category: 'signature',
    inspiration: 'Warm Gold',
    shortDesc: 'Burnished amber & champagne glow',
    detail: 'Deep bronze-espresso tint illuminated by radiant solar gold & warm apricot',
    swatch: '#1D150A',
    accent: '#F59E0B',
    secondarySwatch: '#FDE68A',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES['solar-amber'],
  },
  {
    id: 'obsidian-ice',
    label: 'Obsidian Ice',
    category: 'signature',
    inspiration: 'Glacier Slate',
    shortDesc: 'Midnight indigo & crisp glacier cyan',
    detail: 'Ultra-clean deep obsidian tint paired with frost-cyan primary & silver-blue edge',
    swatch: '#0C1322',
    accent: '#38BDF8',
    secondarySwatch: '#E0F2FE',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES['obsidian-ice'],
  },
  {
    id: 'sakura-pulse',
    label: 'Sakura Pulse',
    category: 'signature',
    inspiration: 'Kyoto Dusk',
    shortDesc: 'Deep plum ink & sakura blossom pink',
    detail: 'Velvet plum-night backdrop accented with vivid sakura pink & soft coral glow',
    swatch: '#1F0F1C',
    accent: '#F472B6',
    secondarySwatch: '#FDBA74',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES['sakura-pulse'],
  },
  {
    id: 'expressive',
    label: 'Expressive',
    category: 'signature',
    inspiration: 'Material You',
    shortDesc: 'Tonal navy & pastel sky blue',
    detail: 'Soft tonal Material You slate tint with crisp periwinkle-sky highlights',
    swatch: '#161F2F',
    accent: '#9EC5FE',
    secondarySwatch: '#D3E3FD',
    featuredStyle: 'orbit',
    atmosphere: THEME_ATMOSPHERES.expressive,
  },
  {
    id: 'retro',
    label: 'Retro Espresso',
    category: 'signature',
    inspiration: 'Warm Analog',
    shortDesc: 'Espresso cocoa & terracotta peach',
    detail: 'Warm dark espresso tint framed with tactile peach & vermilion line craft',
    swatch: '#251D1A',
    accent: '#F2B59B',
    secondarySwatch: '#FB923C',
    featuredStyle: 'spine',
    atmosphere: THEME_ATMOSPHERES.retro,
  },
];

export const VALID_VANE_STYLES: EdgeControlStyle[] = VANE_STYLE_CATALOG.map((s) => s.id);
export const VALID_VANE_THEMES: SensuTheme[] = VANE_THEME_CATALOG.map((t) => t.id);

export function getVaneStyleMeta(style: EdgeControlStyle): VaneStyleMeta {
  return VANE_STYLE_CATALOG.find((s) => s.id === style) ?? VANE_STYLE_CATALOG[0];
}

export function getVaneThemeMeta(theme: SensuTheme): VaneThemeMeta {
  return (
    VANE_THEME_CATALOG.find((t) => t.id === theme) ??
    VANE_THEME_CATALOG.find((t) => t.id === DEFAULT_ARC_THEME) ??
    VANE_THEME_CATALOG[0]
  );
}

export function getThemesByCategory(category: ThemeCategory | 'all'): VaneThemeMeta[] {
  if (category === 'all') return VANE_THEME_CATALOG;
  return VANE_THEME_CATALOG.filter((t) => t.category === category);
}

/**
 * Formats floating Arc HUD & preview telemetry strings using the active Theme's
 * authentic universe typography convention.
 */
export function formatTelemetryLabel(
  rawLabel: string,
  telemetryStyle: ThemeTelemetryStyle
): string {
  const clean = rawLabel.trim();
  if (!clean) return clean;
  switch (telemetryStyle) {
    case 'terminal-brackets':
      return `[ ${clean.toUpperCase()} ]`;
    case 'rune-diamonds':
      return `◆ ${clean} ◆`;
    case 'hud-slash':
      return `// ${clean.toUpperCase()}`;
    case 'clean':
    default:
      return clean;
  }
}

export function getArcThemeCssVars(palette: ThemePalette): Record<string, string> {
  const [auraPrimary, auraSecondary, auraCore] = palette.atmosphere.auraParticlePalette;
  return {
    '--arc-primary': palette.primary,
    '--arc-secondary': palette.secondary,
    '--arc-surface-tint': palette.surfaceTint,
    '--arc-border': palette.border,
    '--arc-glow': palette.glow,
    '--arc-aura-primary': auraPrimary,
    '--arc-aura-secondary': auraSecondary,
    '--arc-aura-core': auraCore,
  };
}

export function getVaneThemePalette(
  theme: SensuTheme | string,
  wallpaper: WallpaperOption
): ThemePalette {
  void wallpaper;
  const resolvedTheme =
    theme in LEGACY_THEME_MIGRATION
      ? LEGACY_THEME_MIGRATION[theme]
      : (theme as SensuTheme);

  const atmosphere = THEME_ATMOSPHERES[resolvedTheme] ?? THEME_ATMOSPHERES[DEFAULT_ARC_THEME];

  switch (resolvedTheme) {
    // =========================================================================
    // VIDEO GAME INSPIRED THEMES
    // =========================================================================
    case 'pipboy':
      return {
        atmosphere,
        primary: '#39FF88',
        secondary: '#FBBF24',
        surfaceTint: 'rgba(6, 22, 11, 0.78)',
        border: '#39FF88',
        borderMuted: 'rgba(57, 255, 136, 0.42)',
        glow: 'rgba(57, 255, 136, 0.48)',
        sliceBg: 'rgba(6, 20, 11, 0.92)',
        sliceHoverBg: '#39FF88',
        outerSliceBg: 'rgba(5, 16, 9, 0.90)',
        toggleOnBg: '#39FF88',
        toggleOnIcon: '#041208',
        subSliceBg: 'rgba(8, 26, 14, 0.95)',
        sliceBorder: 'rgba(57, 255, 136, 0.50)',
        activeBorder: '#B7FFD3',
        holeBg: 'rgba(4, 15, 8, 0.94)',
        holeText: '#6BFFAA',
        iconColor: '#52FF9A',
        iconHoverColor: '#041208',
        sliderTrack: 'rgba(57, 255, 136, 0.28)',
        sliderChannelBg: 'rgba(4, 15, 8, 0.92)',
        sliderChannelBorder: 'rgba(57, 255, 136, 0.52)',
        brightnessFill: '#39FF88',
        brightnessFillStart: '#16A34A',
        brightnessFillEnd: '#86EFAC',
        volumeFill: '#FBBF24',
        volumeFillStart: '#D97706',
        volumeFillEnd: '#FDE68A',
        dotHeadColor: '#39FF88',
        hudBg: 'rgba(5, 18, 9, 0.94)',
        hudText: '#6BFFAA',
        hudBorder: 'rgba(57, 255, 136, 0.65)',
        railStroke: 'rgba(57, 255, 136, 0.38)',
        tetherColor: '#39FF88',
        secondaryAccent: '#FBBF24',
        glowColor: 'rgba(57, 255, 136, 0.48)',
        motif: 'phosphor-crt',
        isLight: false,
        monoHud: true,
        gapDeg: 2.2,
        cornerBias: -4,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: false,
      };

    case 'phantom':
      return {
        atmosphere,
        primary: '#E60012',
        secondary: '#FACC15',
        surfaceTint: 'rgba(18, 8, 10, 0.84)',
        border: '#E60012',
        borderMuted: 'rgba(230, 0, 18, 0.56)',
        glow: 'rgba(230, 0, 18, 0.52)',
        sliceBg: 'rgba(14, 9, 11, 0.94)',
        sliceHoverBg: '#E60012',
        outerSliceBg: 'rgba(18, 10, 13, 0.92)',
        toggleOnBg: '#FACC15',
        toggleOnIcon: '#0B0B0D',
        subSliceBg: 'rgba(22, 11, 14, 0.96)',
        sliceBorder: 'rgba(230, 0, 18, 0.62)',
        activeBorder: '#FFFFFF',
        holeBg: 'rgba(10, 7, 9, 0.96)',
        holeText: '#FFFFFF',
        iconColor: '#FFFFFF',
        iconHoverColor: '#FFFFFF',
        sliderTrack: 'rgba(230, 0, 18, 0.28)',
        sliderChannelBg: 'rgba(12, 8, 10, 0.94)',
        sliderChannelBorder: 'rgba(230, 0, 18, 0.58)',
        brightnessFill: '#E60012',
        brightnessFillStart: '#991B1B',
        brightnessFillEnd: '#FF4D5A',
        volumeFill: '#FACC15',
        volumeFillStart: '#CA8A04',
        volumeFillEnd: '#FEF08A',
        dotHeadColor: '#E60012',
        hudBg: 'rgba(26, 6, 9, 0.94)',
        hudText: '#FFFFFF',
        hudBorder: '#E60012',
        railStroke: 'rgba(230, 0, 18, 0.45)',
        tetherColor: '#FF2D3E',
        secondaryAccent: '#FACC15',
        glowColor: 'rgba(230, 0, 18, 0.52)',
        motif: 'velvet-slash',
        isLight: false,
        monoHud: false,
        gapDeg: 2.4,
        cornerBias: -6,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: false,
      };

    case 'sheikah':
      return {
        atmosphere,
        primary: '#22D3EE',
        secondary: '#F59E0B',
        surfaceTint: 'rgba(10, 22, 34, 0.78)',
        border: '#22D3EE',
        borderMuted: 'rgba(34, 211, 238, 0.44)',
        glow: 'rgba(34, 211, 238, 0.48)',
        sliceBg: 'rgba(12, 20, 30, 0.92)',
        sliceHoverBg: '#22D3EE',
        outerSliceBg: 'rgba(10, 16, 25, 0.90)',
        toggleOnBg: '#F59E0B',
        toggleOnIcon: '#140D04',
        subSliceBg: 'rgba(14, 24, 36, 0.95)',
        sliceBorder: 'rgba(34, 211, 238, 0.46)',
        activeBorder: '#A5F3FC',
        holeBg: 'rgba(9, 16, 26, 0.94)',
        holeText: '#CFFAFE',
        iconColor: '#BAE6FD',
        iconHoverColor: '#06202B',
        sliderTrack: 'rgba(34, 211, 238, 0.24)',
        sliderChannelBg: 'rgba(9, 16, 26, 0.92)',
        sliderChannelBorder: 'rgba(34, 211, 238, 0.48)',
        brightnessFill: '#22D3EE',
        brightnessFillStart: '#0891B2',
        brightnessFillEnd: '#A5F3FC',
        volumeFill: '#F59E0B',
        volumeFillStart: '#D97706',
        volumeFillEnd: '#FDE68A',
        dotHeadColor: '#22D3EE',
        hudBg: 'rgba(9, 17, 28, 0.94)',
        hudText: '#ECFEFF',
        hudBorder: 'rgba(34, 211, 238, 0.58)',
        railStroke: 'rgba(245, 158, 11, 0.40)',
        tetherColor: '#22D3EE',
        secondaryAccent: '#F59E0B',
        glowColor: 'rgba(34, 211, 238, 0.48)',
        motif: 'sheikah-rune',
        isLight: false,
        monoHud: false,
        gapDeg: 2.6,
        cornerBias: -2,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    case 'cyberpunk':
      return {
        atmosphere,
        primary: '#FCEE0A',
        secondary: '#FF2A6D',
        surfaceTint: 'rgba(22, 12, 36, 0.80)',
        border: '#FCEE0A',
        borderMuted: 'rgba(255, 42, 109, 0.52)',
        glow: 'rgba(252, 238, 10, 0.46)',
        sliceBg: 'rgba(18, 12, 30, 0.92)',
        sliceHoverBg: '#FCEE0A',
        outerSliceBg: 'rgba(14, 9, 24, 0.90)',
        toggleOnBg: '#FF2A6D',
        toggleOnIcon: '#FFFFFF',
        subSliceBg: 'rgba(24, 14, 38, 0.95)',
        sliceBorder: 'rgba(255, 42, 109, 0.56)',
        activeBorder: '#FCEE0A',
        holeBg: 'rgba(13, 8, 22, 0.95)',
        holeText: '#FCEE0A',
        iconColor: '#FEF9C3',
        iconHoverColor: '#0D0816',
        sliderTrack: 'rgba(255, 42, 109, 0.28)',
        sliderChannelBg: 'rgba(13, 8, 22, 0.94)',
        sliderChannelBorder: 'rgba(255, 42, 109, 0.54)',
        brightnessFill: '#FCEE0A',
        brightnessFillStart: '#EAB308',
        brightnessFillEnd: '#FEF08A',
        volumeFill: '#FF2A6D',
        volumeFillStart: '#BE123C',
        volumeFillEnd: '#FF7AA8',
        dotHeadColor: '#FCEE0A',
        hudBg: 'rgba(15, 9, 26, 0.95)',
        hudText: '#FCEE0A',
        hudBorder: '#FF2A6D',
        railStroke: 'rgba(255, 42, 109, 0.42)',
        tetherColor: '#FCEE0A',
        secondaryAccent: '#FF2A6D',
        glowColor: 'rgba(252, 238, 10, 0.46)',
        motif: 'cyber-deck',
        isLight: false,
        monoHud: true,
        gapDeg: 2.2,
        cornerBias: -6,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: false,
      };

    case 'omnitool':
      return {
        atmosphere,
        primary: '#FF7A00',
        secondary: '#EF4444',
        surfaceTint: 'rgba(38, 17, 5, 0.76)',
        border: '#FF8A1C',
        borderMuted: 'rgba(255, 138, 28, 0.52)',
        glow: 'rgba(255, 122, 0, 0.52)',
        sliceBg: 'rgba(34, 17, 6, 0.86)',
        sliceHoverBg: '#FF7A00',
        outerSliceBg: 'rgba(26, 13, 5, 0.82)',
        toggleOnBg: '#FFB347',
        toggleOnIcon: '#1C0C02',
        subSliceBg: 'rgba(42, 21, 7, 0.90)',
        sliceBorder: 'rgba(255, 138, 28, 0.58)',
        activeBorder: '#FFE0B2',
        holeBg: 'rgba(24, 12, 4, 0.90)',
        holeText: '#FFD199',
        iconColor: '#FFD199',
        iconHoverColor: '#1C0C02',
        sliderTrack: 'rgba(255, 122, 0, 0.28)',
        sliderChannelBg: 'rgba(24, 11, 4, 0.88)',
        sliderChannelBorder: 'rgba(255, 138, 28, 0.58)',
        brightnessFill: '#FF8A1C',
        brightnessFillStart: '#EA580C',
        brightnessFillEnd: '#FDE68A',
        volumeFill: '#EF4444',
        volumeFillStart: '#B91C1C',
        volumeFillEnd: '#FCA5A5',
        dotHeadColor: '#FF7A00',
        hudBg: 'rgba(28, 14, 5, 0.92)',
        hudText: '#FFE4C4',
        hudBorder: 'rgba(255, 138, 28, 0.72)',
        railStroke: 'rgba(255, 138, 28, 0.42)',
        tetherColor: '#FF8C1A',
        secondaryAccent: '#EF4444',
        glowColor: 'rgba(255, 122, 0, 0.52)',
        motif: 'holo-deck',
        isLight: false,
        monoHud: true,
        gapDeg: 2.4,
        cornerBias: -2,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    case 'tf141':
      return {
        atmosphere,
        primary: '#A3E635',
        secondary: '#76B900',
        surfaceTint: 'rgba(16, 20, 14, 0.88)',
        border: '#D2D2C3',
        borderMuted: 'rgba(210, 210, 195, 0.28)',
        glow: 'rgba(163, 230, 53, 0.45)',
        sliceBg: 'rgba(16, 20, 14, 0.88)',
        sliceHoverBg: '#A3E635',
        outerSliceBg: 'rgba(16, 20, 14, 0.88)',
        toggleOnBg: '#76B900',
        toggleOnIcon: '#E4F5C8',
        subSliceBg: 'rgba(16, 20, 14, 0.92)',
        sliceBorder: 'rgba(210, 210, 195, 0.28)',
        activeBorder: '#A3E635',
        holeBg: 'rgba(12, 16, 11, 0.92)',
        holeText: '#A3E635',
        iconColor: '#E8E8DC',
        iconHoverColor: '#E4F5C8',
        sliderTrack: 'rgba(210, 210, 195, 0.28)',
        sliderChannelBg: 'rgba(16, 20, 14, 0.88)',
        sliderChannelBorder: 'rgba(210, 210, 195, 0.28)',
        brightnessFill: '#A3E635',
        brightnessFillStart: '#76B900',
        brightnessFillEnd: '#A3E635',
        volumeFill: '#A3E635',
        volumeFillStart: '#76B900',
        volumeFillEnd: '#A3E635',
        dotHeadColor: '#A3E635',
        hudBg: 'rgba(14, 18, 12, 0.92)',
        hudText: '#E8E8DC',
        hudBorder: 'rgba(210, 210, 195, 0.28)',
        railStroke: 'rgba(210, 210, 195, 0.28)',
        tetherColor: '#A3E635',
        secondaryAccent: '#76B900',
        glowColor: 'rgba(163, 230, 53, 0.45)',
        motif: 'nvg-tac',
        isLight: false,
        monoHud: true,
        gapDeg: 2.2,
        cornerBias: -6,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    case 'frostbite':
      return {
        atmosphere,
        primary: '#38BDF8',
        secondary: '#F97316',
        surfaceTint: 'rgba(8, 18, 28, 0.78)',
        border: '#38BDF8',
        borderMuted: 'rgba(56, 189, 248, 0.35)',
        glow: 'rgba(56, 189, 248, 0.55)',
        sliceBg: 'rgba(8, 18, 28, 0.78)',
        sliceHoverBg: 'rgba(56, 189, 248, 0.26)',
        outerSliceBg: 'rgba(8, 18, 28, 0.78)',
        toggleOnBg: '#F97316',
        toggleOnIcon: '#FFF7ED',
        subSliceBg: 'rgba(249, 115, 22, 0.28)',
        sliceBorder: 'rgba(56, 189, 248, 0.35)',
        activeBorder: '#7DD3FC',
        holeBg: 'rgba(6, 14, 24, 0.84)',
        holeText: '#7DD3FC',
        iconColor: '#E0F2FE',
        iconHoverColor: '#FFFFFF',
        sliderTrack: 'rgba(56, 189, 248, 0.24)',
        sliderChannelBg: 'rgba(6, 14, 24, 0.76)',
        sliderChannelBorder: 'rgba(56, 189, 248, 0.45)',
        brightnessFill: '#38BDF8',
        brightnessFillStart: '#38BDF8',
        brightnessFillEnd: '#F97316',
        volumeFill: '#F97316',
        volumeFillStart: '#38BDF8',
        volumeFillEnd: '#F97316',
        dotHeadColor: '#7DD3FC',
        hudBg: 'rgba(8, 18, 28, 0.88)',
        hudText: '#E0F2FE',
        hudBorder: 'rgba(56, 189, 248, 0.38)',
        railStroke: 'rgba(56, 189, 248, 0.42)',
        tetherColor: '#38BDF8',
        secondaryAccent: '#F97316',
        glowColor: 'rgba(56, 189, 248, 0.55)',
        motif: 'frost-hud',
        isLight: false,
        monoHud: true,
        gapDeg: 2.2,
        cornerBias: -6,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    case 'los-santos':
      return {
        atmosphere,
        primary: '#22C55E',
        secondary: '#3B82F6',
        surfaceTint: 'rgba(16, 18, 22, 0.88)',
        border: '#0B0D10',
        borderMuted: 'rgba(255, 255, 255, 0.22)',
        glow: 'rgba(59, 130, 246, 0.46)',
        sliceBg: 'rgba(16, 18, 22, 0.88)',
        sliceHoverBg: 'rgba(255, 255, 255, 0.16)',
        outerSliceBg: 'rgba(16, 18, 22, 0.88)',
        toggleOnBg: '#22C55E',
        toggleOnIcon: '#0B0D10',
        subSliceBg: 'rgba(20, 22, 27, 0.94)',
        sliceBorder: '#0B0D10',
        activeBorder: '#22C55E',
        holeBg: 'rgba(11, 13, 16, 0.92)',
        holeText: '#FFFFFF',
        iconColor: '#FFFFFF',
        iconHoverColor: '#FFFFFF',
        sliderTrack: 'rgba(255, 255, 255, 0.16)',
        sliderChannelBg: 'rgba(11, 13, 16, 0.92)',
        sliderChannelBorder: '#0B0D10',
        brightnessFill: '#FFFFFF',
        brightnessFillStart: '#FFFFFF',
        brightnessFillEnd: '#FFFFFF',
        volumeFill: '#FFFFFF',
        volumeFillStart: '#FFFFFF',
        volumeFillEnd: '#FFFFFF',
        dotHeadColor: '#F97316',
        hudBg: 'rgba(11, 13, 16, 0.85)',
        hudText: '#FFFFFF',
        hudBorder: 'transparent',
        railStroke: 'rgba(255, 255, 255, 0.25)',
        tetherColor: '#3B82F6',
        secondaryAccent: '#F97316',
        glowColor: 'rgba(59, 130, 246, 0.46)',
        motif: 'ls-wheel',
        isLight: false,
        monoHud: false,
        gapDeg: 1.6,
        cornerBias: -3,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    // =========================================================================
    // APPS & HARDWARE INSPIRED THEMES
    // =========================================================================
    case 'te-field':
      return {
        atmosphere,
        primary: '#FF4F00',
        secondary: '#2563EB',
        surfaceTint: 'rgba(232, 235, 240, 0.86)',
        border: '#FF4F00',
        borderMuted: 'rgba(24, 26, 31, 0.28)',
        glow: 'rgba(255, 79, 0, 0.36)',
        sliceBg: 'rgba(236, 238, 241, 0.95)',
        sliceHoverBg: '#FF4F00',
        outerSliceBg: 'rgba(224, 227, 232, 0.94)',
        toggleOnBg: '#181A1F',
        toggleOnIcon: '#FFFFFF',
        subSliceBg: 'rgba(244, 245, 247, 0.97)',
        sliceBorder: 'rgba(24, 26, 31, 0.22)',
        activeBorder: '#FF4F00',
        holeBg: 'rgba(242, 243, 246, 0.96)',
        holeText: '#111318',
        iconColor: '#181A1F',
        iconHoverColor: '#FFFFFF',
        sliderTrack: 'rgba(24, 26, 31, 0.16)',
        sliderChannelBg: 'rgba(226, 229, 235, 0.95)',
        sliderChannelBorder: 'rgba(24, 26, 31, 0.26)',
        brightnessFill: '#FF4F00',
        brightnessFillStart: '#EA4800',
        brightnessFillEnd: '#FB923C',
        volumeFill: '#2563EB',
        volumeFillStart: '#1D4ED8',
        volumeFillEnd: '#60A5FA',
        dotHeadColor: '#FF4F00',
        hudBg: 'rgba(244, 245, 248, 0.96)',
        hudText: '#111318',
        hudBorder: 'rgba(24, 26, 31, 0.22)',
        railStroke: 'rgba(24, 26, 31, 0.24)',
        tetherColor: '#FF4F00',
        secondaryAccent: '#2563EB',
        glowColor: 'rgba(255, 79, 0, 0.36)',
        motif: 'studio-te',
        isLight: true,
        monoHud: true,
        gapDeg: 2.6,
        cornerBias: -2,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: false,
      };

    case 'visionos':
      return {
        atmosphere,
        primary: '#F8FAFC',
        secondary: '#BAE6FD',
        surfaceTint: 'rgba(30, 41, 59, 0.44)',
        border: '#E2E8F0',
        borderMuted: 'rgba(255, 255, 255, 0.42)',
        glow: 'rgba(255, 255, 255, 0.42)',
        sliceBg: 'rgba(255, 255, 255, 0.20)',
        sliceHoverBg: 'rgba(255, 255, 255, 0.88)',
        outerSliceBg: 'rgba(255, 255, 255, 0.15)',
        toggleOnBg: 'rgba(255, 255, 255, 0.92)',
        toggleOnIcon: '#0F172A',
        subSliceBg: 'rgba(255, 255, 255, 0.26)',
        sliceBorder: 'rgba(255, 255, 255, 0.54)',
        activeBorder: '#FFFFFF',
        holeBg: 'rgba(24, 30, 44, 0.46)',
        holeText: '#FFFFFF',
        iconColor: '#FFFFFF',
        iconHoverColor: '#0F172A',
        sliderTrack: 'rgba(255, 255, 255, 0.30)',
        sliderChannelBg: 'rgba(255, 255, 255, 0.18)',
        sliderChannelBorder: 'rgba(255, 255, 255, 0.56)',
        brightnessFill: '#FFFFFF',
        brightnessFillStart: '#E2E8F0',
        brightnessFillEnd: '#FFFFFF',
        volumeFill: '#BAE6FD',
        volumeFillStart: '#7DD3FC',
        volumeFillEnd: '#F0F9FF',
        dotHeadColor: '#FFFFFF',
        hudBg: 'rgba(20, 28, 42, 0.72)',
        hudText: '#FFFFFF',
        hudBorder: 'rgba(255, 255, 255, 0.54)',
        railStroke: 'rgba(255, 255, 255, 0.36)',
        tetherColor: '#FFFFFF',
        secondaryAccent: '#BAE6FD',
        glowColor: 'rgba(255, 255, 255, 0.42)',
        motif: 'vision-glass',
        isLight: false,
        monoHud: false,
        gapDeg: 2.8,
        cornerBias: 4,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    case 'blurple':
      return {
        atmosphere,
        primary: '#5865F2',
        secondary: '#23A55A',
        surfaceTint: 'rgba(28, 30, 42, 0.80)',
        border: '#7983F5',
        borderMuted: 'rgba(88, 101, 242, 0.42)',
        glow: 'rgba(88, 101, 242, 0.48)',
        sliceBg: 'rgba(30, 31, 34, 0.94)',
        sliceHoverBg: '#5865F2',
        outerSliceBg: 'rgba(24, 25, 28, 0.92)',
        toggleOnBg: '#23A55A',
        toggleOnIcon: '#FFFFFF',
        subSliceBg: 'rgba(38, 40, 46, 0.96)',
        sliceBorder: 'rgba(88, 101, 242, 0.42)',
        activeBorder: '#A5B4FC',
        holeBg: 'rgba(22, 23, 26, 0.95)',
        holeText: '#F2F3F5',
        iconColor: '#DBDEE1',
        iconHoverColor: '#FFFFFF',
        sliderTrack: 'rgba(148, 155, 164, 0.26)',
        sliderChannelBg: 'rgba(20, 21, 24, 0.94)',
        sliderChannelBorder: 'rgba(88, 101, 242, 0.42)',
        brightnessFill: '#7983F5',
        brightnessFillStart: '#4752C4',
        brightnessFillEnd: '#A5B4FC',
        volumeFill: '#23A55A',
        volumeFillStart: '#15803D',
        volumeFillEnd: '#6EE7B7',
        dotHeadColor: '#7983F5',
        hudBg: 'rgba(24, 25, 28, 0.95)',
        hudText: '#F2F3F5',
        hudBorder: 'rgba(88, 101, 242, 0.58)',
        railStroke: 'rgba(88, 101, 242, 0.34)',
        tetherColor: '#7983F5',
        secondaryAccent: '#23A55A',
        glowColor: 'rgba(88, 101, 242, 0.48)',
        motif: 'gaming-os',
        isLight: false,
        monoHud: false,
        gapDeg: 2.5,
        cornerBias: 2,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    // =========================================================================
    // SIGNATURE COLOR PALETTE THEMES (Pure color palettes, decoupled from skins)
    // =========================================================================
    case 'solar-amber':
      return {
        atmosphere,
        primary: '#F59E0B',
        secondary: '#FDE68A',
        surfaceTint: 'rgba(30, 21, 10, 0.78)',
        border: '#F59E0B',
        borderMuted: 'rgba(245, 158, 11, 0.40)',
        glow: 'rgba(245, 158, 11, 0.44)',
        sliceBg: 'rgba(28, 20, 10, 0.90)',
        sliceHoverBg: '#F59E0B',
        outerSliceBg: 'rgba(22, 16, 8, 0.88)',
        toggleOnBg: '#FDE68A',
        toggleOnIcon: '#1C1206',
        subSliceBg: 'rgba(34, 24, 12, 0.94)',
        sliceBorder: 'rgba(245, 158, 11, 0.42)',
        activeBorder: '#FEF08A',
        holeBg: 'rgba(18, 13, 7, 0.92)',
        holeText: '#FEF3C7',
        iconColor: '#FDE68A',
        iconHoverColor: '#1C1206',
        sliderTrack: 'rgba(245, 158, 11, 0.24)',
        sliderChannelBg: 'rgba(20, 14, 7, 0.90)',
        sliderChannelBorder: 'rgba(245, 158, 11, 0.44)',
        brightnessFill: '#F59E0B',
        brightnessFillStart: '#D97706',
        brightnessFillEnd: '#FEF08A',
        volumeFill: '#FB923C',
        volumeFillStart: '#C2410C',
        volumeFillEnd: '#FED7AA',
        dotHeadColor: '#F59E0B',
        hudBg: 'rgba(22, 16, 8, 0.92)',
        hudText: '#FEF3C7',
        hudBorder: 'rgba(245, 158, 11, 0.52)',
        railStroke: 'rgba(245, 158, 11, 0.30)',
        tetherColor: '#F59E0B',
        secondaryAccent: '#FDE68A',
        glowColor: 'rgba(245, 158, 11, 0.44)',
        motif: 'default',
        isLight: false,
        monoHud: false,
        gapDeg: 2.6,
        cornerBias: 0,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    case 'obsidian-ice':
      return {
        atmosphere,
        primary: '#38BDF8',
        secondary: '#E0F2FE',
        surfaceTint: 'rgba(12, 20, 34, 0.76)',
        border: '#38BDF8',
        borderMuted: 'rgba(56, 189, 248, 0.38)',
        glow: 'rgba(56, 189, 248, 0.44)',
        sliceBg: 'rgba(13, 19, 32, 0.90)',
        sliceHoverBg: '#38BDF8',
        outerSliceBg: 'rgba(10, 15, 26, 0.86)',
        toggleOnBg: '#E0F2FE',
        toggleOnIcon: '#082F49',
        subSliceBg: 'rgba(16, 24, 40, 0.94)',
        sliceBorder: 'rgba(56, 189, 248, 0.38)',
        activeBorder: '#BAE6FD',
        holeBg: 'rgba(9, 14, 24, 0.92)',
        holeText: '#F0F9FF',
        iconColor: '#E0F2FE',
        iconHoverColor: '#082F49',
        sliderTrack: 'rgba(56, 189, 248, 0.24)',
        sliderChannelBg: 'rgba(10, 15, 27, 0.88)',
        sliderChannelBorder: 'rgba(56, 189, 248, 0.42)',
        brightnessFill: '#38BDF8',
        brightnessFillStart: '#0284C7',
        brightnessFillEnd: '#BAE6FD',
        volumeFill: '#94A3B8',
        volumeFillStart: '#475569',
        volumeFillEnd: '#F1F5F9',
        dotHeadColor: '#38BDF8',
        hudBg: 'rgba(10, 15, 26, 0.92)',
        hudText: '#F0F9FF',
        hudBorder: 'rgba(56, 189, 248, 0.48)',
        railStroke: 'rgba(56, 189, 248, 0.30)',
        tetherColor: '#38BDF8',
        secondaryAccent: '#E0F2FE',
        glowColor: 'rgba(56, 189, 248, 0.44)',
        motif: 'default',
        isLight: false,
        monoHud: false,
        gapDeg: 2.8,
        cornerBias: 1,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    case 'sakura-pulse':
      return {
        atmosphere,
        primary: '#F472B6',
        secondary: '#FDBA74',
        surfaceTint: 'rgba(32, 14, 28, 0.78)',
        border: '#F472B6',
        borderMuted: 'rgba(244, 114, 182, 0.42)',
        glow: 'rgba(244, 114, 182, 0.46)',
        sliceBg: 'rgba(30, 14, 27, 0.90)',
        sliceHoverBg: '#F472B6',
        outerSliceBg: 'rgba(24, 11, 22, 0.88)',
        toggleOnBg: '#FDBA74',
        toggleOnIcon: '#270B1E',
        subSliceBg: 'rgba(38, 17, 34, 0.94)',
        sliceBorder: 'rgba(244, 114, 182, 0.44)',
        activeBorder: '#FBCFE8',
        holeBg: 'rgba(20, 9, 18, 0.92)',
        holeText: '#FCE7F3',
        iconColor: '#FBCFE8',
        iconHoverColor: '#270B1E',
        sliderTrack: 'rgba(244, 114, 182, 0.24)',
        sliderChannelBg: 'rgba(22, 10, 20, 0.90)',
        sliderChannelBorder: 'rgba(244, 114, 182, 0.44)',
        brightnessFill: '#F472B6',
        brightnessFillStart: '#DB2777',
        brightnessFillEnd: '#FBCFE8',
        volumeFill: '#FDBA74',
        volumeFillStart: '#EA580C',
        volumeFillEnd: '#FFEDD5',
        dotHeadColor: '#F472B6',
        hudBg: 'rgba(26, 12, 24, 0.92)',
        hudText: '#FDF2F8',
        hudBorder: 'rgba(244, 114, 182, 0.52)',
        railStroke: 'rgba(244, 114, 182, 0.34)',
        tetherColor: '#F472B6',
        secondaryAccent: '#FDBA74',
        glowColor: 'rgba(244, 114, 182, 0.46)',
        motif: 'default',
        isLight: false,
        monoHud: false,
        gapDeg: 2.6,
        cornerBias: 2,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    case 'expressive':
      return {
        atmosphere,
        primary: '#9EC5FE',
        secondary: '#D3E3FD',
        surfaceTint: 'rgba(18, 28, 46, 0.78)',
        border: '#9EC5FE',
        borderMuted: 'rgba(158, 197, 254, 0.36)',
        glow: 'rgba(158, 197, 254, 0.40)',
        sliceBg: 'rgba(18, 28, 44, 0.88)',
        sliceHoverBg: '#9EC5FE',
        outerSliceBg: 'rgba(14, 22, 36, 0.84)',
        toggleOnBg: '#D3E3FD',
        toggleOnIcon: '#0B1D36',
        subSliceBg: 'rgba(20, 31, 48, 0.92)',
        sliceBorder: 'rgba(158, 197, 254, 0.34)',
        activeBorder: '#D3E3FD',
        holeBg: 'rgba(12, 20, 34, 0.88)',
        holeText: '#E2ECFF',
        iconColor: '#E2ECFF',
        iconHoverColor: '#0B1D36',
        sliderTrack: 'rgba(158, 197, 254, 0.24)',
        sliderChannelBg: 'rgba(11, 19, 34, 0.86)',
        sliderChannelBorder: 'rgba(158, 197, 254, 0.38)',
        brightnessFill: '#9EC5FE',
        brightnessFillStart: '#3B82F6',
        brightnessFillEnd: '#DBEAFE',
        volumeFill: '#C4B5FD',
        volumeFillStart: '#7C3AED',
        volumeFillEnd: '#EDE9FE',
        dotHeadColor: '#9EC5FE',
        hudBg: 'rgba(12, 20, 34, 0.88)',
        hudText: '#EFF6FF',
        hudBorder: 'rgba(158, 197, 254, 0.42)',
        railStroke: 'rgba(158, 197, 254, 0.28)',
        tetherColor: '#9EC5FE',
        secondaryAccent: '#D3E3FD',
        glowColor: 'rgba(158, 197, 254, 0.40)',
        motif: 'default',
        isLight: false,
        monoHud: false,
        gapDeg: 2.6,
        cornerBias: 0,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };

    case 'retro':
      return {
        atmosphere,
        primary: '#F2B59B',
        secondary: '#FB923C',
        surfaceTint: 'rgba(36, 25, 21, 0.82)',
        border: '#F2B59B',
        borderMuted: 'rgba(242, 181, 155, 0.44)',
        glow: 'rgba(242, 181, 155, 0.42)',
        sliceBg: 'rgba(35, 26, 22, 0.92)',
        sliceHoverBg: '#F2B59B',
        outerSliceBg: 'rgba(26, 19, 16, 0.90)',
        toggleOnBg: '#F7D6C4',
        toggleOnIcon: '#251915',
        subSliceBg: 'rgba(42, 31, 27, 0.95)',
        sliceBorder: 'rgba(242, 198, 178, 0.46)',
        activeBorder: '#FFE5D9',
        holeBg: 'rgba(24, 17, 15, 0.92)',
        holeText: '#F5DFD3',
        iconColor: '#F5DFD3',
        iconHoverColor: '#251915',
        sliderTrack: 'rgba(242, 181, 155, 0.24)',
        sliderChannelBg: 'rgba(25, 18, 15, 0.90)',
        sliderChannelBorder: 'rgba(242, 181, 155, 0.42)',
        brightnessFill: '#F2B59B',
        brightnessFillStart: '#C2410C',
        brightnessFillEnd: '#FFE5D9',
        volumeFill: '#FB923C',
        volumeFillStart: '#EA580C',
        volumeFillEnd: '#FED7AA',
        dotHeadColor: '#F2B59B',
        hudBg: 'rgba(31, 22, 19, 0.92)',
        hudText: '#FFF3EC',
        hudBorder: 'rgba(242, 181, 155, 0.52)',
        railStroke: 'rgba(242, 181, 155, 0.30)',
        tetherColor: '#F2B59B',
        secondaryAccent: '#FB923C',
        glowColor: 'rgba(242, 181, 155, 0.42)',
        motif: 'default',
        isLight: false,
        monoHud: false,
        gapDeg: 3.0,
        cornerBias: -5,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: false,
      };

    case 'opalescent':
    default:
      return {
        atmosphere,
        primary: '#A78BFA',
        graphiteAccent: '#EE4139',
        secondary: '#7DD3FC',
        surfaceTint: 'rgba(20, 18, 40, 0.72)',
        border: '#C4B5FD',
        borderMuted: 'rgba(196, 181, 253, 0.38)',
        glow: 'rgba(167, 139, 250, 0.48)',
        sliceBg: 'rgba(20, 19, 38, 0.84)',
        sliceHoverBg: '#A78BFA',
        outerSliceBg: 'rgba(16, 16, 32, 0.80)',
        toggleOnBg: '#E0F2FE',
        toggleOnIcon: '#12102B',
        subSliceBg: 'rgba(24, 22, 46, 0.90)',
        sliceBorder: 'rgba(196, 181, 253, 0.40)',
        activeBorder: '#E0F2FE',
        holeBg: 'rgba(14, 14, 30, 0.88)',
        holeText: '#F5F3FF',
        iconColor: '#EDE9FE',
        iconHoverColor: '#12102B',
        sliderTrack: 'rgba(196, 181, 253, 0.24)',
        sliderChannelBg: 'rgba(14, 14, 30, 0.86)',
        sliderChannelBorder: 'rgba(196, 181, 253, 0.42)',
        brightnessFill: '#A78BFA',
        brightnessFillStart: '#7C3AED',
        brightnessFillEnd: '#DDD6FE',
        volumeFill: '#7DD3FC',
        volumeFillStart: '#0284C7',
        volumeFillEnd: '#E0F2FE',
        dotHeadColor: '#C4B5FD',
        hudBg: 'rgba(16, 15, 34, 0.88)',
        hudText: '#F5F3FF',
        hudBorder: 'rgba(196, 181, 253, 0.46)',
        railStroke: 'rgba(196, 181, 253, 0.30)',
        tetherColor: '#C4B5FD',
        secondaryAccent: '#7DD3FC',
        glowColor: 'rgba(167, 139, 250, 0.48)',
        motif: 'default',
        isLight: false,
        monoHud: false,
        gapDeg: 2.8,
        cornerBias: 2,
        noirMode: false,
        dotMatrixSlider: false,
        blurBg: true,
      };
  }
}
