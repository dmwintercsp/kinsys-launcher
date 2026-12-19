import type { AnchorEdge, CurvedSliderMode } from '../types/launcher';

export type CurvedSliderType = 'brightness' | 'volume';

export interface Point2D {
  x: number;
  y: number;
}

export interface PieMetrics {
  deadZoneRadiusPx: number;
  ring1InnerPx: number;
  ring1OuterPx: number;
  ring2InnerPx: number;
  ring2OuterPx: number;
  sliderInnerPx: number;
  sliderOuterPx: number;
}

export type PieHitResult =
  | { kind: 'dead-zone' }
  | { kind: 'outside' }
  | { kind: 'ring1'; index: number }
  | { kind: 'ring2'; index: number }
  | { kind: 'outer'; index: number }
  | { kind: 'slider'; sliderType: CurvedSliderType; value: number };

export const FAN_SWEEP_DEG = 160;
export const EDGE_FORGIVENESS_DEG = 16;

// Sticky Sub-Ring Hysteresis constants: once a nested sub-ring opens, expand radial
// and angular capture zones so fast thumb navigation does not accidentally collapse it.
export const SUB_RING_OUTER_HYSTERESIS_PX = 32;
export const SUB_RING_INNER_HYSTERESIS_PX = 12;
export const SUB_RING_ANGULAR_CORRIDOR_DEG = 18;

// Upper curved arc = Brightness (0.04..0.46), Lower curved arc = Volume (0.54..0.96)
export const BRIGHTNESS_TOP_FRAC = 0.04;
export const BRIGHTNESS_BOT_FRAC = 0.46;
export const VOLUME_TOP_FRAC = 0.54;
export const VOLUME_BOT_FRAC = 0.96;

// Share the drawn bounds with both continuous and sticky scrubbing.
const soloBrightness = { top: 0.07, bottom: 0.93 };
const dualBrightness = { top: BRIGHTNESS_TOP_FRAC, bottom: BRIGHTNESS_BOT_FRAC };

export function brightnessTrack(mode: CurvedSliderMode) {
  return mode === 'brightness' ? soloBrightness : dualBrightness;
}

export function sliderLevel(position: number, top: number, bottom: number): number {
  return Math.min(1, Math.max(0, (bottom - position) / (bottom - top)));
}

export function computePieMetrics(
  pieScale: number,
  deadZonePx: number,
  stageWidth?: number,
  outerRingEnabled = true
): PieMetrics {
  const baseScale = Math.min(1.55, Math.max(0.82, pieScale));
  const clampedDead = Math.min(64, Math.max(32, deadZonePx));

  const ring1Depth = outerRingEnabled ? 54 : 64;
  const ring2Depth = outerRingEnabled ? 54 : 58;
  const sliderDepth = outerRingEnabled ? 22 : 24;
  const unscaledOuter = outerRingEnabled
    ? clampedDead + 5 + ring1Depth + 5 + ring2Depth + 7 + sliderDepth
    : clampedDead + 6 + ring1Depth + 8 + ring2Depth;

  const fitScale =
    stageWidth && stageWidth > 0 ? Math.min(1.6, (stageWidth * 0.98) / unscaledOuter) : 1.6;
  const s = Math.min(baseScale, Math.max(0.66, fitScale));

  const dead = clampedDead * s;
  const ring1Inner = dead + 5;
  const ring1Outer = ring1Inner + ring1Depth * s;
  const ring2Inner = ring1Outer + 5;
  const ring2Outer = ring2Inner + ring2Depth * s;
  const sliderInner = outerRingEnabled ? ring2Outer + 6 : ring1Outer + 10;
  const sliderOuter = sliderInner + sliderDepth * s;

  return {
    deadZoneRadiusPx: dead,
    ring1InnerPx: ring1Inner,
    ring1OuterPx: ring1Outer,
    ring2InnerPx: ring2Inner,
    ring2OuterPx: ring2Outer,
    sliderInnerPx: sliderInner,
    sliderOuterPx: sliderOuter,
  };
}

/**
 * Returns the starting angle in screen coordinates (0 deg = 3 o'clock, +90 deg = 6 o'clock)
 * for the fan sweep on the given edge.
 */
export function fanStartDeg(edge: AnchorEdge): number {
  return edge === 'right'
    ? 180 - FAN_SWEEP_DEG / 2 // 100 deg -> 260 deg (opens to the left)
    : 360 - FAN_SWEEP_DEG / 2; // 280 deg -> 80 deg (opens to the right)
}

/**
 * Maps a touch/pointer coordinate relative to the fan pivot into a top-to-bottom
 * normalized fraction [0 = top of fan, 1 = bottom of fan], or null if behind the edge.
 */
export function topToBottomFraction(
  anchor: Point2D,
  touch: Point2D,
  edge: AnchorEdge,
  edgeForgivenessDeg = EDGE_FORGIVENESS_DEG
): number | null {
  let deg = (Math.atan2(touch.y - anchor.y, touch.x - anchor.x) * 180) / Math.PI;
  if (deg < 0) deg += 360;

  const rel = (deg - fanStartDeg(edge) + 360) % 360;
  let clampedRel: number;

  if (rel >= 0 && rel <= FAN_SWEEP_DEG) {
    clampedRel = rel;
  } else if (rel > FAN_SWEEP_DEG && rel <= FAN_SWEEP_DEG + edgeForgivenessDeg) {
    clampedRel = FAN_SWEEP_DEG;
  } else if (rel >= 360 - edgeForgivenessDeg) {
    clampedRel = 0;
  } else {
    return null;
  }

  const norm = clampedRel / FAN_SWEEP_DEG;
  return edge === 'left' ? norm : 1 - norm;
}

export function hitTestPie(params: {
  anchor: Point2D;
  touch: Point2D;
  edge: AnchorEdge;
  metrics: PieMetrics;
  ring1Count: number;
  activeSubRingCount: number;
  outerRingCount?: number;
  sliderMode: CurvedSliderMode;
  flickToSelect?: boolean;
}): PieHitResult {
  const {
    anchor,
    touch,
    edge,
    metrics,
    ring1Count,
    activeSubRingCount,
    outerRingCount = 0,
    sliderMode,
    flickToSelect = true,
  } = params;

  const dist = Math.hypot(touch.x - anchor.x, touch.y - anchor.y);

  if (dist <= metrics.deadZoneRadiusPx) {
    return { kind: 'dead-zone' };
  }

  // Use generous ±18° angular corridor whenever a nested sub-ring is open
  const angularCorridor =
    activeSubRingCount > 0 ? SUB_RING_ANGULAR_CORRIDOR_DEG : EDGE_FORGIVENESS_DEG;
  const topFrac = topToBottomFraction(anchor, touch, edge, angularCorridor);
  if (topFrac === null) {
    return { kind: 'outside' };
  }

  // Sticky Nested Sub-Ring Hitbox (Hysteresis):
  // Expands +12px inward and at least +32px outward beyond the visual sub-ring arc,
  // tracking the nearest sub-item along that angle so slight overshoot never collapses it.
  if (activeSubRingCount > 0) {
    const subRingMinDist = Math.max(
      metrics.deadZoneRadiusPx + 2,
      metrics.ring2InnerPx - SUB_RING_INNER_HYSTERESIS_PX
    );
    const subRingMaxDist = Math.max(
      metrics.ring2OuterPx + SUB_RING_OUTER_HYSTERESIS_PX,
      flickToSelect ? metrics.ring2OuterPx * 1.48 : metrics.ring2OuterPx + SUB_RING_OUTER_HYSTERESIS_PX
    );
    if (dist >= subRingMinDist && dist <= subRingMaxDist) {
      const idx = Math.min(
        activeSubRingCount - 1,
        Math.max(0, Math.floor(topFrac * activeSubRingCount))
      );
      return { kind: 'ring2', index: idx };
    }
  }

  // Ring 1 primary slices
  const ring1UpperBound =
    activeSubRingCount > 0
      ? Math.max(metrics.ring1InnerPx, metrics.ring2InnerPx - SUB_RING_INNER_HYSTERESIS_PX)
      : metrics.ring1OuterPx + 2;
  if (dist >= metrics.ring1InnerPx && dist <= ring1UpperBound && ring1Count > 0) {
    const idx = Math.min(ring1Count - 1, Math.max(0, Math.floor(topFrac * ring1Count)));
    return { kind: 'ring1', index: idx };
  }

  // Always-visible Outer Quick-Actions Ring (when no sub-ring is open)
  if (
    activeSubRingCount === 0 &&
    outerRingCount > 0 &&
    dist >= metrics.ring2InnerPx - 3 &&
    dist <= metrics.ring2OuterPx + 3
  ) {
    const idx = Math.min(outerRingCount - 1, Math.max(0, Math.floor(topFrac * outerRingCount)));
    return { kind: 'outer', index: idx };
  }

  // Outer curved slider band (when no sub-ring is open)
  if (
    activeSubRingCount === 0 &&
    sliderMode !== 'off' &&
    dist >= metrics.sliderInnerPx - 5 &&
    dist <= metrics.sliderOuterPx * 1.4
  ) {
    if (sliderMode === 'brightness' || (sliderMode === 'dual' && topFrac <= 0.5)) {
      const { top, bottom } = brightnessTrack(sliderMode);
      const value = sliderLevel(topFrac, top, bottom);
      return { kind: 'slider', sliderType: 'brightness', value };
    }
    if (sliderMode === 'volume') {
      const value = Math.min(1, Math.max(0, (0.94 - topFrac) / (0.94 - 0.06)));
      return { kind: 'slider', sliderType: 'volume', value };
    }

    return {
      kind: 'slider',
      sliderType: 'volume',
      value: sliderLevel(topFrac, VOLUME_TOP_FRAC, VOLUME_BOT_FRAC),
    };
  }

  // Flick-to-select directional forgiveness when overshooting past sliders/outer ring
  if (flickToSelect && sliderMode === 'off' && activeSubRingCount === 0) {
    if (outerRingCount > 0 && dist > metrics.ring2OuterPx) {
      const idx = Math.min(outerRingCount - 1, Math.max(0, Math.floor(topFrac * outerRingCount)));
      return { kind: 'outer', index: idx };
    }
    if (ring1Count > 0 && dist > metrics.ring1OuterPx) {
      const idx = Math.min(ring1Count - 1, Math.max(0, Math.floor(topFrac * ring1Count)));
      return { kind: 'ring1', index: idx };
    }
  }

  return { kind: 'outside' };
}

/**
 * Returns { startDeg, sweepDeg } in screen coordinates for a top-to-bottom fraction band.
 */
export function arcSegmentForFractionRange(
  edge: AnchorEdge,
  topFracStart: number,
  topFracEnd: number
): { startDeg: number; sweepDeg: number } {
  const fanStart = fanStartDeg(edge);
  const sweepDeg = Math.max(0.5, (topFracEnd - topFracStart) * FAN_SWEEP_DEG);
  const startDeg =
    edge === 'left'
      ? (fanStart + topFracStart * FAN_SWEEP_DEG) % 360
      : (fanStart + (1 - topFracEnd) * FAN_SWEEP_DEG) % 360;

  return { startDeg, sweepDeg };
}

export function sliceArc(
  edge: AnchorEdge,
  index: number,
  count: number
): { startDeg: number; sweepDeg: number } {
  const topStart = index / count;
  const topEnd = (index + 1) / count;
  return arcSegmentForFractionRange(edge, topStart, topEnd);
}

export function polarToCartesian(anchor: Point2D, radius: number, angleDeg: number): Point2D {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: anchor.x + Math.cos(rad) * radius,
    y: anchor.y + Math.sin(rad) * radius,
  };
}

/**
 * Generates an SVG path string for a rounded-corner annular pie slice (Sensu signature geometry).
 */
export function buildAnnularSectorSvgPath(params: {
  anchor: Point2D;
  innerRadius: number;
  outerRadius: number;
  startDeg: number;
  sweepDeg: number;
  gapDeg?: number;
  cornerRadius?: number;
}): string {
  const {
    anchor,
    innerRadius,
    outerRadius,
    startDeg,
    sweepDeg,
    gapDeg = 2.6,
    cornerRadius = 11,
  } = params;

  const s = startDeg + gapDeg / 2;
  const sw = Math.max(2, sweepDeg - gapDeg);
  const end = s + sw;

  const radialThick = Math.max(4, outerRadius - innerRadius);
  const innerArcLen = (innerRadius * sw * Math.PI) / 180;
  const outerArcLen = (outerRadius * sw * Math.PI) / 180;
  const r = Math.max(
    0,
    Math.min(cornerRadius, radialThick * 0.42, innerArcLen * 0.36, outerArcLen * 0.36)
  );

  // Fall back to sharp corners only when corner radius is effectively zero
  if (r < 1.2) {
    const largeArc = sw > 180 ? 1 : 0;
    const p1 = polarToCartesian(anchor, outerRadius, s);
    const p2 = polarToCartesian(anchor, outerRadius, end);
    const p3 = polarToCartesian(anchor, innerRadius, end);
    const p4 = polarToCartesian(anchor, innerRadius, s);
    return [
      `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
      `A ${outerRadius.toFixed(2)} ${outerRadius.toFixed(2)} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
      `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
      `A ${innerRadius.toFixed(2)} ${innerRadius.toFixed(2)} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  const outerAngleOff = ((r / outerRadius) * 180) / Math.PI;
  const innerAngleOff = ((r / innerRadius) * 180) / Math.PI;
  const outerSweep = Math.max(0.5, sw - outerAngleOff * 2);
  const innerSweep = Math.max(0.5, sw - innerAngleOff * 2);
  const outerLarge = outerSweep > 180 ? 1 : 0;
  const innerLarge = innerSweep > 180 ? 1 : 0;

  // 4 corner anchor points + 8 tangent points
  const cOutStart = polarToCartesian(anchor, outerRadius, s);
  const cOutEnd = polarToCartesian(anchor, outerRadius, end);
  const cInEnd = polarToCartesian(anchor, innerRadius, end);
  const cInStart = polarToCartesian(anchor, innerRadius, s);

  const tOutStartArc = polarToCartesian(anchor, outerRadius, s + outerAngleOff);
  const tOutEndArc = polarToCartesian(anchor, outerRadius, end - outerAngleOff);
  const tOutEndRad = polarToCartesian(anchor, outerRadius - r, end);
  const tInEndRad = polarToCartesian(anchor, innerRadius + r, end);
  const tInEndArc = polarToCartesian(anchor, innerRadius, end - innerAngleOff);
  const tInStartArc = polarToCartesian(anchor, innerRadius, s + innerAngleOff);
  const tInStartRad = polarToCartesian(anchor, innerRadius + r, s);
  const tOutStartRad = polarToCartesian(anchor, outerRadius - r, s);

  return [
    `M ${tOutStartArc.x.toFixed(2)} ${tOutStartArc.y.toFixed(2)}`,
    `A ${outerRadius.toFixed(2)} ${outerRadius.toFixed(2)} 0 ${outerLarge} 1 ${tOutEndArc.x.toFixed(2)} ${tOutEndArc.y.toFixed(2)}`,
    `Q ${cOutEnd.x.toFixed(2)} ${cOutEnd.y.toFixed(2)} ${tOutEndRad.x.toFixed(2)} ${tOutEndRad.y.toFixed(2)}`,
    `L ${tInEndRad.x.toFixed(2)} ${tInEndRad.y.toFixed(2)}`,
    `Q ${cInEnd.x.toFixed(2)} ${cInEnd.y.toFixed(2)} ${tInEndArc.x.toFixed(2)} ${tInEndArc.y.toFixed(2)}`,
    `A ${innerRadius.toFixed(2)} ${innerRadius.toFixed(2)} 0 ${innerLarge} 0 ${tInStartArc.x.toFixed(2)} ${tInStartArc.y.toFixed(2)}`,
    `Q ${cInStart.x.toFixed(2)} ${cInStart.y.toFixed(2)} ${tInStartRad.x.toFixed(2)} ${tInStartRad.y.toFixed(2)}`,
    `L ${tOutStartRad.x.toFixed(2)} ${tOutStartRad.y.toFixed(2)}`,
    `Q ${cOutStart.x.toFixed(2)} ${cOutStart.y.toFixed(2)} ${tOutStartArc.x.toFixed(2)} ${tOutStartArc.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * Generates an open SVG arc path for curved sliders (stroked with rounded caps).
 */
export function buildArcSvgPath(params: {
  anchor: Point2D;
  radius: number;
  startDeg: number;
  sweepDeg: number;
}): string {
  const { anchor, radius, startDeg, sweepDeg } = params;
  const end = startDeg + sweepDeg;
  const largeArc = sweepDeg > 180 ? 1 : 0;
  const startPt = polarToCartesian(anchor, radius, startDeg);
  const endPt = polarToCartesian(anchor, radius, end);

  return `M ${startPt.x.toFixed(2)} ${startPt.y.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${largeArc} 1 ${endPt.x.toFixed(2)} ${endPt.y.toFixed(2)}`;
}

export interface DotMatrixPoint {
  x: number;
  y: number;
  filled: boolean;
  isHead: boolean;
}

/**
 * Generates concentric 3-row dot-matrix coordinates for the signature Sensu Dot curved slider.
 */
export function buildDotMatrixArcPoints(params: {
  anchor: Point2D;
  edge: AnchorEdge;
  innerRadius: number;
  outerRadius: number;
  topFrac: number;
  botFrac: number;
  value: number; // 0..1 (increases upward from botFrac toward topFrac)
  columns?: number;
}): DotMatrixPoint[] {
  const { anchor, edge, innerRadius, outerRadius, topFrac, botFrac, value, columns = 20 } = params;
  const clampedVal = Math.min(1, Math.max(0, value));
  const rowRadii = [
    innerRadius + (outerRadius - innerRadius) * 0.24,
    (innerRadius + outerRadius) / 2,
    innerRadius + (outerRadius - innerRadius) * 0.76,
  ];

  const points: DotMatrixPoint[] = [];
  const fanStart = fanStartDeg(edge);

  for (let col = 0; col < columns; col++) {
    // progress 0 = bottom of arc, 1 = top of arc
    const progress = columns > 1 ? col / (columns - 1) : 0;
    const fracFromTop = botFrac - progress * (botFrac - topFrac);
    const angleDeg =
      edge === 'left'
        ? (fanStart + fracFromTop * FAN_SWEEP_DEG) % 360
        : (fanStart + (1 - fracFromTop) * FAN_SWEEP_DEG) % 360;

    const filled = progress <= clampedVal && clampedVal > 0.01;
    const isHead = filled && Math.abs(progress - clampedVal) <= 1 / Math.max(1, columns - 1);

    for (const r of rowRadii) {
      const pt = polarToCartesian(anchor, r, angleDeg);
      points.push({ x: pt.x, y: pt.y, filled, isHead });
    }
  }

  return points;
}
