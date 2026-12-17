import type React from 'react';
import { useEffect, useState } from 'react';
import { Pencil, Play, Sun, Volume2, Zap } from 'lucide-react';
import { WALLPAPERS } from '../data/apps';
import type {
  CurvedSliderMode,
  EdgeControlStyle,
  InstalledApp,
  PieMotionStyle,
  PieSlice,
  SensuTheme,
  WallpaperOption,
} from '../types/launcher';
import {
  type ArcSkinId,
  buildTacticalOscilloscopePoints,
  computeDotMatrixDots,
  computeSegmentedBlocks,
  getArcSkinConfig,
  MW2_TF141_MOTION,
  resolveArcSkinSurface,
  resolveEffectiveSkinAtmosphere,
  withAlpha,
} from '../utils/arcSkins';
import { buildFacetedBladeSvgPath } from '../utils/edgeControlGeometry';
import {
  BRIGHTNESS_BOT_FRAC,
  BRIGHTNESS_TOP_FRAC,
  FAN_SWEEP_DEG,
  VOLUME_BOT_FRAC,
  VOLUME_TOP_FRAC,
  arcSegmentForFractionRange,
  buildAnnularSectorSvgPath,
  buildArcSvgPath,
  fanStartDeg,
  polarToCartesian,
  sliceArc,
} from '../utils/pieGeometry';
import {
  formatTelemetryLabel,
  getArcThemeCssVars,
  getVaneStyleMeta,
  getVaneThemeMeta,
  getVaneThemePalette,
} from '../utils/vaneThemes';
import { AppIconGlyph, SliceSymbol } from './AppIconGlyph';
import { ArcVerticalSlider } from './ArcVerticalSlider';

interface SlicesArcPreviewProps {
  ring1Slices: PieSlice[];
  outerSlices: PieSlice[];
  outerRingEnabled: boolean;
  sliderMode: CurvedSliderMode;
  edgeControlStyle?: EdgeControlStyle;
  motionStyle?: PieMotionStyle;
  arcSkin: ArcSkinId;
  theme: SensuTheme;
  wallpaper?: WallpaperOption;
  onSelectArcSkin?: (skin: ArcSkinId) => void;
  appsById: Map<string, InstalledApp>;
  selectedSliceId?: string | null;
  onSelectSlice?: (sliceId: string) => void;
  onEditSelectedSlice?: (sliceId: string) => void;
  compact?: boolean;
  mode?: 'slices' | 'look';
}

function buildPreviewChamferBadgePath(
  cx: number,
  cy: number,
  half: number,
  cut: number
): string {
  return [
    `M ${(cx - half + cut).toFixed(1)} ${(cy - half).toFixed(1)}`,
    `L ${(cx + half - cut).toFixed(1)} ${(cy - half).toFixed(1)}`,
    `L ${(cx + half).toFixed(1)} ${(cy - half + cut).toFixed(1)}`,
    `L ${(cx + half).toFixed(1)} ${(cy + half - cut).toFixed(1)}`,
    `L ${(cx + half - cut).toFixed(1)} ${(cy + half).toFixed(1)}`,
    `L ${(cx - half + cut).toFixed(1)} ${(cy + half).toFixed(1)}`,
    `L ${(cx - half).toFixed(1)} ${(cy + half - cut).toFixed(1)}`,
    `L ${(cx - half).toFixed(1)} ${(cy - half + cut).toFixed(1)}`,
    'Z',
  ].join(' ');
}

export function SlicesArcPreview({
  ring1Slices,
  outerSlices,
  outerRingEnabled,
  sliderMode,
  edgeControlStyle = 'orbit',
  motionStyle = 'fan',
  arcSkin,
  theme,
  wallpaper,
  appsById,
  selectedSliceId = null,
  onSelectSlice,
  onEditSelectedSlice,
  compact = false,
  mode = 'slices',
}: SlicesArcPreviewProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(
    ring1Slices[1]?.id ?? ring1Slices[0]?.id ?? null
  );
  const [motionReplayKey, setMotionReplayKey] = useState(0);

  useEffect(() => {
    setMotionReplayKey((k) => k + 1);
  }, [motionStyle, edgeControlStyle]);

  const effectiveSelectedId = selectedSliceId ?? internalSelectedId;
  const handleSelectSlice = (id: string) => {
    setInternalSelectedId(id);
    onSelectSlice?.(id);
  };

  const skin = getArcSkinConfig(arcSkin);
  const palette = getVaneThemePalette(theme, wallpaper ?? WALLPAPERS[0]);
  const surface = resolveArcSkinSurface(skin, palette);
  const themeMeta = getVaneThemeMeta(theme);
  const styleMeta = getVaneStyleMeta(edgeControlStyle);
  const arcThemeVars = getArcThemeCssVars(palette);
  const { overlayEffect, telemetryStyle, fontVariant } = resolveEffectiveSkinAtmosphere(
    skin,
    palette
  );

  const isSpine = edgeControlStyle === 'spine';
  const isAperture = skin.sliceTopology === 'faceted-blades';
  const isWheel = skin.sliceTopology === 'tactical-sectors';
  const isDial = skin.sliceTopology === 'chrono-bezel';
  const isTerminalBezel = skin.sliceTopology === 'terminal-bezel';
  const isSheikahSlate = skin.sliceTopology === 'sheikah-slate';
  const isCyberClipped = skin.sliceTopology === 'cyber-clipped';
  const isHoloPlates = skin.sliceTopology === 'holo-plates';
  const isSpatialOrbs = skin.sliceTopology === 'spatial-orbs';
  const isSquircleCards = skin.sliceTopology === 'squircle-cards';
  const isMilSpec = skin.sliceTopology === 'mil-spec-brackets';
  const isFrostbite = skin.sliceTopology === 'frostbite-angled';
  const isWeaponWheel = skin.sliceTopology === 'weapon-wheel';
  const isStarDust = skin.sliceTopology === 'floating-nodes';
  const isMonolith = skin.sliceTopology === 'monolith-wheel';
  const protagonistTriad = palette.atmosphere.auraParticlePalette;

  const uid = `${mode}-${compact ? 'c' : 'f'}`;
  const previewAtmospherePattern =
    overlayEffect === 'crt-scanlines'
      ? `url(#preview-crt-scanlines-${uid})`
      : overlayEffect === 'sheikah-filigree'
        ? `url(#preview-sheikah-filigree-${uid})`
        : overlayEffect === 'carbon-stripe'
          ? `url(#preview-carbon-stripe-${uid})`
          : overlayEffect === 'nvg-carbon'
            ? `url(#preview-nvg-carbon-${uid})`
            : overlayEffect === 'frost-grid'
              ? `url(#preview-frost-grid-${uid})`
              : null;

  const activeIdx = Math.max(
    0,
    ring1Slices.findIndex((s) => s.id === effectiveSelectedId)
  );
  const selectedSlice = ring1Slices[activeIdx] ?? ring1Slices[0];

  const svgW = compact ? 168 : 196;
  const svgH = compact ? 186 : 244;
  const anchor = { x: svgW - 6, y: svgH / 2 };

  const deadR = compact ? 22 : 29;
  const innerR1 = deadR + 4;
  const outerR1 = compact ? 54 : 72;
  const midR1 = (innerR1 + outerR1) / 2;

  const outerInnerR = outerR1 + 3.5;
  const outerOuterR = compact ? 74 : 97;
  const outerRingR = (outerInnerR + outerOuterR) / 2;
  const sliderR = outerRingEnabled ? (compact ? 86 : 112) : compact ? 68 : 89;

  const showBrightness = sliderMode === 'dual' || sliderMode === 'brightness';
  const showVolume = sliderMode === 'dual' || sliderMode === 'volume';

  const previewFStart = fanStartDeg('right');
  const degForPreviewFrac = (frac: number) => (previewFStart + (1 - frac) * FAN_SWEEP_DEG) % 360;

  const bLevel = 0.76;
  const vLevel = 0.62;

  const bTop = sliderMode === 'brightness' ? 0.08 : BRIGHTNESS_TOP_FRAC;
  const bBot = sliderMode === 'brightness' ? 0.92 : BRIGHTNESS_BOT_FRAC;
  const bTrack = arcSegmentForFractionRange('right', bTop, bBot);
  const bFillTop = bBot - bLevel * (bBot - bTop);
  const bFill = arcSegmentForFractionRange('right', bFillTop, bBot);
  const bBasePt = polarToCartesian(anchor, sliderR, degForPreviewFrac(bBot));
  const bTopPt = polarToCartesian(anchor, sliderR, degForPreviewFrac(bTop));
  const bHeadDeg = degForPreviewFrac(bFillTop);
  const bHeadPt = polarToCartesian(anchor, sliderR, bHeadDeg);

  const vTop = sliderMode === 'volume' ? 0.08 : VOLUME_TOP_FRAC;
  const vBot = sliderMode === 'volume' ? 0.92 : VOLUME_BOT_FRAC;
  const vTrack = arcSegmentForFractionRange('right', vTop, vBot);
  const vFillTop = vBot - vLevel * (vBot - vTop);
  const vFill = arcSegmentForFractionRange('right', vFillTop, vBot);
  const vBasePt = polarToCartesian(anchor, sliderR, degForPreviewFrac(vBot));
  const vTopPt = polarToCartesian(anchor, sliderR, degForPreviewFrac(vTop));
  const vHeadDeg = degForPreviewFrac(vFillTop);
  const vHeadPt = polarToCartesian(anchor, sliderR, vHeadDeg);

  const bIconPt = polarToCartesian(anchor, sliderR, bTrack.startDeg + bTrack.sweepDeg + 7);
  const vIconPt = polarToCartesian(anchor, sliderR, vTrack.startDeg - 7);

  const motionAnimClass = isSpine
    ? 'sensu-spine-enter-right'
    : motionStyle === 'sweep'
      ? 'sensu-sweep-enter-right'
      : 'sensu-bloom-enter';

  const getSliceDelayMs = (idx: number, total: number): number => {
    if (motionStyle === 'cascade') return idx * 24;
    if (motionStyle === 'ripple') {
      const mid = (total - 1) / 2;
      return Math.round(Math.abs(idx - mid) * 28);
    }
    return 0;
  };

  const renderPreviewSlider = (
    kind: 'brightness' | 'volume',
    track: { startDeg: number; sweepDeg: number },
    fill: { startDeg: number; sweepDeg: number },
    headPt: { x: number; y: number },
    headDeg: number,
    level: number,
    gradId: string
  ) => {
    const accent = kind === 'brightness' ? surface.primaryColor : surface.secondaryColor;
    const borderCol = surface.borderColor;
    const trackStyle = skin.sliderTrackStyle;
    const trackD = buildArcSvgPath({
      anchor,
      radius: sliderR,
      startDeg: track.startDeg,
      sweepDeg: track.sweepDeg,
    });
    const fillD = buildArcSvgPath({
      anchor,
      radius: sliderR,
      startDeg: fill.startDeg,
      sweepDeg: fill.sweepDeg,
    });

    if (trackStyle === 'dot-matrix') {
      const dots = computeDotMatrixDots(level, skin.dotCount, true);
      if (skin.id === 'graphite') {
        return <g data-testid={`preview-slider-${kind}`} data-slider-style={trackStyle} fill="none" strokeLinecap="round">
          <path d={trackD} stroke={surface.sliderTrackBg} strokeWidth={6} />
          <path d={trackD} stroke="#64656C" strokeWidth={2} strokeDasharray=".4 3" />
          <path d={fillD} stroke="white" strokeWidth={2} strokeDasharray=".4 3" />
        </g>;
      }
      return (
        <g data-testid={`preview-slider-${kind}`} data-slider-style={trackStyle}>
          {dots.map((dot) => {
            const deg = track.startDeg + dot.frac * track.sweepDeg;
            const pt = polarToCartesian(anchor, sliderR, deg);
            const r = dot.radiusPx * (compact ? 0.68 : 0.82);
            return (
              <circle
                key={dot.index}
                cx={pt.x}
                cy={pt.y}
                r={r}
                fill={dot.lit ? (dot.isFrontier ? '#FFFFFF' : accent) : withAlpha(borderCol, 0.28)}
                fillOpacity={dot.opacity}
              />
            );
          })}
        </g>
      );
    }

    if (
      trackStyle === 'segmented-blocks' ||
      trackStyle === 'nixie-tubes' ||
      trackStyle === 'netrunner-bars'
    ) {
      const blocks = computeSegmentedBlocks(level, trackStyle === 'netrunner-bars' ? 10 : 8, 0.24);
      const isN7 = overlayEffect === 'carbon-stripe';
      return (
        <g data-testid={`preview-slider-${kind}`} data-slider-style={trackStyle}>
          {trackStyle === 'nixie-tubes' && (
            <>
              <path
                d={trackD}
                fill="none"
                stroke="#3A4437"
                strokeWidth={10.4}
                strokeLinecap="butt"
              />
              <path
                d={trackD}
                fill="none"
                stroke="#111812"
                strokeWidth={7.4}
                strokeLinecap="butt"
              />
            </>
          )}
          {isN7 && (
            <>
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: sliderR + 4.4,
                  startDeg: track.startDeg,
                  sweepDeg: track.sweepDeg,
                })}
                fill="none"
                stroke="#EF4444"
                strokeWidth={1.6}
                strokeLinecap="butt"
              />
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: sliderR + 6.1,
                  startDeg: track.startDeg + 1,
                  sweepDeg: Math.max(1, track.sweepDeg - 2),
                })}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={0.9}
                strokeLinecap="butt"
              />
            </>
          )}
          {blocks.map((blk) => {
            const segStart = track.startDeg + blk.startFrac * track.sweepDeg;
            const segSweep = Math.max(0.8, (blk.endFrac - blk.startFrac) * track.sweepDeg);
            return (
              <g key={blk.index}>
                <path
                  d={buildArcSvgPath({
                    anchor,
                    radius: sliderR,
                    startDeg: segStart,
                    sweepDeg: segSweep,
                  })}
                  fill="none"
                  stroke={blk.lit ? accent : withAlpha(borderCol, 0.28)}
                  strokeWidth={trackStyle === 'nixie-tubes' ? 4.8 : 4.6}
                  strokeLinecap="butt"
                />
                {trackStyle === 'nixie-tubes' && blk.lit && (
                  <path
                    d={buildArcSvgPath({
                      anchor,
                      radius: sliderR,
                      startDeg: segStart + segSweep * 0.25,
                      sweepDeg: Math.max(0.5, segSweep * 0.5),
                    })}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeOpacity={0.72}
                    strokeWidth={1.4}
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}
        </g>
      );
    }

    if (trackStyle === 'ballistic-ticks') {
      const tickCount = 13;
      return (
        <g data-testid={`preview-slider-${kind}`} data-slider-style={trackStyle} data-static-rangefinder="true">
          <path d={trackD} fill="none" stroke={surface.sliderTrackBg} strokeWidth={5.6} strokeLinecap="butt" />
          <path
            d={buildArcSvgPath({
              anchor,
              radius: sliderR - 2.8,
              startDeg: track.startDeg,
              sweepDeg: track.sweepDeg,
            })}
            fill="none"
            stroke="rgba(210, 210, 195, 0.28)"
            strokeWidth={0.85}
          />
          <path
            d={buildArcSvgPath({
              anchor,
              radius: sliderR + 2.8,
              startDeg: track.startDeg,
              sweepDeg: track.sweepDeg,
            })}
            fill="none"
            stroke="rgba(210, 210, 195, 0.28)"
            strokeWidth={0.85}
          />
          <path d={fillD} fill="none" stroke={surface.primaryColor} strokeWidth={3.1} strokeLinecap="butt" />
          <path d={fillD} fill="none" stroke="#E4F5C8" strokeOpacity={0.5} strokeWidth={0.8} strokeLinecap="butt" />
          {Array.from({ length: tickCount }).map((_, idx) => {
            const frac = idx / (tickCount - 1);
            const deg = track.startDeg + frac * track.sweepDeg;
            const isMajor = idx % 3 === 0;
            const lit = frac <= level + 0.02;
            const p1 = polarToCartesian(anchor, sliderR - (isMajor ? 4.3 : 3.0), deg);
            const p2 = polarToCartesian(anchor, sliderR + (isMajor ? 4.3 : 3.0), deg);
            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={
                  lit
                    ? isMajor
                      ? '#E4F5C8'
                      : surface.primaryColor
                    : 'rgba(210, 210, 195, 0.34)'
                }
                strokeWidth={0.9}
              />
            );
          })}
          {/* Sharp 4x4 Square Tactical Reticle Frontier */}
          <g transform={`translate(${headPt.x.toFixed(1)}, ${headPt.y.toFixed(1)})`}>
            <rect
              x={-2.2}
              y={-2.2}
              width={4.4}
              height={4.4}
              fill="#E4F5C8"
              stroke={surface.primaryColor}
              strokeWidth={0.85}
            />
          </g>
        </g>
      );
    }

    if (trackStyle === 'dual-rail') {
      const outerRail = buildArcSvgPath({
        anchor,
        radius: sliderR + 3.2,
        startDeg: track.startDeg,
        sweepDeg: track.sweepDeg,
      });
      const boostGradId = `prev-fb-boost-${kind}-${uid}`;
      const pStart = polarToCartesian(anchor, sliderR, track.startDeg);
      const pEnd = polarToCartesian(anchor, sliderR, track.startDeg + track.sweepDeg);
      const needleInner = polarToCartesian(anchor, sliderR - 4.2, headDeg);
      const needleOuter = polarToCartesian(anchor, sliderR + 4.4, headDeg);
      return (
        <g data-testid={`preview-slider-${kind}`} data-slider-style={trackStyle}>
          <defs>
            <linearGradient
              id={boostGradId}
              gradientUnits="userSpaceOnUse"
              x1={pStart.x}
              y1={pStart.y}
              x2={pEnd.x}
              y2={pEnd.y}
            >
              <stop offset="0%" stopColor={surface.primaryColor} />
              <stop offset="68%" stopColor={surface.primaryColor} />
              <stop offset="100%" stopColor={surface.secondaryColor} />
            </linearGradient>
          </defs>
          <path d={outerRail} fill="none" stroke={withAlpha(surface.primaryColor, 0.55)} strokeWidth={1.6} />
          <path d={trackD} fill="none" stroke="rgba(8, 18, 28, 0.78)" strokeWidth={3.6} strokeLinecap="butt" />
          {Array.from({ length: 11 }).map((_, idx) => {
            const deg = track.startDeg + (idx / 10) * track.sweepDeg;
            const major = idx % 5 === 0;
            const p1 = polarToCartesian(anchor, sliderR - (major ? 3.2 : 2.2), deg);
            const p2 = polarToCartesian(anchor, sliderR + (major ? 2.8 : 2), deg);
            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={withAlpha(surface.primaryColor, major ? 0.72 : 0.42)}
                strokeWidth={major ? 0.95 : 0.65}
              />
            );
          })}
          <path d={fillD} fill="none" stroke={`url(#${boostGradId})`} strokeWidth={3.2} strokeLinecap="butt" />
          <line
            x1={needleInner.x}
            y1={needleInner.y}
            x2={needleOuter.x}
            y2={needleOuter.y}
            stroke="#FFFFFF"
            strokeWidth={1.6}
          />
        </g>
      );
    }

    if (trackStyle === 'gta-stat-bars') {
      const bars = computeSegmentedBlocks(level, 5, 0.14);
      return (
        <g data-testid={`preview-slider-${kind}`} data-slider-style={trackStyle}>
          <path d={trackD} fill="none" stroke="#0B0D10" strokeWidth={7.4} strokeLinecap="butt" />
          {bars.map((blk) => {
            const segStart = track.startDeg + blk.startFrac * track.sweepDeg;
            const segSweep = Math.max(1.5, (blk.endFrac - blk.startFrac) * track.sweepDeg);
            return (
              <path
                key={blk.index}
                d={buildArcSvgPath({
                  anchor,
                  radius: sliderR,
                  startDeg: segStart,
                  sweepDeg: segSweep,
                })}
                fill="none"
                stroke={blk.lit ? '#FFFFFF' : 'rgba(255,255,255,0.16)'}
                strokeWidth={5}
                strokeLinecap="butt"
              />
            );
          })}
        </g>
      );
    }

    if (trackStyle === 'hairline-gauge' || trackStyle === 'chrono-needle') {
      const tickCount = trackStyle === 'chrono-needle' ? 11 : 7;
      return (
        <g data-testid={`preview-slider-${kind}`} data-slider-style={trackStyle}>
          <path d={trackD} fill="none" stroke={withAlpha(borderCol, 0.32)} strokeWidth={1.3} />
          {Array.from({ length: tickCount }).map((_, idx) => {
            const deg = track.startDeg + (idx / (tickCount - 1)) * track.sweepDeg;
            const major = idx % 2 === 0;
            const p1 = polarToCartesian(anchor, sliderR - 2.2, deg);
            const p2 = polarToCartesian(anchor, sliderR + (major ? 4.4 : 2.8), deg);
            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={withAlpha(borderCol, major ? 0.65 : 0.30)}
                strokeWidth={major ? 1 : 0.7}
              />
            );
          })}
          <path d={fillD} fill="none" stroke={`url(#${gradId})`} strokeWidth={2.5} strokeLinecap="round" />
          {trackStyle === 'chrono-needle' ? (
            <g transform={`translate(${headPt.x.toFixed(1)}, ${headPt.y.toFixed(1)}) rotate(${headDeg.toFixed(1)})`}>
              <polygon points="-6.5,0 -1,-2 6.5,0 -1,2" fill={accent} stroke="#FFFFFF" strokeWidth={0.7} />
            </g>
          ) : (
            <circle cx={headPt.x} cy={headPt.y} r={2.5} fill="#FFFFFF" stroke={accent} strokeWidth={0.9} />
          )}
        </g>
      );
    }

    if (trackStyle === 'rune-track') {
      return (
        <g data-testid={`preview-slider-${kind}`} data-slider-style={trackStyle}>
          <path d={trackD} fill="none" stroke="#1E293B" strokeWidth={8.4} strokeLinecap="butt" />
          <path d={trackD} fill="none" stroke={surface.sliderTrackBg} strokeWidth={5.8} strokeLinecap="butt" />
          <path d={fillD} fill="none" stroke={`url(#${gradId})`} strokeWidth={3.4} strokeLinecap="round" />
          <g transform={`translate(${headPt.x.toFixed(1)}, ${headPt.y.toFixed(1)})`}>
            <polygon points="0,-4.6 4.6,0 0,4.6 -4.6,0" fill={palette.secondary} stroke="#FFFFFF" strokeWidth={0.9} />
          </g>
        </g>
      );
    }

    const isFlat = trackStyle === 'aperture-ribbon';
    const isChunky = trackStyle === 'chunky-pill';
    return (
      <g data-testid={`preview-slider-${kind}`} data-slider-style={trackStyle}>
        <path
          d={trackD}
          fill="none"
          stroke={isSpatialOrbs ? 'rgba(255,255,255,0.62)' : withAlpha(borderCol, 0.44)}
          strokeWidth={isChunky ? 9.8 : 8.2}
          strokeLinecap={isFlat ? 'butt' : 'round'}
        />
        <path
          d={trackD}
          fill="none"
          stroke={surface.sliderTrackBg}
          strokeWidth={isChunky ? 8.2 : 6.6}
          strokeLinecap={isFlat ? 'butt' : 'round'}
        />
        <path
          d={fillD}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={isChunky ? 6 : 4.4}
          strokeLinecap={isFlat ? 'butt' : 'round'}
        />
        <circle
          cx={headPt.x}
          cy={headPt.y}
          r={isChunky ? 4.2 : 3.2}
          fill="#FFFFFF"
          stroke={accent}
          strokeWidth={1.1}
        />
      </g>
    );
  };

  // Selected slice metadata for Slices mode
  const secondarySummary = selectedSlice?.holdAlternate
    ? selectedSlice.holdAlternate.label
    : selectedSlice?.action.type === 'launch-app'
      ? 'Quick Actions (Arm & Push)'
      : selectedSlice?.action.type === 'open-sub-ring'
        ? 'Dwell / Flick to expand'
        : 'Release to trigger';

  // Active target for Orbit tether / Chrono Dial needle in Orbit preview
  const activePreviewPt = (() => {
    if (ring1Slices.length === 0) return null;
    const { startDeg, sweepDeg } = sliceArc('right', activeIdx, ring1Slices.length);
    return polarToCartesian(anchor, midR1, startDeg + sweepDeg / 2);
  })();

  // Spine vertical preview layout inside the preview stage
  const spinePreviewSliceCount = Math.min(5, ring1Slices.length);
  const spinePreviewSlices = ring1Slices.slice(0, spinePreviewSliceCount);
  const spineOuterCount = outerRingEnabled ? Math.min(4, outerSlices.length) : 0;
  const spineNodeSize = compact ? 24 : 28;
  const spineOuterSize = compact ? 20 : 23;

  return (
    <div
      data-testid={mode === 'look' ? 'look-live-arc-preview' : 'slices-arc-preview'}
      data-arc-skin={skin.id}
      data-architecture={edgeControlStyle}
      data-motion={motionStyle}
      data-theme={theme}
      data-theme-primary={palette.primary}
      data-theme-secondary={palette.secondary}
      data-overlay-effect={overlayEffect}
      data-telemetry-style={telemetryStyle}
      data-font-variant={fontVariant}
      className={`rounded-2xl border border-white/[0.1] bg-gradient-to-br from-[#0e1525] via-[#0a0f1d] to-[#080c17] overflow-hidden ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
      style={arcThemeVars as React.CSSProperties}
    >
      <div className="flex items-stretch justify-between gap-2.5">
        {/* Left: Live Telemetry & Info Column */}
        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor: surface.primaryColor,
                  boxShadow: `0 0 8px ${withAlpha(surface.primaryColor, 0.7)}`,
                }}
                aria-hidden="true"
              />
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-300">
                {mode === 'look' ? 'Live Arc Preview' : 'Arc Slices Preview'}
              </span>
            </div>

            {mode === 'look' ? (
              <div className="mt-1.5 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-white leading-tight">
                    {skin.name}
                  </span>
                  <span
                    className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border whitespace-nowrap"
                    style={{
                      color: surface.primaryColor,
                      borderColor: withAlpha(surface.primaryColor, 0.4),
                      backgroundColor: withAlpha(surface.primaryColor, 0.12),
                    }}
                  >
                    {skin.category === 'universe' ? skin.inspiration : 'Core'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 leading-snug line-clamp-2 hidden sm:block">
                  {skin.tagline}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
                  <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1 flex sm:block items-center justify-between gap-2">
                    <div className="text-[8.5px] uppercase tracking-wider text-slate-500 shrink-0">
                      Layout
                    </div>
                    <div className="text-[10.5px] font-semibold text-slate-100 truncate">
                      {styleMeta.label}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1 flex sm:block items-center justify-between gap-2">
                    <div className="text-[8.5px] uppercase tracking-wider text-slate-500 shrink-0">
                      Palette
                    </div>
                    <div className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-100 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: palette.primary }}
                      />
                      <span className="truncate">{themeMeta.label}</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              selectedSlice && (
                <div className="mt-2 space-y-1">
                  <div className="text-[13px] font-semibold text-white truncate">
                    {selectedSlice.label}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {selectedSlice.subtitle ?? secondarySummary}
                  </div>
                  {onEditSelectedSlice && (
                    <button
                      type="button"
                      onClick={() => onEditSelectedSlice(selectedSlice.id)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-medium px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-slate-200 border border-white/[0.1] transition-colors cursor-pointer"
                    >
                      <Pencil size={10} />
                      Edit Slice
                    </button>
                  )}
                </div>
              )
            )}
          </div>

          {/* Bottom Telemetry Preview Pill & Motion Replay */}
          <div className="mt-2 flex items-center gap-1.5 flex-wrap">
            {isMilSpec ? (
              <span
                data-testid="preview-telemetry-pill"
                data-banner-variant="mw2-objective"
                className="relative inline-flex items-center gap-1.5 px-2.5 pt-0.5 pb-1.5 text-[10.5px] font-tactical font-semibold uppercase tracking-[0.14em] rounded-none truncate max-w-full"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(16, 20, 14, 0.88) 0%, rgba(16, 20, 14, 0.96) 50%, rgba(16, 20, 14, 0.88) 100%)',
                  borderTop: '1px solid rgba(210, 210, 195, 0.28)',
                  borderBottom: `1px solid ${withAlpha(surface.primaryColor, 0.32)}`,
                  color: surface.hudText,
                  textShadow: '0 0 8px rgba(163, 230, 53, 0.45)',
                }}
              >
                <span
                  className="w-1 h-1 rounded-none shrink-0"
                  style={{
                    backgroundColor: surface.primaryColor,
                    boxShadow: MW2_TF141_MOTION.phosphorBloomShadow,
                  }}
                />
                <span className="truncate">
                  {formatTelemetryLabel(selectedSlice?.label ?? skin.name, 'hud-slash')}
                </span>
                <svg
                  viewBox="0 0 120 10"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-[0.5px] w-full h-[7px] pointer-events-none"
                >
                  <polyline
                    className="tf141-osc-idle"
                    points={buildTacticalOscilloscopePoints('idle', 1, 120, 10)}
                    fill="none"
                    stroke={surface.primaryColor}
                    strokeWidth="1"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </span>
            ) : isFrostbite ? (
              <span
                data-testid="preview-telemetry-pill"
                data-banner-variant="frostbite-hud"
                className="inline-flex items-center gap-1.5 pl-2 pr-2.5 py-0.5 text-[10px] font-frostbite font-semibold uppercase tracking-[0.12em] rounded-none truncate max-w-full"
                style={{
                  backgroundColor: 'rgba(8, 18, 28, 0.88)',
                  borderLeft: `3px solid ${surface.primaryColor}`,
                  boxShadow: `inset 2px 0 8px ${withAlpha(surface.primaryColor, 0.32)}`,
                  color: '#E0F2FE',
                }}
              >
                <span style={{ color: surface.primaryColor }}>
                  {String(activeIdx + 1).padStart(2, '0')} //
                </span>
                <span className="truncate">{(selectedSlice?.label ?? skin.name).toUpperCase()}</span>
              </span>
            ) : isWeaponWheel ? (
              <span
                data-testid="preview-telemetry-pill"
                data-banner-variant="gtav-weapon-hud"
                className="inline-flex items-center gap-2 px-2.5 py-0.5 text-[10.5px] font-gtav font-bold uppercase tracking-[0.06em] rounded-[2px] truncate max-w-full"
                style={{
                  backgroundColor: 'rgba(11, 13, 16, 0.88)',
                  color: '#FFFFFF',
                }}
              >
                <span className="truncate">{(selectedSlice?.label ?? skin.name).toUpperCase()}</span>
                <span className="inline-flex items-center gap-[2px] shrink-0" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((seg) => (
                    <span
                      key={seg}
                      className="w-1.5 h-1.5"
                      style={{
                        backgroundColor:
                          seg < 4
                            ? protagonistTriad[activeIdx % protagonistTriad.length] ?? '#FFFFFF'
                            : 'rgba(255,255,255,0.22)',
                      }}
                    />
                  ))}
                </span>
              </span>
            ) : (
              <span
                data-testid="preview-telemetry-pill"
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[9.5px] border truncate max-w-full ${
                  telemetryStyle === 'terminal-brackets' || telemetryStyle === 'hud-slash'
                    ? 'rounded'
                    : 'rounded-full'
                } ${
                  fontVariant === 'mono'
                    ? 'font-mono font-semibold tracking-wider'
                    : fontVariant === 'display'
                      ? 'font-display font-semibold'
                      : 'font-medium'
                }`}
                style={{
                  backgroundColor: surface.hudBg,
                  borderColor: surface.hudBorder,
                  color: surface.hudText,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: surface.primaryColor }}
                />
                <span className="truncate">
                  {formatTelemetryLabel(selectedSlice?.label ?? skin.name, telemetryStyle)}
                </span>
              </span>
            )}

            {mode === 'look' && (
              <button
                type="button"
                onClick={() => setMotionReplayKey((k) => k + 1)}
                title={`Replay ${motionStyle} opening motion`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-medium text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] transition-colors cursor-pointer"
              >
                <Play size={8.5} className="fill-current" />
                <span className="capitalize">{motionStyle}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Interactive Right-Edge Preview Stage (Supports BOTH Orbit AND Spine) */}
        <div
          className="relative shrink-0 rounded-xl border border-white/[0.09] overflow-hidden select-none"
          style={{
            width: svgW,
            height: svgH,
            background: `radial-gradient(circle at ${isSpine ? '88%' : '96%'} 50%, ${withAlpha(palette.primary, 0.20)} 0%, ${surface.previewBg} 72%)`,
          }}
        >
          {/* Screen right-edge bezel highlight */}
          <div
            aria-hidden="true"
            className="absolute right-0 inset-y-0 w-[2.5px] pointer-events-none"
            style={{
              background: `linear-gradient(to bottom, transparent, ${withAlpha(surface.primaryColor, 0.65)}, transparent)`,
            }}
          />

          {/* Animated Motion Container */}
          <div
            key={`${motionReplayKey}-${edgeControlStyle}-${motionStyle}`}
            className={`absolute inset-0 ${motionAnimClass}`}
            style={{
              transformOrigin: `${anchor.x}px ${anchor.y}px`,
            }}
          >
            {/* ===============================================================
                PREVIEW MODE A: KINETIC ORBIT (Radial Semi-Circular Fan)
               =============================================================== */}
            {!isSpine && (
              <>
                <svg
                  width={svgW}
                  height={svgH}
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="absolute inset-0"
                  aria-label={`Live Orbit preview in ${skin.name} skin with ${themeMeta.label} palette`}
                >
                  <defs>
                    <radialGradient id={`prev-sd-idle-${uid}`} cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor={palette.primary} stopOpacity="0.30" />
                      <stop offset="100%" stopColor={palette.secondary} stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id={`prev-sd-sel-${uid}`} cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.55" />
                      <stop offset="50%" stopColor={palette.primary} stopOpacity="0.36" />
                      <stop offset="100%" stopColor={palette.secondary} stopOpacity="0" />
                    </radialGradient>
                    <linearGradient
                      id={`prev-b-grad-${uid}`}
                      gradientUnits="userSpaceOnUse"
                      x1={bBasePt.x}
                      y1={bBasePt.y}
                      x2={bTopPt.x}
                      y2={bTopPt.y}
                    >
                      <stop offset="0%" stopColor={surface.brightnessStart} />
                      <stop offset="100%" stopColor={surface.brightnessEnd} />
                    </linearGradient>
                    <linearGradient
                      id={`prev-v-grad-${uid}`}
                      gradientUnits="userSpaceOnUse"
                      x1={vBasePt.x}
                      y1={vBasePt.y}
                      x2={vTopPt.x}
                      y2={vTopPt.y}
                    >
                      <stop offset="0%" stopColor={surface.volumeStart} />
                      <stop offset="100%" stopColor={surface.volumeEnd} />
                    </linearGradient>
                    <pattern
                      id={`preview-crt-scanlines-${uid}`}
                      width="6"
                      height="3.2"
                      patternUnits="userSpaceOnUse"
                    >
                      <rect x="0" y="0" width="6" height="1.1" fill={palette.primary} fillOpacity="0.18" />
                      <rect x="0" y="1.6" width="6" height="1.3" fill="#000000" fillOpacity="0.38" />
                    </pattern>
                    <radialGradient id={`preview-crt-vignette-${uid}`} cx="50%" cy="50%" r="65%">
                      <stop offset="0%" stopColor={palette.primary} stopOpacity="0.14" />
                      <stop offset="70%" stopColor="#040805" stopOpacity="0.08" />
                      <stop offset="100%" stopColor="#020503" stopOpacity="0.56" />
                    </radialGradient>
                    <pattern
                      id={`preview-sheikah-filigree-${uid}`}
                      width="18"
                      height="18"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 0 9 L 6 9 L 9 6 L 12 9 L 18 9 M 9 0 L 9 6 M 9 12 L 9 18"
                        fill="none"
                        stroke={palette.primary}
                        strokeOpacity="0.26"
                        strokeWidth="0.75"
                      />
                      <polygon
                        points="9,7.2 10.8,9 9,10.8 7.2,9"
                        fill="none"
                        stroke={palette.secondary}
                        strokeOpacity="0.42"
                        strokeWidth="0.65"
                      />
                    </pattern>
                    <pattern
                      id={`preview-carbon-stripe-${uid}`}
                      width="6"
                      height="6"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 6 0 L 0 0 0 6"
                        fill="none"
                        stroke={palette.primary}
                        strokeOpacity="0.26"
                        strokeWidth="0.6"
                      />
                    </pattern>
                    <pattern
                      id={`preview-nvg-carbon-${uid}`}
                      width="6"
                      height="6"
                      patternUnits="userSpaceOnUse"
                    >
                      <rect x="0" y="0" width="3" height="3" fill="#FFFFFF" fillOpacity="0.05" />
                      <rect x="3" y="3" width="3" height="3" fill="#FFFFFF" fillOpacity="0.05" />
                      <rect x="3" y="0" width="3" height="3" fill="#000000" fillOpacity="0.30" />
                      <rect x="0" y="3" width="3" height="3" fill="#000000" fillOpacity="0.30" />
                    </pattern>
                    <pattern
                      id={`preview-frost-grid-${uid}`}
                      width="10"
                      height="4"
                      patternUnits="userSpaceOnUse"
                    >
                      <line x1="0" y1="1" x2="10" y2="1" stroke={palette.primary} strokeOpacity="0.22" strokeWidth="0.6" />
                    </pattern>
                    <linearGradient id={`prev-frost-active-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={palette.primary} stopOpacity="0.46" />
                      <stop offset="100%" stopColor={palette.secondary} stopOpacity="0.54" />
                    </linearGradient>
                    <linearGradient id={`prev-spatial-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.78" />
                      <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.58" />
                    </linearGradient>
                    <filter id={`prev-tf141-glow-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
                      <feDropShadow
                        dx="0"
                        dy="0"
                        stdDeviation="2.5"
                        floodColor="#A3E635"
                        floodOpacity="0.48"
                      />
                    </filter>
                    <filter id={`prev-frostbite-flare-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
                      <feDropShadow
                        dx="0"
                        dy="0"
                        stdDeviation="3.5"
                        floodColor="#38BDF8"
                        floodOpacity="0.58"
                      />
                    </filter>
                    <filter id={`prev-gtav-rim-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
                      <feDropShadow
                        dx="0"
                        dy="0"
                        stdDeviation="2.6"
                        floodColor={protagonistTriad[activeIdx % protagonistTriad.length] ?? '#3B82F6'}
                        floodOpacity="0.72"
                      />
                    </filter>
                  </defs>

                  {/* Orbit rail / Chrono Dial bezel ticks / Radial ticks */}
                  <path
                    d={buildArcSvgPath({
                      anchor,
                      radius: midR1,
                      startDeg: previewFStart + 4,
                      sweepDeg: FAN_SWEEP_DEG - 8,
                    })}
                    fill="none"
                    stroke={withAlpha(surface.borderColor, 0.24)}
                    strokeWidth={0.9}
                    strokeDasharray="2 4"
                  />

                  {(isDial || skin.showRadialTicks) &&
                    Array.from({ length: 19 }).map((_, idx) => {
                      const deg = previewFStart + (idx / 18) * FAN_SWEEP_DEG;
                      const major = idx % 3 === 0;
                      const p1 = polarToCartesian(anchor, outerR1 + 1.5, deg);
                      const p2 = polarToCartesian(anchor, outerR1 + (major ? 6 : 3.5), deg);
                      return (
                        <line
                          key={`ptick-${idx}`}
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke={major ? surface.secondaryColor : withAlpha(surface.borderColor, 0.48)}
                          strokeWidth={major ? 1.15 : 0.7}
                        />
                      );
                    })}

                  {isDial && activePreviewPt && (
                    <line
                      x1={anchor.x}
                      y1={anchor.y}
                      x2={activePreviewPt.x}
                      y2={activePreviewPt.y}
                      stroke={surface.primaryColor}
                      strokeWidth={1.6}
                      strokeOpacity={0.78}
                    />
                  )}

                  {/* INNER RING TOPOLOGIES */}
                  {isMonolith ? (
                    <g data-testid="preview-monolith-wheel">
                      <path
                        d={buildAnnularSectorSvgPath({
                          anchor,
                          innerRadius: innerR1,
                          outerRadius: outerR1,
                          startDeg: previewFStart,
                          sweepDeg: FAN_SWEEP_DEG,
                          gapDeg: 0,
                          cornerRadius: 2.5,
                        })}
                        fill={surface.wedgeFill}
                        stroke={surface.wedgeStroke}
                        strokeWidth={1}
                      />
                      {ring1Slices.map((slice, idx) => {
                        const { startDeg, sweepDeg } = sliceArc('right', idx, ring1Slices.length);
                        const isSel = idx === activeIdx;
                        return (
                          <g key={slice.id}>
                            {isSel && (
                              <path
                                d={buildAnnularSectorSvgPath({
                                  anchor,
                                  innerRadius: innerR1 + 0.5,
                                  outerRadius: outerR1 - 0.5,
                                  startDeg,
                                  sweepDeg,
                                  gapDeg: 0,
                                  cornerRadius: 0,
                                })}
                                fill={surface.wedgeHoverFill}
                              />
                            )}
                            {idx > 0 && (() => {
                              const p1 = polarToCartesian(anchor, innerR1, startDeg);
                              const p2 = polarToCartesian(anchor, outerR1, startDeg);
                              return (
                                <line
                                  x1={p1.x}
                                  y1={p1.y}
                                  x2={p2.x}
                                  y2={p2.y}
                                  stroke={surface.dividerStroke}
                                  strokeWidth={1}
                                />
                              );
                            })()}
                          </g>
                        );
                      })}
                    </g>
                  ) : isStarDust ? (
                    <g data-testid="preview-stardust-nodes">
                      {ring1Slices.map((slice, idx) => {
                        const { startDeg, sweepDeg } = sliceArc('right', idx, ring1Slices.length);
                        const isSel = idx === activeIdx;
                        const pt = polarToCartesian(anchor, midR1 + (isSel ? 3 : 0), startDeg + sweepDeg / 2);
                        return (
                          <g key={slice.id}>
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={isSel ? 19 : 14}
                              fill={isSel ? `url(#prev-sd-sel-${uid})` : `url(#prev-sd-idle-${uid})`}
                            />
                            {isSel && (
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={14}
                                fill="none"
                                stroke={surface.borderColor}
                                strokeWidth={1}
                                strokeDasharray="2 2.5"
                              />
                            )}
                          </g>
                        );
                      })}
                    </g>
                  ) : isSpatialOrbs ? (
                    <g data-testid="preview-spatial-orbs">
                      {ring1Slices.map((slice, idx) => {
                        const { startDeg, sweepDeg } = sliceArc('right', idx, ring1Slices.length);
                        const isSel = idx === activeIdx;
                        const pt = polarToCartesian(anchor, midR1 + (isSel ? 3 : 0), startDeg + sweepDeg / 2);
                        const r = compact ? (isSel ? 14 : 12.5) : isSel ? 17 : 15;
                        return (
                          <g key={slice.id}>
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={r}
                              fill={isSel ? surface.wedgeHoverFill : surface.wedgeFill}
                              stroke={`url(#prev-spatial-rim-${uid})`}
                              strokeWidth={isSel ? 1.6 : 1.15}
                            />
                            <path
                              d={buildArcSvgPath({ anchor: pt, radius: r - 1.8, startDeg: 215, sweepDeg: 105 })}
                              fill="none"
                              stroke="#FFFFFF"
                              strokeOpacity={0.72}
                              strokeWidth={1.1}
                              strokeLinecap="round"
                            />
                          </g>
                        );
                      })}
                    </g>
                  ) : (
                    <g data-testid={`preview-topology-${skin.sliceTopology}`}>
                      {ring1Slices.map((slice, idx) => {
                        const { startDeg, sweepDeg } = sliceArc('right', idx, ring1Slices.length);
                        const isSel = idx === activeIdx;
                        const outerR = outerR1 + (isSel && !isWeaponWheel ? 3.5 : 0);
                        const useBlade =
                          isAperture || isCyberClipped || isHoloPlates || isFrostbite;
                        const d = useBlade
                          ? buildFacetedBladeSvgPath({
                              anchor,
                              innerRadius: innerR1,
                              outerRadius: outerR,
                              startDeg,
                              sweepDeg,
                              gapDeg: skin.wedgeGapDeg,
                                shearDeg: isAperture
                                  ? 3
                                  : isFrostbite
                                    ? 3.6
                                    : isHoloPlates
                                      ? 1.6
                                      : 0,
                                chamferPx: isCyberClipped ? 6.5 : isFrostbite ? 2 : 5,
                              })
                            : buildAnnularSectorSvgPath({
                                anchor,
                                innerRadius: innerR1,
                                outerRadius: outerR,
                                startDeg,
                                sweepDeg,
                                gapDeg: isWeaponWheel ? 0.6 : skin.wedgeGapDeg,
                                cornerRadius: isMilSpec
                                  ? 1
                                  : isWeaponWheel
                                    ? 1.5
                                    : Math.min(10, skin.wedgeCornerRadius),
                              });
                          const delay = getSliceDelayMs(idx, ring1Slices.length);
                          const lsAccent = protagonistTriad[idx % protagonistTriad.length] ?? surface.primaryColor;
                          return (
                            <g
                              key={slice.id}
                              className={delay > 0 ? 'sensu-slice-stagger' : undefined}
                              style={{
                                transformOrigin: `${anchor.x}px ${anchor.y}px`,
                                animationDelay: delay > 0 ? `${delay}ms` : undefined,
                              }}
                            >
                              {isTerminalBezel && (
                                <path
                                  d={d}
                                  fill="none"
                                  stroke="#3B4538"
                                  strokeWidth={3.2}
                                  strokeLinejoin="round"
                                />
                              )}
                              {isSheikahSlate && (
                                <path
                                  d={d}
                                  fill="none"
                                  stroke="#1B2638"
                                  strokeWidth={2.6}
                                  strokeLinejoin="round"
                                />
                              )}
                              <path
                                d={d}
                                fill={
                                  isSel
                                    ? isFrostbite
                                      ? surface.wedgeHoverFill
                                      : surface.wedgeHoverFill
                                    : surface.wedgeFill
                                }
                                stroke={
                                  isSel
                                    ? isSheikahSlate
                                      ? palette.secondary
                                      : isWeaponWheel
                                        ? '#0B0D10'
                                        : surface.wedgeActiveStroke
                                    : isWeaponWheel
                                      ? '#0B0D10'
                                      : surface.wedgeStroke
                                }
                                strokeWidth={
                                  isWeaponWheel
                                    ? 3.5
                                    : isSel
                                      ? skin.wedgeActiveStrokeWidth
                                      : skin.wedgeStrokeWidth
                                }
                                filter={
                                  isMilSpec && isSel
                                    ? `url(#prev-tf141-glow-${uid})`
                                    : isFrostbite && isSel
                                      ? `url(#prev-frostbite-flare-${uid})`
                                      : undefined
                                }
                              />
                              {isWeaponWheel && isSel && (
                                <path d={d} fill="rgba(255, 255, 255, 0.16)" pointerEvents="none" />
                              )}
                              {isFrostbite && isSel && (() => {
                                const midPt = polarToCartesian(anchor, (innerR1 + outerR) / 2, startDeg + sweepDeg / 2);
                                return (
                                  <line
                                    x1={midPt.x - 16}
                                    y1={midPt.y}
                                    x2={midPt.x + 16}
                                    y2={midPt.y}
                                    stroke="#7DD3FC"
                                    strokeOpacity={0.78}
                                    strokeWidth={1.2}
                                    pointerEvents="none"
                                  />
                                );
                              })()}
                            {isTerminalBezel && (() => {
                              const rA = polarToCartesian(anchor, outerR - 3, startDeg + skin.wedgeGapDeg * 0.9);
                              return (
                                <g pointerEvents="none">
                                  <path d={d} fill={`url(#preview-crt-vignette-${uid})`} />
                                  <path
                                    d={buildAnnularSectorSvgPath({
                                      anchor,
                                      innerRadius: innerR1 + 2.4,
                                      outerRadius: outerR - 2.4,
                                      startDeg,
                                      sweepDeg,
                                      gapDeg: skin.wedgeGapDeg + 1.6,
                                      cornerRadius: 1,
                                    })}
                                    fill="none"
                                    stroke={withAlpha(surface.primaryColor, 0.5)}
                                    strokeWidth={0.8}
                                  />
                                  <circle cx={rA.x} cy={rA.y} r={1} fill="#8A9985" />
                                </g>
                              );
                            })()}
                            {previewAtmospherePattern && (
                              <path d={d} fill={previewAtmospherePattern} pointerEvents="none" />
                            )}
                            {isCyberClipped && isSel && (
                              <g pointerEvents="none">
                                <path d={d} fill="none" stroke="#00F0FF" strokeWidth={1.1} transform="translate(-1.8,-0.8)" />
                                <path d={d} fill="none" stroke="#FF2A6D" strokeWidth={1.1} transform="translate(1.8,0.8)" />
                              </g>
                            )}
                            {isSheikahSlate && (() => {
                              const dp = polarToCartesian(anchor, outerR - 3.5, startDeg + skin.wedgeGapDeg * 0.8);
                              return (
                                <polygon
                                  points={`${dp.x},${dp.y - 2.1} ${dp.x + 2.1},${dp.y} ${dp.x},${dp.y + 2.1} ${dp.x - 2.1},${dp.y}`}
                                  fill={palette.secondary}
                                />
                              );
                            })()}
                            {isMilSpec &&
                              [
                                { deg: startDeg + skin.wedgeGapDeg * 0.7, dir: 1 },
                                { deg: startDeg + sweepDeg - skin.wedgeGapDeg * 0.7, dir: -1 },
                              ].map((corner, cIdx) => {
                                const pIn = polarToCartesian(anchor, outerR - 5.5, corner.deg);
                                const pCorner = polarToCartesian(anchor, outerR - 1.2, corner.deg);
                                const pArc = polarToCartesian(
                                  anchor,
                                  outerR - 1.2,
                                  corner.deg + corner.dir * Math.min(4.2, sweepDeg * 0.18)
                                );
                                return (
                                  <polyline
                                    key={`p-tf-${cIdx}`}
                                    points={`${pIn.x},${pIn.y} ${pCorner.x},${pCorner.y} ${pArc.x},${pArc.y}`}
                                    fill="none"
                                    stroke={isSel ? surface.wedgeActiveStroke : 'rgba(210, 210, 195, 0.45)'}
                                    strokeWidth={1}
                                    strokeLinecap="square"
                                    pointerEvents="none"
                                  />
                                );
                              })}
                            {isWeaponWheel && isSel && (
                              <path
                                d={buildArcSvgPath({
                                  anchor,
                                  radius: outerR + 1.4,
                                  startDeg: startDeg + 0.8,
                                  sweepDeg: Math.max(2, sweepDeg - 1.6),
                                })}
                                fill="none"
                                stroke={lsAccent}
                                strokeWidth={3}
                                strokeLinecap="butt"
                                filter={`url(#prev-gtav-rim-${uid})`}
                              />
                            )}
                            {isSquircleCards && (() => {
                              const dotPt = polarToCartesian(anchor, outerR - 4.5, startDeg + sweepDeg * 0.25);
                              return (
                                <circle
                                  cx={dotPt.x}
                                  cy={dotPt.y}
                                  r={2}
                                  fill={surface.secondaryColor}
                                  stroke={surface.wedgeFill}
                                  strokeWidth={0.8}
                                />
                              );
                            })()}
                            {isWheel && isSel && (
                              <path
                                d={buildArcSvgPath({
                                  anchor,
                                  radius: outerR + 3,
                                  startDeg: startDeg + skin.wedgeGapDeg * 0.8,
                                  sweepDeg: Math.max(2, sweepDeg - skin.wedgeGapDeg * 1.6),
                                })}
                                fill="none"
                                stroke={surface.secondaryColor}
                                strokeWidth={1.8}
                              />
                            )}
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* OUTER RING BUTTONS */}
                  {outerRingEnabled && outerSlices.length > 0 && (
                    <g>
                      {skin.outerButtonShape === 'flush-rim' ? (
                        <g>
                          <path
                            d={buildAnnularSectorSvgPath({
                              anchor,
                              innerRadius: outerR1 + 2,
                              outerRadius: outerOuterR,
                              startDeg: previewFStart,
                              sweepDeg: FAN_SWEEP_DEG,
                              gapDeg: 0,
                              cornerRadius: isWeaponWheel ? 1.5 : 2.5,
                            })}
                            fill={surface.outerFill}
                            stroke={isWeaponWheel ? '#0B0D10' : surface.outerStroke}
                            strokeWidth={isWeaponWheel ? 3 : 0.9}
                          />
                          {isWeaponWheel && outerSlices.length > 0 && (() => {
                            const { startDeg, sweepDeg } = sliceArc('right', 0, outerSlices.length);
                            return (
                              <path
                                d={buildAnnularSectorSvgPath({
                                  anchor,
                                  innerRadius: outerR1 + 2.5,
                                  outerRadius: outerOuterR - 0.5,
                                  startDeg,
                                  sweepDeg,
                                  gapDeg: 0.4,
                                  cornerRadius: 1,
                                })}
                                fill={protagonistTriad[0] ?? surface.primaryColor}
                                stroke="#0B0D10"
                                strokeWidth={1.6}
                              />
                            );
                          })()}
                          {isWeaponWheel &&
                            outerSlices.length > 1 &&
                            Array.from({ length: outerSlices.length - 1 }).map((_, idx) => {
                              const { startDeg, sweepDeg } = sliceArc('right', idx, outerSlices.length);
                              const bDeg = startDeg + sweepDeg;
                              const p1 = polarToCartesian(anchor, outerR1 + 2, bDeg);
                              const p2 = polarToCartesian(anchor, outerOuterR, bDeg);
                              return (
                                <line
                                  key={`prev-ls-div-${idx}`}
                                  x1={p1.x}
                                  y1={p1.y}
                                  x2={p2.x}
                                  y2={p2.y}
                                  stroke="#0B0D10"
                                  strokeWidth={3.2}
                                />
                              );
                            })}
                        </g>
                      ) : (
                        outerSlices.map((slice, idx) => {
                          const { startDeg, sweepDeg } = sliceArc('right', idx, outerSlices.length);
                          const pt = polarToCartesian(anchor, outerRingR, startDeg + sweepDeg / 2);
                          if (skin.outerButtonShape === 'floating-pebbles') {
                            return (
                              <circle
                                key={slice.id}
                                cx={pt.x}
                                cy={pt.y}
                                r={compact ? 8 : 9.5}
                                fill={surface.outerFill}
                                stroke={isSpatialOrbs ? `url(#prev-spatial-rim-${uid})` : surface.outerStroke}
                                strokeWidth={1}
                              />
                            );
                          }
                          if (skin.outerButtonShape === 'diamond-frames') {
                            const h = compact ? 8.5 : 10;
                            const sampleActive = idx === 0;
                            return (
                              <polygon
                                key={slice.id}
                                points={`${pt.x},${pt.y - h} ${pt.x + h},${pt.y} ${pt.x},${pt.y + h} ${pt.x - h},${pt.y}`}
                                fill={sampleActive ? surface.outerToggleOnFill : surface.outerFill}
                                stroke={sampleActive ? surface.secondaryColor : surface.outerStroke}
                                strokeWidth={1}
                              />
                            );
                          }
                          if (skin.outerButtonShape === 'chamfered-badges') {
                            if (isMilSpec) {
                              const sampleActive = idx === 0;
                              return (
                                <path
                                  key={slice.id}
                                  d={buildAnnularSectorSvgPath({
                                    anchor,
                                    innerRadius: outerInnerR,
                                    outerRadius: outerOuterR,
                                    startDeg,
                                    sweepDeg,
                                    gapDeg: skin.outerGapDeg,
                                    cornerRadius: 1,
                                  })}
                                  fill={sampleActive ? surface.outerToggleOnFill : surface.outerFill}
                                  stroke={sampleActive ? surface.secondaryColor : surface.outerStroke}
                                  strokeWidth={1}
                                />
                              );
                            }
                            return (
                              <path
                                key={slice.id}
                                d={buildPreviewChamferBadgePath(pt.x, pt.y, compact ? 8 : 9.5, 3)}
                                fill={surface.outerFill}
                                stroke={surface.outerStroke}
                                strokeWidth={1.1}
                              />
                            );
                          }
                          return (
                            <path
                              key={slice.id}
                              d={buildAnnularSectorSvgPath({
                                anchor,
                                innerRadius: outerInnerR,
                                outerRadius: outerOuterR,
                                startDeg,
                                sweepDeg,
                                gapDeg: skin.outerGapDeg,
                                cornerRadius: Math.min(9, skin.outerCornerRadius),
                              })}
                              fill={surface.outerFill}
                              stroke={surface.outerStroke}
                              strokeWidth={0.95}
                            />
                          );
                        })
                      )}
                    </g>
                  )}

                  {/* N7 Omni-Tool Triple-Stripe Rim */}
                  {overlayEffect === 'carbon-stripe' && (
                    <g aria-hidden="true">
                      <path
                        d={buildArcSvgPath({
                          anchor,
                          radius: (outerRingEnabled ? outerOuterR : outerR1) + 2.5,
                          startDeg: previewFStart + 6,
                          sweepDeg: FAN_SWEEP_DEG - 12,
                        })}
                        fill="none"
                        stroke="#EF4444"
                        strokeWidth={2}
                      />
                      <path
                        d={buildArcSvgPath({
                          anchor,
                          radius: (outerRingEnabled ? outerOuterR : outerR1) + 4.8,
                          startDeg: previewFStart + 10,
                          sweepDeg: FAN_SWEEP_DEG - 20,
                        })}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth={1}
                      />
                      <path
                        d={buildArcSvgPath({
                          anchor,
                          radius: (outerRingEnabled ? outerOuterR : outerR1) + 6.6,
                          startDeg: previewFStart + 14,
                          sweepDeg: FAN_SWEEP_DEG - 28,
                        })}
                        fill="none"
                        stroke={surface.primaryColor}
                        strokeWidth={1}
                      />
                    </g>
                  )}

                  {/* CURVED SLIDERS */}
                  {showBrightness &&
                    renderPreviewSlider('brightness', bTrack, bFill, bHeadPt, bHeadDeg, bLevel, `prev-b-grad-${uid}`)}
                  {showVolume &&
                    renderPreviewSlider('volume', vTrack, vFill, vHeadPt, vHeadDeg, vLevel, `prev-v-grad-${uid}`)}

                  {/* PIVOT HUB */}
                  <circle
                    cx={anchor.x}
                    cy={anchor.y}
                    r={deadR}
                    fill={surface.pivotFill}
                    stroke={isMilSpec ? 'rgba(210, 210, 195, 0.35)' : isWeaponWheel ? '#0B0D10' : surface.pivotStroke}
                    strokeWidth={isTerminalBezel ? 1.5 : isWeaponWheel ? 2 : 1}
                  />
                  {isFrostbite && (
                    <g pointerEvents="none" stroke={withAlpha(surface.primaryColor, 0.72)} strokeWidth={1}>
                      <line x1={anchor.x - deadR + 2} y1={anchor.y} x2={anchor.x - deadR + 8} y2={anchor.y} />
                      <line x1={anchor.x - deadR + 6} y1={anchor.y - 5} x2={anchor.x - deadR + 10} y2={anchor.y - 5} strokeOpacity={0.5} />
                      <line x1={anchor.x - deadR + 6} y1={anchor.y + 5} x2={anchor.x - deadR + 10} y2={anchor.y + 5} strokeOpacity={0.5} />
                    </g>
                  )}
                  {isWeaponWheel && (
                    <g pointerEvents="none">
                      {[0, 1, 2].map((segIdx) => (
                        <path
                          key={`prev-gtav-triad-${segIdx}`}
                          d={buildArcSvgPath({
                            anchor,
                            radius: deadR - 2.2,
                            startDeg: 102 + segIdx * 52,
                            sweepDeg: 48,
                          })}
                          fill="none"
                          stroke={protagonistTriad[segIdx] ?? '#FFFFFF'}
                          strokeWidth={2.4}
                          strokeLinecap="butt"
                        />
                      ))}
                    </g>
                  )}
                  {isMilSpec && (
                    <g pointerEvents="none">
                      {Array.from({ length: 16 }).map((_, idx) => {
                        const deg = idx * 22.5;
                        const major = idx % 2 === 0;
                        const p1 = polarToCartesian(anchor, deadR - (major ? 4.2 : 2.6), deg);
                        const p2 = polarToCartesian(anchor, deadR - 0.8, deg);
                        return (
                          <line
                            key={`prev-cmp-${idx}`}
                            x1={p1.x}
                            y1={p1.y}
                            x2={p2.x}
                            y2={p2.y}
                            stroke={major ? withAlpha(surface.primaryColor, 0.72) : 'rgba(210, 210, 195, 0.34)'}
                            strokeWidth={major ? 0.95 : 0.65}
                          />
                        );
                      })}
                    </g>
                  )}
                  {isWheel && (
                    <g stroke={withAlpha(surface.secondaryColor, 0.65)} strokeWidth={0.9}>
                      <line x1={anchor.x - deadR + 4} y1={anchor.y} x2={anchor.x - deadR + 10} y2={anchor.y} />
                      <line x1={anchor.x} y1={anchor.y - deadR + 4} x2={anchor.x} y2={anchor.y - deadR + 10} />
                      <line x1={anchor.x} y1={anchor.y + deadR - 10} x2={anchor.x} y2={anchor.y + deadR - 4} />
                    </g>
                  )}
                </svg>

                {/* Slider mini-icons */}
                {showBrightness && (
                  <span
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ left: bIconPt.x, top: bIconPt.y }}
                  >
                    <Sun size={9} color={surface.brightnessEnd} />
                  </span>
                )}
                {showVolume && (
                  <span
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ left: vIconPt.x, top: vIconPt.y }}
                  >
                    <Volume2 size={9} color={surface.volumeEnd} />
                  </span>
                )}

                {/* Interactive Inner Ring Icon Buttons */}
                {ring1Slices.map((slice, idx) => {
                  const { startDeg, sweepDeg } = sliceArc('right', idx, ring1Slices.length);
                  const isSel = idx === activeIdx;
                  const pt = polarToCartesian(
                    anchor,
                    midR1 + (isSel && !isMonolith ? 3 : 0),
                    startDeg + sweepDeg / 2
                  );
                  const app = slice.appId ? appsById.get(slice.appId) : undefined;
                  return (
                    <button
                      key={`prev-btn-${slice.id}`}
                      type="button"
                      aria-label={`Preview slice ${slice.label}`}
                      onClick={() => handleSelectSlice(slice.id)}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full cursor-pointer transition-transform hover:scale-110"
                      style={{ left: pt.x, top: pt.y, width: 26, height: 26 }}
                    >
                      {app ? (
                        <AppIconGlyph
                          app={app}
                          size={compact ? 14 : 17}
                          monochrome={isWeaponWheel || skin.monochromeIcons}
                          monochromeColor={
                            isWeaponWheel
                              ? '#FFFFFF'
                              : skin.monochromeIcons
                                ? isSel
                                  ? surface.iconHoverColor
                                  : surface.iconColor
                                : undefined
                          }
                        />
                      ) : (
                        <SliceSymbol
                          iconType={slice.iconType}
                          size={compact ? 11.5 : 13}
                          color={
                            isWeaponWheel
                              ? '#FFFFFF'
                              : isSel
                                ? surface.iconHoverColor
                                : surface.iconColor
                          }
                        />
                      )}
                    </button>
                  );
                })}

                {/* Outer Ring Mini Icons */}
                {outerRingEnabled &&
                  outerSlices.map((slice, idx) => {
                    const { startDeg, sweepDeg } = sliceArc('right', idx, outerSlices.length);
                    const pt = polarToCartesian(anchor, outerRingR, startDeg + sweepDeg / 2);
                    return (
                      <span
                        key={`prev-outer-${slice.id}`}
                        className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center"
                        style={{ left: pt.x, top: pt.y }}
                      >
                        <SliceSymbol
                          iconType={slice.iconType}
                          size={compact ? 9 : 10.5}
                          color={
                            isWeaponWheel
                              ? idx === 0
                                ? '#0B0D10'
                                : '#FFFFFF'
                              : (isMilSpec || isFrostbite) && idx === 0
                                ? surface.iconHoverColor
                                : surface.iconColor
                          }
                        />
                        {slice.privileged && (
                          <Zap
                            size={6}
                            className="absolute -top-1 -right-1"
                            style={{ color: surface.secondaryColor, fill: surface.secondaryColor }}
                          />
                        )}
                      </span>
                    );
                  })}

                {/* Pivot Clock */}
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none text-center"
                  style={{
                    left: anchor.x - deadR * 0.45,
                    top: anchor.y,
                    color: isMilSpec
                      ? surface.primaryColor
                      : isFrostbite
                        ? '#7DD3FC'
                        : isWeaponWheel
                          ? '#FFFFFF'
                          : surface.pivotText,
                  }}
                >
                  <div
                    className={`text-[8.5px] font-semibold leading-none ${
                      isMilSpec
                        ? 'font-tactical tracking-[0.06em]'
                        : isFrostbite
                          ? 'font-frostbite tracking-[0.08em]'
                          : isWeaponWheel
                            ? 'font-gtav font-bold tracking-[0.04em]'
                            : fontVariant === 'mono'
                              ? 'font-mono'
                              : ''
                    }`}
                  >
                    9:41
                  </div>
                </div>
              </>
            )}

            {/* ===============================================================
                PREVIEW MODE B: CURVED SPINE (Vertical Bezel Ribbon + Vertical Sliders)
               =============================================================== */}
            {isSpine && (
              <div className="absolute inset-0" data-testid="preview-spine-layout">
                {/* Vertical Spine Guide Line */}
                <div
                  aria-hidden="true"
                  className="absolute right-[30px] inset-y-4 w-[1.5px] rounded-full"
                  style={{ backgroundColor: withAlpha(surface.borderColor, 0.32) }}
                />

                {/* Vertical Skin-Adapted Sliders */}
                {showBrightness && (
                  <ArcVerticalSlider
                    kind="brightness"
                    value={bLevel}
                    isActive={false}
                    skin={skin}
                    surface={surface}
                    isLightTheme={palette.isLight}
                    left={outerRingEnabled ? (compact ? 24 : 30) : compact ? 42 : 52}
                    top={14}
                    width={compact ? 14 : 17}
                    height={showVolume ? Math.floor((svgH - 36) / 2) : svgH - 28}
                    interactive={false}
                    compact
                  />
                )}
                {showVolume && (
                  <ArcVerticalSlider
                    kind="volume"
                    value={vLevel}
                    isActive={false}
                    skin={skin}
                    surface={surface}
                    isLightTheme={palette.isLight}
                    left={outerRingEnabled ? (compact ? 24 : 30) : compact ? 42 : 52}
                    top={showBrightness ? Math.floor((svgH - 36) / 2) + 22 : 14}
                    width={compact ? 14 : 17}
                    height={showBrightness ? Math.floor((svgH - 36) / 2) : svgH - 28}
                    interactive={false}
                    compact
                  />
                )}

                {/* Parallel Outer Column */}
                {outerRingEnabled &&
                  outerSlices.slice(0, spineOuterCount).map((slice, idx) => {
                    const y = 26 + (idx / Math.max(1, spineOuterCount - 1)) * (svgH - 52);
                    const x = svgW - (compact ? 64 : 74);
                    const isDiamondOuter = skin.outerButtonShape === 'diamond-frames';
                    const outerRadius =
                      isMilSpec
                        ? 1
                        : isWeaponWheel
                          ? 2
                          : isDiamondOuter
                            ? 1.5
                            : skin.outerButtonShape === 'floating-pebbles'
                              ? 999
                              : skin.outerButtonShape === 'chamfered-badges'
                                ? 4
                                : skin.outerButtonShape === 'squircle-badges'
                                  ? 8
                                  : 999;
                    const sampleActive = (isMilSpec || isFrostbite || isWeaponWheel) && idx === 0;
                    const lsOuterBg = protagonistTriad[idx % protagonistTriad.length] ?? surface.primaryColor;
                    return (
                      <div
                        key={`sp-out-${slice.id}`}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none ${
                          isDiamondOuter ? 'rotate-45' : ''
                        }`}
                        style={{
                          left: x,
                          top: y,
                          width: isDiamondOuter ? spineOuterSize - 2 : spineOuterSize,
                          height: isDiamondOuter ? spineOuterSize - 2 : spineOuterSize,
                          borderRadius: outerRadius,
                          backgroundColor:
                            isWeaponWheel && sampleActive
                              ? lsOuterBg
                              : sampleActive
                                ? surface.outerToggleOnFill
                                : surface.outerFill,
                          border: isWeaponWheel
                            ? '2.5px solid #0B0D10'
                            : `1px solid ${sampleActive ? surface.secondaryColor : surface.outerStroke}`,
                        }}
                      >
                        <span className={isDiamondOuter ? '-rotate-45 inline-flex' : 'inline-flex'}>
                          <SliceSymbol
                            iconType={slice.iconType}
                            size={10}
                            color={
                              isWeaponWheel
                                ? sampleActive
                                  ? '#0B0D10'
                                  : '#FFFFFF'
                                : sampleActive
                                  ? surface.iconHoverColor
                                  : surface.iconColor
                            }
                          />
                        </span>
                      </div>
                    );
                  })}

                {/* Primary Vertical Spine Stack (All 15 Skins Adapted Vertically) */}
                {spinePreviewSlices.map((slice, idx) => {
                  const y = 22 + (idx / Math.max(1, spinePreviewSliceCount - 1)) * (svgH - 44);
                  const curveBow = Math.sin((idx / Math.max(1, spinePreviewSliceCount - 1)) * Math.PI) * 7;
                  const x = svgW - 28 - curveBow;
                  const isSel = slice.id === selectedSlice?.id;
                  const app = slice.appId ? appsById.get(slice.appId) : undefined;
                  const lsAccent = protagonistTriad[idx % protagonistTriad.length] ?? surface.primaryColor;
                  const clipPath = isCyberClipped
                    ? 'polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px)'
                    : isFrostbite
                      ? 'polygon(14% 0, 100% 0, 86% 100%, 0 100%)'
                      : isAperture
                        ? 'polygon(5px 0, 100% 2px, calc(100% - 5px) 100%, 0 calc(100% - 2px))'
                        : isHoloPlates
                          ? 'polygon(4px 0, 100% 0, calc(100% - 4px) 100%, 0 100%)'
                          : undefined;
                  const nodeRadius =
                    isMilSpec
                      ? 1
                      : isWeaponWheel
                        ? 2
                        : isStarDust || isSpatialOrbs || isDial
                          ? 999
                          : isMonolith
                            ? idx === 0
                              ? '8px 8px 1px 1px'
                              : idx === spinePreviewSliceCount - 1
                                ? '1px 1px 8px 8px'
                                : 1
                            : isSquircleCards
                              ? 9
                              : Math.min(12, Math.max(2, skin.wedgeCornerRadius * 0.7));

                  return (
                    <button
                      key={`sp-node-${slice.id}`}
                      type="button"
                      aria-label={`Preview spine node ${slice.label}`}
                      onClick={() => handleSelectSlice(slice.id)}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
                      style={{
                        left: x,
                        top: y,
                        width: isFrostbite ? spineNodeSize + 5 : spineNodeSize,
                        height: isMonolith || isWeaponWheel ? spineNodeSize + 4 : spineNodeSize,
                        borderRadius: clipPath ? 0 : nodeRadius,
                        clipPath,
                        backgroundColor: isStarDust
                          ? 'transparent'
                          : isWeaponWheel
                            ? surface.wedgeFill
                            : isSel
                              ? surface.wedgeHoverFill
                              : surface.wedgeFill,
                        backgroundImage:
                          isWeaponWheel && isSel
                            ? 'linear-gradient(rgba(255,255,255,0.16), rgba(255,255,255,0.16))'
                            : overlayEffect === 'crt-scanlines'
                              ? `repeating-linear-gradient(to bottom, ${withAlpha(palette.primary, 0.16)} 0 1.2px, rgba(0,0,0,0.34) 1.2px 2.8px)`
                              : overlayEffect === 'carbon-stripe'
                                ? `linear-gradient(${withAlpha(palette.primary, 0.22)} 1px, transparent 1px), linear-gradient(90deg, ${withAlpha(palette.primary, 0.22)} 1px, transparent 1px)`
                                : overlayEffect === 'nvg-carbon'
                                  ? 'repeating-linear-gradient(to bottom, rgba(255,255,255,0.03) 0 1px, transparent 1px 3px)'
                                  : overlayEffect === 'frost-grid'
                                    ? `repeating-linear-gradient(to bottom, ${withAlpha(palette.primary, 0.22)} 0 1px, transparent 1px 4px)`
                                    : isStarDust
                                      ? `radial-gradient(circle, ${withAlpha(surface.primaryColor, isSel ? 0.42 : 0.24)} 0%, transparent 72%)`
                                      : undefined,
                        backgroundSize: overlayEffect === 'carbon-stripe' ? '5px 5px' : undefined,
                        border: isStarDust
                          ? isSel
                            ? `1px dashed ${surface.borderColor}`
                            : 'none'
                          : isFrostbite
                            ? 'none'
                            : isTerminalBezel
                              ? '2px solid #4A5647'
                              : isWeaponWheel
                                ? '3px solid #0B0D10'
                                : `${skin.wedgeStrokeWidth || 1}px solid ${
                                    isSel
                                      ? isSheikahSlate
                                        ? palette.secondary
                                        : surface.wedgeActiveStroke
                                      : surface.wedgeStroke
                                  }`,
                        boxShadow: isSpatialOrbs
                          ? 'inset 0 1px 0 rgba(255,255,255,0.68), 0 4px 10px rgba(0,0,0,0.35)'
                          : isMilSpec && isSel
                            ? `inset 0 0 0 1px rgba(228, 245, 200, 0.35), ${MW2_TF141_MOTION.phosphorBloomShadow}`
                            : isCyberClipped && isSel
                              ? '-1.5px 0 0 rgba(0,240,255,0.85), 1.5px 0 0 rgba(255,42,109,0.85)'
                              : isTerminalBezel
                                ? `inset 0 0 0 1px ${withAlpha(surface.primaryColor, 0.55)}`
                                : undefined,
                        filter:
                          isFrostbite && isSel
                            ? 'drop-shadow(0 0 8px rgba(56, 189, 248, 0.65))'
                            : undefined,
                      }}
                    >
                      {isFrostbite && (
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          <polygon
                            points="14,1 99,1 86,99 1,99"
                            fill="none"
                            stroke={isSel ? surface.wedgeActiveStroke : surface.wedgeStroke}
                            strokeWidth={1.2}
                            vectorEffect="non-scaling-stroke"
                          />
                        </svg>
                      )}
                      {isTerminalBezel && (
                        <>
                          <span aria-hidden="true" className="absolute top-0.5 left-0.5 w-0.5 h-0.5 rounded-full bg-[#8A9985]" />
                          <span aria-hidden="true" className="absolute top-0.5 right-0.5 w-0.5 h-0.5 rounded-full bg-[#8A9985]" />
                        </>
                      )}
                      {isSheikahSlate && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0.5 right-0.5 w-1 h-1 rotate-45"
                          style={{ backgroundColor: palette.secondary }}
                        />
                      )}
                      {isMilSpec && (
                        <>
                          <span
                            aria-hidden="true"
                            className="absolute top-0.5 left-0.5 w-1.5 h-1.5 border-t border-l"
                            style={{
                              borderColor: isSel ? surface.wedgeActiveStroke : 'rgba(210, 210, 195, 0.42)',
                            }}
                          />
                          <span
                            aria-hidden="true"
                            className="absolute top-0.5 right-0.5 w-1.5 h-1.5 border-t border-r"
                            style={{
                              borderColor: isSel ? surface.wedgeActiveStroke : 'rgba(210, 210, 195, 0.42)',
                            }}
                          />
                        </>
                      )}
                      {isWeaponWheel && isSel && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 w-[3px]"
                          style={{ backgroundColor: lsAccent, boxShadow: `0 0 6px ${lsAccent}` }}
                        />
                      )}
                      {isSquircleCards && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: surface.secondaryColor }}
                        />
                      )}
                      {isHoloPlates && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1 left-0.5 w-[2px] flex flex-col gap-[0.5px]"
                        >
                          <span className="flex-1 bg-red-500" />
                          <span className="flex-[0.6] bg-white" />
                          <span className="flex-1" style={{ backgroundColor: surface.primaryColor }} />
                        </span>
                      )}
                      {app ? (
                        <AppIconGlyph
                          app={app}
                          size={compact ? 14 : 16}
                          monochrome={isWeaponWheel || skin.monochromeIcons}
                          monochromeColor={
                            isWeaponWheel
                              ? '#FFFFFF'
                              : skin.monochromeIcons
                                ? isSel
                                  ? surface.iconHoverColor
                                  : surface.iconColor
                                : undefined
                          }
                        />
                      ) : (
                        <SliceSymbol
                          iconType={slice.iconType}
                          size={compact ? 11 : 12.5}
                          color={
                            isWeaponWheel
                              ? '#FFFFFF'
                              : isSel
                                ? surface.iconHoverColor
                                : surface.iconColor
                          }
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
