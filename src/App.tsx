/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_LAUNCHER_CONFIG,
  INSTALLED_APPS as catalog,
  MEDIA_TRACKS,
  WALLPAPERS,
} from './data/apps';
import {
  isNativeShell,
  nativeCloseArcOverlay,
  nativeGetAiStatus,
  nativeGetRecentNotifications,
  nativeGetShizukuStatus,
  nativeLaunch,
  nativeLaunchApp,
  nativeLockScreen,
  nativeMediaCommand,
  nativeOpenNotification,
  nativeOpenShizukuApp,
  nativeRequestShizukuPermission,
  nativeRunDeviceAction,
  nativeSetAutoRotate,
  nativeSetBrightness,
  nativeSetDnd,
  nativeSetFlashlight,
  nativeSetVolume,
  nativeSetArcHandleConfig,
  nativeStartArcOverlay,
  onNativeShizukuChanged,
  startNativeMediaPresenceSync,
  deviceApps,
  startNativeStateSync,
  type NativeMediaSession,
  type NativeShizukuStatus,
} from './utils/nativeBridge';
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
import type { AuraBriefPriorityItem, ShieldTier } from './utils/auraOrbital';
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
import { rememberLaunch } from './components/KintoTools';
import { MobileSettingsSheet } from './components/MobileSettingsSheet';
import OnboardingSheet, { isOnboardingComplete } from './components/OnboardingSheet';
import { RingEditorPanel } from './components/RingEditorPanel';
import { StudioHomePanel } from './components/StudioHomePanel';

const STORAGE_KEY = 'sensu_launcher_config_v3';
/** True when this page instance lives in the always-on-top Arc overlay
 *  window (?surface=arc): render only the stage, transparent, and let
 *  the native side collapse the window when the pie closes. */
const ARC_MODE =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('surface') === 'arc';
const LEGACY_STORAGE_KEY = 'sensu_launcher_config_v2';

function loadInitialConfig(): LauncherConfig {
  if (typeof window === 'undefined') return DEFAULT_LAUNCHER_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      const current = sanitizeStoredConfig(saved);
      // Upgrade the previous default once. A later selection of Glass must stick.
      if (!saved?.arcDesignVersion && current.arcSkin === 'glass' &&
          current.theme === 'opalescent' && current.edgeControlStyle === 'orbit') {
        return { ...current, arcSkin: 'graphite' };
      }
      return current;
    }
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
  // In the native shell this is a LAUNCHER at any width — the
  // desktop Studio layout is for the web preview only. (An unfolded
  // Fold crossed the width breakpoint and showed the Studio page.)
  const isStudioLayout = useIsStudioLayout() && !isNativeShell();
  const [config, setConfig] = useState<LauncherConfig>(loadInitialConfig);
  const [activeTab, setActiveTab] = useState<StudioTab>('home');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [practiceMode, setPracticeMode] = useState(false);

  const [runtime, setRuntime] = useState<DeviceRuntimeState>({
    brightness: isNativeShell() ? 0 : 0.88,
    volume: isNativeShell() ? 0 : 0.64,
    brightnessKnown: !isNativeShell(),
    volumeKnown: !isNativeShell(),
    flashlightOn: false,
    dndEnabled: !isNativeShell(),
    autoRotateEnabled: !isNativeShell(),
    wifiEnabled: !isNativeShell(),
    bluetoothEnabled: !isNativeShell(),
    mobileDataEnabled: !isNativeShell(),
    darkThemeEnabled: !isNativeShell(),
    batterySaverEnabled: false,
    screenLocked: false,
    assistantOpen: false,
    recentAppIds: isNativeShell() ? [] : ['music', 'notes', 'maps', 'calendar'],
    isPlaying: !isNativeShell(),
    trackIndex: 0,
    trackProgressSec: isNativeShell() ? 0 : 74,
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
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(
    () => isNativeShell() && !isOnboardingComplete()
  );
  const [infomaticStore, setInfomaticStore] = useState<KintoInfomaticStore>(
    createInitialInfomaticStore
  );
  const [mediaSession, setMediaSession] = useState<NativeMediaSession | null>(null);
  const [nativeShizuku, setNativeShizuku] = useState<NativeShizukuStatus | null>(null);
  const [isParsingIncoming, setIsParsingIncoming] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // In the shell, config.shizukuConnected is no longer a pretend
  // toggle: it mirrors the real Shizuku state detected on the phone.
  const effectiveConfig = useMemo(
    () =>
      isNativeShell() && nativeShizuku
        ? { ...config, shizukuConnected: nativeShizuku.ready }
        : config,
    [config, nativeShizuku]
  );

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
      if (!ARC_MODE) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...config, arcDesignVersion: 2 }));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }, [config]);

  const [installedApps, setInstalledApps] = useState(() => isNativeShell() ? catalog.filter(a => a.id === 'sudoku') : catalog);
  useEffect(() => {
    if (!isNativeShell()) return;
    // Paint Home first. Package broadcasts, never a resume, invalidate the app list.
    let pending = 0;
    const refresh = () => {
      window.clearTimeout(pending);
      pending = window.setTimeout(() => setInstalledApps(deviceApps(catalog)), 80);
    };
    // Detached overlay WebViews can suspend animation frames until the first gesture.
    const frame = ARC_MODE ? 0 : requestAnimationFrame(refresh);
    if (ARC_MODE) refresh();
    window.addEventListener('kinsys-packages', refresh);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(pending);
      window.removeEventListener('kinsys-packages', refresh);
    };
  }, []);

  // KinSys native shell: keep device-owned runtime state synced with the
  // real phone (toggles, levels, battery, media playing).
  useEffect(
    () =>
      startNativeStateSync((patch) =>
        setRuntime(prev => Object.entries(patch).some(([key, value]) =>
          prev[key as keyof DeviceRuntimeState] !== value) ? { ...prev, ...patch } : prev),
      ),
    [],
  );

  // KinSys shell: track whether a REAL media session exists — the home
  // media slot renders only while one does.
  useEffect(() => startNativeMediaPresenceSync(session => {
    setMediaSession(session);
    setRuntime(prev => ({ ...prev, isPlaying: !!session?.playing, trackProgressSec: session?.positionSec ?? 0 }));
  }), []);

  // KinSys shell: keep the real Shizuku state fresh (poll + native push).
  useEffect(() => {
    if (!isNativeShell()) return;
    const refresh = () => setNativeShizuku(nativeGetShizukuStatus());
    refresh();
    const off = onNativeShizukuChanged(refresh);
    const timer = window.setInterval(refresh, 5000);
    return () => {
      off();
      window.clearInterval(timer);
    };
  }, []);

  // KinSys shell: make sure the always-on-top Arc handle is up (it
  // no-ops natively until the overlay grant exists).
  useEffect(() => {
    if (isNativeShell() && !ARC_MODE) nativeStartArcOverlay();
  }, []);

  // Home and the overlay drawer can both pin apps. Follow same-origin changes.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setConfig(loadInitialConfig());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  // Arc overlay page: the native side asks for the pie via
  // window.__kintoArcSetOpen(true) whenever its window expands.
  useEffect(() => {
    if (!ARC_MODE) return;
    const open = () =>
      setFanSignal({
        nonce: Date.now() + Math.random(),
        edge: config.handedness === 'left' ? 'left' : 'right',
      });
    (window as unknown as { __kintoArcSetOpen?: unknown }).__kintoArcSetOpen = (
      v: boolean,
    ) => {
      if (v) open();
    };
    if (
      (window as unknown as { __kintoArcOpenRequested?: unknown })
        .__kintoArcOpenRequested
    ) {
      open();
    }
    // Mount-only: the open request is an edge signal, not a config stream.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isNativeShell()) return;
    const navigate = (event: Event) => {
      const home = event.type === 'kinsys-home';
      if (!home && event.defaultPrevented) return;
      if (home || shizukuSetupOpen) setShizukuSetupOpen(false);
      if (home) setMobileSheetOpen(false);
      if (home || (!shizukuSetupOpen && !mobileSheetOpen)) {
        setPracticeMode(false);
        setDrawerOpen(false);
        setActiveApp(null);
        setRuntime(prev => prev.assistantOpen ? { ...prev, assistantOpen: false } : prev);
      }
    };
    const studio = () => {
      setPracticeMode(false);
      setActiveApp(null);
      setDrawerOpen(false);
      setMobileSheetOpen(true);
    };
    window.addEventListener('kinsys-settings', studio);
    window.addEventListener('kinsys-back', navigate);
    window.addEventListener('kinsys-home', navigate);
    return () => {
      window.removeEventListener('kinsys-settings', studio);
      window.removeEventListener('kinsys-back', navigate);
      window.removeEventListener('kinsys-home', navigate);
    };
  }, [mobileSheetOpen, shizukuSetupOpen]);

  const handleToggleFlashlight = () => {
    const next = !runtime.flashlightOn;
    nativeSetFlashlight(next);
    setRuntime((prev) => ({ ...prev, flashlightOn: next }));
  };

  const handleToggleDnd = () => {
    const next = !runtime.dndEnabled;
    // In the shell, a false return means the DND access grant opened
    // instead — leave the state alone and let the sync set the truth.
    if (nativeSetDnd(next)) {
      setRuntime((prev) => ({ ...prev, dndEnabled: next }));
    }
  };

  const handleToggleAutoRotate = () => {
    const next = !runtime.autoRotateEnabled;
    if (nativeSetAutoRotate(next)) {
      setRuntime((prev) => ({ ...prev, autoRotateEnabled: next }));
    }
  };

  const handleTogglePlay = () => {
    if (isNativeShell()) return nativeMediaCommand(runtime.isPlaying ? 'pause' : 'play');
    setRuntime((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
  };

  const handleNextTrack = () => {
    if (isNativeShell()) return nativeMediaCommand('next');
    setRuntime((prev) => ({
      ...prev,
      trackIndex: (prev.trackIndex + 1) % MEDIA_TRACKS.length,
      trackProgressSec: 0,
    }));
  };

  const handlePrevTrack = () => {
    if (isNativeShell()) return nativeMediaCommand('previous');
    setRuntime((prev) => ({
      ...prev,
      trackIndex: (prev.trackIndex - 1 + MEDIA_TRACKS.length) % MEDIA_TRACKS.length,
      trackProgressSec: 0,
    }));
  };

  const handleSetScreenLocked = (locked: boolean) => {
    // In the shell, locking means locking the real phone. If the bridge
    // cannot lock, the system remains in charge of the real screen.
    if (locked && isNativeShell()) {
      nativeLockScreen();
      return;
    }
    setRuntime((prev) => ({ ...prev, screenLocked: locked }));
  };

  useEffect(() => {
    if (isNativeShell() || !runtime.isPlaying) return;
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

  // KinSys shell: keep the native always-on-top tab in sync with the
  // user's real handle settings (Edge & Feel) and theme accent.
  useEffect(() => {
    if (!isNativeShell() || ARC_MODE) return;
    const packages = installedApps.filter(app => app.id !== 'sudoku');
    nativeSetArcHandleConfig({
      arcEnabled: config.arcEnabled,
      panelEnabled: config.panelEnabled,
      panelSide: config.panelSide,
      hideGames: config.hideEdgeInGames,
      hideMedia: config.hideEdgeInFullscreenMedia,
      gamePackages: packages.filter(a => a.category === 'Games').map(a => a.packageName),
      excludedPackages: packages.filter(a => config.excludedAppIds.includes(a.id) ||
        (config.hideEdgeInFullscreenMedia && (a.iconName === 'camera' || a.iconName === 'play' || a.id === 'video'))).map(a => a.packageName),
      side: config.handedness,
      lengthPx: config.handleLengthPx,
      thicknessPx: config.handleThicknessPx,
      verticalPct: config.handleVerticalPct,
      opacityPct: config.handleOpacityPct,
      accent: activeThemePalette.primary,
    });
  }, [
    installedApps, config.arcEnabled, config.panelEnabled, config.panelSide,
    config.hideEdgeInGames, config.hideEdgeInFullscreenMedia, config.excludedAppIds,
    config.handedness,
    config.handleLengthPx,
    config.handleThicknessPx,
    config.handleVerticalPct,
    config.handleOpacityPct,
    activeThemePalette,
  ]);

  const topAuraItem = useMemo(() => getTopPriorityItem(infomaticStore), [infomaticStore]);

  const ring1Slices = useMemo(
    () => buildPrimaryPieSlices(config, installedApps, runtime.recentAppIds, topAuraItem),
    [config, installedApps, runtime.recentAppIds, topAuraItem]
  );

  const outerSlices = useMemo(
    () => buildOuterQuickSlices(config.outerRingActionIds),
    [config.outerRingActionIds]
  );

  const appsByIdMap = useMemo(
    () => new Map(installedApps.map((a) => [a.id, a])),
    [installedApps]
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
    // KinSys native shell: launch the real app and stay on the launcher
    // instead of opening the simulated in-app view.
    if (isNativeShell() && app.id !== 'sudoku') {
      if (!nativeLaunchApp(app)) {
        showShizukuStatusPill('App unavailable');
        setInstalledApps(deviceApps(catalog));
        return;
      }
      rememberLaunch(app.packageName);
      setDrawerOpen(false);
      setRuntime((prev) => ({
        ...prev,
        assistantOpen: false,
        recentAppIds: recordRecentApp(prev.recentAppIds, app.id, 6),
      }));
      return;
    }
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
    const targetApp = installedApps.find((a) => a.id === targetId);
    if (targetApp) handleLaunchApp(targetApp);
  };

  const handlePinApp = (appId: string, target: RingTarget) => {
    if (ARC_MODE) {
      const next = pinAppToRing(loadInitialConfig(), appId, target);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, arcDesignVersion: 2 }));
      setConfig(next);
    } else setConfig(prev => pinAppToRing(prev, appId, target));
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
    if (!effectiveConfig.shizukuConnected) {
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
    if (!effectiveConfig.shizukuConnected) {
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
    // In the shell this is a real status, not a switch: open the setup
    // sheet, which shows what the phone actually reports.
    if (isNativeShell()) {
      setPendingShizukuRequest(null);
      setShizukuSetupOpen(true);
      return;
    }
    setConfig((prev) => {
      const next = !prev.shizukuConnected;
      showShizukuStatusPill(next ? 'Shizuku Connected' : 'Shizuku Disconnected');
      return { ...prev, shizukuConnected: next };
    });
  };

  const runShizukuActionNow = (actionId: ShizukuActionId) => {
    // KinSys native shell: run the real device equivalent. Panel actions
    // open the genuine system panel — don't flip the simulated state and
    // pretend the toggle happened; the state sync reports the truth.
    if (isNativeShell()) {
      const outcome = nativeRunDeviceAction(actionId);
      if (outcome === 'panel') {
        showShizukuStatusPill('Opening system settings');
        return;
      }
      if (outcome === 'needs-shizuku') {
        // Restricted until Shizuku is genuinely connected (Sensu's model).
        setPendingShizukuRequest({ kind: 'execute', actionId });
        setShizukuSetupOpen(true);
        return;
      }
    }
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
    // KinSys native shell: fire the real equivalent of each scene action.
    if (isNativeShell()) {
      for (const sceneAction of actions) nativeRunDeviceAction(sceneAction);
    }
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
    if (!effectiveConfig.shizukuConnected) {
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
    if (!effectiveConfig.shizukuConnected && !isNativeShell()) {
      setPendingShizukuRequest({ kind: 'execute', actionId });
      setShizukuSetupOpen(true);
      return;
    }
    runShizukuActionNow(actionId);
  };

  const handleRunContextScene = (sceneId: ContextSceneId) => {
    if (!effectiveConfig.shizukuConnected && !isNativeShell()) {
      setPendingShizukuRequest({ kind: 'scene', sceneId });
      setShizukuSetupOpen(true);
      return;
    }
    runContextSceneNow(sceneId);
  };

  const handleConfirmShizukuStarted = () => {
    if (isNativeShell()) {
      const status = nativeGetShizukuStatus();
      setNativeShizuku(status);
      const pending = pendingShizukuRequest;
      setShizukuSetupOpen(false);
      setPendingShizukuRequest(null);
      if (!status?.ready) {
        showShizukuStatusPill(
          !status?.installed
            ? 'Shizuku is not installed on this phone'
            : !status.binderAlive
              ? 'Shizuku is installed but not running yet'
              : 'Shizuku access not granted yet',
        );
        return;
      }
      if (pending?.kind === 'execute') {
        runShizukuActionNow(pending.actionId);
      } else if (pending?.kind === 'scene') {
        runContextSceneNow(pending.sceneId);
      } else if (pending?.kind === 'assign') {
        if (!config.outerRingActionIds.includes(pending.actionId)) {
          handleToggleOuterRingAction(pending.actionId);
        }
        showShizukuStatusPill('Shizuku Connected · Power Actions unlocked');
      } else if (pending?.kind === 'assign-slice') {
        handleUpdateInnerSlice(pending.sliceId, {
          kind: 'app-or-shizuku',
          shizukuActionId: pending.actionId,
          appId: undefined,
        });
        showShizukuStatusPill('Shizuku Connected · Power Actions unlocked');
      } else {
        showShizukuStatusPill('Shizuku Connected · Power Actions unlocked');
      }
      return;
    }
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

  // Brief taps open the EXACT conversation/event the item came from:
  // the notification's own retained intent first, then the source app,
  // then the previous app-resolution path (design preview).
  /**
   * Orb drop on a pinned anchor or context satellite: act on it.
   * Satellites that mirror a live notification open that exact
   * conversation/event; everything else launches the target app.
   */
  const handleAuraDropConfirm = (
    target: import('./utils/auraOrbital').AuraDropTarget
  ) => {
    if (target.notificationId && nativeOpenNotification(target.notificationId)) {
      return;
    }
    if (target.sourcePackage) {
      if (!nativeLaunch(target.sourcePackage)) showShizukuStatusPill('Notification no longer available');
      return;
    }
    handleLaunchApp(target.app);
  };

  const handleOpenBriefItem = (item: AuraBriefPriorityItem) => {
    if (item.notificationId && nativeOpenNotification(item.notificationId)) {
      return;
    }
    if (item.sourcePackage) {
      if (!nativeLaunch(item.sourcePackage)) showShizukuStatusPill('Notification no longer available');
      return;
    }
    const targetApp = appsByIdMap.get(item.appId);
    if (targetApp) handleLaunchApp(targetApp);
  };

  const handleSimulateIncoming = async (params: {
    text: string;
    source: KintoIncomingSource;
    sender?: string;
    notificationId?: string;
    sourcePackage?: string;
    sourceLabel?: string;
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
          notificationId: params.notificationId,
          sourcePackage: params.sourcePackage,
          sourceLabel: params.sourceLabel,
        })
      );
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse incoming item.');
    } finally {
      setIsParsingIncoming(false);
    }
  };

  // KinSys live feed: real notifications, classified on-device into the
  // Aura brief / shield digest. Only runs in the shell, only when the
  // on-device model is ready, and only for notifications that arrive
  // after the first pass (the existing backlog is never re-processed).
  const processedNotificationIdsRef = useRef<Set<string>>(new Set());
  const notificationWatermarkRef = useRef<number>(0);
  const notificationSyncBusyRef = useRef(false);
  useEffect(() => {
    if (!isNativeShell() || ARC_MODE) return;
    let cancelled = false;
    const NOISE_PACKAGES = new Set([
      'android',
      'com.android.systemui',
      'com.android.shell',
      'com.kintolauncher',
    ]);
    const sync = async () => {
      if (notificationSyncBusyRef.current || cancelled) return;
      if (nativeGetAiStatus()?.status !== 'available') return;
      const items = nativeGetRecentNotifications();
      if (notificationWatermarkRef.current === 0) {
        notificationWatermarkRef.current = items.reduce(
          (max, n) => Math.max(max, n.postedAt),
          Date.now()
        );
        for (const n of items) processedNotificationIdsRef.current.add(n.id);
        return;
      }
      const fresh = items
        .filter(
          (n) =>
            n.postedAt >= notificationWatermarkRef.current &&
            !processedNotificationIdsRef.current.has(n.id) &&
            !NOISE_PACKAGES.has(n.packageName) &&
            (n.text.trim().length > 0 || n.title.trim().length > 0)
        )
        .slice(0, 3);
      if (fresh.length === 0) return;
      notificationSyncBusyRef.current = true;
      try {
        for (const n of fresh) {
          processedNotificationIdsRef.current.add(n.id);
          if (cancelled) break;
          const isMessageApp = /messag|sms|text|chat/i.test(
            `${n.packageName} ${n.appLabel}`
          );
          await handleSimulateIncoming({
            text: n.text || n.title,
            source: isMessageApp ? 'sms' : 'notification',
            sender: n.title || n.appLabel,
            notificationId: n.id,
            sourcePackage: n.packageName,
            sourceLabel: n.appLabel,
          });
        }
      } finally {
        notificationSyncBusyRef.current = false;
      }
    };
    const timer = window.setInterval(sync, 15000);
    sync();
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
    // Runs once on mount; handleSimulateIncoming is stable enough for the
    // poll loop (it only writes through setState).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mobileSettingsSheetEl = !isStudioLayout ? (
    <MobileSettingsSheet
      open={mobileSheetOpen}
      config={effectiveConfig}
      apps={installedApps}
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
      config={effectiveConfig}
      wallpaper={wallpaper}
      apps={installedApps}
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
      onScrubBrightness={(val) => {
        if (nativeSetBrightness(val)) setRuntime(prev => ({ ...prev, brightness: val, brightnessKnown: true }));
        else showShizukuStatusPill('Brightness unavailable. Check Modify system settings.');
      }}
      onScrubVolume={(val) => {
        if (nativeSetVolume(val)) setRuntime(prev => ({ ...prev, volume: val, volumeKnown: true }));
        else showShizukuStatusPill('Media volume unavailable');
      }}
      onToggleFlashlight={handleToggleFlashlight}
      onToggleDnd={handleToggleDnd}
      onToggleAutoRotate={handleToggleAutoRotate}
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
      onSetScreenLocked={handleSetScreenLocked}
      onSetAssistantOpen={(open) => {
        if (open) setMobileSheetOpen(false);
        setRuntime((prev) => ({ ...prev, assistantOpen: open }));
      }}
      onTogglePlay={handleTogglePlay}
      onNextTrack={handleNextTrack}
      onPrevTrack={handlePrevTrack}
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
      mediaSession={mediaSession}
      onOpenBriefItem={handleOpenBriefItem}
      onAuraDropConfirm={handleAuraDropConfirm}
      shizukuNativeStatus={
        isNativeShell()
          ? {
              status: nativeShizuku ?? {
                installed: false,
                binderAlive: false,
                permissionGranted: false,
                ready: false,
              },
              onOpenApp: () => {
                nativeOpenShizukuApp();
              },
              onRequestPermission: () => {
                nativeRequestShizukuPermission();
              },
            }
          : null
      }
      arcOverlayMode={ARC_MODE}
      onPieClosed={ARC_MODE ? () => nativeCloseArcOverlay() : undefined}
    />
  );

  // Arc overlay window: only the stage (handles + pie), transparent.
  if (ARC_MODE) {
    return (
      <div
        data-testid="arc-overlay-root"
        className="w-full h-[100dvh] bg-transparent overflow-hidden"
      >
        <main className="w-full h-full">{phoneStage}</main>
      </div>
    );
  }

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
        {onboardingOpen && (
          <OnboardingSheet onClose={() => setOnboardingOpen(false)} />
        )}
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
                apps={installedApps}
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
                onToggleFlashlight={handleToggleFlashlight}
                onToggleDnd={handleToggleDnd}
                onToggleAutoRotate={handleToggleAutoRotate}
                onExecuteShizukuAction={handleExecuteShizukuAction}
                onChangeBrightness={(val) => {
                  setRuntime((prev) => ({ ...prev, brightness: val }));
                  nativeSetBrightness(val);
                }}
                onChangeVolume={(val) => {
                  setRuntime((prev) => ({ ...prev, volume: val }));
                  nativeSetVolume(val);
                }}
                onTogglePlay={handleTogglePlay}
                onNextTrack={handleNextTrack}
                onLaunchApp={handleLaunchApp}
                onUpdateConfig={updateConfig}
              />
            )}

            {activeTab === 'rings' && (
              <RingEditorPanel
                config={config}
                runtime={runtime}
                apps={installedApps}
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
                apps={installedApps}
                onUpdateConfig={updateConfig}
                onLaunchApp={handleLaunchApp}
                onResetDefaults={resetDefaults}
              />
            )}

            {activeTab === 'kotlin' && <KotlinSourcePanel config={config} />}
          </div>
        </div>
      </main>
      {onboardingOpen && (
        <OnboardingSheet onClose={() => setOnboardingOpen(false)} />
      )}
    </div>
  );
}
