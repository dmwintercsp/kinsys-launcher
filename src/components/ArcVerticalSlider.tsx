import type { PointerEvent as ReactPointerEvent } from 'react';
import { Sun, Volume2 } from 'lucide-react';
import {
  type ArcSkinConfig,
  type ResolvedArcSurface,
  computeDotMatrixDots,
  computeSegmentedBlocks,
  withAlpha,
} from '../utils/arcSkins';

interface ArcVerticalSliderProps {
  kind: 'brightness' | 'volume';
  value: number;
  isActive: boolean;
  skin: ArcSkinConfig;
  surface: ResolvedArcSurface;
  isLightTheme: boolean;
  left: number;
  top: number;
  width: number;
  height: number;
  interactive: boolean;
  compact?: boolean;
  onPointerDown?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove?: (e: ReactPointerEvent<HTMLDivElement>) => void;
}

/**
 * Skin-driven vertical slider for Arc's Curved Spine architecture (both live overlay and Look preview).
 * Adapts all 10 Arc Skin slider mechanics (pill-capsule, dot-matrix, hairline-gauge, aperture-ribbon,
 * segmented-blocks, chrono-needle, nixie-tubes, rune-track, netrunner-bars, chunky-pill) vertically.
 */
export function ArcVerticalSlider({
  kind,
  value,
  isActive,
  skin,
  surface,
  isLightTheme,
  left,
  top,
  width,
  height,
  interactive,
  compact = false,
  onPointerDown,
  onPointerMove,
}: ArcVerticalSliderProps) {
  const accentColor = kind === 'brightness' ? surface.primaryColor : surface.secondaryColor;
  const gradStart = kind === 'brightness' ? surface.brightnessStart : surface.volumeStart;
  const gradEnd = kind === 'brightness' ? surface.brightnessEnd : surface.volumeEnd;
  const trackStyle = skin.sliderTrackStyle;
  const clampedVal = Math.max(0, Math.min(1, value));
  const pct = Math.round(clampedVal * 100);
  const Icon = kind === 'brightness' ? Sun : Volume2;
  const iconSize = compact ? 9 : 11;

  const isSharp =
    trackStyle === 'aperture-ribbon' ||
    trackStyle === 'segmented-blocks' ||
    trackStyle === 'nixie-tubes' ||
    trackStyle === 'netrunner-bars' ||
    trackStyle === 'rune-track' ||
    trackStyle === 'ballistic-ticks' ||
    trackStyle === 'dual-rail' ||
    trackStyle === 'gta-stat-bars';

  const isSpatial = skin.surfaceMaterial === 'spatial-crystal';
  const isDotMatrix = trackStyle === 'dot-matrix';
  const isHairline = trackStyle === 'hairline-gauge';
  const isChrono = trackStyle === 'chrono-needle';
  const isBallistic = trackStyle === 'ballistic-ticks';
  const isDualRail = trackStyle === 'dual-rail';
  const isGtaBars = trackStyle === 'gta-stat-bars';
  const isN7 = skin.universeEffect === 'carbon-stripe';
  const isSegmented =
    trackStyle === 'segmented-blocks' ||
    trackStyle === 'nixie-tubes' ||
    trackStyle === 'netrunner-bars';

  const radiusPx = isDotMatrix
    ? 999
    : isBallistic || isDualRail || isGtaBars
      ? 1
      : isSharp
        ? 3
        : trackStyle === 'chunky-pill'
          ? 10
          : 999;

  return (
    <div
      data-testid={compact ? `preview-spine-slider-${kind}` : `curved-slider-${kind}`}
      data-slider-variant="vertical-capsule"
      data-slider-style={trackStyle}
      data-slider-track-style={trackStyle}
      data-arc-skin={skin.id}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      className={`absolute -translate-x-1/2 flex flex-col justify-end items-center ${
        isBallistic || isGtaBars
          ? 'transition-none'
          : 'transition-[border-color,box-shadow] duration-150'
      } ${
        isDotMatrix || isBallistic ? 'overflow-visible' : 'overflow-hidden backdrop-blur-md'
      } ${interactive ? 'pointer-events-auto cursor-ns-resize' : 'pointer-events-none'}`}
      style={{
        left,
        top,
        width: isBallistic ? Math.max(compact ? 11 : 14, width - 5) : Math.max(compact ? 14 : 20, width),
        height,
        borderRadius: radiusPx,
        backgroundColor: isDotMatrix
          ? 'transparent'
          : isGtaBars
            ? '#0B0D10'
            : surface.sliderTrackBg,
        border: isDotMatrix
          ? 'none'
          : isBallistic
            ? `1px solid ${isActive ? surface.primaryColor : withAlpha(surface.borderColor, 0.28)}`
            : isGtaBars
              ? `1.5px solid #0B0D10`
              : isDualRail
                ? `1px solid ${withAlpha(surface.primaryColor, isActive ? 0.72 : 0.35)}`
                : `${trackStyle === 'nixie-tubes' ? 2.2 : 1.1}px solid ${
                    trackStyle === 'nixie-tubes'
                      ? '#4B5747'
                      : isActive
                        ? accentColor
                        : isSpatial
                          ? 'rgba(255,255,255,0.58)'
                          : surface.sliderTrackBorder
                  }`,
        boxShadow: isDotMatrix
          ? 'none'
          : isBallistic
            ? isActive
              ? '0 0 8px rgba(163, 230, 53, 0.45)'
              : 'none'
            : isGtaBars
              ? isActive
                ? `0 0 12px ${withAlpha(accentColor, 0.65)}`
                : '0 4px 12px rgba(0,0,0,0.55)'
              : isDualRail
                ? isActive
                  ? '0 0 16px rgba(56, 189, 248, 0.55)'
                  : '0 4px 14px rgba(0,0,0,0.45)'
                : isSpatial
                  ? 'inset 0 1px 0 rgba(255,255,255,0.68), 0 6px 16px rgba(0,0,0,0.36)'
                  : trackStyle === 'nixie-tubes'
                    ? `inset 0 0 0 1px ${withAlpha(accentColor, 0.45)}, 0 6px 14px rgba(0,0,0,0.5)`
                    : isActive
                      ? `0 0 14px -2px ${withAlpha(accentColor, 0.56)}`
                      : '0 6px 16px -4px rgba(0,0,0,0.42)',
      }}
    >
      {/* N7 Omni-Tool crisp red-and-white vertical tactical stripe along outer edge */}
      {isN7 && (
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 flex pointer-events-none z-20"
        >
          <span className="w-[1.5px] h-full bg-white/90" />
          <span className="w-[2.5px] h-full bg-[#EF4444]" />
        </div>
      )}

      {/* 1. DOT-MATRIX (Star-Dust): 16 vertical graduated glowing dots */}
      {isDotMatrix && (
        <div className="relative w-full h-full flex flex-col-reverse items-center justify-between py-1">
          {computeDotMatrixDots(clampedVal, compact ? 10 : skin.dotCount, compact).map((dot) => {
            const dSize = Math.max(2.5, dot.radiusPx * (compact ? 1.35 : 1.45));
            return (
              <span
                key={`vdot-${dot.index}`}
                className="rounded-full shrink-0 transition-all duration-75"
                style={{
                  width: dSize,
                  height: dSize,
                  backgroundColor: dot.lit
                    ? dot.isFrontier
                      ? '#FFFFFF'
                      : accentColor
                    : withAlpha(surface.borderColor, 0.34),
                  opacity: dot.opacity,
                  boxShadow: dot.isFrontier ? `0 0 8px ${accentColor}` : undefined,
                }}
              />
            );
          })}
        </div>
      )}

      {/* 2. SEGMENTED / NIXIE TUBES / NETRUNNER BARS */}
      {isSegmented && (
        <div className="relative w-full h-full flex flex-col-reverse justify-between p-[3px] gap-[2px]">
          {computeSegmentedBlocks(clampedVal, compact ? 7 : skin.blockCount, 0.22).map((blk) => (
            <span
              key={`vblk-${blk.index}`}
              className="relative w-full flex-1 flex items-center justify-center transition-colors duration-75"
              style={{
                borderRadius: trackStyle === 'nixie-tubes' ? 2 : 1,
                backgroundColor:
                  trackStyle === 'nixie-tubes'
                    ? blk.lit
                      ? withAlpha(accentColor, 0.34)
                      : withAlpha(accentColor, 0.08)
                    : blk.lit
                      ? accentColor
                      : withAlpha(surface.borderColor, 0.14),
                border:
                  trackStyle === 'nixie-tubes'
                    ? `0.7px solid ${withAlpha(accentColor, blk.lit ? 0.72 : 0.25)}`
                    : trackStyle === 'netrunner-bars' && blk.lit && isActive
                      ? '0.8px solid #00F0FF'
                      : undefined,
                boxShadow:
                  blk.lit && trackStyle === 'nixie-tubes'
                    ? `0 0 6px ${withAlpha(accentColor, 0.65)}`
                    : undefined,
              }}
            >
              {trackStyle === 'nixie-tubes' && blk.lit && (
                <span
                  className="w-[74%] h-[2px] rounded-full"
                  style={{ backgroundColor: accentColor, boxShadow: `0 0 4px #FFFFFF` }}
                />
              )}
            </span>
          ))}
        </div>
      )}

      {/* 2b. GTA STAT BARS (Los Santos Wheel): 5 discrete 20% stat blocks, 0ms instant snap */}
      {isGtaBars && (
        <div
          data-testid={`slider-gta-stat-bars-${kind}`}
          className={`relative w-full h-full flex flex-col-reverse justify-between px-[2.5px] pt-[3px] gap-[3px] ${
            compact ? 'pb-[14px]' : 'pb-[18px]'
          }`}
        >
          {computeSegmentedBlocks(clampedVal, 5, 0.16).map((blk) => {
            const litFill = isActive ? accentColor : '#FFFFFF';
            return (
              <span
                key={`vgta-${blk.index}`}
                className="w-full flex-1"
                style={{
                  borderRadius: 0,
                  backgroundColor: blk.lit ? litFill : 'rgba(255, 255, 255, 0.16)',
                  boxShadow:
                    blk.lit && isActive ? `0 0 8px ${withAlpha(accentColor, 0.72)}` : undefined,
                }}
              />
            );
          })}
        </div>
      )}

      {/* 2c. BALLISTIC-TICKS (Tactical Uplink · CoD: MW2 2009): Static Calibrated Rangefinder Bar */}
      {isBallistic && (
        <div
          data-testid={`slider-ballistic-ticks-${kind}`}
          data-static-rangefinder="true"
          className={`relative w-full h-full flex items-end justify-center ${
            compact ? 'pb-[13px] pt-[3px]' : 'pb-[17px] pt-[4px]'
          }`}
        >
          {/* Solid phosphor green (#A3E635) continuous progress fill */}
          <div className="relative w-full h-full flex items-end justify-center px-[2.5px]">
            <div
              className="relative w-full"
              style={{
                height: `${pct}%`,
                backgroundColor: surface.primaryColor,
                boxShadow: isActive ? '0 0 8px rgba(163, 230, 53, 0.45)' : undefined,
              }}
            >
              {/* Tight inner core highlight */}
              {pct > 4 && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[1px] pointer-events-none"
                  style={{ backgroundColor: 'rgba(228, 245, 200, 0.6)' }}
                />
              )}
            </div>
          </div>

          {/* Crisp static 1px horizontal degree calibration ticks */}
          <div
            aria-hidden="true"
            className={`absolute inset-x-0 flex flex-col justify-between pointer-events-none ${
              compact ? 'top-[3px] bottom-[13px]' : 'top-[4px] bottom-[17px]'
            }`}
          >
            {Array.from({ length: compact ? 9 : 17 }).map((_, idx, arr) => {
              const fracFromBottom = (arr.length - 1 - idx) / Math.max(1, arr.length - 1);
              const isMajor = idx % 4 === 0;
              const lit = fracFromBottom <= clampedVal + 0.02;
              return (
                <span
                  key={`vbal-tick-${idx}`}
                  className="block h-[1px]"
                  style={{
                    width: isMajor ? '100%' : '55%',
                    marginLeft: 'auto',
                    marginRight: 'auto',
                    backgroundColor: lit
                      ? isMajor
                        ? '#E4F5C8'
                        : 'rgba(14, 18, 12, 0.45)'
                      : withAlpha(surface.borderColor, isMajor ? 0.48 : 0.28),
                  }}
                />
              );
            })}
          </div>

          {/* Sharp 4x4 square frontier reticle marker */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 pointer-events-none"
            style={{
              bottom: `calc(${compact ? 13 : 17}px + ${pct}% * 0.78 - 2px)`,
              width: compact ? 4 : 5,
              height: compact ? 4 : 5,
              borderRadius: 0,
              backgroundColor: '#E4F5C8',
              border: `1px solid ${surface.primaryColor}`,
              boxShadow: isActive ? '0 0 8px rgba(163, 230, 53, 0.45)' : undefined,
            }}
          />
        </div>
      )}

      {/* 2d. DUAL-RAIL (Frostbite HUD): Thin 2px outer rail + 10% tick needles + cyan-to-amber boost */}
      {isDualRail && (
        <div
          data-testid={`slider-dual-rail-${kind}`}
          className="relative w-full h-full flex items-end justify-center"
        >
          {/* Thin 2px outer guide rail */}
          <span
            aria-hidden="true"
            className="absolute inset-y-0 right-0 pointer-events-none"
            style={{
              width: 2,
              backgroundColor: withAlpha(surface.primaryColor, isActive ? 0.95 : 0.65),
              boxShadow: isActive ? `0 0 6px ${surface.primaryColor}` : undefined,
            }}
          />
          {/* Sharp 10% horizontal tick needles */}
          <div
            aria-hidden="true"
            className="absolute inset-y-1.5 inset-x-[2px] flex flex-col justify-between pointer-events-none"
          >
            {Array.from({ length: compact ? 7 : 11 }).map((_, idx, arr) => {
              const fracFromBottom = (arr.length - 1 - idx) / Math.max(1, arr.length - 1);
              const lit = fracFromBottom <= clampedVal + 0.02;
              const major = idx === 0 || idx === arr.length - 1 || idx === Math.floor(arr.length / 2);
              return (
                <span
                  key={`vdr-${idx}`}
                  className="w-full"
                  style={{
                    height: major ? 1.15 : 0.8,
                    backgroundColor: lit
                      ? fracFromBottom >= 0.72
                        ? withAlpha(surface.secondaryColor, 0.9)
                        : withAlpha(surface.primaryColor, 0.88)
                      : withAlpha(surface.primaryColor, 0.26),
                  }}
                />
              );
            })}
          </div>
          {/* Cyan-to-amber boost gradient bar */}
          <div
            className="relative w-[5px] mb-1 transition-all duration-75"
            style={{
              height: `calc(${pct}% - 4px)`,
              minHeight: clampedVal > 0.02 ? 4 : 0,
              background: `linear-gradient(to top, ${gradStart}, ${gradEnd})`,
              boxShadow: `0 0 10px ${withAlpha(surface.primaryColor, 0.75)}`,
            }}
          />
          {/* Crisp needle frontier */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 pointer-events-none transition-all duration-75"
            style={{
              bottom: `calc(${pct}% - 1.5px)`,
              width: '88%',
              height: 2.2,
              backgroundColor: '#FFFFFF',
              border: `0.7px solid ${surface.primaryColor}`,
              boxShadow: `0 0 6px ${surface.primaryColor}`,
            }}
          />
        </div>
      )}

      {/* 3. HAIRLINE-GAUGE (Monolith) & CHRONO-NEEDLE (Chrono Dial) */}
      {(isHairline || isChrono) && (
        <div className="relative w-full h-full flex items-end justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-y-2.5 left-1/2 -translate-x-1/2 w-[1.5px]"
            style={{ backgroundColor: withAlpha(surface.borderColor, 0.34) }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-y-2 right-0.5 flex flex-col justify-between pointer-events-none"
          >
            {Array.from({ length: compact ? 7 : 9 }).map((_, idx) => (
              <span
                key={`vtick-${idx}`}
                style={{
                  width: idx % 2 === 0 ? 5 : 3,
                  height: 1,
                  backgroundColor:
                    idx % 2 === 0
                      ? withAlpha(surface.borderColor, 0.68)
                      : withAlpha(surface.borderColor, 0.3),
                }}
              />
            ))}
          </div>
          <div
            className="relative w-[3px] mb-1.5 rounded-full transition-all duration-75"
            style={{
              height: `calc(${pct}% - 6px)`,
              minHeight: clampedVal > 0.02 ? 4 : 0,
              background: `linear-gradient(to top, ${gradStart}, ${gradEnd})`,
              boxShadow: isChrono ? `0 0 8px ${accentColor}` : undefined,
            }}
          />
          <span
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 pointer-events-none transition-all duration-75"
            style={{
              bottom: `calc(${pct}% - 2px)`,
              width: isChrono ? '86%' : '76%',
              height: isChrono ? 3 : 2.2,
              borderRadius: isChrono ? 999 : 1,
              backgroundColor: isChrono ? accentColor : '#FFFFFF',
              border: isChrono ? '0.8px solid #FFFFFF' : `0.6px solid ${gradStart}`,
              boxShadow: isChrono ? `0 0 8px ${accentColor}` : undefined,
            }}
          />
        </div>
      )}

      {/* 4. RUNE-TRACK (Sheikah Slate): Blue-to-amber rune energy + gold diamond head */}
      {trackStyle === 'rune-track' && (
        <div className="relative w-full h-full flex items-end justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-y-2 left-1/2 -translate-x-1/2 w-[2px]"
            style={{
              backgroundImage: `repeating-linear-gradient(to bottom, ${withAlpha(surface.primaryColor, 0.48)} 0 3px, transparent 3px 6px)`,
            }}
          />
          <div
            className="relative w-[5px] mb-1.5 rounded-full transition-all duration-75"
            style={{
              height: `calc(${pct}% - 6px)`,
              minHeight: clampedVal > 0.02 ? 5 : 0,
              background: `linear-gradient(to top, ${surface.primaryColor}, ${surface.secondaryColor})`,
              boxShadow: `0 0 8px ${withAlpha(surface.secondaryColor, 0.65)}`,
            }}
          />
          <span
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 rotate-45 pointer-events-none"
            style={{
              bottom: `calc(${pct}% - 3px)`,
              width: compact ? 6 : 8,
              height: compact ? 6 : 8,
              backgroundColor: surface.secondaryColor,
              border: '1px solid #FFFFFF',
              boxShadow: `0 0 6px ${surface.secondaryColor}`,
            }}
          />
        </div>
      )}

      {/* 5. PILL-CAPSULE (Glass / Spatial Glass), APERTURE-RIBBON, CHUNKY-PILL (Discord) */}
      {(trackStyle === 'pill-capsule' ||
        trackStyle === 'aperture-ribbon' ||
        trackStyle === 'chunky-pill') && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-y-3 left-1/2 -translate-x-1/2 w-[1.5px] rounded-full pointer-events-none"
            style={{ backgroundColor: withAlpha(surface.borderColor, 0.22) }}
          />
          <div
            className="relative w-[calc(100%-4px)] mb-[2px] transition-all duration-75"
            style={{
              borderRadius: trackStyle === 'aperture-ribbon' ? 2 : trackStyle === 'chunky-pill' ? 7 : 999,
              height: `calc(${pct}% - 4px)`,
              minHeight: clampedVal > 0.02 ? 8 : 0,
              background: `linear-gradient(to top, ${gradStart}, ${gradEnd})`,
              boxShadow: isSpatial ? 'inset 0 1px 0 rgba(255,255,255,0.72)' : undefined,
            }}
          >
            {clampedVal > 0.22 && (
              <span
                aria-hidden="true"
                className="absolute top-[3px] left-1/2 -translate-x-1/2 shadow-sm"
                style={{
                  width: trackStyle === 'aperture-ribbon' ? 10 : trackStyle === 'chunky-pill' ? 7 : 9,
                  height: trackStyle === 'chunky-pill' ? 7 : 3,
                  borderRadius: trackStyle === 'aperture-ribbon' ? 1 : 999,
                  backgroundColor: '#FFFFFF',
                  transform:
                    trackStyle === 'aperture-ribbon' ? 'translateX(-50%) skewX(-18deg)' : undefined,
                }}
              />
            )}
          </div>
        </>
      )}

      {/* Bottom icon badge */}
      {(!isDotMatrix || !compact) && (
        <Icon
          size={iconSize}
          strokeWidth={2.3}
          className={`absolute pointer-events-none drop-shadow-sm ${
            isDotMatrix ? '-bottom-4' : 'bottom-1'
          }`}
          style={{
            color: isGtaBars
              ? isActive
                ? accentColor
                : '#FFFFFF'
              : isDualRail
                ? surface.pivotText
                : !isDotMatrix &&
                    !isSegmented &&
                    !isHairline &&
                    !isChrono &&
                    !isBallistic &&
                    clampedVal > 0.28
                  ? '#0F172A'
                  : isLightTheme
                    ? '#334155'
                    : gradEnd,
          }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
