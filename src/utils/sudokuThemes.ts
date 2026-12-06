export type SudokuThemeId =
  | 'periwinkle-dark'
  | 'ember-dark'
  | 'clay-dark'
  | 'ochre-dark'
  | 'sage-dark'
  | 'berry-dark'
  | 'emerald-dark'
  | 'porcelain-rose'
  | 'parchment-olive'
  | 'amoled-white'
  | 'amoled-crimson'
  | 'amoled-magenta'
  | 'amoled-cobalt'
  | 'amoled-cyan'
  | 'amoled-lime';

export interface SudokuTheme {
  id: SudokuThemeId;
  name: string;
  isLight: boolean;
  /** Main full-screen background */
  bg: string;
  /** Subtle surface for circular numpad keys and cards */
  surface: string;
  /** Slightly lifted surface for hover/pressed states */
  surfaceHover: string;
  /** Primary accent (emblem fill, active digit fill, ON circles, user digits) */
  accent: string;
  /** Text/icon color rendered directly ON TOP of accent fill */
  onAccent: string;
  /** Primary text (given digits, headings) */
  text: string;
  /** Secondary muted text (timers, subtitles, remaining counts) */
  textMuted: string;
  /** Crisp 3x3 box divider lines */
  boxLine: string;
  /** Ultra-subtle inner cell border lines */
  cellLine: string;
  /** Outline stroke for capsule buttons and OFF circles */
  outline: string;
  /** Soft crosshair tint along selected row & column */
  crosshairBg: string;
  /** Selected empty cell tint */
  selectedEmptyBg: string;
  /** Conflict / error accent color */
  errorColor: string;
  /** Conflict / error cell background */
  errorBg: string;
  /** Swatch outer ring color in the top palette picker */
  swatchCore: string;
  /** Swatch outer border ring in the palette picker */
  swatchRing: string;
}

export const SUDOKU_THEMES: SudokuTheme[] = [
  {
    id: 'periwinkle-dark',
    name: 'Periwinkle Slate',
    isLight: false,
    bg: '#1A1B1F',
    surface: '#23252B',
    surfaceHover: '#2C2F37',
    accent: '#B4C5EE',
    onAccent: '#16181D',
    text: '#F1F3F9',
    textMuted: '#8B92A4',
    boxLine: '#636A7B',
    cellLine: 'rgba(255, 255, 255, 0.055)',
    outline: 'rgba(255, 255, 255, 0.22)',
    crosshairBg: 'rgba(180, 197, 238, 0.085)',
    selectedEmptyBg: 'rgba(180, 197, 238, 0.19)',
    errorColor: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.18)',
    swatchCore: '#1A1B1F',
    swatchRing: '#B4C5EE',
  },
  {
    id: 'ember-dark',
    name: 'Warm Ember',
    isLight: false,
    bg: '#21201F',
    surface: '#2A2826',
    surfaceHover: '#353230',
    accent: '#D97524',
    onAccent: '#1B1917',
    text: '#F4F1EC',
    textMuted: '#99928A',
    boxLine: '#6F6860',
    cellLine: 'rgba(255, 248, 240, 0.055)',
    outline: 'rgba(255, 248, 240, 0.22)',
    crosshairBg: 'rgba(217, 117, 36, 0.11)',
    selectedEmptyBg: 'rgba(217, 117, 36, 0.22)',
    errorColor: '#FB7185',
    errorBg: 'rgba(251, 113, 133, 0.18)',
    swatchCore: '#21201F',
    swatchRing: '#D97524',
  },
  {
    id: 'clay-dark',
    name: 'Muted Clay',
    isLight: false,
    bg: '#1F1D1E',
    surface: '#292627',
    surfaceHover: '#343031',
    accent: '#C49A95',
    onAccent: '#1D191A',
    text: '#F5EFEF',
    textMuted: '#9E9291',
    boxLine: '#6E6362',
    cellLine: 'rgba(255, 244, 244, 0.055)',
    outline: 'rgba(255, 244, 244, 0.22)',
    crosshairBg: 'rgba(196, 154, 149, 0.10)',
    selectedEmptyBg: 'rgba(196, 154, 149, 0.22)',
    errorColor: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.18)',
    swatchCore: '#1F1D1E',
    swatchRing: '#C49A95',
  },
  {
    id: 'ochre-dark',
    name: 'Brushed Ochre',
    isLight: false,
    bg: '#1E1D1A',
    surface: '#282622',
    surfaceHover: '#33302B',
    accent: '#B39356',
    onAccent: '#1A1916',
    text: '#F4F1EA',
    textMuted: '#989284',
    boxLine: '#6C665B',
    cellLine: 'rgba(255, 250, 238, 0.055)',
    outline: 'rgba(255, 250, 238, 0.22)',
    crosshairBg: 'rgba(179, 147, 86, 0.10)',
    selectedEmptyBg: 'rgba(179, 147, 86, 0.22)',
    errorColor: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.18)',
    swatchCore: '#1E1D1A',
    swatchRing: '#B39356',
  },
  {
    id: 'sage-dark',
    name: 'Moss Sage',
    isLight: false,
    bg: '#1D211D',
    surface: '#252B25',
    surfaceHover: '#2E362E',
    accent: '#A9C79E',
    onAccent: '#181C18',
    text: '#EFF4EE',
    textMuted: '#8D998B',
    boxLine: '#636E62',
    cellLine: 'rgba(240, 255, 240, 0.055)',
    outline: 'rgba(240, 255, 240, 0.22)',
    crosshairBg: 'rgba(169, 199, 158, 0.095)',
    selectedEmptyBg: 'rgba(169, 199, 158, 0.21)',
    errorColor: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.18)',
    swatchCore: '#1D211D',
    swatchRing: '#A9C79E',
  },
  {
    id: 'berry-dark',
    name: 'Rose Berry',
    isLight: false,
    bg: '#1F1B1D',
    surface: '#2A2427',
    surfaceHover: '#362E32',
    accent: '#D4577D',
    onAccent: '#1A1517',
    text: '#F7EFF2',
    textMuted: '#9F8F95',
    boxLine: '#6F5F66',
    cellLine: 'rgba(255, 240, 246, 0.055)',
    outline: 'rgba(255, 240, 246, 0.22)',
    crosshairBg: 'rgba(212, 87, 125, 0.11)',
    selectedEmptyBg: 'rgba(212, 87, 125, 0.23)',
    errorColor: '#FCA5A5',
    errorBg: 'rgba(239, 68, 68, 0.22)',
    swatchCore: '#1F1B1D',
    swatchRing: '#D4577D',
  },
  {
    id: 'emerald-dark',
    name: 'Forest Signal',
    isLight: false,
    bg: '#111614',
    surface: '#1A221F',
    surfaceHover: '#222D29',
    accent: '#2EA84F',
    onAccent: '#0B110D',
    text: '#ECF6EF',
    textMuted: '#83998B',
    boxLine: '#4E6557',
    cellLine: 'rgba(235, 255, 242, 0.06)',
    outline: 'rgba(235, 255, 242, 0.22)',
    crosshairBg: 'rgba(46, 168, 79, 0.11)',
    selectedEmptyBg: 'rgba(46, 168, 79, 0.24)',
    errorColor: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.20)',
    swatchCore: '#111614',
    swatchRing: '#2EA84F',
  },
  {
    id: 'porcelain-rose',
    name: 'Porcelain Rose',
    isLight: true,
    bg: '#F6F6F8',
    surface: '#EAECEF',
    surfaceHover: '#DFE3E8',
    accent: '#A84A63',
    onAccent: '#FFFFFF',
    text: '#1D2229',
    textMuted: '#646E7B',
    boxLine: '#959FAD',
    cellLine: 'rgba(29, 34, 41, 0.08)',
    outline: 'rgba(29, 34, 41, 0.20)',
    crosshairBg: 'rgba(168, 74, 99, 0.085)',
    selectedEmptyBg: 'rgba(168, 74, 99, 0.18)',
    errorColor: '#DC2626',
    errorBg: 'rgba(220, 38, 38, 0.13)',
    swatchCore: '#F6F6F8',
    swatchRing: '#A84A63',
  },
  {
    id: 'parchment-olive',
    name: 'Warm Parchment',
    isLight: true,
    bg: '#F7F6F1',
    surface: '#ECEAE1',
    surfaceHover: '#E2DFD3',
    accent: '#9A8E5F',
    onAccent: '#FFFFFF',
    text: '#22211C',
    textMuted: '#6D695B',
    boxLine: '#9E998A',
    cellLine: 'rgba(34, 33, 28, 0.08)',
    outline: 'rgba(34, 33, 28, 0.20)',
    crosshairBg: 'rgba(154, 142, 95, 0.10)',
    selectedEmptyBg: 'rgba(154, 142, 95, 0.20)',
    errorColor: '#DC2626',
    errorBg: 'rgba(220, 38, 38, 0.13)',
    swatchCore: '#F7F6F1',
    swatchRing: '#9A8E5F',
  },
  {
    id: 'amoled-white',
    name: 'AMOLED Mono',
    isLight: false,
    bg: '#000000',
    surface: '#141416',
    surfaceHover: '#1F1F23',
    accent: '#FFFFFF',
    onAccent: '#000000',
    text: '#FFFFFF',
    textMuted: '#8A8A94',
    boxLine: '#5A5A64',
    cellLine: 'rgba(255, 255, 255, 0.075)',
    outline: 'rgba(255, 255, 255, 0.28)',
    crosshairBg: 'rgba(255, 255, 255, 0.085)',
    selectedEmptyBg: 'rgba(255, 255, 255, 0.18)',
    errorColor: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.22)',
    swatchCore: '#000000',
    swatchRing: '#FFFFFF',
  },
  {
    id: 'amoled-crimson',
    name: 'AMOLED Crimson',
    isLight: false,
    bg: '#000000',
    surface: '#141213',
    surfaceHover: '#211B1D',
    accent: '#E0242E',
    onAccent: '#FFFFFF',
    text: '#FAFAFA',
    textMuted: '#8E8486',
    boxLine: '#5C4F52',
    cellLine: 'rgba(255, 255, 255, 0.07)',
    outline: 'rgba(255, 255, 255, 0.26)',
    crosshairBg: 'rgba(224, 36, 46, 0.14)',
    selectedEmptyBg: 'rgba(224, 36, 46, 0.26)',
    errorColor: '#FCA5A5',
    errorBg: 'rgba(248, 113, 113, 0.26)',
    swatchCore: '#000000',
    swatchRing: '#E0242E',
  },
  {
    id: 'amoled-cobalt',
    name: 'AMOLED Cobalt',
    isLight: false,
    bg: '#000000',
    surface: '#11141B',
    surfaceHover: '#1B202B',
    accent: '#3B82F6',
    onAccent: '#FFFFFF',
    text: '#F8FAFC',
    textMuted: '#8190A8',
    boxLine: '#475569',
    cellLine: 'rgba(255, 255, 255, 0.07)',
    outline: 'rgba(255, 255, 255, 0.26)',
    crosshairBg: 'rgba(59, 130, 246, 0.14)',
    selectedEmptyBg: 'rgba(59, 130, 246, 0.26)',
    errorColor: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.22)',
    swatchCore: '#000000',
    swatchRing: '#3B82F6',
  },
  {
    id: 'amoled-cyan',
    name: 'AMOLED Cyan',
    isLight: false,
    bg: '#000000',
    surface: '#0F1618',
    surfaceHover: '#172326',
    accent: '#22D3EE',
    onAccent: '#021215',
    text: '#F0FDFA',
    textMuted: '#7E989E',
    boxLine: '#465F66',
    cellLine: 'rgba(255, 255, 255, 0.07)',
    outline: 'rgba(255, 255, 255, 0.26)',
    crosshairBg: 'rgba(34, 211, 238, 0.12)',
    selectedEmptyBg: 'rgba(34, 211, 238, 0.24)',
    errorColor: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.22)',
    swatchCore: '#000000',
    swatchRing: '#22D3EE',
  },
  {
    id: 'amoled-lime',
    name: 'AMOLED Volt',
    isLight: false,
    bg: '#000000',
    surface: '#14170E',
    surfaceHover: '#1F2416',
    accent: '#A3E635',
    onAccent: '#0B1003',
    text: '#F7FEE7',
    textMuted: '#8B957A',
    boxLine: '#556146',
    cellLine: 'rgba(255, 255, 255, 0.07)',
    outline: 'rgba(255, 255, 255, 0.26)',
    crosshairBg: 'rgba(163, 230, 53, 0.12)',
    selectedEmptyBg: 'rgba(163, 230, 53, 0.24)',
    errorColor: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.22)',
    swatchCore: '#000000',
    swatchRing: '#A3E635',
  },
];

export const DEFAULT_SUDOKU_THEME_ID: SudokuThemeId = 'periwinkle-dark';

const THEME_MAP = new Map<SudokuThemeId, SudokuTheme>(
  SUDOKU_THEMES.map((t) => [t.id, t])
);

export function isValidSudokuThemeId(value: unknown): value is SudokuThemeId {
  return typeof value === 'string' && THEME_MAP.has(value as SudokuThemeId);
}

export function getSudokuTheme(id: SudokuThemeId | undefined): SudokuTheme {
  return (id ? THEME_MAP.get(id) : undefined) ?? SUDOKU_THEMES[0];
}

/**
 * Formats seconds into crisp minimalist durations matching the board HUD and Times screen:
 * e.g. 0S, 52S, 1M 27S, 1H 04M
 */
export function formatCleanDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hours > 0) {
    return `${hours}H ${String(mins).padStart(2, '0')}M`;
  }
  if (mins > 0) {
    return `${mins}M ${secs}S`;
  }
  return `${secs}S`;
}

/** Formats a completion timestamp as e.g. "30 Nov 2026" */
export function formatRecordDate(timestamp: number): string {
  const d = new Date(timestamp);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}
