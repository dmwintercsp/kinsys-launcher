import { useEffect, useMemo } from 'react';
import { WALLPAPERS } from '../data/apps';
import { useLauncherConfig } from '../utils/useLauncherConfig';
import { getVaneThemePalette } from '../utils/vaneThemes';
import { EdgeHandleVisual } from './EdgeHandleVisual';

/**
 * The always-on-top tab surface (?surface=handle).
 *
 * Michael's correction (2026-12-07): the tab is HIS designed edge
 * handle — the same EdgeHandleVisual the launcher renders — not a
 * native stand-in bar. The native overlay therefore hosts this tiny
 * web window for the tab itself; tapping/pulling it expands the Arc
 * overlay (?surface=arc). Identical because it is the same code.
 */
export function HandleSurface() {
  const [config] = useLauncherConfig(false);
  const wallpaper = useMemo(
    () => WALLPAPERS.find((w) => w.id === config.wallpaperId) ?? WALLPAPERS[0],
    [config.wallpaperId]
  );
  const palette = useMemo(
    () => getVaneThemePalette(config.theme, wallpaper),
    [config.theme, wallpaper]
  );
  const side = new URLSearchParams(window.location.search).get('edge') ?? config.handedness;
  const panel = side.startsWith('panel-');
  const edge = side.endsWith('left') ? 'left' : 'right';
  const opacity = Math.max(0, Math.min(1, config.handleOpacityPct / 100));

  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.margin = '0';
    document.body.style.overflow = 'hidden';
  }, []);

  return (
    <div
      data-testid={panel ? "panel-handle-surface" : "arc-handle-surface"}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'transparent',
        overflow: 'hidden',
      }}
    >
      <EdgeHandleVisual
        shape={panel ? 'pill' : config.handleShape}
        edge={edge}
        lengthPx={panel ? 44 : config.handleLengthPx}
        thicknessPx={panel ? 4 : config.handleThicknessPx}
        opacity={panel ? 0.82 : opacity}
        accentColor={panel ? '#CBD5E1' : palette.primary}
      />
    </div>
  );
}
