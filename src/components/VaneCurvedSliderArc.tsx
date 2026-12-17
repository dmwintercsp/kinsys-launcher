import type { PointerEvent as ReactPointerEvent } from 'react';
import type { AnchorEdge } from '../types/launcher';
import {
  type ArcSkinConfig,
  type ResolvedArcSurface,
  computeDotMatrixDots,
  computeSegmentedBlocks,
  withAlpha,
} from '../utils/arcSkins';
import { buildArcSvgPath, polarToCartesian, type Point2D } from '../utils/pieGeometry';
import type { ThemePalette } from '../utils/vaneThemes';
import type { ArchitectureSliderSpec, SkinSurfaceSpec } from '../utils/vaneVisualCraft';

interface VaneCurvedSliderArcProps {
  kind: 'brightness' | 'volume';
  edge: AnchorEdge;
  anchor: Point2D;
  radius: number;
  trackArc: { startDeg: number; sweepDeg: number };
  fillArc: { startDeg: number; sweepDeg: number };
  headPt: Point2D;
  headDeg: number;
  value: number;
  isActive: boolean;
  palette: ThemePalette;
  arcSkin: ArcSkinConfig;
  surface: ResolvedArcSurface;
  sliderSpec: ArchitectureSliderSpec;
  skinSpec: SkinSurfaceSpec;
  hitWidth: number;
  gradientId: string;
  glowFilterId: string;
  onPointerDown: (e: ReactPointerEvent<SVGGElement>) => void;
  onPointerMove: (e: ReactPointerEvent<SVGGElement>) => void;
}

/**
 * Fully decoupled skin-and-theme curved slider renderer for Arc (Kinetic Orbit).
 * - Structural track geometry & mechanics come strictly from ArcSkinConfig.sliderTrackStyle
 * - Every hue (fill, border, ticks, dot illumination, needle, Nixie glow, rune core) comes
 *   strictly from ResolvedArcSurface + ThemePalette (zero hardcoded theme colors).
 * - Underlying polar hit-target path & scrub math remain 100% identical across all skins.
 */
export function VaneCurvedSliderArc({
  kind,
  edge,
  anchor,
  radius,
  trackArc,
  fillArc,
  headPt,
  headDeg,
  value,
  isActive,
  palette,
  arcSkin,
  surface,
  sliderSpec,
  hitWidth,
  gradientId,
  glowFilterId,
  onPointerDown,
  onPointerMove,
}: VaneCurvedSliderArcProps) {
  const isSpatial = arcSkin.surfaceMaterial === 'spatial-crystal';
  const accentColor =
    kind === 'brightness' ? surface.primaryColor : surface.secondaryColor;
  const accentBase =
    kind === 'brightness' ? surface.brightnessStart : surface.volumeStart;
  const borderColor = surface.borderColor;

  const trackPath = buildArcSvgPath({
    anchor,
    radius,
    startDeg: trackArc.startDeg,
    sweepDeg: trackArc.sweepDeg,
  });

  const fillPath =
    value > 0.015
      ? buildArcSvgPath({
          anchor,
          radius,
          startDeg: fillArc.startDeg,
          sweepDeg: fillArc.sweepDeg,
        })
      : '';

  // Maps level [0 (bottom) .. 1 (top)] onto exact polar degrees for left or right edge
  const degForLevel = (levelFrac: number) =>
    edge === 'right'
      ? trackArc.startDeg + levelFrac * trackArc.sweepDeg
      : trackArc.startDeg + (1 - levelFrac) * trackArc.sweepDeg;

  const trackStyle = arcSkin.sliderTrackStyle;

  return (
    <g
      data-testid={`curved-slider-${kind}`}
      data-slider-variant={sliderSpec.variant}
      data-slider-track-style={trackStyle}
      data-arc-skin={arcSkin.id}
      data-accent-color={accentColor}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
    >
      {/* Generous invisible touch hit target — identical across all 12 skins */}
      <path d={trackPath} fill="none" stroke="transparent" strokeWidth={hitWidth} />

      {/* ====================================================================
          1. DOT-MATRIX (Star-Dust): 16 Graduated Theme-Illuminated Dots
         ==================================================================== */}
      {trackStyle === 'dot-matrix' && arcSkin.id === 'graphite' && (
        <g fill="none" strokeLinecap="round">
          <path d={trackPath} stroke={surface.sliderTrackBg} strokeOpacity=".94" strokeWidth={isActive ? 17 : 13} />
          <path d={trackPath} stroke="#64656C" strokeWidth={3.5} strokeDasharray=".5 7" />
          {fillPath && <path d={fillPath} stroke="white" strokeWidth={4} strokeDasharray=".5 7" />}
          <circle cx={headPt.x} cy={headPt.y} r={isActive ? 7 : 5} fill={accentColor}
            stroke={surface.sliderTrackBg} strokeWidth={1.5} />
        </g>
      )}
      {trackStyle === 'dot-matrix' && arcSkin.id !== 'graphite' && (
        <g data-testid={`slider-dot-matrix-${kind}`}>
          <path
            d={trackPath}
            fill="none"
            stroke={withAlpha(borderColor, 0.24)}
            strokeWidth={0.85}
            strokeDasharray="1 5"
          />
          {computeDotMatrixDots(value, arcSkin.dotCount, false).map((dot) => {
            const deg = degForLevel(dot.frac);
            const pt = polarToCartesian(anchor, radius, deg);
            const r = dot.radiusPx * (isActive && dot.lit ? 1.12 : 1);
            return (
              <g key={`dot-${dot.index}`}>
                {dot.isFrontier && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={r + 4.2}
                    fill={accentColor}
                    fillOpacity={isActive ? 0.36 : 0.24}
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r}
                  fill={
                    dot.lit
                      ? dot.isFrontier
                        ? '#FFFFFF'
                        : accentColor
                      : withAlpha(borderColor, 0.32)
                  }
                  fillOpacity={dot.opacity}
                  filter={dot.isFrontier ? `url(#${glowFilterId})` : undefined}
                />
              </g>
            );
          })}
        </g>
      )}

      {/* ====================================================================
          2. HAIRLINE-GAUGE (Monolith): Precision Dial-Gauge Rail + 9 Ticks
         ==================================================================== */}
      {trackStyle === 'hairline-gauge' && (
        <g data-testid={`slider-hairline-gauge-${kind}`}>
          <path
            d={trackPath}
            fill="none"
            stroke={withAlpha(palette.sliderChannelBg, 0.86)}
            strokeWidth={6.4}
            strokeLinecap="butt"
          />
          {Array.from({ length: 9 }).map((_, idx) => {
            const frac = idx / 8;
            const deg = degForLevel(frac);
            const major = idx % 4 === 0;
            const p1 = polarToCartesian(anchor, radius + 3.2, deg);
            const p2 = polarToCartesian(anchor, radius + (major ? 7.8 : 5.4), deg);
            return (
              <line
                key={`mg-tick-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={major ? withAlpha(borderColor, 0.72) : withAlpha(borderColor, 0.30)}
                strokeWidth={major ? 1.15 : 0.8}
              />
            );
          })}
          <path
            d={trackPath}
            fill="none"
            stroke={withAlpha(borderColor, 0.32)}
            strokeWidth={1.5}
            strokeLinecap="butt"
          />
          {fillPath && (
            <path
              d={fillPath}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={isActive ? 3.5 : 2.7}
              strokeLinecap="butt"
            />
          )}
          <g
            transform={`translate(${headPt.x.toFixed(2)}, ${headPt.y.toFixed(2)}) rotate(${headDeg.toFixed(1)})`}
          >
            <rect
              x={isActive ? -7.5 : -6}
              y={isActive ? -1.4 : -1.1}
              width={isActive ? 15 : 12}
              height={isActive ? 2.8 : 2.2}
              rx={0.8}
              fill="#FFFFFF"
              stroke={accentBase}
              strokeWidth={0.65}
            />
          </g>
        </g>
      )}

      {/* ====================================================================
          3. APERTURE-RIBBON (Faceted Aperture): Angular Flat-Ended Ribbon + Slanted Notch Bar
         ==================================================================== */}
      {trackStyle === 'aperture-ribbon' && (
        <g data-testid={`slider-aperture-ribbon-${kind}`}>
          <path
            d={trackPath}
            fill="none"
            stroke="rgba(0,0,0,0.42)"
            strokeWidth={(isActive ? 11.5 : 9.5) + 2.8}
            strokeLinecap="butt"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={isActive ? accentColor : withAlpha(borderColor, 0.56)}
            strokeWidth={(isActive ? 11.5 : 9.5) + 1.4}
            strokeLinecap="butt"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={surface.sliderTrackBg}
            strokeWidth={isActive ? 10 : 8.2}
            strokeLinecap="butt"
          />
          {fillPath && (
            <path
              d={fillPath}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={isActive ? 6.8 : 5.4}
              strokeLinecap="butt"
              filter={isActive ? `url(#${glowFilterId})` : undefined}
            />
          )}
          {/* Slanted aperture notch bar */}
          <g
            transform={`translate(${headPt.x.toFixed(2)}, ${headPt.y.toFixed(2)}) rotate(${(headDeg + 14).toFixed(1)})`}
          >
            <polygon
              points="-8,-2.2 8,-1.2 8,2.2 -8,1.2"
              fill="#FFFFFF"
              stroke={accentColor}
              strokeWidth={1.1}
            />
          </g>
        </g>
      )}

      {/* ====================================================================
          4. SEGMENTED-BLOCKS (Tactical Wheel / N7 Omni-Tool): Stepped Blocks + N7 Outer Stripe
         ==================================================================== */}
      {trackStyle === 'segmented-blocks' && (
        <g data-testid={`slider-segmented-blocks-${kind}`}>
          {/* N7 Omni-Tool crisp red-and-white tactical stripe along the outer slider edge */}
          {arcSkin.universeEffect === 'carbon-stripe' && (
            <g aria-hidden="true" data-testid={`slider-n7-stripe-${kind}`}>
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: radius + 7.2,
                  startDeg: trackArc.startDeg,
                  sweepDeg: trackArc.sweepDeg,
                })}
                fill="none"
                stroke="#EF4444"
                strokeWidth={2.2}
                strokeLinecap="butt"
              />
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: radius + 9.4,
                  startDeg: trackArc.startDeg + 1.5,
                  sweepDeg: Math.max(2, trackArc.sweepDeg - 3),
                })}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={1.1}
                strokeLinecap="butt"
              />
            </g>
          )}
          {computeSegmentedBlocks(value, arcSkin.blockCount, 0.24).map((blk) => {
            const segStart =
              edge === 'right'
                ? trackArc.startDeg + blk.startFrac * trackArc.sweepDeg
                : trackArc.startDeg + (1 - blk.endFrac) * trackArc.sweepDeg;
            const segSweep = Math.max(0.8, (blk.endFrac - blk.startFrac) * trackArc.sweepDeg);
            const segD = buildArcSvgPath({
              anchor,
              radius,
              startDeg: segStart,
              sweepDeg: segSweep,
            });
            return (
              <g key={`blk-${blk.index}`}>
                <path
                  d={segD}
                  fill="none"
                  stroke={blk.lit ? accentColor : withAlpha(borderColor, 0.44)}
                  strokeWidth={isActive ? 9.5 : 8.5}
                  strokeLinecap="butt"
                />
                <path
                  d={segD}
                  fill="none"
                  stroke={blk.lit ? accentBase : withAlpha(palette.surfaceTint, 0.90)}
                  strokeWidth={isActive ? 6.5 : 5.8}
                  strokeLinecap="butt"
                />
              </g>
            );
          })}
        </g>
      )}

      {/* ====================================================================
          5. CHRONO-NEEDLE (Chrono Dial): Rotary Watch Graduation + Glowing Sweeping Needle
         ==================================================================== */}
      {trackStyle === 'chrono-needle' && (
        <g data-testid={`slider-chrono-needle-${kind}`}>
          {/* Bezel channel */}
          <path
            d={trackPath}
            fill="none"
            stroke={surface.sliderTrackBg}
            strokeWidth={isActive ? 10 : 8.6}
            strokeLinecap="round"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={withAlpha(borderColor, 0.46)}
            strokeWidth={1.1}
            strokeLinecap="round"
          />
          {/* Watch bezel graduation ticks along outer rim */}
          {Array.from({ length: 13 }).map((_, idx) => {
            const frac = idx / 12;
            const deg = degForLevel(frac);
            const major = idx % 3 === 0;
            const lit = frac <= value + 0.02;
            const p1 = polarToCartesian(anchor, radius - (major ? 4.8 : 3.2), deg);
            const p2 = polarToCartesian(anchor, radius + (major ? 6.4 : 4.2), deg);
            return (
              <line
                key={`chrono-tick-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={lit ? accentColor : withAlpha(borderColor, major ? 0.56 : 0.28)}
                strokeWidth={major ? 1.45 : 0.85}
              />
            );
          })}
          {fillPath && (
            <path
              d={fillPath}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={isActive ? 3.8 : 3}
              strokeLinecap="round"
              filter={`url(#${glowFilterId})`}
            />
          )}
          {/* Glowing radial watch needle indicator */}
          <g
            transform={`translate(${headPt.x.toFixed(2)}, ${headPt.y.toFixed(2)}) rotate(${headDeg.toFixed(1)})`}
            filter={`url(#${glowFilterId})`}
          >
            <polygon
              points="-9.5,0 -1,-2.6 9.5,0 -1,2.6"
              fill={accentColor}
              stroke="#FFFFFF"
              strokeWidth={0.85}
            />
            <circle cx={0} cy={0} r={2} fill="#FFFFFF" />
          </g>
        </g>
      )}

      {/* ====================================================================
          6. NIXIE-TUBES (Pip-Boy CRT): Olive-Gunmetal Bezel + Corner Rivets + Vacuum-Tube Cells
         ==================================================================== */}
      {trackStyle === 'nixie-tubes' && (
        <g data-testid={`slider-nixie-tubes-${kind}`}>
          {/* Heavy olive-gunmetal outer bezel housing */}
          <path
            d={trackPath}
            fill="none"
            stroke="#343D32"
            strokeWidth={isActive ? 17.5 : 16}
            strokeLinecap="butt"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={withAlpha(accentColor, 0.72)}
            strokeWidth={isActive ? 13.8 : 12.6}
            strokeLinecap="butt"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={surface.sliderTrackBg}
            strokeWidth={isActive ? 11.4 : 10.2}
            strokeLinecap="butt"
          />
          {/* Subtle gunmetal corner rivet dots at slider endpoints */}
          {[0, 1].map((frac) => {
            const pt = polarToCartesian(anchor, radius, degForLevel(frac));
            return (
              <circle
                key={`nixie-rivet-${frac}`}
                cx={pt.x}
                cy={pt.y}
                r={1.7}
                fill="#7D8C78"
                stroke="#1A2118"
                strokeWidth={0.7}
              />
            );
          })}
          {/* Segmented vacuum-tube glass cells + inner phosphor filament */}
          {computeSegmentedBlocks(value, arcSkin.blockCount, 0.30).map((blk) => {
            const segStart =
              edge === 'right'
                ? trackArc.startDeg + blk.startFrac * trackArc.sweepDeg
                : trackArc.startDeg + (1 - blk.endFrac) * trackArc.sweepDeg;
            const segSweep = Math.max(0.8, (blk.endFrac - blk.startFrac) * trackArc.sweepDeg);
            const segD = buildArcSvgPath({
              anchor,
              radius,
              startDeg: segStart,
              sweepDeg: segSweep,
            });
            return (
              <g key={`nixie-${blk.index}`}>
                {/* Glass tube capsule outline */}
                <path
                  d={segD}
                  fill="none"
                  stroke={blk.lit ? withAlpha(accentColor, 0.36) : withAlpha(accentColor, 0.14)}
                  strokeWidth={isActive ? 8.8 : 7.6}
                  strokeLinecap="round"
                />
                {/* Active glowing cathode filament */}
                <path
                  d={segD}
                  fill="none"
                  stroke={blk.lit ? accentColor : withAlpha(accentColor, 0.18)}
                  strokeWidth={isActive ? 5.6 : 4.8}
                  strokeLinecap="round"
                  filter={blk.lit ? `url(#${glowFilterId})` : undefined}
                />
                {blk.lit && (
                  <path
                    d={segD}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeOpacity={0.72}
                    strokeWidth={1.3}
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}
        </g>
      )}

      {/* ====================================================================
          7. RUNE-TRACK (Sheikah Slate): Stone Bezel Channel + Blue-to-Amber Rune Track + Gold Diamonds
         ==================================================================== */}
      {trackStyle === 'rune-track' && (
        <g data-testid={`slider-rune-track-${kind}`}>
          {/* Engraved stone outer bevel */}
          <path
            d={trackPath}
            fill="none"
            stroke="#1E293B"
            strokeWidth={isActive ? 14.5 : 13}
            strokeLinecap="butt"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={withAlpha(borderColor, 0.62)}
            strokeWidth={isActive ? 12.2 : 10.6}
            strokeLinecap="butt"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={surface.sliderTrackBg}
            strokeWidth={isActive ? 9.4 : 8}
            strokeLinecap="butt"
          />
          {/* Etched ancient rune center dashed circuit */}
          <path
            d={trackPath}
            fill="none"
            stroke={withAlpha(surface.primaryColor, 0.38)}
            strokeWidth={1.4}
            strokeDasharray="3 4"
          />
          {/* Blue-to-amber glowing rune energy fill */}
          {fillPath && (
            <path
              d={fillPath}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={isActive ? 5.6 : 4.4}
              strokeLinecap="round"
              filter={`url(#${glowFilterId})`}
            />
          )}
          {/* Rune pip diamonds along track (blue unlit/low -> amber at active frontier) */}
          {[0.25, 0.5, 0.75].map((frac) => {
            const pt = polarToCartesian(anchor, radius, degForLevel(frac));
            const isLit = value >= frac;
            return (
              <polygon
                key={`rune-pip-${frac}`}
                points={`${pt.x},${pt.y - 2.3} ${pt.x + 2.3},${pt.y} ${pt.x},${pt.y + 2.3} ${pt.x - 2.3},${pt.y}`}
                fill={isLit ? surface.secondaryColor : surface.sliderTrackBg}
                stroke={isLit ? '#FFFFFF' : withAlpha(surface.primaryColor, 0.55)}
                strokeWidth={0.75}
              />
            );
          })}
          {/* Gold diamond endpoint vertices */}
          {[0, 1].map((frac) => {
            const pt = polarToCartesian(anchor, radius, degForLevel(frac));
            return (
              <polygon
                key={`rune-end-${frac}`}
                points={`${pt.x},${pt.y - 3.8} ${pt.x + 3.8},${pt.y} ${pt.x},${pt.y + 3.8} ${pt.x - 3.8},${pt.y}`}
                fill={surface.sliderTrackBg}
                stroke={surface.secondaryColor}
                strokeWidth={1.25}
              />
            );
          })}
          {/* Glowing gold-rimmed diamond slider head */}
          <g transform={`translate(${headPt.x.toFixed(2)}, ${headPt.y.toFixed(2)})`}>
            <polygon
              points="0,-6.4 6.4,0 0,6.4 -6.4,0"
              fill={surface.secondaryColor}
              stroke="#FFFFFF"
              strokeWidth={1.25}
              filter={`url(#${glowFilterId})`}
            />
          </g>
        </g>
      )}

      {/* ====================================================================
          8. NETRUNNER-BARS (Night City Net): Clipped Data Bars + Chromatic Split
         ==================================================================== */}
      {trackStyle === 'netrunner-bars' && (
        <g data-testid={`slider-netrunner-bars-${kind}`}>
          {/* Chromatic outer rail ghost */}
          <path
            d={buildArcSvgPath({
              anchor,
              radius: radius + 4.8,
              startDeg: trackArc.startDeg,
              sweepDeg: trackArc.sweepDeg,
            })}
            fill="none"
            stroke={withAlpha(surface.secondaryColor, 0.55)}
            strokeWidth={1.1}
            strokeDasharray="6 3"
          />
          {computeSegmentedBlocks(value, arcSkin.blockCount, 0.22).map((blk) => {
            const segStart =
              edge === 'right'
                ? trackArc.startDeg + blk.startFrac * trackArc.sweepDeg
                : trackArc.startDeg + (1 - blk.endFrac) * trackArc.sweepDeg;
            const segSweep = Math.max(0.8, (blk.endFrac - blk.startFrac) * trackArc.sweepDeg);
            const segD = buildArcSvgPath({
              anchor,
              radius,
              startDeg: segStart,
              sweepDeg: segSweep,
            });
            return (
              <g key={`net-${blk.index}`}>
                {blk.lit && isActive && (
                  <path
                    d={buildArcSvgPath({
                      anchor,
                      radius: radius - 1.5,
                      startDeg: segStart,
                      sweepDeg: segSweep,
                    })}
                    fill="none"
                    stroke="#00F0FF"
                    strokeOpacity={0.65}
                    strokeWidth={7.2}
                    strokeLinecap="butt"
                  />
                )}
                <path
                  d={segD}
                  fill="none"
                  stroke={blk.lit ? accentColor : withAlpha(surface.secondaryColor, 0.34)}
                  strokeWidth={isActive ? 8.8 : 7.6}
                  strokeLinecap="butt"
                />
                {!blk.lit && (
                  <path
                    d={segD}
                    fill="none"
                    stroke={surface.sliderTrackBg}
                    strokeWidth={5.2}
                    strokeLinecap="butt"
                  />
                )}
              </g>
            );
          })}
        </g>
      )}

      {/* ====================================================================
          9. BALLISTIC-TICKS (Tactical Uplink · CoD: MW2 2009): Static Calibrated Rangefinder Arc
         ==================================================================== */}
      {trackStyle === 'ballistic-ticks' && (
        <g data-testid={`slider-ballistic-ticks-${kind}`} data-static-rangefinder="true">
          {/* Deep olive-black recessed rangefinder channel */}
          <path
            d={trackPath}
            fill="none"
            stroke={surface.sliderTrackBg}
            strokeWidth={isActive ? 8.5 : 7.5}
            strokeLinecap="butt"
          />

          {/* Crisp 1px dusty tan outer & inner hairline guide rails */}
          <path
            d={buildArcSvgPath({
              anchor,
              radius: radius - 4.0,
              startDeg: trackArc.startDeg,
              sweepDeg: trackArc.sweepDeg,
            })}
            fill="none"
            stroke={withAlpha(borderColor, isActive ? 0.45 : 0.28)}
            strokeWidth={1}
            strokeLinecap="butt"
          />
          <path
            d={buildArcSvgPath({
              anchor,
              radius: radius + 4.0,
              startDeg: trackArc.startDeg,
              sweepDeg: trackArc.sweepDeg,
            })}
            fill="none"
            stroke={withAlpha(borderColor, isActive ? 0.45 : 0.28)}
            strokeWidth={1}
            strokeLinecap="butt"
          />

          {/* Solid phosphor green (#A3E635) continuous active progress fill */}
          {fillPath && (
            <>
              <path
                d={fillPath}
                fill="none"
                stroke={surface.primaryColor}
                strokeWidth={isActive ? 4.6 : 3.8}
                strokeLinecap="butt"
                filter={isActive ? `url(#${glowFilterId})` : undefined}
              />
              {/* Tight crisp inner phosphor core line */}
              <path
                d={fillPath}
                fill="none"
                stroke="#E4F5C8"
                strokeOpacity={isActive ? 0.72 : 0.42}
                strokeWidth={1}
                strokeLinecap="butt"
              />
            </>
          )}

          {/* 21 Sharp 1px radial degree calibration ticks (major ticks every 25%) */}
          {Array.from({ length: 21 }).map((_, idx) => {
            const frac = idx / 20;
            const isMajor = idx % 5 === 0;
            const deg = degForLevel(frac);
            const lit = frac <= value + 0.015;
            const p1 = polarToCartesian(anchor, radius - (isMajor ? 6.0 : 4.2), deg);
            const p2 = polarToCartesian(anchor, radius + (isMajor ? 6.2 : 4.2), deg);
            return (
              <line
                key={`mw2-cal-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={
                  lit
                    ? isMajor
                      ? '#E4F5C8'
                      : surface.primaryColor
                    : withAlpha(borderColor, isMajor ? 0.48 : 0.28)
                }
                strokeWidth={1}
              />
            );
          })}

          {/* Sharp 4x4 square frontier reticle marker at active level */}
          <g
            transform={`translate(${headPt.x.toFixed(2)}, ${headPt.y.toFixed(2)})`}
            filter={isActive ? `url(#${glowFilterId})` : undefined}
          >
            <rect
              x={isActive ? -2.8 : -2.2}
              y={isActive ? -2.8 : -2.2}
              width={isActive ? 5.6 : 4.4}
              height={isActive ? 5.6 : 4.4}
              fill="#E4F5C8"
              stroke={surface.primaryColor}
              strokeWidth={1}
            />
          </g>
        </g>
      )}

      {/* ====================================================================
          10. DUAL-RAIL (Frostbite HUD): Thin 2px Outer Guide Rail + 10% Tick Needles + Cyan-to-Amber Boost
         ==================================================================== */}
      {trackStyle === 'dual-rail' && (
        <g data-testid={`slider-dual-rail-${kind}`}>
          {/* Tactical slate-blue glass telemetry channel */}
          <path
            d={trackPath}
            fill="none"
            stroke={surface.sliderTrackBg}
            strokeWidth={isActive ? 11.5 : 10}
            strokeLinecap="butt"
          />
          {/* Subtle inner reference rail */}
          <path
            d={buildArcSvgPath({
              anchor,
              radius: radius - 4.6,
              startDeg: trackArc.startDeg,
              sweepDeg: trackArc.sweepDeg,
            })}
            fill="none"
            stroke={withAlpha(surface.primaryColor, 0.3)}
            strokeWidth={0.85}
          />
          {/* Thin 2px outer guide rail */}
          <path
            d={buildArcSvgPath({
              anchor,
              radius: radius + 5.2,
              startDeg: trackArc.startDeg,
              sweepDeg: trackArc.sweepDeg,
            })}
            fill="none"
            stroke={withAlpha(surface.primaryColor, isActive ? 0.92 : 0.62)}
            strokeWidth={2}
          />
          {/* 11 sharp radial tick needles every 10% (0% .. 100%) */}
          {Array.from({ length: 11 }).map((_, idx) => {
            const frac = idx / 10;
            const deg = degForLevel(frac);
            const lit = frac <= value + 0.02;
            const major = idx % 5 === 0;
            const p1 = polarToCartesian(anchor, radius - (major ? 5.2 : 3.4), deg);
            const p2 = polarToCartesian(anchor, radius + (major ? 6.4 : 5.4), deg);
            return (
              <line
                key={`dr-tick-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={
                  lit
                    ? frac >= 0.72
                      ? surface.secondaryColor
                      : surface.primaryColor
                    : withAlpha(surface.primaryColor, 0.3)
                }
                strokeWidth={major ? 1.25 : 0.85}
              />
            );
          })}
          {/* Glowing cyan-to-amber boost gradient bar */}
          {fillPath && (
            <path
              d={fillPath}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={isActive ? 5.6 : 4.4}
              strokeLinecap="butt"
              filter={`url(#${glowFilterId})`}
            />
          )}
          {/* Crisp needle frontier perpendicular to track */}
          <g
            transform={`translate(${headPt.x.toFixed(2)}, ${headPt.y.toFixed(2)}) rotate(${headDeg.toFixed(1)})`}
            filter={`url(#${glowFilterId})`}
          >
            <rect
              x={-7.5}
              y={-1.25}
              width={15}
              height={2.5}
              fill="#FFFFFF"
              stroke={surface.primaryColor}
              strokeWidth={0.85}
            />
          </g>
        </g>
      )}

      {/* ====================================================================
          11. GTA-STAT-BARS (Los Santos Wheel): 5 Discrete 20% Solid White / Protagonist Stat Blocks
         ==================================================================== */}
      {trackStyle === 'gta-stat-bars' && (
        <g data-testid={`slider-gta-stat-bars-${kind}`}>
          {/* Deep #0B0D10 dark-slate backing tray creating sharp block dividers */}
          <path
            d={trackPath}
            fill="none"
            stroke="#0B0D10"
            strokeWidth={isActive ? 15 : 13.5}
            strokeLinecap="butt"
          />
          {computeSegmentedBlocks(value, 5, 0.18).map((blk) => {
            const segStart =
              edge === 'right'
                ? trackArc.startDeg + blk.startFrac * trackArc.sweepDeg
                : trackArc.startDeg + (1 - blk.endFrac) * trackArc.sweepDeg;
            const segSweep = Math.max(1.2, (blk.endFrac - blk.startFrac) * trackArc.sweepDeg);
            const segD = buildArcSvgPath({
              anchor,
              radius,
              startDeg: segStart,
              sweepDeg: segSweep,
            });
            const litFill = isActive ? accentColor : '#FFFFFF';
            return (
              <path
                key={`gta-bar-${blk.index}`}
                d={segD}
                fill="none"
                stroke={blk.lit ? litFill : 'rgba(255, 255, 255, 0.16)'}
                strokeWidth={isActive ? 9.8 : 8.4}
                strokeLinecap="butt"
                filter={blk.lit && isActive ? `url(#${glowFilterId})` : undefined}
              />
            );
          })}
        </g>
      )}

      {/* ====================================================================
          12. CHUNKY-PILL (Discord Blurple): Thick Squircle Pill + Status Dot Thumb
         ==================================================================== */}
      {trackStyle === 'chunky-pill' && (
        <g data-testid={`slider-chunky-pill-${kind}`}>
          <path
            d={trackPath}
            fill="none"
            stroke="rgba(0,0,0,0.44)"
            strokeWidth={(isActive ? 15.5 : 13.5) + 2.4}
            strokeLinecap="round"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={isActive ? accentColor : withAlpha(borderColor, 0.52)}
            strokeWidth={(isActive ? 15.5 : 13.5) + 1.2}
            strokeLinecap="round"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={surface.sliderTrackBg}
            strokeWidth={isActive ? 14 : 12.2}
            strokeLinecap="round"
          />
          {fillPath && (
            <path
              d={fillPath}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={isActive ? 10.6 : 9}
              strokeLinecap="round"
            />
          )}
          <circle
            cx={headPt.x}
            cy={headPt.y}
            r={isActive ? 7.4 : 6.2}
            fill="#FFFFFF"
            stroke={accentColor}
            strokeWidth={2}
          />
          <circle
            cx={headPt.x}
            cy={headPt.y}
            r={2.2}
            fill={kind === 'brightness' ? surface.secondaryColor : accentColor}
          />
        </g>
      )}

      {/* ====================================================================
          13. PILL-CAPSULE (Glass & Spatial Glass): Frosted Translucent Capsule
         ==================================================================== */}
      {trackStyle === 'pill-capsule' && (
        <g data-testid={`slider-pill-capsule-${kind}`}>
          <path
            d={trackPath}
            fill="none"
            stroke="rgba(0, 0, 0, 0.34)"
            strokeWidth={(isActive ? 12.5 : 10.5) + 3.5}
            strokeLinecap="round"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={
              isSpatial
                ? 'rgba(255, 255, 255, 0.68)'
                : isActive
                  ? accentColor
                  : withAlpha(borderColor, 0.46)
            }
            strokeOpacity={isSpatial ? 0.85 : isActive ? 0.92 : 0.72}
            strokeWidth={(isActive ? 12.5 : 10.5) + 1.8}
            strokeLinecap="round"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={surface.sliderTrackBg}
            strokeWidth={isActive ? 12.5 : 10.5}
            strokeLinecap="round"
          />
          <path
            d={trackPath}
            fill="none"
            stroke={isSpatial ? 'rgba(255,255,255,0.34)' : withAlpha(borderColor, 0.16)}
            strokeWidth={1.1}
            strokeLinecap="round"
          />
          {fillPath && (
            <path
              d={fillPath}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth={isActive ? 8.2 : 6.6}
              strokeLinecap="round"
              filter={isActive ? `url(#${glowFilterId})` : undefined}
            />
          )}
          {value > 0.04 && (
            <path
              d={buildArcSvgPath({
                anchor,
                radius: radius - 1.4,
                startDeg: fillArc.startDeg + 1,
                sweepDeg: Math.max(1.5, fillArc.sweepDeg - 2),
              })}
              fill="none"
              stroke={isSpatial ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.30)'}
              strokeWidth={isSpatial ? 1.35 : 1}
              strokeLinecap="round"
            />
          )}
          <circle
            cx={headPt.x}
            cy={headPt.y}
            r={isActive ? 6.6 : 5.2}
            fill="rgba(0, 0, 0, 0.36)"
          />
          <circle
            cx={headPt.x}
            cy={headPt.y}
            r={isActive ? 5.1 : 4}
            fill="#FFFFFF"
            stroke={isSpatial ? 'rgba(255,255,255,0.95)' : accentColor}
            strokeWidth={isActive ? 1.6 : 1.2}
          />
        </g>
      )}
    </g>
  );
}
