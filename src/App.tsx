/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_LAUNCHER_CONFIG,
  INSTALLED_APPS,
  MEDIA_TRACKS,
  WALLPAPERS,
} from './data/apps';
import type {
  AnchorEdge,
  DeviceRuntimeState,
  InstalledApp,
  LauncherConfig,
  RingTarget,
  StudioTab,
} from './types/launcher';
import {
  buildOuterQuickSlices,
  buildPrimaryPieSlices,
  moveAppInRing,
  pinAppToRing,
  recordRecentApp,
  sanitizeStoredConfig,
  toggleAppInRing,
} from './utils/launcherState';
import {
  CONTEXT_SCENES,
  type ContextSceneId,
  type OuterActionId,
  type ShizukuActionId,
  executeContextSceneActions,
  executeShizukuPowerAction,
  getShizukuActionMeta,
  toggleOuterRingAction,
  toggleShizukuActionInScene,
} from './utils/shizukuBridge';
import type { CSSProperties } from 'react';
import { getArcSkinConfig } from './utils/arcSkins';
import {
  getArcThemeCssVars,
  getVaneStyleMeta,
  getVaneThemeMeta,
  getVaneThemePalette,
} from './utils/vaneThemes';
import {
  type InnerSliceSpec,
  addInnerSlice,
  moveInnerSlice,
  removeInnerSlice,
  reorderInnerSlices,
  updateInnerSlice,
} from './utils/slicesArchitect';
import type { ShieldTier } from './utils/auraOrbital';
import {
  type KintoIncomingSource,
  type KintoInfomaticStore,
  applyParsedIncomingItem,
  createInitialInfomaticStore,
  getTopPriorityItem,
  parseIncomingWithKintoAI,
} from './utils/kintoAIBridge';
import { AndroidPhoneStage } from './components/AndroidPhoneStage';
import { AppearancePanel } from './components/AppearancePanel';
import { KotlinSourcePanel } from './components/KotlinSourcePanel';
import { MobileSettingsSheet } from './components/MobileSettingsSheet';
import { RingEditorPanel } from './components/RingEditorPanel';
import { StudioHomePanel } from './components/StudioHomePanel';

const STORAGE_KEY = 'sensu_launcher_config_v3';
const LEGACY_STORAGE_KEY = 'sensu_launcher_config_v2';

function loadInitialConfig(): LauncherConfig {
  if (typeof window === 'undefined') return DEFAULT_LAUNCHER_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return sanitizeStoredConfig(JSON.parse(raw));
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = sanitizeStoredConfig(JSON.parse(legacy));
      return {
        ...parsed,
        edgeControlStyle: DEFAULT_LAUNCHER_CONFIG.edgeControlStyle,
        handleShape: DEFAULT_LAUNCHER_CONFIG.handleShape,
      };
    }
    return DEFAULT_LAUNCHER_CONFIG;
  } catch {
    return DEFAULT_LAUNCHER_CONFIG;
  }
}

const NAV_ITEMS: { id: StudioTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'rings', label: 'Ring Editor' },
  { id: 'appearance', label: 'Look & Aura' },
  { id: 'kotlin', label: 'Kotlin Source' },
];

function useIsStudioLayout(): boolean {
  const [isStudio, setIsStudio] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsStudio(e.matches);
    setIsStudio(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isStudio;
}

export default function App() {
  const isStudioLayout = useIsStudioLayout();
  const [config, setConfig] = useState<LauncherConfig>(loadInitialConfig);
  const [activeTab, setActiveTab] = useState<StudioTab>('home');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [practiceMode, setPracticeMode] = useState(false);

  const [runtime, setRuntime] = useState<DeviceRuntimeState>({
    brightness: 0.88,
    volume: 0.64,
    flashlightOn: false,
    dndEnabled: true,
    autoRotateEnabled: true,
    wifiEnabled: true,
    bluetoothEnabled: true,
    mobileDataEnabled: true,
    darkThemeEnabled: true,
    batterySaverEnabled: false,
    screenLocked: false,
    assistantOpen: false,
    recentAppIds: ['music', 'notes', 'maps', 'calendar'],
    isPlaying: true,
    trackIndex: 0,
    trackProgressSec: 74,
  });

  const [activeApp, setActiveApp] = useState<InstalledApp | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fanSignal, setFanSignal] = useState<{ nonce: number; edge: AnchorEdge } | null>(null);
  const [shizukuSetupOpen, setShizukuSetupOpen] = useState(false);
  const [pendingShizukuRequest, setPendingShizukuRequest] = useState<
    | { kind: 'assign'; actionId: ShizukuActionId }
    | { kind: 'assign-slice'; sliceId: string; actionId: ShizukuActionId }
    | { kind: 'execute'; actionId: ShizukuActionId }
    | { kind: 'scene'; sceneId: ContextSceneId }
    | null
  >(null);
  const [shizukuStatusPill, setShizukuStatusPill] = useState<string | null>(null);
  const shizukuPillTimerRef = useRef<number | null>(null);

  // Live Kinto AI Infomatic Parser Store & Shield Tier (synced across AURA, Vane Smart Slice & Simulator)
  const [shieldTier, setShieldTier] = useState<ShieldTier>('free');
  const [infomaticStore, setInfomaticStore] = useState<KintoInfomaticStore>(
    createInitialInfomaticStore
  );
  const [isParsingIncoming, setIsParsingIncoming] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const showShizukuStatusPill = (message: string) => {
    setShizukuStatusPill(message);
    if (shizukuPillTimerRef.current !== null) {
      window.clearTimeout(shizukuPillTimerRef.current);
    }
    shizukuPillTimerRef.current = window.setTimeout(() => {
      setShizukuStatusPill(null);
      shizukuPillTimerRef.current = null;
    }, 2600);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }, [config]);

  useEffect(() => {
    if (!runtime.isPlaying) return;
    const timer = window.setInterval(() => {
      setRuntime((prev) => {
        const track = MEDIA_TRACKS[prev.trackIndex % MEDIA_TRACKS.length];
        if (prev.trackProgressSec + 1 >= track.durationSec) {
          return {
            ...prev,
            trackIndex: (prev.trackIndex + 1) % MEDIA_TRACKS.length,
            trackProgressSec: 0,
          };
        }
        return { ...prev, trackProgressSec: prev.trackProgressSec + 1 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [runtime.isPlaying]);

  const wallpaper = useMemo(
    () => WALLPAPERS.find((w) => w.id === config.wallpaperId) ?? WALLPAPERS[0],
    [config.wallpaperId]
  );

  const activeThemePalette = useMemo(
    () => getVaneThemePalette(config.theme, wallpaper),
    [config.theme, wallpaper]
  );

  const rootArcThemeVars = useMemo(
    () => getArcThemeCssVars(activeThemePalette) as CSSProperties,
    [activeThemePalette]
  );

  const topAuraItem = useMemo(() => getTopPriorityItem(infomaticStore), [infomaticStore]);

  const ring1Slices = useMemo(
    () => buildPrimaryPieSlices(config, INSTALLED_APPS, runtime.recentAppIds, topAuraItem),
    [config, runtime.recentAppIds, topAuraItem]
  );

  const outerSlices = useMemo(
    () => buildOuterQuickSlices(config.outerRingActionIds),
    [config.outerRingActionIds]
  );

  const appsByIdMap = useMemo(
    () => new Map(INSTALLED_APPS.map((a) => [a.id, a])),
    []
  );

  const updateConfig = (patch: Partial<LauncherConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const resetDefaults = () => {
    setConfig({ ...DEFAULT_LAUNCHER_CONFIG });
  };

  const triggerFan = (edge?: AnchorEdge) => {
    const resolvedEdge: AnchorEdge = edge ?? (config.handedness === 'left' ? 'left' : 'right');
    setFanSignal({ nonce: Date.now() + Math.random(), edge: resolvedEdge });
  };

  const handleLaunchApp = (app: InstalledApp) => {
    setPracticeMode(false);
    setMobileSheetOpen(false);
    setActiveApp(app);
    setDrawerOpen(false);
    setRuntime((prev) => ({
      ...prev,
      assistantOpen: false,
      recentAppIds: recordRecentApp(prev.recentAppIds, app.id, 6),
    }));
  };

  const handleLaunchPreviousApp = () => {
    const targetId =
      activeApp && runtime.recentAppIds[0] === activeApp.id
        ? runtime.recentAppIds[1] ?? runtime.recentAppIds[0]
        : runtime.recentAppIds[0];
    const targetApp = INSTALLED_APPS.find((a) => a.id === targetId);
    if (targetApp) handleLaunchApp(targetApp);
  };

  const handlePinApp = (appId: string, target: RingTarget) => {
    setConfig((prev) => pinAppToRing(prev, appId, target));
  };

  const handleToggleAppInRing = (appId: string, target: RingTarget) => {
    setConfig((prev) => toggleAppInRing(prev, appId, target));
  };

  const handleMoveAppInRing = (target: RingTarget, index: number, dir: 'up' | 'down') => {
    setConfig((prev) => moveAppInRing(prev, target, index, dir));
  };

  const handleMoveInnerSlice = (index: number, dir: 'up' | 'down') => {
    setConfig((prev) => ({
      ...prev,
      innerSlices: moveInnerSlice(prev.innerSlices, index, dir),
    }));
  };

  const handleReorderInnerSlices = (fromIndex: number, toIndex: number) => {
    setConfig((prev) => ({
      ...prev,
      innerSlices: reorderInnerSlices(prev.innerSlices, fromIndex, toIndex),
    }));
  };

  const handleAddInnerSlice = (): string | null => {
    const result = addInnerSlice(config.innerSlices, {
      kind: 'system-nav',
      systemAction: 'home',
      secondaryAction: 'aura-brief',
    });
    if (result.addedId) {
      setConfig((prev) => ({ ...prev, innerSlices: result.nextSlices }));
    }
    return result.addedId;
  };

  const handleUpdateInnerSlice = (sliceId: string, patch: Partial<InnerSliceSpec>) => {
    setConfig((prev) => ({
      ...prev,
      innerSlices: updateInnerSlice(prev.innerSlices, sliceId, patch),
    }));
  };

  const handleRemoveInnerSlice = (sliceId: string) => {
    setConfig((prev) => ({
      ...prev,
      innerSlices: removeInnerSlice(prev.innerSlices, sliceId),
    }));
  };

  const handleRequireShizukuForSlice = (sliceId: string, actionId: ShizukuActionId) => {
    if (!config.shizukuConnected) {
      setPendingShizukuRequest({ kind: 'assign-slice', sliceId, actionId });
      setShizukuSetupOpen(true);
      return;
    }
    handleUpdateInnerSlice(sliceId, {
      kind: 'app-or-shizuku',
      shizukuActionId: actionId,
      appId: undefined,
    });
  };

  const handleToggleOuterRingAction = (actionId: OuterActionId) => {
    setConfig((prev) => ({
      ...prev,
      outerRingActionIds: toggleOuterRingAction(prev.outerRingActionIds, actionId),
    }));
  };

  const handleToggleSceneShizukuAction = (
    sceneId: ContextSceneId,
    actionId: ShizukuActionId
  ) => {
    if (!config.shizukuConnected) {
      setPendingShizukuRequest({ kind: 'assign', actionId });
      setShizukuSetupOpen(true);
      return;
    }
    setConfig((prev) => ({
      ...prev,
      sceneShizukuActions: toggleShizukuActionInScene(
        prev.sceneShizukuActions,
        sceneId,
        actionId
      ),
    }));
  };

  const handleToggleShizukuConnected = () => {
    setConfig((prev) => {
      const next = !prev.shizukuConnected;
      showShizukuStatusPill(next ? 'Shizuku Connected' : 'Shizuku Disconnected');
      return { ...prev, shizukuConnected: next };
    });
  };

  const runShizukuActionNow = (actionId: ShizukuActionId) => {
    const result = executeShizukuPowerAction({
      runtime,
      actionId,
      activeAppId: activeApp?.id ?? null,
      activeAppLabel: activeApp?.label ?? null,
      resolveAppLabel: (id) => appsByIdMap.get(id)?.label ?? id,
    });
    setRuntime(result.nextRuntime);
    if (result.closedActiveApp) {
      setActiveApp(null);
    }
    showShizukuStatusPill(result.confirmationText);
  };

  const runContextSceneNow = (sceneId: ContextSceneId) => {
    const scene = CONTEXT_SCENES.find((s) => s.id === sceneId) ?? CONTEXT_SCENES[0];
    const actions = config.sceneShizukuActions[sceneId] ?? scene.defaultActions;
    const result = executeContextSceneActions({
      runtime,
      sceneLabel: scene.label,
      actions,
      activeAppId: activeApp?.id ?? null,
      activeAppLabel: activeApp?.label ?? null,
      resolveAppLabel: (id) => appsByIdMap.get(id)?.label ?? id,
    });
    setRuntime(result.nextRuntime);
    if (result.closedActiveApp) {
      setActiveApp(null);
    }
    showShizukuStatusPill(result.confirmationText);
  };

  const handleTapShizukuAction = (actionId: ShizukuActionId) => {
    if (!config.shizukuConnected) {
      setPendingShizukuRequest({ kind: 'assign', actionId });
      setShizukuSetupOpen(true);
      return;
    }
    const alreadyInOuter = config.outerRingActionIds.includes(actionId);
    handleToggleOuterRingAction(actionId);
    const meta = getShizukuActionMeta(actionId);
    showShizukuStatusPill(
      alreadyInOuter ? `${meta.label} removed from Outer Ring` : `${meta.label} added to Outer Ring`
    );
  };

  const handleExecuteShizukuAction = (actionId: ShizukuActionId) => {
    if (!config.shizukuConnected) {
      setPendingShizukuRequest({ kind: 'execute', actionId });
      setShizukuSetupOpen(true);
      return;
    }
    runShizukuActionNow(actionId);
  };

  const handleRunContextScene = (sceneId: ContextSceneId) => {
    if (!config.shizukuConnected) {
      setPendingShizukuRequest({ kind: 'scene', sceneId });
      setShizukuSetupOpen(true);
      return;
    }
    runContextSceneNow(sceneId);
  };

  const handleConfirmShizukuStarted = () => {
    const pending = pendingShizukuRequest;
    setShizukuSetupOpen(false);
    setPendingShizukuRequest(null);

    setConfig((prev) => {
      if (pending?.kind === 'assign' && !prev.outerRingActionIds.includes(pending.actionId)) {
        return {
          ...prev,
          shizukuConnected: true,
          outerRingActionIds: toggleOuterRingAction(prev.outerRingActionIds, pending.actionId),
        };
      }
      if (pending?.kind === 'assign-slice') {
        return {
          ...prev,
          shizukuConnected: true,
          innerSlices: updateInnerSlice(prev.innerSlices, pending.sliceId, {
            kind: 'app-or-shizuku',
            shizukuActionId: pending.actionId,
            appId: undefined,
          }),
        };
      }
      return { ...prev, shizukuConnected: true };
    });

    if (pending?.kind === 'execute') {
      runShizukuActionNow(pending.actionId);
    } else if (pending?.kind === 'scene') {
      runContextSceneNow(pending.sceneId);
    } else if (pending?.kind === 'assign' || pending?.kind === 'assign-slice') {
      const meta = getShizukuActionMeta(pending.actionId);
      showShizukuStatusPill(`Shizuku Connected · ${meta.label} unlocked`);
    } else {
      showShizukuStatusPill('Shizuku Connected · Power Actions unlocked');
    }
  };

  const handleOpenSettingsFromPhone = () => {
    setPracticeMode(false);
    if (!isStudioLayout) {
      setMobileSheetOpen(true);
    } else {
      setActiveTab('appearance');
    }
  };

  const handleToggleCleanedOutreach = () => {
    setInfomaticStore((prev) => ({
      ...prev,
      cleanedOutreach: !prev.cleanedOutreach,
    }));
  };

  const handleSimulateIncoming = async (params: {
    text: string;
    source: KintoIncomingSource;
    sender?: string;
  }) => {
    setParseError(null);
    setIsParsingIncoming(true);
    try {
      const { parsed, model } = await parseIncomingWithKintoAI({
        text: params.text,
        source: params.source,
        sender: params.sender,
        shieldTier,
      });
      setInfomaticStore((prev) =>
        applyParsedIncomingItem(prev, parsed, {
          source: params.source,
          shieldTier,
          model,
        })
      );
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse incoming item.');
    } finally {
      setIsParsingIncoming(false);
    }
  };

  const mobileSettingsSheetEl = !isStudioLayout ? (
    <MobileSettingsSheet
      open={mobileSheetOpen}
      config={config}
      apps={INSTALLED_APPS}
      ring1Slices={ring1Slices}
      outerSlices={outerSlices}
      onUpdateConfig={updateConfig}
      onMoveInnerSlice={handleMoveInnerSlice}
      onAddInnerSlice={handleAddInnerSlice}
      onUpdateInnerSlice={handleUpdateInnerSlice}
      onRemoveInnerSlice={handleRemoveInnerSlice}
      onToggleAppInRing={handleToggleAppInRing}
      onToggleShizukuConnected={handleToggleShizukuConnected}
      onTapShizukuAction={handleTapShizukuAction}
      onRequireShizukuForSlice={handleRequireShizukuForSlice}
      onRunContextScene={handleRunContextScene}
      onStartPractice={() => {
        setActiveApp(null);
        setDrawerOpen(false);
        setPracticeMode(true);
      }}
      onLaunchApp={handleLaunchApp}
      onResetDefaults={resetDefaults}
      onClose={() => setMobileSheetOpen(false)}
    />
  ) : null;

  const phoneStage = (
    <AndroidPhoneStage
      config={config}
      wallpaper={wallpaper}
      apps={INSTALLED_APPS}
      ring1Slices={ring1Slices}
      outerSlices={outerSlices}
      runtime={runtime}
      activeApp={activeApp}
      drawerOpen={drawerOpen}
      practiceMode={practiceMode}
      fanSignal={fanSignal}
      onLaunchApp={handleLaunchApp}
      onLaunchPreviousApp={handleLaunchPreviousApp}
      onCloseApp={() => setActiveApp(null)}
      onSetDrawerOpen={(open) => {
        if (open) setMobileSheetOpen(false);
        setDrawerOpen(open);
      }}
      onExitPractice={() => setPracticeMode(false)}
      onPinApp={handlePinApp}
      onScrubBrightness={(val) => setRuntime((prev) => ({ ...prev, brightness: val }))}
      onScrubVolume={(val) => setRuntime((prev) => ({ ...prev, volume: val }))}
      onToggleFlashlight={() =>
        setRuntime((prev) => ({ ...prev, flashlightOn: !prev.flashlightOn }))
      }
      onToggleDnd={() => setRuntime((prev) => ({ ...prev, dndEnabled: !prev.dndEnabled }))}
      onToggleAutoRotate={() =>
        setRuntime((prev) => ({ ...prev, autoRotateEnabled: !prev.autoRotateEnabled }))
      }
      onExecuteShizukuAction={handleExecuteShizukuAction}
      shizukuSetupOpen={shizukuSetupOpen}
      pendingShizukuActionId={
        pendingShizukuRequest && pendingShizukuRequest.kind !== 'scene'
          ? pendingShizukuRequest.actionId
          : null
      }
      shizukuStatusPill={shizukuStatusPill}
      onConfirmShizukuStarted={handleConfirmShizukuStarted}
      onCloseShizukuSetup={() => {
        setShizukuSetupOpen(false);
        setPendingShizukuRequest(null);
      }}
      onSetScreenLocked={(locked) => setRuntime((prev) => ({ ...prev, screenLocked: locked }))}
      onSetAssistantOpen={(open) => {
        if (open) setMobileSheetOpen(false);
        setRuntime((prev) => ({ ...prev, assistantOpen: open }));
      }}
      onTogglePlay={() => setRuntime((prev) => ({ ...prev, isPlaying: !prev.isPlaying }))}
      onNextTrack={() =>
        setRuntime((prev) => ({
          ...prev,
          trackIndex: (prev.trackIndex + 1) % MEDIA_TRACKS.length,
          trackProgressSec: 0,
        }))
      }
      onPrevTrack={() =>
        setRuntime((prev) => ({
          ...prev,
          trackIndex: (prev.trackIndex - 1 + MEDIA_TRACKS.length) % MEDIA_TRACKS.length,
          trackProgressSec: 0,
        }))
      }
      onOpenSettings={handleOpenSettingsFromPhone}
      shieldTier={shieldTier}
      onSetShieldTier={setShieldTier}
      infomaticStore={infomaticStore}
      onToggleCleanedOutreach={handleToggleCleanedOutreach}
      isParsingIncoming={isParsingIncoming}
      parseError={parseError}
      onSimulateIncoming={handleSimulateIncoming}
      showMobileSettingsButton={!isStudioLayout}
      mobileSettingsOpen={!isStudioLayout && mobileSheetOpen}
      mobileSettingsOverlay={mobileSettingsSheetEl}
    />
  );

  // Full-bleed native Android launcher on phone screens (< 768px)
  if (!isStudioLayout) {
    return (
      <div
        data-testid="arc-app-root"
        data-arc-theme={config.theme}
        style={rootArcThemeVars}
        className="w-full h-[100dvh] bg-[#0B0D12] overflow-hidden"
      >
        <main className="w-full h-full">{phoneStage}</main>
      </div>
    );
  }

  return (
    <div
      data-testid="arc-app-root"
      data-arc-theme={config.theme}
      style={rootArcThemeVars}
      className="min-h-screen bg-[#F4F5F7] text-[#111827] flex flex-col"
    >
      {/* Responsive Top Bar (Strict 3-Zone Contract) */}
      <header className="flex items-center justify-between gap-4 lg:gap-8 px-4 md:px-6 lg:px-8 h-14 lg:h-16 bg-white border-b border-[#E4E7EC] sticky top-0 z-30">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('home');
          }}
          className="font-display text-sm lg:text-base font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
        >
          Kinto
        </a>

        <nav
          aria-label="Studio sections"
          className="flex items-center gap-4 md:gap-5 lg:gap-7 text-xs lg:text-sm font-medium text-[#4B5563] overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'text-[#111827] border-[#D94826] font-semibold'
                    : 'border-transparent hover:text-[#111827]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => triggerFan()}
            className="px-3.5 lg:px-4 py-2 text-xs font-semibold text-white bg-[#D94826] rounded-lg hover:bg-[#C03D1E] transition-colors whitespace-nowrap shrink-0"
          >
            Open Arc
          </button>
        </div>
      </header>

      {/* Responsive Two-Column Interactive Launcher & Studio */}
      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 md:px-6 lg:px-8 py-4 lg:py-6">
        <div className="grid grid-cols-[316px_minmax(0,1fr)] lg:grid-cols-[364px_minmax(0,1fr)] xl:grid-cols-[392px_minmax(0,1fr)] gap-5 lg:gap-8 xl:gap-10 items-start">
          {/* Left Dominant Focal Anchor: Viewport-Aware Interactive Android Device Stage */}
          <div className="sticky top-[72px] lg:top-[84px] flex flex-col items-center">
            <div className="w-[312px] lg:w-[356px] xl:w-[376px] h-[min(732px,calc(100dvh-116px))] min-h-[540px] rounded-[36px] lg:rounded-[42px] p-2 lg:p-2.5 bg-[#151820] shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] border border-[#2A2F3D]">
              <div className="w-full h-full rounded-[28px] lg:rounded-[32px] overflow-hidden relative">
                {phoneStage}
              </div>
            </div>

            {/* Quiet Unboxed Spec Caption */}
            <div className="mt-2.5 flex items-center gap-2 text-[11px] lg:text-xs text-[#6B7280] tabular-nums whitespace-nowrap">
              <span>{getArcSkinConfig(config.arcSkin).name} Skin</span>
              <span aria-hidden="true">·</span>
              <span>{getVaneStyleMeta(config.edgeControlStyle).label}</span>
              <span aria-hidden="true">·</span>
              <span>{getVaneThemeMeta(config.theme).label}</span>
            </div>
          </div>

          {/* Right Synchronized Studio Workspace */}
          <div className="bg-white rounded-2xl border border-[#E4E7EC] p-5 lg:p-7 min-w-0">
            {activeTab === 'home' && (
              <StudioHomePanel
                config={config}
                runtime={runtime}
                apps={INSTALLED_APPS}
                practiceMode={practiceMode}
                onTriggerFan={triggerFan}
                onTogglePractice={() => {
                  setActiveApp(null);
                  setDrawerOpen(false);
                  setPracticeMode((p) => !p);
                }}
                onOpenDrawer={() => {
                  setPracticeMode(false);
                  setActiveApp(null);
                  setDrawerOpen(true);
                }}
                onToggleFlashlight={() =>
                  setRuntime((prev) => ({ ...prev, flashlightOn: !prev.flashlightOn }))
                }
                onToggleDnd={() =>
                  setRuntime((prev) => ({ ...prev, dndEnabled: !prev.dndEnabled }))
                }
                onToggleAutoRotate={() =>
                  setRuntime((prev) => ({ ...prev, autoRotateEnabled: !prev.autoRotateEnabled }))
                }
                onExecuteShizukuAction={handleExecuteShizukuAction}
                onChangeBrightness={(val) =>
                  setRuntime((prev) => ({ ...prev, brightness: val }))
                }
                onChangeVolume={(val) => setRuntime((prev) => ({ ...prev, volume: val }))}
                onTogglePlay={() =>
                  setRuntime((prev) => ({ ...prev, isPlaying: !prev.isPlaying }))
                }
                onNextTrack={() =>
                  setRuntime((prev) => ({
                    ...prev,
                    trackIndex: (prev.trackIndex + 1) % MEDIA_TRACKS.length,
                    trackProgressSec: 0,
                  }))
                }
                onLaunchApp={handleLaunchApp}
                onUpdateConfig={updateConfig}
              />
            )}

            {activeTab === 'rings' && (
              <RingEditorPanel
                config={config}
                runtime={runtime}
                apps={INSTALLED_APPS}
                ring1Slices={ring1Slices}
                outerSlices={outerSlices}
                onUpdateConfig={updateConfig}
                onMoveInnerSlice={handleMoveInnerSlice}
                onReorderInnerSlices={handleReorderInnerSlices}
                onAddInnerSlice={handleAddInnerSlice}
                onUpdateInnerSlice={handleUpdateInnerSlice}
                onRemoveInnerSlice={handleRemoveInnerSlice}
                onToggleAppInRing={handleToggleAppInRing}
                onToggleShizukuConnected={handleToggleShizukuConnected}
                onTapShizukuAction={handleTapShizukuAction}
                onRequireShizukuForSlice={handleRequireShizukuForSlice}
                onToggleOuterRingAction={handleToggleOuterRingAction}
                onToggleSceneShizukuAction={handleToggleSceneShizukuAction}
                onRunContextScene={handleRunContextScene}
                onPreviewFan={() => triggerFan()}
              />
            )}

            {activeTab === 'appearance' && (
              <AppearancePanel
                config={config}
                apps={INSTALLED_APPS}
                onUpdateConfig={updateConfig}
                onLaunchApp={handleLaunchApp}
                onResetDefaults={resetDefaults}
              />
            )}

            {activeTab === 'kotlin' && <KotlinSourcePanel config={config} />}
          </div>
        </div>
      </main>
    </div>
  );
}
