import { useState } from 'react';
import {
  BatteryCharging,
  Bluetooth,
  Flashlight,
  Grid3X3,
  LayoutGrid,
  MinusCircle,
  Moon,
  Pause,
  Play,
  RotateCw,
  SkipForward,
  Sun,
  Volume2,
  Wifi,
  Zap,
} from 'lucide-react';
import { MEDIA_TRACKS, WALLPAPERS } from '../data/apps';
import type {
  AnchorEdge,
  DeviceRuntimeState,
  InstalledApp,
  LauncherConfig,
} from '../types/launcher';
import type { ShizukuActionId } from '../utils/shizukuBridge';
import { getThemesByCategory, VANE_THEME_CATALOG, type ThemeCategory } from '../utils/vaneThemes';
import { AppIconGlyph } from './AppIconGlyph';

interface StudioHomePanelProps {
  config: LauncherConfig;
  runtime: DeviceRuntimeState;
  apps: InstalledApp[];
  practiceMode: boolean;
  onTriggerFan: (edge: AnchorEdge) => void;
  onTogglePractice: () => void;
  onOpenDrawer: () => void;
  onToggleFlashlight: () => void;
  onToggleDnd: () => void;
  onToggleAutoRotate: () => void;
  onExecuteShizukuAction: (actionId: ShizukuActionId) => void;
  onChangeBrightness: (val: number) => void;
  onChangeVolume: (val: number) => void;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onLaunchApp: (app: InstalledApp) => void;
  onUpdateConfig: (patch: Partial<LauncherConfig>) => void;
}

const HOME_THEME_TABS: { id: ThemeCategory | 'all'; label: string }[] = [
  { id: 'games', label: 'Games' },
  { id: 'apps', label: 'Apps' },
  { id: 'signature', label: 'Signature' },
  { id: 'all', label: 'All' },
];

export function StudioHomePanel({
  config,
  runtime,
  apps,
  practiceMode,
  onTriggerFan,
  onTogglePractice,
  onOpenDrawer,
  onToggleFlashlight,
  onToggleDnd,
  onToggleAutoRotate,
  onExecuteShizukuAction,
  onChangeBrightness,
  onChangeVolume,
  onTogglePlay,
  onNextTrack,
  onLaunchApp,
  onUpdateConfig,
}: StudioHomePanelProps) {
  const [themeTab, setThemeTab] = useState<ThemeCategory | 'all'>('games');
  const visibleThemes = getThemesByCategory(themeTab);
  const appsById = new Map(apps.map((a) => [a.id, a]));
  const recentApps = runtime.recentAppIds
    .map((id) => appsById.get(id))
    .filter((a): a is InstalledApp => Boolean(a));
  const track = MEDIA_TRACKS[runtime.trackIndex % MEDIA_TRACKS.length];

  return (
    <div className="space-y-6">
      {/* Intro & Quick Actions */}
      <section className="space-y-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] text-balance">
            Your launcher controls, under your thumb
          </h1>
          <p className="text-sm text-[#4B5563] leading-relaxed max-w-xl">
            Slide inward from the edge handle to bloom Arc under your thumb. Hold All Apps for
            Assistant or Recents for Previous App, pause on Work or Media to open a sub-ring, or
            reach the outer curved band for brightness and volume.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onTriggerFan('right')}
            className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#111827] text-white hover:bg-[#1F2937] transition-colors whitespace-nowrap shrink-0"
          >
            Trigger Right Arc
          </button>
          <button
            type="button"
            onClick={() => onTriggerFan('left')}
            className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-white text-[#111827] border border-[#D8DCE3] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0"
          >
            Trigger Left Arc
          </button>
          <button
            type="button"
            onClick={onTogglePractice}
            aria-pressed={practiceMode}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              practiceMode
                ? 'bg-[#D94826] text-white border-[#D94826]'
                : 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] hover:bg-[#DBEAFE]'
            }`}
          >
            <Play size={13} aria-hidden="true" />
            <span>{practiceMode ? 'Exit Practice' : 'Practice'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenDrawer}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-white text-[#111827] border border-[#D8DCE3] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap shrink-0"
          >
            <LayoutGrid size={14} aria-hidden="true" />
            <span>Open A–Z Drawer</span>
          </button>
          {(() => {
            const sudokuApp = appsById.get('sudoku');
            if (!sudokuApp) return null;
            return (
              <button
                type="button"
                onClick={() => onLaunchApp(sudokuApp)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#0D9488] text-white hover:bg-[#0F766E] transition-colors whitespace-nowrap shrink-0"
              >
                <Grid3X3 size={14} aria-hidden="true" />
                <span>Play Sudoku</span>
              </button>
            );
          })()}
        </div>
      </section>

      <hr className="border-[#E4E7EC]" />

      {/* Live Hardware State Sync */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#111827]">
            Live Hardware &amp; Outer Ring State
          </h2>
          <span className="text-xs text-[#6B7280] tabular-nums">
            Synced with outer ring &amp; curved arcs
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onToggleFlashlight}
            aria-pressed={runtime.flashlightOn}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
              runtime.flashlightOn
                ? 'bg-[#111827] text-white border-[#111827]'
                : 'bg-white text-[#374151] border-[#D8DCE3] hover:bg-[#F9FAFB]'
            }`}
          >
            <Flashlight size={13} aria-hidden="true" />
            <span>Flashlight {runtime.flashlightOn ? 'On' : 'Off'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleDnd}
            aria-pressed={runtime.dndEnabled}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
              runtime.dndEnabled
                ? 'bg-[#111827] text-white border-[#111827]'
                : 'bg-white text-[#374151] border-[#D8DCE3] hover:bg-[#F9FAFB]'
            }`}
          >
            <MinusCircle size={13} aria-hidden="true" />
            <span>Do Not Disturb {runtime.dndEnabled ? 'On' : 'Off'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleAutoRotate}
            aria-pressed={runtime.autoRotateEnabled}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
              runtime.autoRotateEnabled
                ? 'bg-[#111827] text-white border-[#111827]'
                : 'bg-white text-[#374151] border-[#D8DCE3] hover:bg-[#F9FAFB]'
            }`}
          >
            <RotateCw size={13} aria-hidden="true" />
            <span>Auto-rotate {runtime.autoRotateEnabled ? 'On' : 'Off'}</span>
          </button>
          {config.shizukuConnected && (
            <>
              <button
                type="button"
                onClick={() => onExecuteShizukuAction('shizuku-wifi')}
                aria-pressed={runtime.wifiEnabled}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  runtime.wifiEnabled
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-[#374151] border-[#D8DCE3] hover:bg-[#F9FAFB]'
                }`}
              >
                <Wifi size={13} aria-hidden="true" />
                <span>Wi-Fi {runtime.wifiEnabled ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => onExecuteShizukuAction('shizuku-bluetooth')}
                aria-pressed={runtime.bluetoothEnabled}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  runtime.bluetoothEnabled
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-[#374151] border-[#D8DCE3] hover:bg-[#F9FAFB]'
                }`}
              >
                <Bluetooth size={13} aria-hidden="true" />
                <span>Bluetooth {runtime.bluetoothEnabled ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => onExecuteShizukuAction('shizuku-dark-theme')}
                aria-pressed={runtime.darkThemeEnabled}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  runtime.darkThemeEnabled
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-[#374151] border-[#D8DCE3] hover:bg-[#F9FAFB]'
                }`}
              >
                <Moon size={13} aria-hidden="true" />
                <span>Dark Theme {runtime.darkThemeEnabled ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => onExecuteShizukuAction('shizuku-battery-saver')}
                aria-pressed={runtime.batterySaverEnabled}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  runtime.batterySaverEnabled
                    ? 'bg-[#0F172A] text-amber-200 border-[#0F172A]'
                    : 'bg-white text-[#374151] border-[#D8DCE3] hover:bg-[#F9FAFB]'
                }`}
              >
                <BatteryCharging size={13} aria-hidden="true" />
                <span>Battery Saver {runtime.batterySaverEnabled ? 'On' : 'Off'}</span>
              </button>
            </>
          )}
          {!config.shizukuConnected && (
            <button
              type="button"
              onClick={() => onExecuteShizukuAction('shizuku-dark-theme')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-amber-300/80 bg-amber-50 text-amber-900 hover:bg-amber-100 transition-colors"
            >
              <Zap size={12} className="fill-amber-500 text-amber-600" aria-hidden="true" />
              <span>Connect Shizuku</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 pt-1">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="studio-brightness"
                className="inline-flex items-center gap-1.5 font-medium text-[#374151]"
              >
                <Sun size={14} className="text-[#D97706]" aria-hidden="true" />
                <span>Screen Brightness</span>
              </label>
              <span className="font-mono text-[#111827] tabular-nums">
                {Math.round(runtime.brightness * 100)}%
              </span>
            </div>
            <input
              id="studio-brightness"
              type="range"
              min={12}
              max={100}
              value={Math.round(runtime.brightness * 100)}
              onChange={(e) => onChangeBrightness(Number(e.target.value) / 100)}
              className="w-full sensu-range"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="studio-volume"
                className="inline-flex items-center gap-1.5 font-medium text-[#374151]"
              >
                <Volume2 size={14} className="text-[#2563EB]" aria-hidden="true" />
                <span>Media Volume</span>
              </label>
              <span className="font-mono text-[#111827] tabular-nums">
                {Math.round(runtime.volume * 100)}%
              </span>
            </div>
            <input
              id="studio-volume"
              type="range"
              min={0}
              max={100}
              value={Math.round(runtime.volume * 100)}
              onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
              className="w-full sensu-range"
            />
          </div>
        </div>

        {/* Now Playing live sync row */}
        <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#ECEEF2]">
          <div className="min-w-0">
            <div className="text-xs text-[#6B7280]">Now Playing · {track.album}</div>
            <div className="text-sm font-semibold text-[#111827] truncate">
              {track.title} — {track.artist}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={runtime.isPlaying ? 'Pause Now Playing' : 'Play Now Playing'}
              className="w-9 h-9 rounded-lg border border-[#D8DCE3] bg-white hover:bg-[#F9FAFB] flex items-center justify-center text-[#111827]"
            >
              {runtime.isPlaying ? (
                <Pause size={15} aria-hidden="true" />
              ) : (
                <Play size={15} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={onNextTrack}
              aria-label="Next media track"
              className="w-9 h-9 rounded-lg border border-[#D8DCE3] bg-white hover:bg-[#F9FAFB] flex items-center justify-center text-[#111827]"
            >
              <SkipForward size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      <hr className="border-[#E4E7EC]" />

      {/* Arc Themes & Wallpaper Quick Switcher */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#111827]">Arc Themes</h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {VANE_THEME_CATALOG.length} looks inspired by video games, hardware synths &amp; apps
            </p>
          </div>
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E9ECF1]">
            {HOME_THEME_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={themeTab === tab.id}
                onClick={() => setThemeTab(tab.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  themeTab === tab.id
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
          {visibleThemes.map((t) => {
            const active = config.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateConfig({ theme: t.id })}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  active
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#C5CBD6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold truncate">{t.label}</span>
                  <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                    <span
                      className="w-3 h-3 rounded-full border border-black/15"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span
                      className="w-3 h-3 rounded-full border border-black/15"
                      style={{ backgroundColor: t.accent }}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/15"
                      style={{ backgroundColor: t.secondarySwatch }}
                    />
                  </span>
                </div>
                <div
                  className={`text-[10px] mt-0.5 ${
                    active ? 'text-slate-400' : 'text-[#6B7280]'
                  }`}
                >
                  {t.inspiration}
                </div>
                <div
                  className={`text-[11px] mt-1 leading-snug ${
                    active ? 'text-slate-200' : 'text-[#4B5563]'
                  }`}
                >
                  {t.shortDesc}
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-1">
          <div className="text-xs font-medium text-[#4B5563] mb-2">Home Wallpaper</div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {WALLPAPERS.map((wp) => {
              const active = config.wallpaperId === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateConfig({ wallpaperId: wp.id })}
                  className={`group relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all text-left ${
                    active ? 'border-[#D94826]' : 'border-transparent hover:border-[#9CA3AF]'
                  }`}
                  style={{ backgroundImage: wp.fallbackGradient }}
                >
                  <img
                    src={wp.imageUrl}
                    alt={wp.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2 py-1.5">
                    <span className="text-[11px] font-medium text-white block truncate">
                      {wp.name}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <hr className="border-[#E4E7EC]" />

      {/* Live Recent Apps Feed */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-sm font-semibold text-[#111827]">Recent Apps Ring</h2>
          <span className="text-xs text-[#6B7280] tabular-nums">
            {recentApps.length} in live history
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {recentApps.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => onLaunchApp(app)}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-[#E4E7EC] hover:border-[#C5CBD6] text-xs font-medium text-[#111827] transition-colors"
            >
              <AppIconGlyph app={app} size={20} />
              <span>{app.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
