import { useMemo, useState } from 'react';
import { Gamepad2, RotateCcw } from 'lucide-react';
import { WALLPAPERS } from '../data/apps';
import type {
  ArtifactPlacement,
  CurvedSliderMode,
  EdgeControlStyle,
  Handedness,
  HandleShape,
  InstalledApp,
  LauncherConfig,
  PieCenterContent,
  PieMotionStyle,
  SensuTheme,
} from '../types/launcher';
import {
  APP_UNIVERSE_ARC_SKINS,
  type ArcSkinConfig,
  type ArcSkinId,
  CORE_ARC_SKINS,
  GAME_UNIVERSE_ARC_SKINS,
  computeDotMatrixDots,
  computeSegmentedBlocks,
  getArcSkinConfig,
  resolveArcSkinSurface,
  withAlpha,
} from '../utils/arcSkins';
import { type ArtifactPaletteMode, VIDEO_CHROMATIC_PHASES } from '../utils/artifactConfig';
import { buildFacetedBladeSvgPath } from '../utils/edgeControlGeometry';
import { buildOuterQuickSlices, buildPrimaryPieSlices } from '../utils/launcherState';
import {
  buildAnnularSectorSvgPath,
  buildArcSvgPath,
  polarToCartesian,
} from '../utils/pieGeometry';
import { QUICK_ACTION_SENSITIVITY_PRESETS } from '../utils/vaneQuickActions';
import {
  VANE_STYLE_CATALOG,
  VANE_THEME_CATALOG,
  getThemesByCategory,
  getVaneThemeMeta,
  type ThemeCategory,
  type ThemePalette,
} from '../utils/vaneThemes';
import { EdgeHandleVisual } from './EdgeHandleVisual';
import { getThemePalette } from './SensuPieFan';
import { SlicesArcPreview } from './SlicesArcPreview';

const AURA_PLACEMENTS: { id: ArtifactPlacement; label: string }[] = [
  { id: 'docked', label: 'Lower Dock' },
  { id: 'top-ambient', label: 'Top Horizon' },
  { id: 'center', label: 'Center Float' },
  { id: 'edge-only', label: 'Arc Only' },
];

interface AppearancePanelProps {
  config: LauncherConfig;
  apps: InstalledApp[];
  onUpdateConfig: (patch: Partial<LauncherConfig>) => void;
  onLaunchApp: (app: InstalledApp) => void;
  onResetDefaults: () => void;
}

const HANDEDNESS_OPTIONS: { id: Handedness; label: string }[] = [
  { id: 'right', label: 'Right Edge' },
  { id: 'left', label: 'Left Edge' },
  { id: 'both', label: 'Both Edges' },
];

const SLIDER_MODES: { id: CurvedSliderMode; label: string }[] = [
  { id: 'dual', label: 'Dual' },
  { id: 'brightness', label: 'Brightness Only' },
  { id: 'volume', label: 'Volume Only' },
  { id: 'off', label: 'Off' },
];

const EDGE_CONTROL_STYLES = VANE_STYLE_CATALOG;

const HANDLE_SHAPES: { id: HandleShape; label: string }[] = [
  { id: 'prism', label: 'Prism' },
  { id: 'vernier', label: 'Vernier' },
  { id: 'meniscus', label: 'Meniscus' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'tab', label: 'Tab' },
  { id: 'pill', label: 'Pill' },
  { id: 'drop', label: 'Drop' },
  { id: 'aurora', label: 'Aurora' },
];

const MOTION_STYLES: { id: PieMotionStyle; label: string; desc: string }[] = [
  { id: 'fan', label: 'Fan', desc: 'Opens as one' },
  { id: 'ripple', label: 'Ripple', desc: 'Middle first' },
  { id: 'cascade', label: 'Cascade', desc: 'Slice by slice' },
  { id: 'sweep', label: 'Sweep', desc: 'Sweeps round' },
];

const CENTER_MODES: { id: PieCenterContent; label: string }[] = [
  { id: 'clock', label: 'Clock' },
  { id: 'cancel', label: 'Cancel ×' },
  { id: 'empty', label: 'Minimal' },
];

const THEME_CATEGORY_TABS: { id: ThemeCategory | 'all'; label: string }[] = [
  { id: 'all', label: `All (${VANE_THEME_CATALOG.length})` },
  { id: 'games', label: 'Video Games' },
  { id: 'apps', label: 'Apps & Hardware' },
  { id: 'signature', label: 'Signature' },
];

function ArcSkinMiniPreview({
  skin,
  palette,
}: {
  skin: ArcSkinConfig;
  palette: ThemePalette;
}) {
  const anchor = { x: 112, y: 54 };
  const surface = resolveArcSkinSurface(skin, palette);
  const topo = skin.sliceTopology;
  const track = skin.sliderTrackStyle;

  return (
    <svg
      width="112"
      height="108"
      viewBox="0 0 112 108"
      preserveAspectRatio="xMaxYMid meet"
      className="w-full h-24 rounded-lg border border-white/10"
      style={{ backgroundColor: surface.previewBg }}
      aria-hidden="true"
    >
      {/* Inner topology preview matching each Core & Universe Skin */}
      {topo === 'monolith-wheel' ? (
        <g>
          <path
            d={buildAnnularSectorSvgPath({
              anchor,
              innerRadius: 23,
              outerRadius: 52,
              startDeg: 104,
              sweepDeg: 152,
              gapDeg: 0,
              cornerRadius: 0,
            })}
            fill={surface.wedgeFill}
            stroke={surface.wedgeStroke}
            strokeWidth={1}
          />
          <path
            d={buildAnnularSectorSvgPath({
              anchor,
              innerRadius: 23,
              outerRadius: 52,
              startDeg: 164.8,
              sweepDeg: 30.4,
              gapDeg: 0,
              cornerRadius: 0,
            })}
            fill={surface.wedgeHoverFill}
            stroke={surface.wedgeActiveStroke}
            strokeWidth={1}
          />
          {[134.4, 164.8, 195.2, 225.6].map((deg) => {
            const p1 = polarToCartesian(anchor, 23, deg);
            const p2 = polarToCartesian(anchor, 52, deg);
            return (
              <line
                key={deg}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={surface.dividerStroke}
                strokeWidth={1}
              />
            );
          })}
          <path
            d={buildAnnularSectorSvgPath({
              anchor,
              innerRadius: 55,
              outerRadius: 66,
              startDeg: 104,
              sweepDeg: 152,
              gapDeg: 0,
              cornerRadius: 0,
            })}
            fill={surface.outerFill}
            stroke={surface.outerStroke}
            strokeWidth={1}
          />
        </g>
      ) : topo === 'floating-nodes' || topo === 'spatial-orbs' ? (
        <g>
          {[120, 150, 180, 210, 240].map((deg) => {
            const p = polarToCartesian(anchor, 40, deg);
            const active = deg === 180;
            const isSpatial = topo === 'spatial-orbs';
            return (
              <g key={deg}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isSpatial ? (active ? 10.5 : 8.5) : active ? 11 : 7.5}
                  fill={
                    isSpatial
                      ? active
                        ? surface.wedgeHoverFill
                        : surface.wedgeFill
                      : active
                        ? withAlpha(palette.primary, 0.34)
                        : withAlpha(palette.secondary, 0.16)
                  }
                  stroke={
                    isSpatial
                      ? active
                        ? surface.wedgeActiveStroke
                        : surface.wedgeStroke
                      : 'none'
                  }
                  strokeWidth={isSpatial ? 1.15 : 0}
                />
                {isSpatial ? (
                  <path
                    d={`M ${(p.x - 5.2).toFixed(1)} ${(p.y - 3.6).toFixed(1)} A 7 7 0 0 1 ${(p.x + 5.2).toFixed(1)} ${(p.y - 3.6).toFixed(1)}`}
                    fill="none"
                    stroke="rgba(255,255,255,0.62)"
                    strokeWidth={1.1}
                    strokeLinecap="round"
                  />
                ) : (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={active ? 4.2 : 3}
                    fill={active ? palette.primary : palette.iconColor}
                  />
                )}
              </g>
            );
          })}
          {[132, 164, 196, 228].map((deg) => {
            const p = polarToCartesian(anchor, 61, deg);
            return (
              <circle
                key={`peb-${deg}`}
                cx={p.x}
                cy={p.y}
                r={4.2}
                fill={surface.outerFill}
                stroke={surface.outerStroke}
                strokeWidth={0.95}
              />
            );
          })}
        </g>
      ) : topo === 'faceted-blades' ? (
        <g>
          {[0, 1, 2, 3, 4].map((i) => {
            const startDeg = 104 + i * 30.4;
            const active = i === 2;
            return (
              <path
                key={i}
                d={buildFacetedBladeSvgPath({
                  anchor,
                  innerRadius: 24,
                  outerRadius: active ? 57 : 52,
                  startDeg,
                  sweepDeg: 30.4,
                  gapDeg: 3.4,
                  shearDeg: 3.8,
                  chamferPx: 4,
                })}
                fill={active ? surface.wedgeHoverFill : surface.wedgeFill}
                stroke={active ? surface.wedgeActiveStroke : surface.wedgeStroke}
                strokeWidth={active ? 1.3 : 0.95}
              />
            );
          })}
        </g>
      ) : topo === 'tactical-sectors' ? (
        <g>
          {[0, 1, 2, 3, 4].map((i) => {
            const startDeg = 104 + i * 30.4;
            const active = i === 2;
            return (
              <g key={i}>
                <path
                  d={buildAnnularSectorSvgPath({
                    anchor,
                    innerRadius: 24,
                    outerRadius: active ? 57 : 52,
                    startDeg,
                    sweepDeg: 30.4,
                    gapDeg: 2.2,
                    cornerRadius: 3,
                  })}
                  fill={active ? surface.wedgeHoverFill : surface.wedgeFill}
                  stroke={active ? surface.wedgeActiveStroke : surface.wedgeStroke}
                  strokeWidth={active ? 1.5 : 1}
                />
                {active && (
                  <path
                    d={buildArcSvgPath({
                      anchor,
                      radius: 61,
                      startDeg: startDeg + 2,
                      sweepDeg: 26.4,
                    })}
                    fill="none"
                    stroke={palette.secondary}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}
        </g>
      ) : topo === 'chrono-bezel' ? (
        <g>
          <path
            d={buildAnnularSectorSvgPath({
              anchor,
              innerRadius: 23,
              outerRadius: 52,
              startDeg: 102,
              sweepDeg: 156,
              gapDeg: 0,
              cornerRadius: 4,
            })}
            fill={surface.wedgeFill}
            stroke={surface.wedgeStroke}
            strokeWidth={1.1}
          />
          {Array.from({ length: 13 }).map((_, idx) => {
            const deg = 104 + (idx / 12) * 152;
            const p1 = polarToCartesian(anchor, 52, deg);
            const p2 = polarToCartesian(anchor, idx % 3 === 0 ? 59 : 56, deg);
            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={idx % 3 === 0 ? palette.secondary : withAlpha(palette.border, 0.6)}
                strokeWidth={idx % 3 === 0 ? 1.3 : 0.85}
              />
            );
          })}
          <line
            x1={anchor.x}
            y1={anchor.y}
            x2={anchor.x - 42}
            y2={anchor.y}
            stroke={palette.primary}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          {[122, 151, 180, 209, 238].map((deg) => {
            const p = polarToCartesian(anchor, 39, deg);
            const active = deg === 180;
            return (
              <rect
                key={deg}
                x={p.x - (active ? 6.5 : 5.2)}
                y={p.y - (active ? 6.5 : 5.2)}
                width={active ? 13 : 10.4}
                height={active ? 13 : 10.4}
                rx={2.5}
                fill={active ? surface.wedgeHoverFill : surface.outerFill}
                stroke={active ? surface.wedgeActiveStroke : surface.wedgeStroke}
                strokeWidth={1}
              />
            );
          })}
        </g>
      ) : topo === 'squircle-cards' ? (
        <g>
          {[120, 150, 180, 210, 240].map((deg) => {
            const p = polarToCartesian(anchor, 41, deg);
            const active = deg === 180;
            const sz = active ? 17 : 14;
            return (
              <g key={deg}>
                <rect
                  x={p.x - sz / 2}
                  y={p.y - sz / 2}
                  width={sz}
                  height={sz}
                  rx={5.5}
                  fill={active ? surface.wedgeHoverFill : surface.wedgeFill}
                  stroke={active ? surface.wedgeActiveStroke : surface.wedgeStroke}
                  strokeWidth={active ? 1.4 : 1}
                />
                {active && (
                  <circle
                    cx={p.x + sz / 2 - 2.5}
                    cy={p.y + sz / 2 - 2.5}
                    r={2.4}
                    fill={palette.secondary}
                    stroke={surface.previewBg}
                    strokeWidth={0.9}
                  />
                )}
              </g>
            );
          })}
        </g>
      ) : topo === 'mil-spec-brackets' ? (
        <g>
          {[0, 1, 2, 3, 4].map((i) => {
            const startDeg = 104 + i * 30.4;
            const active = i === 2;
            const amberToggled = i === 4;
            const d = buildAnnularSectorSvgPath({
              anchor,
              innerRadius: 23,
              outerRadius: active ? 55.5 : 52,
              startDeg,
              sweepDeg: 30.4,
              gapDeg: 2.2,
              cornerRadius: 1,
            });
            const pIn = polarToCartesian(anchor, (active ? 55.5 : 52) - 5.5, startDeg + 2.2);
            const pCorner = polarToCartesian(anchor, (active ? 55.5 : 52) - 1.2, startDeg + 2.2);
            const pArc = polarToCartesian(anchor, (active ? 55.5 : 52) - 1.2, startDeg + 7.5);
            return (
              <g key={i}>
                <path
                  d={d}
                  fill={
                    active
                      ? surface.wedgeHoverFill
                      : amberToggled
                        ? surface.outerToggleOnFill
                        : surface.wedgeFill
                  }
                  stroke={
                    active
                      ? surface.wedgeActiveStroke
                      : amberToggled
                        ? surface.secondaryColor
                        : surface.wedgeStroke
                  }
                  strokeWidth={active ? 1.3 : 1}
                />
                <polyline
                  points={`${pIn.x},${pIn.y} ${pCorner.x},${pCorner.y} ${pArc.x},${pArc.y}`}
                  fill="none"
                  stroke={active ? surface.wedgeActiveStroke : 'rgba(210, 210, 195, 0.45)'}
                  strokeWidth={0.95}
                />
              </g>
            );
          })}
          {/* Mini Compass Degree Ticks */}
          {Array.from({ length: 12 }).map((_, idx) => {
            const deg = 100 + idx * 14.5;
            const major = idx % 2 === 0;
            const p1 = polarToCartesian(anchor, major ? 13 : 15, deg);
            const p2 = polarToCartesian(anchor, 18, deg);
            return (
              <line
                key={`m-cmp-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={major ? palette.primary : 'rgba(210, 210, 195, 0.35)'}
                strokeWidth={major ? 1 : 0.7}
              />
            );
          })}
        </g>
      ) : topo === 'frostbite-angled' ? (
        <g>
          {[0, 1, 2, 3, 4].map((i) => {
            const startDeg = 104 + i * 30.4;
            const active = i === 2;
            const amberToggled = i === 4;
            const d = buildFacetedBladeSvgPath({
              anchor,
              innerRadius: 24,
              outerRadius: active ? 56 : 52,
              startDeg,
              sweepDeg: 30.4,
              gapDeg: 2.6,
              shearDeg: 3.6,
              chamferPx: 2,
            });
            const midPt = polarToCartesian(anchor, 40, startDeg + 15.2);
            return (
              <g key={i}>
                <path
                  d={d}
                  fill={
                    active
                      ? surface.wedgeHoverFill
                      : amberToggled
                        ? surface.outerToggleOnFill
                        : surface.wedgeFill
                  }
                  stroke={
                    active
                      ? surface.wedgeActiveStroke
                      : amberToggled
                        ? surface.secondaryColor
                        : surface.wedgeStroke
                  }
                  strokeWidth={1}
                />
                {active && (
                  <line
                    x1={midPt.x - 13}
                    y1={midPt.y}
                    x2={midPt.x + 13}
                    y2={midPt.y}
                    stroke="#7DD3FC"
                    strokeOpacity={0.82}
                    strokeWidth={1.1}
                  />
                )}
              </g>
            );
          })}
          {[132, 164, 196, 228].map((deg, idx) => {
            const p = polarToCartesian(anchor, 62, deg);
            const active = idx === 0;
            return (
              <polygon
                key={`fb-d-${deg}`}
                points={`${p.x},${p.y - 4.4} ${p.x + 4.4},${p.y} ${p.x},${p.y + 4.4} ${p.x - 4.4},${p.y}`}
                fill={active ? surface.outerToggleOnFill : surface.outerFill}
                stroke={active ? surface.secondaryColor : surface.outerStroke}
                strokeWidth={0.95}
              />
            );
          })}
        </g>
      ) : topo === 'weapon-wheel' ? (
        <g>
          {[0, 1, 2, 3, 4].map((i) => {
            const startDeg = 104 + i * 30.4;
            const active = i === 2;
            const toggled = i === 0;
            const triad = palette.atmosphere.auraParticlePalette;
            const lsAccent = triad[i % triad.length] ?? palette.primary;
            return (
              <g key={i}>
                <path
                  d={buildAnnularSectorSvgPath({
                    anchor,
                    innerRadius: 23,
                    outerRadius: 53,
                    startDeg,
                    sweepDeg: 30.4,
                    gapDeg: 0.6,
                    cornerRadius: 1.5,
                  })}
                  fill={toggled ? lsAccent : surface.wedgeFill}
                  stroke="#0B0D10"
                  strokeWidth={3.2}
                />
                {active && (
                  <>
                    <path
                      d={buildAnnularSectorSvgPath({
                        anchor,
                        innerRadius: 23,
                        outerRadius: 53,
                        startDeg,
                        sweepDeg: 30.4,
                        gapDeg: 0.6,
                        cornerRadius: 1.5,
                      })}
                      fill="rgba(255, 255, 255, 0.16)"
                    />
                    <path
                      d={buildArcSvgPath({
                        anchor,
                        radius: 56,
                        startDeg: startDeg + 0.8,
                        sweepDeg: 28.8,
                      })}
                      fill="none"
                      stroke={lsAccent}
                      strokeWidth={3}
                    />
                  </>
                )}
              </g>
            );
          })}
        </g>
      ) : (
        <g>
          {[0, 1, 2, 3, 4].map((i) => {
            const startDeg = 104 + i * 30.4;
            const active = i === 2;
            const d =
              topo === 'cyber-clipped' || topo === 'holo-plates'
                ? buildFacetedBladeSvgPath({
                    anchor,
                    innerRadius: 24,
                    outerRadius: active ? 56 : 52,
                    startDeg,
                    sweepDeg: 30.4,
                    gapDeg: 2.8,
                    shearDeg: topo === 'holo-plates' ? 1.8 : 0,
                    chamferPx: topo === 'cyber-clipped' ? 5.5 : 4,
                  })
                : buildAnnularSectorSvgPath({
                    anchor,
                    innerRadius: 23,
                    outerRadius: active ? 55 : 51,
                    startDeg,
                    sweepDeg: 30.4,
                    gapDeg: 2.8,
                    cornerRadius:
                      topo === 'terminal-bezel' ? 2 : topo === 'sheikah-slate' ? 4 : 6,
                  });
            const cornerPt = polarToCartesian(anchor, (active ? 55 : 51) - 3.5, startDeg + 3.2);
            return (
              <g key={i}>
                {topo === 'terminal-bezel' && (
                  <path d={d} fill="none" stroke="#3B4538" strokeWidth={3.2} />
                )}
                {topo === 'cyber-clipped' && active && (
                  <g>
                    <path d={d} transform="translate(-1.8, -0.8)" fill="none" stroke="#00F0FF" strokeWidth={1.2} />
                    <path d={d} transform="translate(1.8, 0.8)" fill="none" stroke="#FF2A6D" strokeWidth={1.2} />
                  </g>
                )}
                <path
                  d={d}
                  fill={active ? surface.wedgeHoverFill : surface.wedgeFill}
                  stroke={active ? surface.wedgeActiveStroke : surface.wedgeStroke}
                  strokeWidth={topo === 'terminal-bezel' ? 1.5 : active ? 1.4 : 1}
                />
                {topo === 'terminal-bezel' && (
                  <>
                    <path
                      d={buildAnnularSectorSvgPath({
                        anchor,
                        innerRadius: 26,
                        outerRadius: active ? 52 : 48,
                        startDeg: startDeg + 2.5,
                        sweepDeg: 25.4,
                        gapDeg: 0,
                        cornerRadius: 1,
                      })}
                      fill="none"
                      stroke={withAlpha(palette.border, 0.5)}
                      strokeWidth={0.75}
                    />
                    <circle cx={cornerPt.x} cy={cornerPt.y} r={1} fill="#8A9985" />
                  </>
                )}
                {topo === 'sheikah-slate' && (
                  <rect
                    x={cornerPt.x - 2}
                    y={cornerPt.y - 2}
                    width={4}
                    height={4}
                    transform={`rotate(45 ${cornerPt.x.toFixed(1)} ${cornerPt.y.toFixed(1)})`}
                    fill={palette.secondary}
                  />
                )}
                {topo === 'holo-plates' && active && (
                  <path
                    d={buildArcSvgPath({
                      anchor,
                      radius: 59,
                      startDeg: startDeg + 3,
                      sweepDeg: 24.4,
                    })}
                    fill="none"
                    stroke={palette.primary}
                    strokeWidth={2.2}
                    strokeLinecap="butt"
                  />
                )}
              </g>
            );
          })}
          {topo === 'holo-plates' && (
            <g>
              <path
                d={buildArcSvgPath({ anchor, radius: 62, startDeg: 112, sweepDeg: 136 })}
                fill="none"
                stroke="#EF4444"
                strokeWidth={2}
              />
              <path
                d={buildArcSvgPath({ anchor, radius: 64.5, startDeg: 116, sweepDeg: 128 })}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={1}
              />
            </g>
          )}
        </g>
      )}

      {/* Slider track style preview */}
      {track === 'dot-matrix' ? (
        <g>
          {computeDotMatrixDots(0.75, 16, true).map((dot) => {
            const deg = 112 + dot.frac * 136;
            const pt = polarToCartesian(anchor, 76, deg);
            const litColor = dot.frac > 0.5 ? palette.primary : palette.secondary;
            return (
              <circle
                key={dot.index}
                cx={pt.x}
                cy={pt.y}
                r={dot.radiusPx * 0.62}
                fill={dot.lit ? litColor : withAlpha(palette.border, 0.28)}
                fillOpacity={dot.opacity}
              />
            );
          })}
        </g>
      ) : track === 'ballistic-ticks' ? (
        <g>
          <path
            d={buildArcSvgPath({ anchor, radius: 74, startDeg: 112, sweepDeg: 136 })}
            fill="none"
            stroke="rgba(16, 20, 14, 0.88)"
            strokeWidth={5.2}
            strokeLinecap="butt"
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 74, startDeg: 112, sweepDeg: 98 })}
            fill="none"
            stroke={palette.primary}
            strokeWidth={3}
            strokeLinecap="butt"
          />
          {Array.from({ length: 11 }).map((_, idx) => {
            const deg = 112 + (idx / 10) * 136;
            const isMajor = idx % 5 === 0;
            const lit = idx / 10 <= 0.72;
            const p1 = polarToCartesian(anchor, 74 - (isMajor ? 4.2 : 2.8), deg);
            const p2 = polarToCartesian(anchor, 74 + (isMajor ? 4.2 : 2.8), deg);
            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={lit ? '#E4F5C8' : 'rgba(210, 210, 195, 0.36)'}
                strokeWidth={0.9}
              />
            );
          })}
          {(() => {
            const cp = polarToCartesian(anchor, 74, 210);
            return (
              <rect
                x={cp.x - 2.2}
                y={cp.y - 2.2}
                width={4.4}
                height={4.4}
                fill="#E4F5C8"
                stroke={palette.primary}
                strokeWidth={0.85}
              />
            );
          })()}
        </g>
      ) : track === 'dual-rail' ? (
        <g>
          <path
            d={buildArcSvgPath({ anchor, radius: 78, startDeg: 112, sweepDeg: 136 })}
            fill="none"
            stroke={withAlpha(palette.primary, 0.58)}
            strokeWidth={1.6}
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 74.5, startDeg: 112, sweepDeg: 136 })}
            fill="none"
            stroke="rgba(8, 18, 28, 0.78)"
            strokeWidth={3.2}
          />
          {Array.from({ length: 11 }).map((_, idx) => {
            const deg = 112 + (idx / 10) * 136;
            const p1 = polarToCartesian(anchor, 72.5, deg);
            const p2 = polarToCartesian(anchor, 76.5, deg);
            return (
              <line
                key={`fb-t-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={withAlpha(palette.primary, idx % 5 === 0 ? 0.75 : 0.42)}
                strokeWidth={idx % 5 === 0 ? 0.9 : 0.6}
              />
            );
          })}
          <path
            d={buildArcSvgPath({ anchor, radius: 74.5, startDeg: 162, sweepDeg: 86 })}
            fill="none"
            stroke={palette.primary}
            strokeWidth={2.8}
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 74.5, startDeg: 162, sweepDeg: 22 })}
            fill="none"
            stroke={palette.secondary}
            strokeWidth={2.8}
          />
        </g>
      ) : track === 'gta-stat-bars' ? (
        <g>
          <path
            d={buildArcSvgPath({ anchor, radius: 75, startDeg: 112, sweepDeg: 136 })}
            fill="none"
            stroke="#0B0D10"
            strokeWidth={7}
            strokeLinecap="butt"
          />
          {computeSegmentedBlocks(0.76, 5, 0.14).map((blk) => (
            <path
              key={blk.index}
              d={buildArcSvgPath({
                anchor,
                radius: 75,
                startDeg: 112 + blk.startFrac * 136,
                sweepDeg: (blk.endFrac - blk.startFrac) * 136,
              })}
              fill="none"
              stroke={blk.lit ? '#FFFFFF' : 'rgba(255,255,255,0.16)'}
              strokeWidth={4.6}
              strokeLinecap="butt"
            />
          ))}
        </g>
      ) : track === 'segmented-blocks' || track === 'nixie-tubes' || track === 'netrunner-bars' ? (
        <g>
          {track === 'nixie-tubes' && (
            <path
              d={buildArcSvgPath({ anchor, radius: 75, startDeg: 112, sweepDeg: 136 })}
              fill="none"
              stroke="#3B4538"
              strokeWidth={8.5}
              strokeLinecap="butt"
            />
          )}
          {computeSegmentedBlocks(0.72, track === 'netrunner-bars' ? 12 : 9).map((blk) => (
            <path
              key={blk.index}
              d={buildArcSvgPath({
                anchor,
                radius: 75,
                startDeg: 112 + blk.startFrac * 136,
                sweepDeg: (blk.endFrac - blk.startFrac) * 136,
              })}
              fill="none"
              stroke={
                blk.lit
                  ? blk.index >= 4
                    ? palette.primary
                    : palette.secondary
                  : withAlpha(palette.border, 0.28)
              }
              strokeWidth={track === 'nixie-tubes' ? 4.8 : 3.8}
              strokeLinecap="butt"
            />
          ))}
        </g>
      ) : track === 'rune-track' ? (
        <g>
          <path
            d={buildArcSvgPath({ anchor, radius: 75, startDeg: 112, sweepDeg: 136 })}
            fill="none"
            stroke="#1E293B"
            strokeWidth={6}
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 75, startDeg: 162, sweepDeg: 86 })}
            fill="none"
            stroke={palette.primary}
            strokeWidth={2.6}
          />
          {[124, 152, 180, 208, 236].map((deg) => {
            const pt = polarToCartesian(anchor, 75, deg);
            const lit = deg >= 162;
            return (
              <rect
                key={deg}
                x={pt.x - 2.6}
                y={pt.y - 2.6}
                width={5.2}
                height={5.2}
                transform={`rotate(45 ${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`}
                fill={lit ? palette.secondary : surface.previewBg}
                stroke={lit ? palette.primary : palette.border}
                strokeWidth={0.9}
              />
            );
          })}
        </g>
      ) : track === 'hairline-gauge' || track === 'chrono-needle' ? (
        <g>
          <path
            d={buildArcSvgPath({ anchor, radius: 75, startDeg: 112, sweepDeg: 136 })}
            fill="none"
            stroke={surface.sliderTrackBorder}
            strokeWidth={1.5}
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 75, startDeg: 184, sweepDeg: 64 })}
            fill="none"
            stroke={palette.primary}
            strokeWidth={2.2}
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 75, startDeg: 112, sweepDeg: 46 })}
            fill="none"
            stroke={palette.secondary}
            strokeWidth={2.2}
          />
          {track === 'chrono-needle' &&
            (() => {
              const p1 = polarToCartesian(anchor, 69, 212);
              const p2 = polarToCartesian(anchor, 81, 212);
              return (
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={palette.activeBorder}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              );
            })()}
        </g>
      ) : (
        <g>
          <path
            d={buildArcSvgPath({ anchor, radius: 75, startDeg: 112, sweepDeg: 136 })}
            fill="none"
            stroke={surface.sliderTrackBorder}
            strokeWidth={track === 'chunky-pill' ? 7.5 : track === 'aperture-ribbon' ? 5 : 6}
            strokeLinecap={track === 'aperture-ribbon' ? 'butt' : 'round'}
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 75, startDeg: 184, sweepDeg: 62 })}
            fill="none"
            stroke={palette.primary}
            strokeWidth={track === 'chunky-pill' ? 4.4 : 3.2}
            strokeLinecap={track === 'aperture-ribbon' ? 'butt' : 'round'}
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 75, startDeg: 114, sweepDeg: 44 })}
            fill="none"
            stroke={palette.secondary}
            strokeWidth={track === 'chunky-pill' ? 4.4 : 3.2}
            strokeLinecap={track === 'aperture-ribbon' ? 'butt' : 'round'}
          />
        </g>
      )}

      {/* Pivot hub */}
      <circle
        cx={anchor.x}
        cy={anchor.y}
        r={18}
        fill={surface.pivotFill}
        stroke={topo === 'weapon-wheel' ? '#0B0D10' : surface.pivotStroke}
        strokeWidth={topo === 'weapon-wheel' ? 2 : 1}
      />
      {topo === 'frostbite-angled' && (
        <g stroke={withAlpha(palette.primary, 0.78)} strokeWidth={1}>
          <line x1={anchor.x - 16} y1={anchor.y} x2={anchor.x - 10} y2={anchor.y} />
          <line x1={anchor.x - 13} y1={anchor.y - 4} x2={anchor.x - 10} y2={anchor.y - 4} strokeOpacity={0.55} />
          <line x1={anchor.x - 13} y1={anchor.y + 4} x2={anchor.x - 10} y2={anchor.y + 4} strokeOpacity={0.55} />
        </g>
      )}
      {topo === 'weapon-wheel' && (
        <g>
          {[0, 1, 2].map((segIdx) => (
            <path
              key={`mini-gtav-p-${segIdx}`}
              d={buildArcSvgPath({
                anchor,
                radius: 15.5,
                startDeg: 102 + segIdx * 52,
                sweepDeg: 48,
              })}
              fill="none"
              stroke={palette.atmosphere.auraParticlePalette[segIdx] ?? '#FFFFFF'}
              strokeWidth={2.2}
              strokeLinecap="butt"
            />
          ))}
        </g>
      )}
    </svg>
  );
}

function EdgeStyleMiniPreview({
  style,
  palette,
}: {
  style: EdgeControlStyle;
  palette: ThemePalette;
}) {
  const anchor = { x: 112, y: 54 };
  const idleFill = withAlpha(palette.surfaceTint, palette.isLight ? 0.88 : 0.78);
  const idleStroke = withAlpha(palette.border, 0.56);
  const bg = palette.isLight ? '#D4DAE4' : '#080C14';

  return (
    <svg
      width="112"
      height="108"
      viewBox="0 0 112 108"
      preserveAspectRatio="xMaxYMid meet"
      className="w-full h-24 rounded-lg border border-white/10"
      style={{ backgroundColor: bg }}
      aria-hidden="true"
    >
      {style === 'orbit' ? (
        <g>
          <path
            d={buildArcSvgPath({ anchor, radius: 44, startDeg: 105, sweepDeg: 150 })}
            fill="none"
            stroke={withAlpha(palette.border, 0.45)}
            strokeDasharray="2 4"
            strokeWidth={1}
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 68, startDeg: 105, sweepDeg: 150 })}
            fill="none"
            stroke={withAlpha(palette.secondary, 0.52)}
            strokeWidth={1.2}
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 80, startDeg: 186, sweepDeg: 62 })}
            fill="none"
            stroke={palette.primary}
            strokeWidth={3.2}
            strokeLinecap="round"
          />
          <path
            d={buildArcSvgPath({ anchor, radius: 80, startDeg: 112, sweepDeg: 46 })}
            fill="none"
            stroke={palette.secondary}
            strokeWidth={3.2}
            strokeLinecap="round"
          />
          <line
            x1={anchor.x}
            y1={anchor.y}
            x2={anchor.x - 46}
            y2={anchor.y}
            stroke={palette.primary}
            strokeWidth={1.5}
          />
          {[120, 150, 180, 210, 240].map((deg) => {
            const p = polarToCartesian(anchor, 44, deg);
            const active = deg === 180;
            return (
              <circle
                key={deg}
                cx={p.x}
                cy={p.y}
                r={active ? 8.5 : 7}
                fill={active ? palette.primary : idleFill}
                stroke={active ? palette.activeBorder : idleStroke}
                strokeWidth={1.2}
              />
            );
          })}
          {[132, 164, 196, 228].map((deg) => {
            const p = polarToCartesian(anchor, 68, deg);
            return (
              <circle
                key={`o-${deg}`}
                cx={p.x}
                cy={p.y}
                r={4.2}
                fill={idleFill}
                stroke={withAlpha(palette.secondary, 0.55)}
                strokeWidth={1}
              />
            );
          })}
          <circle
            cx={anchor.x}
            cy={anchor.y}
            r={18}
            fill={palette.holeBg}
            stroke={withAlpha(palette.border, 0.55)}
          />
        </g>
      ) : (
        <g>
          <path
            d="M 88 12 Q 72 54 88 96"
            fill="none"
            stroke={withAlpha(palette.border, 0.5)}
            strokeWidth={1.2}
          />
          <path
            d="M 64 18 Q 52 54 64 90"
            fill="none"
            stroke={withAlpha(palette.secondary, 0.38)}
            strokeDasharray="2 4"
            strokeWidth={1}
          />
          {[18, 36, 54, 72, 90].map((y, idx) => {
            const bow = 1 - Math.pow((idx - 2) / 2, 2);
            const x = 88 - bow * 11;
            const active = idx === 2;
            return (
              <rect
                key={y}
                x={x - 7}
                y={y - 7}
                width={14}
                height={14}
                rx={4.5}
                fill={active ? palette.primary : idleFill}
                stroke={active ? palette.activeBorder : idleStroke}
                strokeWidth={1.1}
              />
            );
          })}
          {[26, 45, 63, 82].map((y, idx) => {
            const x = 62 - (idx === 1 || idx === 2 ? 5 : 0);
            return (
              <circle
                key={`s-${y}`}
                cx={x}
                cy={y}
                r={5}
                fill={idleFill}
                stroke={idleStroke}
                strokeWidth={1}
              />
            );
          })}
          <rect x={36} y={20} width={7} height={29} rx={3.5} fill={palette.primary} />
          <rect x={36} y={56} width={7} height={32} rx={3.5} fill={palette.secondary} />
        </g>
      )}
    </svg>
  );
}

function MiniPieThemePreview({
  theme,
  edgeControlStyle,
  arcSkin,
}: {
  theme: SensuTheme;
  edgeControlStyle: EdgeControlStyle;
  arcSkin: ArcSkinId;
}) {
  const pal = getThemePalette(theme, WALLPAPERS[0]);
  const skin = getArcSkinConfig(arcSkin);
  const surface = resolveArcSkinSurface(skin, pal);

  if (edgeControlStyle === 'spine') {
    return (
      <svg
        width="112"
        height="82"
        viewBox="0 0 112 82"
        preserveAspectRatio="xMaxYMid meet"
        className="w-full h-20 rounded-lg border border-white/10"
        style={{ backgroundColor: surface.previewBg }}
        aria-hidden="true"
      >
        {[15, 31, 47, 63].map((y, idx) => {
          const active = idx === 1;
          const x = 88 - (idx === 1 || idx === 2 ? 7 : 0);
          return (
            <rect
              key={y}
              x={x - 6.5}
              y={y - 6.5}
              width={13}
              height={13}
              rx={skin.sliceTopology === 'floating-nodes' || skin.sliceTopology === 'spatial-orbs' ? 6.5 : 3.5}
              fill={active ? surface.wedgeHoverFill : surface.wedgeFill}
              stroke={active ? surface.wedgeActiveStroke : surface.wedgeStroke}
              strokeWidth={1.1}
            />
          );
        })}
        {[22, 41, 60].map((y) => (
          <circle
            key={`o-${y}`}
            cx={63}
            cy={y}
            r={4.2}
            fill={surface.outerFill}
            stroke={surface.outerStroke}
            strokeWidth={1}
          />
        ))}
        <rect x={39} y={14} width={6} height={24} rx={3} fill={pal.primary} />
        <rect x={39} y={44} width={6} height={24} rx={3} fill={pal.secondary} />
      </svg>
    );
  }

  return <ArcSkinMiniPreview skin={skin} palette={pal} />;
}

function StudioSwitch({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`w-11 h-6 rounded-full transition-colors p-0.5 flex items-center shrink-0 ${
        checked ? 'bg-[#D94826] justify-end' : 'bg-[#CBD5E1] justify-start'
      }`}
    >
      <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
    </button>
  );
}

const APPEARANCE_SUBTABS = [
  { id: 'style', label: 'Style & Theme' },
  { id: 'edge', label: 'Edge & Gestures' },
  { id: 'aura', label: 'Aura & Ring' },
] as const;

type AppearanceSubTab = (typeof APPEARANCE_SUBTABS)[number]['id'];

export function AppearancePanel({
  config,
  apps,
  onUpdateConfig,
  onLaunchApp,
  onResetDefaults,
}: AppearancePanelProps) {
  const [subTab, setSubTab] = useState<AppearanceSubTab>('style');
  const [themeCategory, setThemeCategory] = useState<ThemeCategory | 'all'>('all');
  const visibleThemes = getThemesByCategory(themeCategory);
  const activeWallpaper = WALLPAPERS.find((w) => w.id === config.wallpaperId) ?? WALLPAPERS[0];
  const activePalette = getThemePalette(config.theme, activeWallpaper);
  const activeSkin = getArcSkinConfig(config.arcSkin);
  const defaultPaletteMeta = activeSkin.defaultPalette
    ? getVaneThemeMeta(activeSkin.defaultPalette)
    : null;
  const isPaletteOverridden = Boolean(
    activeSkin.defaultPalette && config.theme !== activeSkin.defaultPalette
  );

  const appsById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const ring1Slices = useMemo(() => buildPrimaryPieSlices(config, apps, []), [config, apps]);
  const outerSlices = useMemo(
    () => buildOuterQuickSlices(config.outerRingActionIds),
    [config.outerRingActionIds]
  );

  const handleSelectArcSkin = (skinItem: ArcSkinConfig) => {
    if (skinItem.defaultPalette) {
      onUpdateConfig({ arcSkin: skinItem.id, theme: skinItem.defaultPalette });
    } else {
      onUpdateConfig({ arcSkin: skinItem.id });
    }
  };

  const toggleExcludedApp = (appId: string) => {
    const exists = config.excludedAppIds.includes(appId);
    onUpdateConfig({
      excludedAppIds: exists
        ? config.excludedAppIds.filter((id) => id !== appId)
        : [...config.excludedAppIds, appId],
    });
  };

  const gameApp = apps.find((a) => a.category === 'Games');

  return (
    <div className="space-y-6">
      {/* Compact Header & Sub-Navigation */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
              Look &amp; Aura
            </h1>
            <p className="text-sm text-[#4B5563]">
              Mix Arc&apos;s spatial architecture, structural &amp; universe skins, color palettes,
              opening motion, and Kinto Aura.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-[#D8DCE3] text-[#374151] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#E9ECF1]"
          role="tablist"
          aria-label="Look and Aura categories"
        >
          {APPEARANCE_SUBTABS.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`settings-subtab-${tab.id}`}
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: STYLE & THEME (LOOK) */}
      {subTab === 'style' && (
        <div className="space-y-7">
          {/* Pinned Interactive Live Arc Preview */}
          <div
            className="sticky top-[72px] z-20 rounded-2xl shadow-lg shadow-black/15"
            data-testid="look-live-arc-preview"
          >
            <SlicesArcPreview
              mode="look"
              compact
              ring1Slices={ring1Slices}
              outerSlices={outerSlices}
              outerRingEnabled={config.outerRingEnabled}
              sliderMode={config.sliderMode}
              edgeControlStyle={config.edgeControlStyle}
              motionStyle={config.motionStyle}
              arcSkin={config.arcSkin}
              theme={config.theme}
              wallpaper={activeWallpaper}
              appsById={appsById}
            />
          </div>

          {/* 1. Arc Architecture (Strictly 2 Physical Spatial Geometries) */}
          <section className="space-y-3" data-testid="vane-architecture-section">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#111827]">
                Arc Architecture
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Choose between the radial Kinetic Orbit fan or the vertical Curved Spine bezel
                ribbon
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {EDGE_CONTROL_STYLES.map((st) => {
                const active = config.edgeControlStyle === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`vane-style-${st.id}`}
                    aria-pressed={active}
                    onClick={() => onUpdateConfig({ edgeControlStyle: st.id })}
                    className={`p-2.5 rounded-xl border-2 text-left transition-colors ${
                      active
                        ? 'bg-[#111827] text-white border-[#D94826]'
                        : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#C5CBD6]'
                    }`}
                  >
                    <EdgeStyleMiniPreview style={st.id} palette={activePalette} />
                    <div className="mt-2 px-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold">{st.label}</span>
                        <span
                          className={`text-[10px] truncate ${
                            active ? 'text-slate-400' : 'text-[#6B7280]'
                          }`}
                        >
                          {st.shortSub}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 leading-snug ${
                          active ? 'text-slate-300' : 'text-[#6B7280]'
                        }`}
                      >
                        {st.detail}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-[#E4E7EC]" />

          {/* 2. Arc Skins (Core Structural Skins + Game & App Universe Skins) */}
          <section className="space-y-5" data-testid="arc-skins-section">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#111827]">Arc Skin</h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Reshape slice geometry, hardware framing, surface material, and slider mechanics
                across both architectures
              </p>
            </div>

            {/* Core Structural Skins (6) */}
            <div className="space-y-2.5" data-testid="arc-skins-core-group">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#4B5563]">
                  Core Structural Skins
                </h3>
                <span className="text-[11px] text-[#6B7280]">Inherits active Color Palette</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CORE_ARC_SKINS.map((skinItem) => {
                  const active = config.arcSkin === skinItem.id;
                  return (
                    <button
                      key={skinItem.id}
                      type="button"
                      data-testid={`studio-arc-skin-${skinItem.id}`}
                      aria-pressed={active}
                      onClick={() => handleSelectArcSkin(skinItem)}
                      className={`p-2.5 rounded-xl border-2 text-left transition-colors ${
                        active
                          ? 'bg-[#111827] text-white border-[#D94826]'
                          : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#C5CBD6]'
                      }`}
                    >
                      <ArcSkinMiniPreview skin={skinItem} palette={activePalette} />
                      <div className="mt-2 px-0.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold truncate">{skinItem.name}</span>
                          <span
                            className={`text-[10px] font-mono truncate shrink-0 ${
                              active ? 'text-slate-400' : 'text-[#6B7280]'
                            }`}
                          >
                            {skinItem.sliderTrackStyle}
                          </span>
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 leading-snug ${
                            active ? 'text-slate-300' : 'text-[#6B7280]'
                          }`}
                        >
                          {skinItem.tagline}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Games Universe Skins (7) */}
            <div className="space-y-2.5" data-testid="arc-skins-games-group">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#4B5563]">
                  Games ({GAME_UNIVERSE_ARC_SKINS.length})
                </h3>
                <span className="text-[11px] text-[#6B7280]">
                  Auto-loads signature palette · Overridable below
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {GAME_UNIVERSE_ARC_SKINS.map((skinItem) => {
                  const active = config.arcSkin === skinItem.id;
                  const previewPalette = skinItem.defaultPalette
                    ? getThemePalette(skinItem.defaultPalette, activeWallpaper)
                    : activePalette;
                  return (
                    <button
                      key={skinItem.id}
                      type="button"
                      data-testid={`studio-arc-skin-${skinItem.id}`}
                      aria-pressed={active}
                      onClick={() => handleSelectArcSkin(skinItem)}
                      className={`p-2.5 rounded-xl border-2 text-left transition-colors ${
                        active
                          ? 'bg-[#111827] text-white border-[#D94826]'
                          : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#C5CBD6]'
                      }`}
                    >
                      <ArcSkinMiniPreview
                        skin={skinItem}
                        palette={active ? activePalette : previewPalette}
                      />
                      <div className="mt-2 px-0.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold truncate">{skinItem.name}</span>
                          <span
                            className={`text-[10px] truncate shrink-0 ${
                              active ? 'text-slate-400' : 'text-[#6B7280]'
                            }`}
                          >
                            {skinItem.inspiration}
                          </span>
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 leading-snug ${
                            active ? 'text-slate-300' : 'text-[#6B7280]'
                          }`}
                        >
                          {skinItem.tagline}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Apps Universe Skins (2) */}
            <div className="space-y-2.5" data-testid="arc-skins-apps-group">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#4B5563]">
                  Apps &amp; OS ({APP_UNIVERSE_ARC_SKINS.length})
                </h3>
                <span className="text-[11px] text-[#6B7280]">
                  Signature app hardware &amp; glass motifs
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {APP_UNIVERSE_ARC_SKINS.map((skinItem) => {
                  const active = config.arcSkin === skinItem.id;
                  const previewPalette = skinItem.defaultPalette
                    ? getThemePalette(skinItem.defaultPalette, activeWallpaper)
                    : activePalette;
                  return (
                    <button
                      key={skinItem.id}
                      type="button"
                      data-testid={`studio-arc-skin-${skinItem.id}`}
                      aria-pressed={active}
                      onClick={() => handleSelectArcSkin(skinItem)}
                      className={`p-2.5 rounded-xl border-2 text-left transition-colors ${
                        active
                          ? 'bg-[#111827] text-white border-[#D94826]'
                          : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#C5CBD6]'
                      }`}
                    >
                      <ArcSkinMiniPreview
                        skin={skinItem}
                        palette={active ? activePalette : previewPalette}
                      />
                      <div className="mt-2 px-0.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold truncate">{skinItem.name}</span>
                          <span
                            className={`text-[10px] truncate shrink-0 ${
                              active ? 'text-slate-400' : 'text-[#6B7280]'
                            }`}
                          >
                            {skinItem.inspiration}
                          </span>
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 leading-snug ${
                            active ? 'text-slate-300' : 'text-[#6B7280]'
                          }`}
                        >
                          {skinItem.tagline}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <hr className="border-[#E4E7EC]" />

          {/* 3. Color Palette (Optional Override — Decoupled from Skin Geometry) */}
          <section className="space-y-3" data-testid="vane-themes-section">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm font-semibold text-[#111827]">
                    Color Palette
                  </h2>
                  {isPaletteOverridden && activeSkin.defaultPalette && defaultPaletteMeta && (
                    <button
                      type="button"
                      data-testid="reset-skin-palette-btn"
                      onClick={() => onUpdateConfig({ theme: activeSkin.defaultPalette })}
                      className="text-[11px] font-semibold text-[#D94826] hover:underline"
                    >
                      Reset to {activeSkin.name} ({defaultPaletteMeta.label})
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Override accent colors, strokes, and AURA orb spectrum independently of your
                  chosen Arc Skin
                </p>
              </div>
              <div
                className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E9ECF1]"
                role="tablist"
                aria-label="Color palette category filter"
              >
                {THEME_CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={themeCategory === tab.id}
                    data-testid={`theme-filter-${tab.id}`}
                    onClick={() => setThemeCategory(tab.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      themeCategory === tab.id
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleThemes.map((t) => {
                const active = config.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`vane-theme-${t.id}`}
                    aria-pressed={active}
                    onClick={() => onUpdateConfig({ theme: t.id })}
                    className={`p-2.5 rounded-xl border-2 text-left transition-colors ${
                      active
                        ? 'bg-[#111827] text-white border-[#D94826]'
                        : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#C5CBD6]'
                    }`}
                  >
                    <MiniPieThemePreview
                      theme={t.id}
                      edgeControlStyle={config.edgeControlStyle}
                      arcSkin={config.arcSkin}
                    />
                    <div className="mt-2 px-0.5">
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span className="text-xs font-semibold truncate">{t.label}</span>
                        <span
                          className={`text-[10px] shrink-0 ${
                            active ? 'text-slate-400' : 'text-[#6B7280]'
                          }`}
                        >
                          {t.inspiration}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 leading-snug ${
                          active ? 'text-slate-300' : 'text-[#6B7280]'
                        }`}
                      >
                        {t.detail}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-[#E4E7EC]" />

          {/* 4. Opening Motion */}
          <section className="space-y-2.5">
            <h2 className="font-display text-sm font-semibold text-[#111827]">Opening Motion</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {MOTION_STYLES.map((m) => {
                const active = config.motionStyle === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`studio-motion-${m.id}`}
                    aria-pressed={active}
                    onClick={() => onUpdateConfig({ motionStyle: m.id })}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      active
                        ? 'bg-[#111827] text-white border-[#111827]'
                        : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#C5CBD6]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{m.label}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${active ? 'text-slate-300' : 'text-[#6B7280]'}`}
                    >
                      {m.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-[#E4E7EC]" />

          {/* 5. Wallpapers */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#111827]">Home Wallpapers</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {WALLPAPERS.map((wp) => {
                const active = config.wallpaperId === wp.id;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateConfig({ wallpaperId: wp.id })}
                    className={`rounded-xl overflow-hidden border-2 text-left transition-colors bg-white ${
                      active ? 'border-[#D94826]' : 'border-[#E4E7EC] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <div
                      className="aspect-[16/10] w-full overflow-hidden"
                      style={{ backgroundImage: wp.fallbackGradient }}
                    >
                      <img
                        src={wp.imageUrl}
                        alt={wp.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="px-2.5 py-2">
                      <div className="text-xs font-semibold text-[#111827] truncate">{wp.name}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: EDGE & GESTURES */}
      {subTab === 'edge' && (
        <div className="space-y-6">
          {/* Edge Handle */}
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-sm font-semibold text-[#111827]">Edge Handle</h2>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E9ECF1]">
                {HANDEDNESS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={config.handedness === opt.id}
                    onClick={() => onUpdateConfig({ handedness: opt.id })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      config.handedness === opt.id
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {HANDLE_SHAPES.map((shape) => {
                const active = config.handleShape === shape.id;
                return (
                  <button
                    key={shape.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateConfig({ handleShape: shape.id })}
                    className={`relative h-20 rounded-xl bg-[#0F1622] border-2 overflow-hidden flex flex-col justify-end p-2 text-left transition-colors ${
                      active ? 'border-[#9EC5FE]' : 'border-[#253145] hover:border-[#4B5E7D]'
                    }`}
                  >
                    <EdgeHandleVisual
                      shape={shape.id}
                      edge="right"
                      lengthPx={42}
                      thicknessPx={5}
                      opacity={0.9}
                      accentColor={active ? '#9EC5FE' : '#CBD5E1'}
                    />
                    <span className="relative z-10 text-[11px] font-medium text-slate-200">
                      {shape.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl border border-[#E4E7EC] bg-[#F9FAFB] p-4 grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="handle-len-slider" className="font-medium text-[#374151]">
                    Tab Height
                  </label>
                  <span className="font-mono text-[#111827] tabular-nums">
                    {config.handleLengthPx} dp
                  </span>
                </div>
                <input
                  id="handle-len-slider"
                  type="range"
                  min={36}
                  max={220}
                  value={config.handleLengthPx}
                  onChange={(e) => onUpdateConfig({ handleLengthPx: Number(e.target.value) })}
                  className="w-full sensu-range"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="handle-thick-slider" className="font-medium text-[#374151]">
                    Tab Thickness
                  </label>
                  <span className="font-mono text-[#111827] tabular-nums">
                    {config.handleThicknessPx} dp
                  </span>
                </div>
                <input
                  id="handle-thick-slider"
                  type="range"
                  min={1}
                  max={14}
                  value={config.handleThicknessPx}
                  onChange={(e) => onUpdateConfig({ handleThicknessPx: Number(e.target.value) })}
                  className="w-full sensu-range"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="handle-y-slider" className="font-medium text-[#374151]">
                    Vertical Position
                  </label>
                  <span className="font-mono text-[#111827] tabular-nums">
                    {config.handleVerticalPct}%
                  </span>
                </div>
                <input
                  id="handle-y-slider"
                  type="range"
                  min={18}
                  max={84}
                  value={config.handleVerticalPct}
                  onChange={(e) => onUpdateConfig({ handleVerticalPct: Number(e.target.value) })}
                  className="w-full sensu-range"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="handle-opacity-slider" className="font-medium text-[#374151]">
                    Tab Opacity
                  </label>
                  <span className="font-mono text-[#111827] tabular-nums">
                    {config.handleOpacityPct === 0 ? '0% (Invisible)' : `${config.handleOpacityPct}%`}
                  </span>
                </div>
                <input
                  id="handle-opacity-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={config.handleOpacityPct}
                  onChange={(e) => onUpdateConfig({ handleOpacityPct: Number(e.target.value) })}
                  className="w-full sensu-range"
                />
              </div>
            </div>
          </section>

          {/* Gesture Sensors & Feel */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#111827]">
              Gesture Sensors &amp; Feel
            </h2>

            <div className="rounded-2xl border border-[#E4E7EC] bg-[#F9FAFB] divide-y divide-[#E4E7EC]">
              <div className="p-4 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="subring-dwell-slider" className="font-medium text-[#111827]">
                    Sub-Ring Dwell Delay
                  </label>
                  <span
                    className="font-mono text-[#111827] tabular-nums"
                    data-testid="studio-subring-dwell-value"
                  >
                    {config.subRingDwellMs} ms
                  </span>
                </div>
                <input
                  id="subring-dwell-slider"
                  data-testid="studio-subring-dwell-slider"
                  type="range"
                  min={300}
                  max={1500}
                  step={50}
                  value={config.subRingDwellMs}
                  onChange={(e) => onUpdateConfig({ subRingDwellMs: Number(e.target.value) })}
                  className="w-full sensu-range"
                />
                <div className="text-[11px] text-[#6B7280]">
                  Hold duration before Work, Media, or Recents expands
                </div>
              </div>

              <div className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label htmlFor="quick-action-arm-slider" className="font-medium text-[#111827]">
                    Quick-Action Push Sensitivity
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#E9ECF1]">
                      {QUICK_ACTION_SENSITIVITY_PRESETS.map((preset) => {
                        const active = Math.abs(config.quickActionArmMs - preset.ms) <= 15;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={active}
                            data-testid={`studio-push-sensitivity-${preset.id}`}
                            onClick={() => onUpdateConfig({ quickActionArmMs: preset.ms })}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-white text-[#111827] shadow-xs'
                                : 'text-[#4B5563] hover:text-[#111827]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <span
                      className="font-mono text-[#111827] tabular-nums min-w-[46px] text-right"
                      data-testid="studio-quick-action-arm-value"
                    >
                      {config.quickActionArmMs} ms
                    </span>
                  </div>
                </div>
                <input
                  id="quick-action-arm-slider"
                  data-testid="studio-quick-action-arm-slider"
                  type="range"
                  min={120}
                  max={400}
                  step={10}
                  value={config.quickActionArmMs}
                  onChange={(e) => onUpdateConfig({ quickActionArmMs: Number(e.target.value) })}
                  className="w-full sensu-range"
                />
                <div className="text-[11px] text-[#6B7280]">
                  Micro-pause before radial push arms app Quick Actions (fast swipes pass through)
                </div>
              </div>

              <div className="p-4 grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="dead-zone-slider" className="font-medium text-[#374151]">
                      Center Hole (Dead-Zone)
                    </label>
                    <span className="font-mono text-[#111827] tabular-nums">
                      {config.deadZonePx} dp
                    </span>
                  </div>
                  <input
                    id="dead-zone-slider"
                    type="range"
                    min={34}
                    max={62}
                    value={config.deadZonePx}
                    onChange={(e) => onUpdateConfig({ deadZonePx: Number(e.target.value) })}
                    className="w-full sensu-range"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="hold-delay-slider" className="font-medium text-[#374151]">
                      Hold-to-Alternate Delay
                    </label>
                    <span className="font-mono text-[#111827] tabular-nums">
                      {config.holdDelayMs} ms
                    </span>
                  </div>
                  <input
                    id="hold-delay-slider"
                    type="range"
                    min={300}
                    max={800}
                    step={50}
                    value={config.holdDelayMs}
                    onChange={(e) => onUpdateConfig({ holdDelayMs: Number(e.target.value) })}
                    className="w-full sensu-range"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-[#111827]">Flick to Select</div>
                  <div className="text-xs text-[#6B7280]">
                    Picks by direction so overshooting a slice still lands accurately
                  </div>
                </div>
                <StudioSwitch
                  checked={config.flickToSelect}
                  label="Toggle Flick to Select"
                  onToggle={() => onUpdateConfig({ flickToSelect: !config.flickToSelect })}
                />
              </div>

              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-[#111827]">Tactile Slice Haptics</div>
                  <div className="text-xs text-[#6B7280]">
                    Light tick as you cross each slice or trigger a hold alternate
                  </div>
                </div>
                <StudioSwitch
                  checked={config.hapticsEnabled}
                  label="Toggle Tactile Slice Haptics"
                  onToggle={() => onUpdateConfig({ hapticsEnabled: !config.hapticsEnabled })}
                />
              </div>
            </div>
          </section>

          {/* Overlay Rules & App Exclusions */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#111827]">
                  Overlay Rules &amp; App Exclusions
                </h2>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Control when Arc stays active over foreground apps
                </p>
              </div>
              {gameApp && (
                <button
                  type="button"
                  onClick={() => onLaunchApp(gameApp)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] text-white text-xs font-semibold hover:bg-[#1F2937] transition-colors"
                >
                  <Gamepad2 size={13} aria-hidden="true" />
                  <span>Test in Hyper Drift</span>
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-[#E4E7EC] bg-[#F9FAFB] divide-y divide-[#E4E7EC]">
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-[#111827]">
                    Keep Arc Active Over Settings
                  </div>
                  <div className="text-xs text-[#6B7280]">
                    Keep edge tab live above Settings sheets for real-time testing
                  </div>
                </div>
                <StudioSwitch
                  checked={!config.hideEdgeInSettings}
                  label="Keep Arc active over Settings"
                  onToggle={() => onUpdateConfig({ hideEdgeInSettings: !config.hideEdgeInSettings })}
                />
              </div>

              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-[#111827]">Auto-Hide During Games</div>
                  <div className="text-xs text-[#6B7280]">
                    Automatically pause Arc whenever a Game app is in foreground
                  </div>
                </div>
                <StudioSwitch
                  checked={config.hideEdgeInGames}
                  label="Auto-hide Arc during games"
                  onToggle={() => onUpdateConfig({ hideEdgeInGames: !config.hideEdgeInGames })}
                />
              </div>

              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <div className="text-xs font-semibold text-[#111827]">
                    Auto-Hide in Fullscreen Video &amp; Camera
                  </div>
                  <div className="text-xs text-[#6B7280]">
                    Pause edge swipes while watching video or framing shots
                  </div>
                </div>
                <StudioSwitch
                  checked={config.hideEdgeInFullscreenMedia}
                  label="Auto-hide Arc in video and camera"
                  onToggle={() =>
                    onUpdateConfig({
                      hideEdgeInFullscreenMedia: !config.hideEdgeInFullscreenMedia,
                    })
                  }
                />
              </div>

              <div className="p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[#111827]">
                  Per-App Exclusions ({config.excludedAppIds.length} paused)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {apps.map((app) => {
                    const excluded = config.excludedAppIds.includes(app.id);
                    return (
                      <button
                        key={app.id}
                        type="button"
                        aria-pressed={excluded}
                        onClick={() => toggleExcludedApp(app.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          excluded
                            ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FCA5A5]'
                            : 'bg-white text-[#374151] border-[#E4E7EC] hover:border-[#9CA3AF]'
                        }`}
                      >
                        {excluded ? `Paused · ${app.label}` : app.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 3: AURA & RING */}
      {subTab === 'aura' && (
        <div className="space-y-6">
          {/* Kinto Aura — Opalescent Orb & Optical Spectrum */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#111827]">
              Kinto Aura · Opalescent Orb
            </h2>

            <div className="rounded-2xl border border-[#E4E7EC] bg-[#F9FAFB] divide-y divide-[#E4E7EC]">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <div>
                  <div className="text-xs font-semibold text-[#111827]">Enable Home Screen Orb</div>
                  <div className="text-xs text-[#6B7280] mt-0.5">
                    Tap for contextual brief · Press &amp; hold to bloom orbital anchors
                  </div>
                </div>
                <StudioSwitch
                  checked={config.artifactEnabled}
                  label="Toggle Kinto Aura on Home Screen"
                  onToggle={() => onUpdateConfig({ artifactEnabled: !config.artifactEnabled })}
                />
              </div>

              <div className="p-4 space-y-2">
                <div className="text-xs font-semibold text-[#111827]">Optical Spectrum</div>
                <div className="flex flex-wrap gap-2" data-testid="desktop-optical-spectrum">
                  {[
                    ...VIDEO_CHROMATIC_PHASES.filter((p) => p.id === 'opal-pearl'),
                    ...VIDEO_CHROMATIC_PHASES.filter((p) => p.id !== 'opal-pearl'),
                  ].map((phase) => {
                    const active = config.artifactPalette === phase.id;
                    return (
                      <button
                        key={phase.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onUpdateConfig({ artifactPalette: phase.id as ArtifactPaletteMode })
                        }
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-[#111827] text-white border-[#111827]'
                            : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#C5CBD6]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                          style={{
                            background:
                              phase.id === 'opal-pearl'
                                ? 'linear-gradient(135deg, #FFFFFF, #A8EBFF, #F3D5E8)'
                                : phase.swatchHex[0],
                          }}
                          aria-hidden="true"
                        />
                        <span>
                          {phase.id === 'opal-pearl' ? 'Opal Pearl' : phase.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-pressed={config.artifactPalette === 'video-cycle'}
                    onClick={() => onUpdateConfig({ artifactPalette: 'video-cycle' })}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      config.artifactPalette === 'video-cycle'
                        ? 'bg-[#111827] text-white border-[#111827]'
                        : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#C5CBD6]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{
                        background:
                          'linear-gradient(135deg, #FF4FAD 0%, #00DBFF 50%, #00E67A 100%)',
                      }}
                      aria-hidden="true"
                    />
                    <span>Aurora Cycle</span>
                  </button>
                </div>
              </div>

              <div className="p-4 space-y-2">
                <div className="text-xs font-semibold text-[#111827]">Home Placement</div>
                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E9ECF1]">
                  {AURA_PLACEMENTS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={config.artifactPlacement === opt.id}
                      onClick={() =>
                        onUpdateConfig({ artifactPlacement: opt.id, artifactEnabled: true })
                      }
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        config.artifactPlacement === opt.id
                          ? 'bg-white text-[#111827] shadow-xs'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Ring Display & Sliders */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#111827]">
              Ring Display &amp; Sliders
            </h2>

            <div className="rounded-2xl border border-[#E4E7EC] bg-[#F9FAFB] divide-y divide-[#E4E7EC]">
              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div>
                  <div className="text-xs font-semibold text-[#111827]">
                    Outer Quick-Actions Ring
                  </div>
                  <div className="text-xs text-[#6B7280]">
                    Keep perimeter system quick actions around Ring 1
                  </div>
                </div>
                <StudioSwitch
                  checked={config.outerRingEnabled}
                  label="Toggle Outer Quick-Actions Ring"
                  onToggle={() =>
                    onUpdateConfig({ outerRingEnabled: !config.outerRingEnabled })
                  }
                />
              </div>

              <div className="p-4 grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#111827]">
                    Curved Perimeter Sliders
                  </div>
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E9ECF1]">
                    {SLIDER_MODES.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={config.sliderMode === opt.id}
                        onClick={() => onUpdateConfig({ sliderMode: opt.id })}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          config.sliderMode === opt.id
                            ? 'bg-white text-[#111827] shadow-xs'
                            : 'text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#111827]">Center of the Pie</div>
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E9ECF1]">
                    {CENTER_MODES.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={config.centerContent === opt.id}
                        onClick={() => onUpdateConfig({ centerContent: opt.id })}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          config.centerContent === opt.id
                            ? 'bg-white text-[#111827] shadow-xs'
                            : 'text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-4 grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="pie-scale-slider" className="font-medium text-[#374151]">
                      Pie Size Scale
                    </label>
                    <span className="font-mono text-[#111827] tabular-nums">
                      {Math.round(config.pieScale * 100)}%
                    </span>
                  </div>
                  <input
                    id="pie-scale-slider"
                    type="range"
                    min={85}
                    max={118}
                    value={Math.round(config.pieScale * 100)}
                    onChange={(e) => onUpdateConfig({ pieScale: Number(e.target.value) / 100 })}
                    className="w-full sensu-range"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="corner-radius-slider" className="font-medium text-[#374151]">
                      Slice Corner Radius
                    </label>
                    <span className="font-mono text-[#111827] tabular-nums">
                      {config.cornerRadiusPx} dp
                    </span>
                  </div>
                  <input
                    id="corner-radius-slider"
                    type="range"
                    min={6}
                    max={20}
                    value={config.cornerRadiusPx}
                    onChange={(e) => onUpdateConfig({ cornerRadiusPx: Number(e.target.value) })}
                    className="w-full sensu-range"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
