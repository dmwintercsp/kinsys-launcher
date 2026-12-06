import type { AnchorEdge, CurvedSliderMode } from '../types/launcher';
import {
  fanStartDeg,
  FAN_SWEEP_DEG,
  type PieHitResult,
  polarToCartesian,
  type Point2D,
} from './pieGeometry';

export interface VernierTick {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  major: boolean;
  filled: boolean;
  isHead: boolean;
}

/**
 * Generates radial optical vernier instrument ticks along a curved arc for the Kinetic Orbit
 * and Faceted Aperture brightness/volume gauges (distinct from solid bands or dot-matrix grids).
 */
export function buildVernierArcTicks(params: {
  anchor: Point2D;
  edge: AnchorEdge;
  innerRadius: number;
  outerRadius: number;
  topFrac: number;
  botFrac: number;
  value: number;
  tickCount?: number;
}): VernierTick[] {
  const {
    anchor,
    edge,
    innerRadius,
    outerRadius,
    topFrac,
    botFrac,
    value,
    tickCount = 21,
  } = params;

  const clampedVal = Math.max(0, Math.min(1, value));
  const fanStart = fanStartDeg(edge);
  const midR = (innerRadius + outerRadius) / 2;
  const fullHalf = (outerRadius - innerRadius) * 0.48;
  const minorHalf = (outerRadius - innerRadius) * 0.24;

  const ticks: VernierTick[] = [];
  for (let i = 0; i < tickCount; i++) {
    const progress = tickCount > 1 ? i / (tickCount - 1) : 0; // 0 = bottom, 1 = top
    const fracFromTop = botFrac - progress * (botFrac - topFrac);
    const angleDeg =
      edge === 'left'
        ? (fanStart + fracFromTop * FAN_SWEEP_DEG) % 360
        : (fanStart + (1 - fracFromTop) * FAN_SWEEP_DEG) % 360;

    const major = i % 5 === 0 || i === tickCount - 1;
    const halfLen = major ? fullHalf : minorHalf;
    const p1 = polarToCartesian(anchor, midR - halfLen, angleDeg);
    const p2 = polarToCartesian(anchor, midR + halfLen, angleDeg);
    const filled = progress <= clampedVal && clampedVal > 0.01;
    const isHead = filled && Math.abs(progress - clampedVal) <= 0.6 / Math.max(1, tickCount - 1);

    ticks.push({
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      major,
      filled,
      isHead,
    });
  }
  return ticks;
}

/**
 * Generates an architectural chamfered camera-aperture blade polygon SVG path
 * with a crisp angular iris shear (distinct from rounded annular pie slices).
 */
export function buildFacetedBladeSvgPath(params: {
  anchor: Point2D;
  innerRadius: number;
  outerRadius: number;
  startDeg: number;
  sweepDeg: number;
  gapDeg?: number;
  shearDeg?: number;
  chamferPx?: number;
}): string {
  const {
    anchor,
    innerRadius,
    outerRadius,
    startDeg,
    sweepDeg,
    gapDeg = 2.6,
    shearDeg = 3.2,
    chamferPx = 6,
  } = params;

  const sIn = startDeg + gapDeg / 2;
  const eIn = startDeg + Math.max(3, sweepDeg - gapDeg / 2);
  // Subtle camera-iris rotational shear on the outer edge creates a bespoke turbine/aperture silhouette
  const sOut = sIn + shearDeg;
  const eOut = eIn + shearDeg;

  const radialThick = Math.max(6, outerRadius - innerRadius);
  const c = Math.max(2, Math.min(chamferPx, radialThick * 0.25));
  const outDegOff = Math.min((eOut - sOut) * 0.24, ((c / Math.max(20, outerRadius)) * 180) / Math.PI);
  const inDegOff = Math.min((eIn - sIn) * 0.24, ((c / Math.max(20, innerRadius)) * 180) / Math.PI);

  const pts: Point2D[] = [
    polarToCartesian(anchor, outerRadius, sOut + outDegOff),
    polarToCartesian(anchor, outerRadius, eOut - outDegOff),
    polarToCartesian(anchor, outerRadius - c, eOut),
    polarToCartesian(anchor, innerRadius + c, eIn),
    polarToCartesian(anchor, innerRadius, eIn - inDegOff),
    polarToCartesian(anchor, innerRadius, sIn + inDegOff),
    polarToCartesian(anchor, innerRadius + c, sIn),
    polarToCartesian(anchor, outerRadius - c, sOut),
  ];

  return (
    pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ') + ' Z'
  );
}

export interface SpineNodePlacement {
  index: number;
  x: number;
  y: number;
  size: number;
}

export interface SpineSliderRect {
  x: number; // center X
  topY: number;
  bottomY: number;
  width: number;
}

export interface SpineLayout {
  edge: AnchorEdge;
  anchor: Point2D;
  topY: number;
  bottomY: number;
  deadZoneX: number;
  deadZoneY: number;
  deadZoneRadius: number;
  primaryNodes: SpineNodePlacement[];
  outerNodes: SpineNodePlacement[];
  subNodes: SpineNodePlacement[];
  brightnessSlider: SpineSliderRect | null;
  volumeSlider: SpineSliderRect | null;
  spineCurvePath: string;
  outerCurvePath: string;
}

/**
 * Computes the ergonomic Curved Spine Deck layout: a vertical sweeping C-curve column
 * hugging the active screen edge so it barely covers the foreground app while keeping
 * every favorite, sub-deck, quick toggle, and vertical brightness/volume slider in thumb reach.
 */
export function computeSpineLayout(params: {
  anchor: Point2D;
  edge: AnchorEdge;
  stageWidth: number;
  stageHeight: number;
  ring1Count: number;
  outerCount: number;
  subRingCount: number;
  sliderMode: CurvedSliderMode;
}): SpineLayout {
  const {
    anchor,
    edge,
    stageWidth,
    stageHeight,
    ring1Count,
    outerCount,
    subRingCount,
    sliderMode,
  } = params;

  const dir = edge === 'right' ? -1 : 1; // direction inward from edge
  const edgeX = edge === 'right' ? stageWidth : 0;

  const maxSpan = Math.min(stageHeight - 136, 370);
  const halfSpan = Math.max(125, maxSpan / 2);
  const centerY = Math.min(stageHeight - halfSpan - 44, Math.max(halfSpan + 64, anchor.y));
  const topY = centerY - halfSpan;
  const bottomY = centerY + halfSpan;

  const col1BaseOffset = 52;
  const curveBow = 22;
  const col2Offset = 108;
  const sliderOffset = outerCount > 0 || subRingCount > 0 ? 156 : 108;

  const curveXAt = (t: number, baseOffset: number, bow: number): number => {
    // t in [0, 1] -> parabolic gentle thumb bow, widest near middle
    const centered = (t - 0.5) * 2; // -1..1
    const inward = baseOffset + bow * (1 - centered * centered);
    return edgeX + dir * inward;
  };

  const buildColumn = (count: number, baseOffset: number, bow: number, size: number, spanScale = 1) => {
    if (count <= 0) return [];
    const usableTop = centerY - halfSpan * spanScale;
    const usableBot = centerY + halfSpan * spanScale;
    const nodes: SpineNodePlacement[] = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const y = usableTop + t * (usableBot - usableTop);
      const normT = (y - topY) / Math.max(1, bottomY - topY);
      nodes.push({
        index: i,
        x: curveXAt(normT, baseOffset, bow),
        y,
        size,
      });
    }
    return nodes;
  };

  const primaryNodes = buildColumn(ring1Count, col1BaseOffset, curveBow, 44, 0.96);
  const outerNodes =
    subRingCount === 0 && outerCount > 0
      ? buildColumn(outerCount, col2Offset, curveBow * 0.72, 36, 0.84)
      : [];
  const subNodes =
    subRingCount > 0 ? buildColumn(subRingCount, col2Offset + 6, curveBow * 0.8, 42, 0.88) : [];

  // Build smooth SVG quadratic guide curves for visual spine rails
  const midPt1 = { x: edgeX + dir * (col1BaseOffset + curveBow * 1.5), y: centerY };
  const spineCurvePath = `M ${(edgeX + dir * col1BaseOffset).toFixed(1)} ${topY.toFixed(1)} Q ${midPt1.x.toFixed(1)} ${midPt1.y.toFixed(1)} ${(edgeX + dir * col1BaseOffset).toFixed(1)} ${bottomY.toFixed(1)}`;

  const midPt2 = { x: edgeX + dir * (col2Offset + curveBow * 1.1), y: centerY };
  const outerCurvePath = `M ${(edgeX + dir * col2Offset).toFixed(1)} ${(centerY - halfSpan * 0.84).toFixed(1)} Q ${midPt2.x.toFixed(1)} ${midPt2.y.toFixed(1)} ${(edgeX + dir * col2Offset).toFixed(1)} ${(centerY + halfSpan * 0.84).toFixed(1)}`;

  let brightnessSlider: SpineSliderRect | null = null;
  let volumeSlider: SpineSliderRect | null = null;

  if (subRingCount === 0 && sliderMode !== 'off') {
    const sx = edgeX + dir * Math.min(sliderOffset, stageWidth - 36);
    if (sliderMode === 'dual') {
      brightnessSlider = {
        x: sx,
        topY: centerY - halfSpan * 0.74,
        bottomY: centerY - 12,
        width: 24,
      };
      volumeSlider = {
        x: sx,
        topY: centerY + 12,
        bottomY: centerY + halfSpan * 0.74,
        width: 24,
      };
    } else if (sliderMode === 'brightness') {
      brightnessSlider = {
        x: sx,
        topY: centerY - halfSpan * 0.68,
        bottomY: centerY + halfSpan * 0.68,
        width: 24,
      };
    } else {
      volumeSlider = {
        x: sx,
        topY: centerY - halfSpan * 0.68,
        bottomY: centerY + halfSpan * 0.68,
        width: 24,
      };
    }
  }

  return {
    edge,
    anchor,
    topY,
    bottomY,
    deadZoneX: edgeX + dir * 14,
    deadZoneY: centerY,
    deadZoneRadius: 24,
    primaryNodes,
    outerNodes,
    subNodes,
    brightnessSlider,
    volumeSlider,
    spineCurvePath,
    outerCurvePath,
  };
}

/**
 * Hit-tests a pointer/touch point against the Curved Spine layout, returning the standard
 * PieHitResult so one-hand Touch-Slide-Release, Hold-to-Alternate, Sub-Deck, and Sliders
 * all work identically across edge control styles.
 */
export function hitTestSpine(touch: Point2D, layout: SpineLayout): PieHitResult {
  const { edge, deadZoneX, deadZoneY, deadZoneRadius } = layout;

  // Cancel zone flush at the bezel near pivot
  const distFromBezel = edge === 'right' ? layout.anchor.x - touch.x : touch.x - layout.anchor.x;
  if (
    distFromBezel <= 24 &&
    Math.hypot(touch.x - deadZoneX, touch.y - deadZoneY) <= deadZoneRadius + 16
  ) {
    return { kind: 'dead-zone' };
  }

  // Check vertical sliders first when pointer is within their horizontal capture band
  const checkSlider = (
    rect: SpineSliderRect | null,
    sliderType: 'brightness' | 'volume'
  ): PieHitResult | null => {
    if (!rect) return null;
    if (
      Math.abs(touch.x - rect.x) <= rect.width * 0.95 &&
      touch.y >= rect.topY - 14 &&
      touch.y <= rect.bottomY + 14
    ) {
      const value = Math.min(
        1,
        Math.max(0, (rect.bottomY - touch.y) / Math.max(1, rect.bottomY - rect.topY))
      );
      return { kind: 'slider', sliderType, value };
    }
    return null;
  };

  const bHit = checkSlider(layout.brightnessSlider, 'brightness');
  if (bHit) return bHit;
  const vHit = checkSlider(layout.volumeSlider, 'volume');
  if (vHit) return vHit;

  // Helper to find closest node within generous touch capture radius
  const nearestNode = (
    nodes: SpineNodePlacement[],
    maxDist: number
  ): SpineNodePlacement | null => {
    let best: SpineNodePlacement | null = null;
    let bestD = maxDist;
    for (const n of nodes) {
      const d = Math.hypot(touch.x - n.x, touch.y - n.y);
      if (d <= bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  };

  // Sub-deck takes priority when expanded, with sticky hysteresis (+32px outward, +12px inward)
  if (layout.subNodes.length > 0) {
    const sub = nearestNode(layout.subNodes, 34);
    if (sub) return { kind: 'ring2', index: sub.index };

    const subRadius = (layout.subNodes[0]?.size ?? 44) / 2;
    const minY = Math.min(...layout.subNodes.map((n) => n.y)) - subRadius - 32;
    const maxY = Math.max(...layout.subNodes.map((n) => n.y)) + subRadius + 32;
    const avgSubX = layout.subNodes.reduce((sum, n) => sum + n.x, 0) / layout.subNodes.length;
    const innerEdge = edge === 'right' ? avgSubX + subRadius + 12 : avgSubX - subRadius - 12;
    const outerEdge = edge === 'right' ? avgSubX - subRadius - 32 : avgSubX + subRadius + 32;
    const withinX =
      edge === 'right'
        ? touch.x <= innerEdge && touch.x >= outerEdge
        : touch.x >= innerEdge && touch.x <= outerEdge;

    if (withinX && touch.y >= minY && touch.y <= maxY) {
      let nearest = layout.subNodes[0];
      let bestDy = Math.abs(touch.y - nearest.y);
      for (const n of layout.subNodes) {
        const dy = Math.abs(touch.y - n.y);
        if (dy < bestDy) {
          bestDy = dy;
          nearest = n;
        }
      }
      return { kind: 'ring2', index: nearest.index };
    }
  }

  const primary = nearestNode(layout.primaryNodes, 30);
  if (primary) return { kind: 'ring1', index: primary.index };

  if (layout.outerNodes.length > 0) {
    const outer = nearestNode(layout.outerNodes, 26);
    if (outer) return { kind: 'outer', index: outer.index };
  }

  return { kind: 'outside' };
}
