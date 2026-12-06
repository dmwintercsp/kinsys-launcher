export type ArtifactMorphology = 'caustic-veil';
export type ArtifactPaletteMode =
  | 'opal-pearl'
  | 'video-cycle'
  | 'rose-aurora'
  | 'glacial-caustic'
  | 'cobalt-star'
  | 'ultraviolet-silk'
  | 'emerald-veil';
export type ArtifactCognitiveState = 'idle' | 'listening' | 'thinking' | 'responding';

export interface RgbTriplet {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
}

export interface ArtifactChromaticPhase {
  id: Exclude<ArtifactPaletteMode, 'video-cycle'>;
  name: string;
  subtitle: string;
  primary: RgbTriplet;
  secondary: RgbTriplet;
  highlight: RgbTriplet;
  starColor: RgbTriplet;
  swatchHex: [string, string, string];
}

/**
 * Curated chromatic spectra for Kinto Aura's Opalescent Orb.
 * Indices 0..4 hold the five aurora projector phases; index 5 is Opal Pearl.
 */
export const VIDEO_CHROMATIC_PHASES: ArtifactChromaticPhase[] = [
  {
    id: 'rose-aurora',
    name: 'Rose Aurora',
    subtitle: 'Magenta-violet subsurface glow & cyan glass refraction',
    primary: { r: 1.0, g: 0.34, b: 0.7 },
    secondary: { r: 0.56, g: 0.38, b: 0.98 },
    highlight: { r: 0.44, g: 0.93, b: 1.0 },
    starColor: { r: 0.58, g: 1.0, b: 0.9 },
    swatchHex: ['#FF57B2', '#8F61FA', '#70EDFF'],
  },
  {
    id: 'glacial-caustic',
    name: 'Glacial Caustic',
    subtitle: 'Bioluminescent turquoise water-glass & arctic speculars',
    primary: { r: 0.08, g: 0.86, b: 1.0 },
    secondary: { r: 0.12, g: 0.48, b: 0.96 },
    highlight: { r: 0.68, g: 1.0, b: 0.98 },
    starColor: { r: 0.74, g: 1.0, b: 0.98 },
    swatchHex: ['#14DBFF', '#1F7AF5', '#ADFFFA'],
  },
  {
    id: 'cobalt-star',
    name: 'Cobalt Starfield',
    subtitle: 'Deep ultramarine glass body with emerald micro-sparks',
    primary: { r: 0.22, g: 0.32, b: 1.0 },
    secondary: { r: 0.44, g: 0.24, b: 0.96 },
    highlight: { r: 0.48, g: 0.9, b: 1.0 },
    starColor: { r: 0.45, g: 1.0, b: 0.84 },
    swatchHex: ['#3852FF', '#703DF5', '#7AE6FF'],
  },
  {
    id: 'ultraviolet-silk',
    name: 'Ultraviolet Silk',
    subtitle: 'Amethyst-magenta caustic pleats & pearl highlights',
    primary: { r: 0.74, g: 0.24, b: 1.0 },
    secondary: { r: 1.0, g: 0.28, b: 0.64 },
    highlight: { r: 0.92, g: 0.74, b: 1.0 },
    starColor: { r: 0.82, g: 1.0, b: 0.94 },
    swatchHex: ['#BD3DFF', '#FF47A3', '#EBBDFF'],
  },
  {
    id: 'emerald-veil',
    name: 'Emerald Veil',
    subtitle: 'Aurora borealis emerald-teal crystal & crisp starlight',
    primary: { r: 0.06, g: 0.9, b: 0.54 },
    secondary: { r: 0.06, g: 0.64, b: 0.54 },
    highlight: { r: 0.72, g: 1.0, b: 0.88 },
    starColor: { r: 0.84, g: 1.0, b: 0.92 },
    swatchHex: ['#0FE68A', '#0FA38A', '#B8FFE0'],
  },
  {
    id: 'opal-pearl',
    name: 'Opal Pearl',
    subtitle: 'Iridescent mother-of-pearl glass, icy cyan & warm rose refraction',
    primary: { r: 0.66, g: 0.92, b: 1.0 },
    secondary: { r: 0.88, g: 0.78, b: 0.98 },
    highlight: { r: 0.98, g: 0.99, b: 1.0 },
    starColor: { r: 1.0, g: 0.96, b: 0.92 },
    swatchHex: ['#A8EBFF', '#E0C7FA', '#FBE9E7'],
  },
];

export const ARTIFACT_MORPHOLOGIES: {
  id: ArtifactMorphology;
  index: number;
  name: string;
  shortLabel: string;
  desc: string;
}[] = [
  {
    id: 'caustic-veil',
    index: 0,
    name: 'Opalescent Orb',
    shortLabel: 'Orb',
    desc: 'Breathing liquid-glass sphere with radial caustic veins & Fresnel rim',
  },
];

export interface CognitiveStatePhysics {
  speed: number;
  turbulence: number;
  dispersion: number;
  brightness: number;
  breatheScale: number;
}

export function getCognitiveStatePhysics(state: ArtifactCognitiveState): CognitiveStatePhysics {
  switch (state) {
    case 'listening':
      return {
        speed: 1.25,
        turbulence: 1.15,
        dispersion: 1.25,
        brightness: 1.18,
        breatheScale: 1.08,
      };
    case 'thinking':
      return {
        speed: 1.95,
        turbulence: 1.55,
        dispersion: 1.65,
        brightness: 1.26,
        breatheScale: 0.96,
      };
    case 'responding':
      return {
        speed: 1.45,
        turbulence: 1.28,
        dispersion: 1.4,
        brightness: 1.28,
        breatheScale: 1.12,
      };
    case 'idle':
    default:
      return {
        speed: 0.62,
        turbulence: 0.88,
        dispersion: 0.95,
        brightness: 0.96,
        breatheScale: 1.0,
      };
  }
}

export function lerpRgb(a: RgbTriplet, b: RgbTriplet, t: number): RgbTriplet {
  const k = Math.min(1, Math.max(0, t));
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

/**
 * Samples the active RGB palette at elapsed time (seconds).
 * In 'video-cycle' mode, smoothly blends through all 5 projector video phases.
 */
export function sampleArtifactColors(
  mode: ArtifactPaletteMode,
  elapsedSec: number
): {
  primary: RgbTriplet;
  secondary: RgbTriplet;
  highlight: RgbTriplet;
  starColor: RgbTriplet;
} {
  if (mode !== 'video-cycle') {
    const found =
      VIDEO_CHROMATIC_PHASES.find((p) => p.id === mode) ?? VIDEO_CHROMATIC_PHASES[0];
    return {
      primary: found.primary,
      secondary: found.secondary,
      highlight: found.highlight,
      starColor: found.starColor,
    };
  }

  const cycleDurationSec = 26;
  const count = VIDEO_CHROMATIC_PHASES.length;
  const wrapped = ((((elapsedSec % cycleDurationSec) + cycleDurationSec) % cycleDurationSec) /
    cycleDurationSec) *
    count;
  const idxA = Math.floor(wrapped) % count;
  const idxB = (idxA + 1) % count;
  const rawT = wrapped - Math.floor(wrapped);
  // Smoothstep blend for organic projector fade
  const smoothT = rawT * rawT * (3 - 2 * rawT);

  const phaseA = VIDEO_CHROMATIC_PHASES[idxA];
  const phaseB = VIDEO_CHROMATIC_PHASES[idxB];

  return {
    primary: lerpRgb(phaseA.primary, phaseB.primary, smoothT),
    secondary: lerpRgb(phaseA.secondary, phaseB.secondary, smoothT),
    highlight: lerpRgb(phaseA.highlight, phaseB.highlight, smoothT),
    starColor: lerpRgb(phaseA.starColor, phaseB.starColor, smoothT),
  };
}

export function parseHexToRgbTriplet(hex: string): RgbTriplet {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16) / 255,
      g: parseInt(clean[1] + clean[1], 16) / 255,
      b: parseInt(clean[2] + clean[2], 16) / 255,
    };
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16) / 255,
      g: parseInt(clean.slice(2, 4), 16) / 255,
      b: parseInt(clean.slice(4, 6), 16) / 255,
    };
  }
  return { r: 0.66, g: 0.92, b: 1.0 };
}

/**
 * Samples living RGB uniforms for AURA's Three.js orb & swirling star-dust particles
 * directly from a Theme's atmosphere.auraParticlePalette [primaryHex, secondaryHex, coreGlowHex].
 */
export function sampleThemeAuraColors(
  auraPalette: [string, string, string],
  elapsedSec: number
): {
  primary: RgbTriplet;
  secondary: RgbTriplet;
  highlight: RgbTriplet;
  starColor: RgbTriplet;
} {
  const c1 = parseHexToRgbTriplet(auraPalette[0]);
  const c2 = parseHexToRgbTriplet(auraPalette[1]);
  const core = parseHexToRgbTriplet(auraPalette[2]);
  const breathe = 0.5 + 0.5 * Math.sin(elapsedSec * 0.65);

  return {
    primary: lerpRgb(c1, core, breathe * 0.18),
    secondary: lerpRgb(c2, c1, breathe * 0.22),
    highlight: core,
    starColor: lerpRgb(core, c1, 0.28),
  };
}

export function getMorphologyIndex(morphology: ArtifactMorphology): number {
  return ARTIFACT_MORPHOLOGIES.find((m) => m.id === morphology)?.index ?? 0;
}
