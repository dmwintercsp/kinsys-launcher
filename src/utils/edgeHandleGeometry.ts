import type { HandleShape } from '../types/launcher';

export const MIN_HANDLE_THICKNESS_DP = 1;
export const MAX_HANDLE_THICKNESS_DP = 14;

export interface EdgeHandleDimensions {
  /** Rendered visual width (or outer diameter/span) in CSS pixels */
  widthPx: number;
  /** Optional stroke width for SVG shapes like moon */
  strokeWidthPx: number;
  /** Offset from the screen edge bezel in CSS pixels (0 for flush shapes) */
  insetPx: number;
  /** Corner radius in CSS pixels */
  borderRadiusPx: number;
  /** Whether to draw the inner tactile grip notch on the tab shape */
  showGrip: boolean;
  /** Width of the inner grip notch in CSS pixels */
  gripWidthPx: number;
  /** Soft blur amount for aurora handle */
  blurPx: number;
}

/**
 * Computes strictly monotonic, proportional visual dimensions for all 8 Sensu edge handle shapes
 * across the full 1..14 dp thickness range so every shape thins smoothly all the way down to 1 dp
 * without hitting an artificial floor around 5 dp.
 */
export function computeEdgeHandleDimensions(
  shape: HandleShape,
  rawThicknessPx: number
): EdgeHandleDimensions {
  const t = Math.max(
    MIN_HANDLE_THICKNESS_DP,
    Math.min(MAX_HANDLE_THICKNESS_DP, Number.isFinite(rawThicknessPx) ? rawThicknessPx : 6)
  );

  switch (shape) {
    case 'prism': {
      // Refractive glass optical edge prism: 1.2px hairline at 1dp -> 15.5px at 14dp
      const widthPx = Number((0.1 + t * 1.1).toFixed(1));
      return {
        widthPx,
        strokeWidthPx: Number(Math.max(1, widthPx * 0.25).toFixed(1)),
        insetPx: 0,
        borderRadiusPx: Number(Math.min(6, Math.max(1, widthPx * 0.45)).toFixed(1)),
        showGrip: widthPx >= 5.5,
        gripWidthPx: 1,
        blurPx: 0,
      };
    }

    case 'vernier': {
      // Precision optical tick ruler along bezel: 2.5px at 1dp -> 19.4px at 14dp
      const widthPx = Number((1.2 + t * 1.3).toFixed(1));
      const strokeWidthPx = Number((0.8 + t * 0.14).toFixed(2));
      return {
        widthPx,
        strokeWidthPx,
        insetPx: 0,
        borderRadiusPx: 0,
        showGrip: false,
        gripWidthPx: 0,
        blurPx: 0,
      };
    }

    case 'meniscus': {
      // Fluid liquid-glass bezel meniscus curve: 2.2px at 1dp -> 19.1px at 14dp
      const widthPx = Number((0.9 + t * 1.3).toFixed(1));
      return {
        widthPx,
        strokeWidthPx: Number((0.75 + t * 0.2).toFixed(2)),
        insetPx: 0,
        borderRadiusPx: widthPx,
        showGrip: false,
        gripWidthPx: 0,
        blurPx: 0,
      };
    }

    case 'pulse': {
      // Tapered luminous Aura filament: 1.0px at 1dp -> 10.1px at 14dp
      const widthPx = Number((0.3 + t * 0.7).toFixed(1));
      return {
        widthPx,
        strokeWidthPx: widthPx,
        insetPx: t <= 3 ? 1.5 : 3.5,
        borderRadiusPx: 999,
        showGrip: false,
        gripWidthPx: 0,
        blurPx: Number(Math.min(1.4, 0.15 + t * 0.08).toFixed(2)),
      };
    }

    case 'thread': {
      // Hairline filament: 1.0px at 1dp -> 6.2px at 14dp
      const widthPx = Number((0.6 + t * 0.4).toFixed(1));
      return {
        widthPx,
        strokeWidthPx: widthPx,
        insetPx: t <= 3 ? 2 : 4,
        borderRadiusPx: 999,
        showGrip: false,
        gripWidthPx: 0,
        blurPx: 0,
      };
    }

    case 'glow': {
      // Soft edge aura: 3px at 1dp -> 29px at 14dp
      const widthPx = Math.round(1 + t * 2);
      return {
        widthPx,
        strokeWidthPx: 0,
        insetPx: 0,
        borderRadiusPx: 999,
        showGrip: false,
        gripWidthPx: 0,
        blurPx: 0,
      };
    }

    case 'beads': {
      // 5 vertical dots: 1.6px at 1dp -> 10.1px at 14dp
      const widthPx = Number((0.95 + t * 0.65).toFixed(1));
      return {
        widthPx,
        strokeWidthPx: 0,
        insetPx: t <= 3 ? 2 : 5,
        borderRadiusPx: 999,
        showGrip: false,
        gripWidthPx: 0,
        blurPx: 0,
      };
    }

    case 'drop': {
      // Flush droplet: 2px at 1dp -> 19px at 14dp
      const widthPx = Math.max(2, Math.round(0.7 + t * 1.3));
      return {
        widthPx,
        strokeWidthPx: 0,
        insetPx: 0,
        borderRadiusPx: widthPx,
        showGrip: false,
        gripWidthPx: 0,
        blurPx: 0,
      };
    }

    case 'moon': {
      // Curved crescent: 3px at 1dp -> 22px at 14dp, stroke 1.0px -> 5.6px
      const widthPx = Math.round(1.5 + t * 1.45);
      const strokeWidthPx = Number((0.65 + t * 0.35).toFixed(1));
      return {
        widthPx,
        strokeWidthPx,
        insetPx: 0,
        borderRadiusPx: 0,
        showGrip: false,
        gripWidthPx: 0,
        blurPx: 0,
      };
    }

    case 'tab': {
      // Flush tactile tab: 1.5px at 1dp -> 19.6px at 14dp (true razor-thin scaling!)
      const widthPx = Number((0.1 + t * 1.4).toFixed(1));
      const borderRadiusPx = Number(Math.min(8, Math.max(1.5, widthPx * 0.6)).toFixed(1));
      return {
        widthPx,
        strokeWidthPx: 0,
        insetPx: 0,
        borderRadiusPx,
        showGrip: widthPx >= 7,
        gripWidthPx: widthPx >= 11 ? 2 : 1,
        blurPx: 0,
      };
    }

    case 'aurora': {
      // Iridescent edge ribbon: 2px at 1dp -> 22px at 14dp
      const widthPx = Math.round(0.5 + t * 1.55);
      const blurPx = Number(Math.min(1.8, 0.25 + t * 0.11).toFixed(2));
      return {
        widthPx,
        strokeWidthPx: 0,
        insetPx: 0,
        borderRadiusPx: 999,
        showGrip: false,
        gripWidthPx: 0,
        blurPx,
      };
    }

    case 'pill':
    default: {
      // Classic Sensu pill: exact 1:1 dp thickness from 1px hairline up to 14px
      const widthPx = Number(t.toFixed(1));
      return {
        widthPx,
        strokeWidthPx: 0,
        insetPx: t <= 2 ? 1.5 : t <= 4 ? 3 : 5,
        borderRadiusPx: 999,
        showGrip: false,
        gripWidthPx: 0,
        blurPx: 0,
      };
    }
  }
}
