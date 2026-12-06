import type { EdgeControlStyle, SensuTheme } from '../types/launcher';
import type { ThemePalette } from './vaneThemes';

export type SliderArchitectureVariant = 'liquid-capsule' | 'vertical-capsule';

export type SliderThumbShape = 'orb' | 'notch-bar' | 'ring' | 'pill-cap';

export interface ArchitectureSliderSpec {
  variant: SliderArchitectureVariant;
  lineCap: 'round' | 'butt';
  trackWidthPx: number;
  activeTrackWidthPx: number;
  fillInsetPx: number;
  rimStrokeWidth: number;
  thumbShape: SliderThumbShape;
  /** Subtle glass specular highlight along capsule */
  showSpecularHighlight: boolean;
  /** Spine vertical bar corner radius in px */
  spineRadiusPx: number;
  sliderDesignId: string;
}

export interface SkinSurfaceSpec {
  theme: SensuTheme;
  /** Clean 1px–1.4px border weight */
  sliceStrokeWidth: number;
  activeSliceStrokeWidth: number;
  /** Subtle directional glass rim on translucent glass themes */
  useSpecularGlassRim: boolean;
  /** Crisp anodized inner top highlight on light matte hardware themes */
  useMatteBevel: boolean;
  /** Keycap radius for Curved Spine */
  keycapRadiusPx: number;
}

/**
 * Clean, minimal slider hardware specifications per Arc Architecture (Kinetic Orbit vs Curved Spine).
 * Structural track mechanics (pill, dot-matrix, hairline gauge, Nixie tubes, etc.) are controlled by Arc Skin.
 */
export function getArchitectureSliderSpec(
  style: EdgeControlStyle,
  theme: SensuTheme,
  palette: ThemePalette
): ArchitectureSliderSpec {
  const isGlassLike = theme === 'visionos' || theme === 'opalescent' || palette.blurBg;

  switch (style) {
    case 'spine':
      return {
        variant: 'vertical-capsule',
        lineCap: 'round',
        trackWidthPx: 20,
        activeTrackWidthPx: 22,
        fillInsetPx: 4,
        rimStrokeWidth: 1.1,
        thumbShape: 'orb',
        showSpecularHighlight: isGlassLike,
        spineRadiusPx: theme === 'te-field' ? 10 : 999,
        sliderDesignId: 'spine-vertical-capsule',
      };

    case 'orbit':
    default:
      return {
        variant: 'liquid-capsule',
        lineCap: 'round',
        trackWidthPx: 10,
        activeTrackWidthPx: 12,
        fillInsetPx: 3.8,
        rimStrokeWidth: 1.2,
        thumbShape: 'orb',
        showSpecularHighlight: true,
        spineRadiusPx: 999,
        sliderDesignId: 'orbit-liquid-capsule',
      };
  }
}

/**
 * Clean, restrained surface craft specification per Skin.
 * Elevates each theme through refined finish (frosted glass, matte anodized
 * aluminum, crisp OLED ink) with zero noisy SVG patterns or clutter.
 */
export function getSkinSurfaceSpec(theme: SensuTheme, palette: ThemePalette): SkinSurfaceSpec {
  const isGlass =
    theme === 'visionos' || theme === 'opalescent' || theme === 'frostbite' || palette.blurBg;
  const isMatteLight = theme === 'te-field' || palette.isLight;

  return {
    theme,
    sliceStrokeWidth:
      theme === 'phantom' ? 1.35 : theme === 'los-santos' ? 1.6 : theme === 'frostbite' ? 1.0 : 1.05,
    activeSliceStrokeWidth:
      theme === 'phantom' ? 1.85 : theme === 'los-santos' ? 2.2 : 1.65,
    useSpecularGlassRim: isGlass,
    useMatteBevel: isMatteLight,
    keycapRadiusPx:
      theme === 'te-field'
        ? 8
        : theme === 'tf141' || theme === 'frostbite'
          ? 4
          : theme === 'los-santos'
            ? 6
            : theme === 'visionos' || theme === 'opalescent'
              ? 12
              : 10,
  };
}

/**
 * Pure inward edge-swipe detector for Vane's edge handles.
 * Ensures Vane opens strictly on an intentional inward slide from the screen
 * edge — NEVER accidentally on simple touch/hold or vertical scrolling.
 */
export const EDGE_SWIPE_OPEN_THRESHOLD_PX = 18;

export function evaluateEdgeInwardSwipe(params: {
  edge: 'left' | 'right';
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  thresholdPx?: number;
}): { shouldOpen: boolean; inwardPx: number; verticalPx: number; progress: number } {
  const {
    edge,
    startX,
    startY,
    currentX,
    currentY,
    thresholdPx = EDGE_SWIPE_OPEN_THRESHOLD_PX,
  } = params;

  const inwardPx = edge === 'right' ? startX - currentX : currentX - startX;
  const verticalPx = Math.abs(currentY - startY);
  const progress = Math.max(0, Math.min(1, inwardPx / thresholdPx));
  // Require inward pull past threshold AND predominantly inward (not a vertical scroll)
  const shouldOpen = inwardPx >= thresholdPx && inwardPx >= verticalPx * 0.55;

  return { shouldOpen, inwardPx, verticalPx, progress };
}
