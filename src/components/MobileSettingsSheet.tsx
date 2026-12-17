import { useEffect, useMemo, useState } from 'react';
import { isNativeShell, nativeGetGrantStatus, nativeOpenGrant } from '../utils/nativeBridge';

import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Gamepad2,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { WALLPAPERS } from '../data/apps';
import type {
  ArtifactPlacement,
  CurvedSliderMode,
  Handedness,
  HandleShape,
  InstalledApp,
  LauncherConfig,
  PieMotionStyle,
  PieSlice,
  RingTarget,
} from '../types/launcher';
import {
  APP_UNIVERSE_ARC_SKINS,
  type ArcSkinConfig,
  type ArcSkinSubcategory,
  CORE_ARC_SKINS,
  GAME_UNIVERSE_ARC_SKINS,
  getArcSkinConfig,
} from '../utils/arcSkins';
import {
  type ArtifactPaletteMode,
  VIDEO_CHROMATIC_PHASES,
} from '../utils/artifactConfig';
import {
  CONTEXT_SCENES,
  type ContextSceneId,
  SHIZUKU_POWER_ACTIONS,
  type ShizukuActionId,
} from '../utils/shizukuBridge';
import {
  type InnerSliceSpec,
  MAX_INNER_SLICES,
  describeInnerSliceKind,
  getSecondaryActionLabel,
} from '../utils/slicesArchitect';
import { QUICK_ACTION_SENSITIVITY_PRESETS } from '../utils/vaneQuickActions';
import {
  VANE_STYLE_CATALOG,
  getThemesByCategory,
  getVaneThemeMeta,
  type ThemeCategory,
} from '../utils/vaneThemes';
import { AppIconGlyph, SliceSymbol } from './AppIconGlyph';
import { EdgeHandleVisual } from './EdgeHandleVisual';
import { SliceRowEditor } from './SliceRowEditor';
import { SlicesArcPreview } from './SlicesArcPreview';

interface MobileSettingsSheetProps {
  open: boolean;
  config: LauncherConfig;
  apps: InstalledApp[];
  ring1Slices: PieSlice[];
  outerSlices: PieSlice[];
  onUpdateConfig: (patch: Partial<LauncherConfig>) => void;
  onMoveInnerSlice: (index: number, dir: 'up' | 'down') => void;
  onAddInnerSlice: () => string | null;
  onUpdateInnerSlice: (sliceId: string, patch: Partial<InnerSliceSpec>) => void;
  onRemoveInnerSlice: (sliceId: string) => void;
  onToggleAppInRing: (appId: string, target: RingTarget) => void;
  onToggleShizukuConnected: () => void;
  onTapShizukuAction: (actionId: ShizukuActionId) => void;
  onRequireShizukuForSlice: (sliceId: string, actionId: ShizukuActionId) => void;
  onRunContextScene: (sceneId: ContextSceneId) => void;
  onStartPractice: () => void;
  onLaunchApp: (app: InstalledApp) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

const EDGE_CONTROL_STYLES = VANE_STYLE_CATALOG;

const MOBILE_THEME_TABS: { id: ThemeCategory | 'all'; label: string }[] = [
  { id: 'games', label: 'Games' },
  { id: 'apps', label: 'Apps' },
  { id: 'signature', label: 'Signature' },
  { id: 'all', label: 'All' },
];

const MOBILE_MOTION_OPTIONS: { id: PieMotionStyle; label: string }[] = [
  { id: 'fan', label: 'Fan' },
  { id: 'ripple', label: 'Ripple' },
  { id: 'cascade', label: 'Cascade' },
  { id: 'sweep', label: 'Sweep' },
];

function ArcOverlayPermission() {
  const [grants, setGrants] = useState(nativeGetGrantStatus);
  useEffect(() => {
    const refresh = () => setGrants(nativeGetGrantStatus());
    refresh();
    window.addEventListener('kinsys-resume', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('kinsys-resume', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return (
    <>
    <p className="px-3 py-2 text-xs text-slate-300">Swipe the Arc handle for the fan. Tap it for shortcuts.</p>
    <button type="button" onClick={() => nativeOpenGrant('overlay')}
      className="flex w-full items-center justify-between p-3 text-left text-xs font-medium text-slate-200">
      Arc over other apps
      <span className="text-[#9EC5FE]">{grants?.overlay ? 'Allowed · Manage' : 'Allow'}</span>
    </button>
    <button type="button" onClick={() => nativeOpenGrant('arc-lock')}
      className="flex w-full items-center justify-between p-3 text-left text-xs font-medium text-slate-200">
      Lock phone
      <span className="text-[#9EC5FE]">{grants?.arcLock ? 'Enabled · Manage' : 'Enable'}</span>
    </button>
    <p className="px-3 pb-3 text-xs leading-relaxed text-slate-300">
      Accessibility → Installed apps → Arc Lock. Only locks when you choose Lock. It does not read your screen or perform gestures.
    </p>
    {grants?.deviceAdmin && <button type="button" onClick={() => nativeOpenGrant('security')}
      className="px-3 pb-3 text-left text-xs leading-relaxed text-[#9EC5FE]">
      Previous lock permission still active. Open Security and turn off this launcher under Device admin apps.
    </button>}
    </>
  );
}

const ALL_SHAPES: { id: HandleShape; label: string }[] = [
  { id: 'prism', label: 'Prism' },
  { id: 'vernier', label: 'Vernier' },
  { id: 'meniscus', label: 'Meniscus' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'tab', label: 'Tab' },
  { id: 'pill', label: 'Pill' },
  { id: 'drop', label: 'Drop' },
  { id: 'aurora', label: 'Aurora' },
];

const PLACEMENT_OPTIONS: { id: ArtifactPlacement; label: string }[] = [
  { id: 'docked', label: 'Lower Dock' },
  { id: 'top-ambient', label: 'Top Horizon' },
  { id: 'center', label: 'Center' },
  { id: 'edge-only', label: 'Arc Only' },
];

const SLIDER_MODE_OPTIONS: { id: CurvedSliderMode; label: string }[] = [
  { id: 'dual', label: 'Dual' },
  { id: 'brightness', label: 'Bright' },
  { id: 'volume', label: 'Volume' },
  { id: 'off', label: 'Off' },
];

const QUICK_EXCLUSION_APP_IDS = [
  'game',
  'video',
  'camera',
  'chrome',
  'music',
  'notes',
  'messages',
  'maps',
];

function DarkSwitch({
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
      className={`w-11 h-6 rounded-full p-0.5 flex items-center shrink-0 transition-colors ${
        checked ? 'bg-[#9EC5FE] justify-end' : 'bg-white/15 justify-start'
      }`}
    >
      <span className="w-5 h-5 rounded-full bg-[#101621] shadow-xs" />
    </button>
  );
}

export function MobileSettingsSheet({
  open,
  config,
  apps,
  ring1Slices,
  outerSlices,
  onUpdateConfig,
  onMoveInnerSlice,
  onAddInnerSlice,
  onUpdateInnerSlice,
  onRemoveInnerSlice,
  onToggleAppInRing,
  onToggleShizukuConnected,
  onTapShizukuAction,
  onRequireShizukuForSlice,
  onRunContextScene,
  onStartPractice,
  onLaunchApp,
  onResetDefaults,
  onClose,
}: MobileSettingsSheetProps) {
  const [sheetTab, setSheetTab] = useState<'look' | 'handle' | 'rings'>('look');
  const [mobileSkinTab, setMobileSkinTab] = useState<ArcSkinSubcategory>(() =>
    getArcSkinConfig(config.arcSkin).subcategory
  );
  const [mobileThemeCategory, setMobileThemeCategory] = useState<ThemeCategory | 'all'>('all');
  const [sizingExpanded, setSizingExpanded] = useState(false);
  const [exclusionsExpanded, setExclusionsExpanded] = useState(false);
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(
    () => config.innerSlices[0]?.id ?? null
  );
  const [editingSliceId, setEditingSliceId] = useState<string | null>(null);

  const mobileThemes = getThemesByCategory(mobileThemeCategory);
  const appsById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const activeWallpaper = WALLPAPERS.find((w) => w.id === config.wallpaperId) ?? WALLPAPERS[0];
  const activeSkin = getArcSkinConfig(config.arcSkin);
  const isPaletteOverridden = Boolean(
    activeSkin.defaultPalette && config.theme !== activeSkin.defaultPalette
  );
  const visibleMobileSkins =
    mobileSkinTab === 'games'
      ? GAME_UNIVERSE_ARC_SKINS
      : mobileSkinTab === 'apps'
        ? APP_UNIVERSE_ARC_SKINS
        : CORE_ARC_SKINS;

  const handleSelectMobileSkin = (skinItem: ArcSkinConfig) => {
    if (skinItem.defaultPalette) {
      onUpdateConfig({ arcSkin: skinItem.id, theme: skinItem.defaultPalette });
    } else {
      onUpdateConfig({ arcSkin: skinItem.id });
    }
  };

  if (!open) return null;

  const activeSelectedId = config.innerSlices.some((s) => s.id === selectedSliceId)
    ? selectedSliceId
    : config.innerSlices[0]?.id ?? null;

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
    <div
      className="absolute inset-0 z-40 flex items-end bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-label="Kinto Launcher Customization"
      data-testid="mobile-settings-sheet"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-h-[85dvh] flex flex-col rounded-t-3xl bg-[#0E141F] text-white border-t border-white/12 overflow-hidden">
        {/* Grabber */}
        <div className="pt-2.5 pb-1.5 flex justify-center">
          <span className="w-9 h-1 rounded-full bg-white/20" aria-hidden="true" />
        </div>

        {/* Compact Segmented Header */}
        <div className="flex items-center gap-2 px-4 pb-3 border-b border-white/[0.08]">
          <div
            className="flex-1 grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.06]"
            role="tablist"
            aria-label="Settings sections"
          >
            {(
              [
                { id: 'look', label: 'Look' },
                { id: 'handle', label: 'Edge & Feel' },
                { id: 'rings', label: 'Slices' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={sheetTab === tab.id}
                data-testid={`mobile-settings-tab-${tab.id}`}
                onClick={() => setSheetTab(tab.id)}
                className={`min-h-[36px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  sheetTab === tab.id
                    ? 'bg-white text-[#111827]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customization sheet"
            className="w-10 h-10 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 shrink-0"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* TAB 1: LOOK */}
        {sheetTab === 'look' && (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Pinned Compact Live Arc Preview */}
            <div
              className="px-4 pt-3 pb-2.5 border-b border-white/[0.08] bg-[#0B101A] shrink-0"
              data-testid="mobile-look-live-arc-preview"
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

            {/* Scrollable Look Controls */}
            <div className="flex-1 overflow-y-auto sensu-scroll px-4 py-4 space-y-5">
              {/* Group 1: Arc Architecture (2 Spatial Geometries) & Opening Motion */}
              <section className="space-y-2" data-testid="mobile-arc-architecture-section">
                <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  Arc Architecture
                </div>
                <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] divide-y divide-white/[0.07]">
                  <div className="p-3 grid grid-cols-2 gap-2">
                    {EDGE_CONTROL_STYLES.map((st) => {
                      const active = config.edgeControlStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          data-testid={`mobile-arc-style-${st.id}`}
                          aria-pressed={active}
                          onClick={() => onUpdateConfig({ edgeControlStyle: st.id })}
                          className={`min-h-[48px] px-3 py-2 rounded-xl text-left transition-colors ${
                            active
                              ? 'bg-[#9EC5FE] text-[#0B1D36]'
                              : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.09]'
                          }`}
                        >
                          <div className="text-xs font-semibold leading-tight truncate">
                            {st.label}
                          </div>
                          <div
                            className={`text-[10.5px] mt-0.5 truncate ${
                              active ? 'text-[#0B1D36]/75' : 'text-slate-400'
                            }`}
                          >
                            {st.shortSub}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">Opening Motion</span>
                      <span className="text-[11px] text-slate-400 capitalize">
                        {config.motionStyle}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white/[0.05]">
                      {MOBILE_MOTION_OPTIONS.map((m) => {
                        const active = config.motionStyle === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onUpdateConfig({ motionStyle: m.id })}
                            className={`min-h-[34px] text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                              active ? 'bg-white text-[#111827]' : 'text-slate-300'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* Group: Arc Size (KinSys 1.4.0 — range widened to 150%
                  and moved here, into the sheet people actually use) */}
              <section className="space-y-2" data-testid="mobile-arc-size-section">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Arc Size
                  </span>
                </div>
                <div className="rounded-2xl bg-white/[0.04] border border-white/8 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">Pie Size</span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {Math.round(config.pieScale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={85}
                    max={150}
                    value={Math.round(config.pieScale * 100)}
                    onChange={(e) =>
                      onUpdateConfig({ pieScale: Number(e.target.value) / 100 })
                    }
                    className="w-full sensu-range"
                    aria-label="Pie size"
                  />
                  <p className="text-[10.5px] text-slate-400 leading-snug">
                    Up to 150% — Sensu&apos;s reach, and past it.
                  </p>
                </div>
              </section>

              {/* Group: Weather (KinSys 1.4.0 — real local weather, made
                  visible; the user owns its look from here) */}
              <section className="space-y-2" data-testid="mobile-weather-section">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Weather
                  </span>
                  <button
                    type="button"
                    aria-pressed={config.weatherEnabled}
                    onClick={() => onUpdateConfig({ weatherEnabled: !config.weatherEnabled })}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      config.weatherEnabled
                        ? 'bg-white text-[#111827]'
                        : 'bg-white/[0.07] text-slate-300'
                    }`}
                  >
                    {config.weatherEnabled ? 'On' : 'Off'}
                  </button>
                </div>
                {config.weatherEnabled && (
                  <div className="rounded-2xl bg-white/[0.04] border border-white/8 p-3 space-y-3">
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-slate-200">Look</div>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.05]">
                        {(
                          [
                            { id: 'contained', label: 'Around the clock' },
                            { id: 'ambient', label: 'Full screen' },
                          ] as const
                        ).map((opt) => {
                          const active = config.weatherStyle === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => onUpdateConfig({ weatherStyle: opt.id })}
                              className={`min-h-[34px] text-[11px] font-semibold rounded-lg transition-colors ${
                                active ? 'bg-white text-[#111827]' : 'text-slate-300'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200">Intensity</span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {Math.round(config.weatherIntensity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={Math.round(config.weatherIntensity * 100)}
                        onChange={(e) =>
                          onUpdateConfig({ weatherIntensity: Number(e.target.value) / 100 })
                        }
                        className="w-full sensu-range"
                        aria-label="Weather intensity"
                      />
                    </div>
                    <p className="text-[10.5px] text-slate-400 leading-snug">
                      Live conditions for where you are — rain, snow, sun and
                      storms rendered over your wallpaper.
                    </p>
                  </div>
                )}
              </section>

              {/* Group 2: Arc Skin (Core 6 + Games 7 + Apps 2) */}
              <section className="space-y-2" data-testid="mobile-arc-skins-section">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Arc Skin
                  </span>
                  <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.07]">
                    <button
                      type="button"
                      data-testid="mobile-skin-tab-core"
                      onClick={() => setMobileSkinTab('core')}
                      className={`px-2 py-1 text-[10.5px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        mobileSkinTab === 'core'
                          ? 'bg-white text-[#111827]'
                          : 'text-slate-300'
                      }`}
                    >
                      Core ({CORE_ARC_SKINS.length})
                    </button>
                    <button
                      type="button"
                      data-testid="mobile-skin-tab-games"
                      onClick={() => setMobileSkinTab('games')}
                      className={`px-2 py-1 text-[10.5px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        mobileSkinTab === 'games'
                          ? 'bg-white text-[#111827]'
                          : 'text-slate-300'
                      }`}
                    >
                      Games ({GAME_UNIVERSE_ARC_SKINS.length})
                    </button>
                    <button
                      type="button"
                      data-testid="mobile-skin-tab-apps"
                      onClick={() => setMobileSkinTab('apps')}
                      className={`px-2 py-1 text-[10.5px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        mobileSkinTab === 'apps'
                          ? 'bg-white text-[#111827]'
                          : 'text-slate-300'
                      }`}
                    >
                      Apps ({APP_UNIVERSE_ARC_SKINS.length})
                    </button>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] p-2.5 grid grid-cols-2 gap-1.5">
                  {visibleMobileSkins.map((skinItem) => {
                    const active = config.arcSkin === skinItem.id;
                    const paletteMeta = skinItem.defaultPalette
                      ? getVaneThemeMeta(skinItem.defaultPalette)
                      : null;
                    return (
                      <button
                        key={skinItem.id}
                        type="button"
                        data-testid={`mobile-arc-skin-${skinItem.id}`}
                        aria-pressed={active}
                        onClick={() => handleSelectMobileSkin(skinItem)}
                        className={`min-h-[48px] px-2.5 py-2 rounded-xl text-left transition-colors ${
                          active
                            ? 'bg-white text-[#0B111C]'
                            : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.09]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold leading-tight truncate">
                            {skinItem.name}
                          </span>
                          {paletteMeta && (
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/25"
                              style={{ backgroundColor: paletteMeta.accent }}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <div
                          className={`text-[10px] mt-0.5 truncate ${
                            active ? 'text-[#4B5563]' : 'text-slate-400'
                          }`}
                        >
                          {skinItem.category === 'universe'
                            ? skinItem.inspiration
                            : skinItem.sliderTrackStyle.replace('-', ' ')}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Group 3: Color Palette (Optional Override) */}
              <section className="space-y-2" data-testid="mobile-color-palette-section">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 truncate">
                      Color Palette
                    </span>
                    {isPaletteOverridden && activeSkin.defaultPalette && (
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ theme: activeSkin.defaultPalette })}
                        className="text-[10px] font-semibold text-[#9EC5FE] shrink-0"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.07] shrink-0">
                    {MOBILE_THEME_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMobileThemeCategory(tab.id)}
                        className={`px-2 py-1 text-[10.5px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                          mobileThemeCategory === tab.id
                            ? 'bg-white text-[#111827]'
                            : 'text-slate-300'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] p-3 grid grid-cols-2 gap-2">
                  {mobileThemes.map((t) => {
                    const active = config.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        data-testid={`mobile-palette-${t.id}`}
                        aria-pressed={active}
                        onClick={() => onUpdateConfig({ theme: t.id })}
                        className={`min-h-[48px] px-2.5 py-2 rounded-xl text-left transition-colors ${
                          active
                            ? 'bg-white text-[#111827]'
                            : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.09]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold truncate">{t.label}</span>
                          <span
                            className="inline-flex items-center gap-1 shrink-0"
                            aria-hidden="true"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: t.swatch }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: t.accent }}
                            />
                          </span>
                        </div>
                        <div
                          className={`text-[10px] mt-0.5 truncate ${
                            active ? 'text-[#4B5563]' : 'text-slate-400'
                          }`}
                        >
                          {t.inspiration}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

            {/* Group 3: Kinto Aura */}
            <section className="space-y-2">
              <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Kinto Aura
              </div>
              <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] divide-y divide-white/[0.07]">
                <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">Opalescent Orb</div>
                    <div className="text-[11px] text-slate-400">
                      Tap for brief · Hold to bloom anchors
                    </div>
                  </div>
                  <DarkSwitch
                    checked={config.artifactEnabled}
                    label="Toggle home screen Aura orb"
                    onToggle={() => onUpdateConfig({ artifactEnabled: !config.artifactEnabled })}
                  />
                </div>

                {config.artifactEnabled && (
                  <>
                    <div className="px-3.5 py-3 space-y-2">
                      <div className="text-[11px] font-medium text-slate-400">Home Placement</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {PLACEMENT_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onUpdateConfig({ artifactPlacement: opt.id, artifactEnabled: true })
                            }
                            className={`min-h-[38px] px-2.5 text-xs font-semibold rounded-xl transition-colors ${
                              config.artifactPlacement === opt.id
                                ? 'bg-[#9EC5FE] text-[#0B1D36]'
                                : 'bg-white/[0.06] text-slate-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="px-3.5 py-3 space-y-2">
                      <div className="text-[11px] font-medium text-slate-400">Optical Spectrum</div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          ...VIDEO_CHROMATIC_PHASES.filter((p) => p.id === 'opal-pearl'),
                          ...VIDEO_CHROMATIC_PHASES.filter((p) => p.id !== 'opal-pearl'),
                        ].map((phase) => (
                          <button
                            key={phase.id}
                            type="button"
                            onClick={() =>
                              onUpdateConfig({ artifactPalette: phase.id as ArtifactPaletteMode })
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                              config.artifactPalette === phase.id
                                ? 'bg-white text-[#111827]'
                                : 'bg-white/[0.06] text-slate-200'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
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
                        ))}
                        <button
                          type="button"
                          onClick={() => onUpdateConfig({ artifactPalette: 'video-cycle' })}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                            config.artifactPalette === 'video-cycle'
                              ? 'bg-white text-[#111827]'
                              : 'bg-white/[0.06] text-slate-200'
                          }`}
                        >
                          Aurora Cycle
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Group 4: Wallpaper */}
            <section className="space-y-2">
              <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Wallpaper
              </div>
              <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] p-3 grid grid-cols-4 gap-2">
                {WALLPAPERS.map((wp) => (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => onUpdateConfig({ wallpaperId: wp.id })}
                    className={`aspect-[9/14] rounded-xl overflow-hidden border-2 transition-colors ${
                      config.wallpaperId === wp.id ? 'border-[#9EC5FE]' : 'border-transparent'
                    }`}
                  >
                    <img
                      src={wp.imageUrl}
                      alt={wp.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: EDGE & FEEL */}
        {sheetTab === 'handle' && (
          <div className="flex-1 overflow-y-auto sensu-scroll px-4 py-4 space-y-5">
            {/* Group 1: Edge Trigger */}
            <section className="space-y-2">
              <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Edge Trigger
              </div>
              <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] divide-y divide-white/[0.07]">
                {isNativeShell() && <ArcOverlayPermission />}
                <div className="p-3 space-y-2">
                  <div className="text-xs font-medium text-slate-200">Swipe Side</div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.05]">
                    {(['right', 'left', 'both'] as Handedness[]).map((edge) => (
                      <button
                        key={edge}
                        type="button"
                        onClick={() => onUpdateConfig({ handedness: edge })}
                        className={`min-h-[36px] px-2 text-xs font-semibold rounded-lg capitalize transition-colors ${
                          config.handedness === edge
                            ? 'bg-[#9EC5FE] text-[#0B1D36]'
                            : 'text-slate-300'
                        }`}
                      >
                        {edge}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 space-y-2">
                  <div className="text-xs font-medium text-slate-200">Resting Handle</div>
                  <div className="grid grid-cols-4 gap-2">
                    {ALL_SHAPES.map((s) => {
                      const active = config.handleShape === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onUpdateConfig({ handleShape: s.id })}
                          className={`relative h-14 rounded-xl bg-white/[0.04] border overflow-hidden flex flex-col justify-end p-1.5 text-left transition-colors ${
                            active ? 'border-[#9EC5FE] bg-[#9EC5FE]/10' : 'border-white/10'
                          }`}
                        >
                          <EdgeHandleVisual
                            shape={s.id}
                            edge="right"
                            lengthPx={30}
                            thicknessPx={4}
                            opacity={0.9}
                            accentColor={active ? '#9EC5FE' : '#CBD5E1'}
                          />
                          <span className="text-[10px] font-medium text-slate-200">{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Group 2: Gesture Timing & Sensors */}
            <section className="space-y-2">
              <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Gesture Sensors
              </div>
              <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] divide-y divide-white/[0.07]">
                <div className="px-3.5 py-3 space-y-2">
                  <div className="flex justify-between text-xs tabular-nums">
                    <label htmlFor="mobile-subring-dwell" className="font-medium text-slate-100">
                      Sub-Ring Dwell Delay
                    </label>
                    <span
                      className="font-mono text-[#9EC5FE]"
                      data-testid="mobile-subring-dwell-value"
                    >
                      {config.subRingDwellMs} ms
                    </span>
                  </div>
                  <input
                    id="mobile-subring-dwell"
                    data-testid="mobile-subring-dwell-slider"
                    type="range"
                    min={300}
                    max={1500}
                    step={50}
                    value={config.subRingDwellMs}
                    onChange={(e) => onUpdateConfig({ subRingDwellMs: Number(e.target.value) })}
                    className="w-full accent-[#9EC5FE]"
                  />
                  <div className="text-[11px] text-slate-400">
                    Hold over Work, Media, or Recents to open
                  </div>
                </div>

                <div className="px-3.5 py-3 space-y-2.5">
                  <div className="flex justify-between text-xs tabular-nums">
                    <label htmlFor="mobile-quick-action-arm" className="font-medium text-slate-100">
                      Quick-Action Push Sensitivity
                    </label>
                    <span
                      className="font-mono text-[#9EC5FE]"
                      data-testid="mobile-quick-action-arm-value"
                    >
                      {config.quickActionArmMs} ms
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.05]">
                    {QUICK_ACTION_SENSITIVITY_PRESETS.map((preset) => {
                      const active = Math.abs(config.quickActionArmMs - preset.ms) <= 15;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={active}
                          data-testid={`mobile-push-sensitivity-${preset.id}`}
                          onClick={() => onUpdateConfig({ quickActionArmMs: preset.ms })}
                          className={`min-h-[34px] px-2 text-[11px] font-semibold rounded-lg transition-colors ${
                            active ? 'bg-[#9EC5FE] text-[#0B1D36]' : 'text-slate-300'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    id="mobile-quick-action-arm"
                    data-testid="mobile-quick-action-arm-slider"
                    type="range"
                    min={120}
                    max={400}
                    step={10}
                    value={config.quickActionArmMs}
                    onChange={(e) => onUpdateConfig({ quickActionArmMs: Number(e.target.value) })}
                    className="w-full accent-[#9EC5FE]"
                  />
                  <div className="text-[11px] text-slate-400">
                    Brief pause before pushing outward arms app Quick Actions
                  </div>
                </div>
              </div>
            </section>

            {/* Group 3: Collapsible Handle & Center Sizing */}
            <section className="space-y-2">
              <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] overflow-hidden">
                <button
                  type="button"
                  aria-expanded={sizingExpanded}
                  data-testid="mobile-sizing-disclosure"
                  onClick={() => setSizingExpanded((v) => !v)}
                  className="w-full min-h-[50px] px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">Handle &amp; Center Size</div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                      {config.handleLengthPx}dp · {config.handleVerticalPct}% pos ·{' '}
                      {config.handleOpacityPct}% opacity
                    </div>
                  </div>
                  <ChevronDown
                    size={16}
                    className={`text-slate-400 transition-transform shrink-0 ${
                      sizingExpanded ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {sizingExpanded && (
                  <div className="px-3.5 py-3.5 border-t border-white/[0.07] space-y-3.5">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-300 tabular-nums">
                        <label htmlFor="mobile-handle-len">Tab Height</label>
                        <span className="font-mono">{config.handleLengthPx} dp</span>
                      </div>
                      <input
                        id="mobile-handle-len"
                        type="range"
                        min={36}
                        max={220}
                        value={config.handleLengthPx}
                        onChange={(e) => onUpdateConfig({ handleLengthPx: Number(e.target.value) })}
                        className="w-full accent-[#9EC5FE]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-300 tabular-nums">
                        <label htmlFor="mobile-handle-thick">Tab Thickness</label>
                        <span className="font-mono">{config.handleThicknessPx} dp</span>
                      </div>
                      <input
                        id="mobile-handle-thick"
                        type="range"
                        min={1}
                        max={14}
                        value={config.handleThicknessPx}
                        onChange={(e) =>
                          onUpdateConfig({ handleThicknessPx: Number(e.target.value) })
                        }
                        className="w-full accent-[#9EC5FE]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-300 tabular-nums">
                        <label htmlFor="mobile-handle-pos">Vertical Position</label>
                        <span className="font-mono">{config.handleVerticalPct}%</span>
                      </div>
                      <input
                        id="mobile-handle-pos"
                        type="range"
                        min={18}
                        max={84}
                        value={config.handleVerticalPct}
                        onChange={(e) =>
                          onUpdateConfig({ handleVerticalPct: Number(e.target.value) })
                        }
                        className="w-full accent-[#9EC5FE]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-300 tabular-nums">
                        <label htmlFor="mobile-handle-opacity">Tab Opacity</label>
                        <span className="font-mono">
                          {config.handleOpacityPct === 0
                            ? '0% (Hidden)'
                            : `${config.handleOpacityPct}%`}
                        </span>
                      </div>
                      <input
                        id="mobile-handle-opacity"
                        type="range"
                        min={0}
                        max={100}
                        value={config.handleOpacityPct}
                        onChange={(e) =>
                          onUpdateConfig({ handleOpacityPct: Number(e.target.value) })
                        }
                        className="w-full accent-[#9EC5FE]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-300 tabular-nums">
                        <label htmlFor="mobile-deadzone">Center Hole</label>
                        <span className="font-mono">{config.deadZonePx} dp</span>
                      </div>
                      <input
                        id="mobile-deadzone"
                        type="range"
                        min={34}
                        max={62}
                        value={config.deadZonePx}
                        onChange={(e) => onUpdateConfig({ deadZonePx: Number(e.target.value) })}
                        className="w-full accent-[#9EC5FE]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Group 4: Overlay Rules */}
            <section className="space-y-2">
              <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Overlay Rules
              </div>
              <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] divide-y divide-white/[0.07]">
                <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100">Active Over Settings</div>
                    <div className="text-[11px] text-slate-400">
                      Keep edge tab live on top of Settings
                    </div>
                  </div>
                  <DarkSwitch
                    checked={!config.hideEdgeInSettings}
                    label="Toggle active over Settings"
                    onToggle={() =>
                      onUpdateConfig({ hideEdgeInSettings: !config.hideEdgeInSettings })
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100">Auto-Hide in Games</div>
                    <div className="text-[11px] text-slate-400">
                      Prevents accidental edge swipes while gaming
                    </div>
                  </div>
                  <DarkSwitch
                    checked={config.hideEdgeInGames}
                    label="Toggle auto-hide in Games"
                    onToggle={() => onUpdateConfig({ hideEdgeInGames: !config.hideEdgeInGames })}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100">
                      Auto-Hide in Video &amp; Camera
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Pause during fullscreen capture or playback
                    </div>
                  </div>
                  <DarkSwitch
                    checked={config.hideEdgeInFullscreenMedia}
                    label="Toggle auto-hide in fullscreen media"
                    onToggle={() =>
                      onUpdateConfig({
                        hideEdgeInFullscreenMedia: !config.hideEdgeInFullscreenMedia,
                      })
                    }
                  />
                </div>

                {/* Collapsible Per-App Exclusions */}
                <div>
                  <div className="flex items-center justify-between gap-2 px-3.5 py-3">
                    <button
                      type="button"
                      aria-expanded={exclusionsExpanded}
                      onClick={() => setExclusionsExpanded((v) => !v)}
                      className="flex-1 flex items-center gap-2 text-left min-w-0"
                    >
                      <span className="text-xs font-medium text-slate-100">
                        Paused Apps · {config.excludedAppIds.length}
                      </span>
                      <ChevronDown
                        size={14}
                        className={`text-slate-400 transition-transform ${
                          exclusionsExpanded ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {gameApp && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onLaunchApp(gameApp);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9EC5FE] shrink-0"
                      >
                        <Gamepad2 size={12} aria-hidden="true" />
                        <span>Test Game</span>
                      </button>
                    )}
                  </div>

                  {exclusionsExpanded && (
                    <div className="px-3.5 pb-3 flex flex-wrap gap-1.5">
                      {apps
                        .filter((a) => QUICK_EXCLUSION_APP_IDS.includes(a.id))
                        .map((app) => {
                          const excluded = config.excludedAppIds.includes(app.id);
                          return (
                            <button
                              key={app.id}
                              type="button"
                              aria-pressed={excluded}
                              onClick={() => toggleExcludedApp(app.id)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                                excluded
                                  ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
                                  : 'bg-white/[0.05] text-slate-300 border-white/10'
                              }`}
                            >
                              {excluded ? `Paused · ${app.label}` : app.label}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: SLICES */}
        {sheetTab === 'rings' && (
          <div className="flex-1 overflow-y-auto sensu-scroll px-4 py-4 space-y-5">
            {/* Compact Live Right-Edge Arc Preview */}
            <SlicesArcPreview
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
              selectedSliceId={activeSelectedId}
              onSelectSlice={(id) => setSelectedSliceId(id)}
              onEditSelectedSlice={(id) => {
                setSelectedSliceId(id);
                setEditingSliceId((cur) => (cur === id ? null : id));
              }}
              compact
            />

            {/* Group 1: Inner Pie Slices */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  Inner Slices · {config.innerSlices.length}/{MAX_INNER_SLICES}
                </span>
                <button
                  type="button"
                  disabled={config.innerSlices.length >= MAX_INNER_SLICES}
                  onClick={() => {
                    const id = onAddInnerSlice();
                    if (id) {
                      setSelectedSliceId(id);
                      setEditingSliceId(id);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#9EC5FE] text-[#0B1D36] text-[11px] font-semibold disabled:opacity-40"
                >
                  <Plus size={12} aria-hidden="true" />
                  <span>Add Slice</span>
                </button>
              </div>

              <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] divide-y divide-white/[0.07] overflow-hidden">
                {config.innerSlices.map((spec, idx) => {
                  const resolved = ring1Slices[idx];
                  const isSelected = spec.id === activeSelectedId;
                  const isEditing = spec.id === editingSliceId;
                  const app = resolved?.appId ? appsById.get(resolved.appId) : undefined;
                  const secondaryLabel = getSecondaryActionLabel(spec.secondaryAction);

                  return (
                    <div
                      key={spec.id}
                      className={isSelected ? 'bg-[#9EC5FE]/[0.09]' : 'bg-transparent'}
                    >
                      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedSliceId(spec.id)}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                        >
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            0{idx + 1}
                          </span>
                          {app ? (
                            <AppIconGlyph app={app} size={22} />
                          ) : resolved ? (
                            <SliceSymbol
                              iconType={resolved.iconType}
                              size={14}
                              color={resolved.isAuraSmart ? '#BAE6FD' : '#E2E8F0'}
                            />
                          ) : null}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {resolved?.label ?? spec.id}
                            </div>
                            <div className="text-[10.5px] text-slate-400 truncate">
                              {describeInnerSliceKind(spec)}
                              {secondaryLabel ? ` · Hold: ${secondaryLabel}` : ''}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              setSelectedSliceId(spec.id);
                              onMoveInnerSlice(idx, 'up');
                            }}
                            aria-label={`Move ${resolved?.label ?? 'slice'} up`}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10 disabled:opacity-25"
                          >
                            <ArrowUp size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === config.innerSlices.length - 1}
                            onClick={() => {
                              setSelectedSliceId(spec.id);
                              onMoveInnerSlice(idx, 'down');
                            }}
                            aria-label={`Move ${resolved?.label ?? 'slice'} down`}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10 disabled:opacity-25"
                          >
                            <ArrowDown size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSliceId(spec.id);
                              setEditingSliceId((cur) => (cur === spec.id ? null : spec.id));
                            }}
                            aria-label={`Edit ${resolved?.label ?? 'slice'}`}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-sky-300 hover:bg-white/10"
                          >
                            <Pencil size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={config.innerSlices.length <= 1}
                            onClick={() => onRemoveInnerSlice(spec.id)}
                            aria-label={`Remove ${resolved?.label ?? 'slice'}`}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-white/10 disabled:opacity-25"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="text-[#111827] border-t border-white/10">
                          <SliceRowEditor
                            spec={spec}
                            apps={apps}
                            shizukuConnected={config.shizukuConnected}
                            workRingAppIds={config.workRingAppIds}
                            mediaRingAppIds={config.mediaRingAppIds}
                            onChangeSpec={(patch) => onUpdateInnerSlice(spec.id, patch)}
                            onToggleAppInSubRing={onToggleAppInRing}
                            onRequireShizukuSetup={(actionId) =>
                              onRequireShizukuForSlice(spec.id, actionId)
                            }
                            onClose={() => setEditingSliceId(null)}
                            liveAuraSubtitle={resolved?.isAuraSmart ? resolved.subtitle : undefined}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Group 2: Around the Pie (Outer Ring + Sliders + Shizuku) */}
            <section className="space-y-2">
              <div className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Around the Pie
              </div>
              <div className="rounded-2xl bg-white/[0.045] border border-white/[0.08] divide-y divide-white/[0.07]">
                {/* Outer Ring Toggle */}
                <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">Outer Quick-Actions Ring</div>
                    <div className="text-[11px] text-slate-400">
                      Perimeter quick toggles around Ring 1
                    </div>
                  </div>
                  <DarkSwitch
                    checked={config.outerRingEnabled}
                    label="Toggle Outer Quick-Actions Ring"
                    onToggle={() =>
                      onUpdateConfig({ outerRingEnabled: !config.outerRingEnabled })
                    }
                  />
                </div>

                {/* Curved Sliders */}
                <div className="px-3.5 py-3 space-y-2">
                  <div className="text-xs font-medium text-slate-200">Curved Sliders</div>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white/[0.05]">
                    {SLIDER_MODE_OPTIONS.map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => onUpdateConfig({ sliderMode: mode.id })}
                        className={`min-h-[34px] px-1.5 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          config.sliderMode === mode.id
                            ? 'bg-white text-[#111827]'
                            : 'text-slate-300'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Shizuku Power Actions & Scenes */}
                <div className="px-3.5 py-3 space-y-3" data-testid="mobile-shizuku-section">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Zap
                        size={13}
                        className="text-amber-300 fill-amber-300 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-white truncate">
                        Shizuku Power Actions
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="mobile-shizuku-status-toggle"
                      aria-pressed={config.shizukuConnected}
                      onClick={onToggleShizukuConnected}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                        config.shizukuConnected
                          ? 'bg-emerald-400/18 text-emerald-200 border-emerald-400/40'
                          : 'bg-amber-400/14 text-amber-200 border-amber-300/35'
                      }`}
                    >
                      <Zap size={10} aria-hidden="true" />
                      <span>{config.shizukuConnected ? 'Connected' : 'Not Connected'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {SHIZUKU_POWER_ACTIONS.map((item) => {
                      const inOuter = config.outerRingActionIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`mobile-shizuku-action-${item.id}`}
                          onClick={() => onTapShizukuAction(item.id)}
                          className={`min-h-[38px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-left transition-colors ${
                            config.shizukuConnected && inOuter
                              ? 'bg-sky-400/18 border-sky-300/55 text-white'
                              : 'bg-white/[0.04] border-white/[0.08] text-slate-200'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <SliceSymbol
                              iconType={item.iconType}
                              size={13}
                              color={config.shizukuConnected && inOuter ? '#BAE6FD' : '#CBD5E1'}
                            />
                            <span className="text-[11px] font-medium truncate">
                              {item.shortLabel}
                            </span>
                          </span>
                          {config.shizukuConnected && inOuter && (
                            <Check size={12} className="text-sky-300 shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {CONTEXT_SCENES.map((scene) => (
                      <button
                        key={scene.id}
                        type="button"
                        onClick={() => onRunContextScene(scene.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-[10.5px] font-semibold text-slate-200"
                      >
                        <Play size={10} aria-hidden="true" />
                        <span>{scene.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Calm Compact Footer */}
        <div className="px-4 py-3 border-t border-white/[0.08] flex items-center gap-2">
          <button
            type="button"
            onClick={onResetDefaults}
            aria-label="Reset defaults"
            className="inline-flex items-center justify-center gap-1.5 px-3 h-11 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-slate-200 shrink-0"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartPractice();
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 h-11 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-slate-100 shrink-0"
          >
            <Play size={13} aria-hidden="true" />
            <span>Practice</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-[#9EC5FE] text-xs font-semibold text-[#0B1D36]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
