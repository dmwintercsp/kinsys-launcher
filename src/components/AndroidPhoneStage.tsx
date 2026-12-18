import { UpdateDot } from './SoftwareUpdate';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  Bluetooth,
  ChevronUp,
  Fingerprint,
  Flashlight,
  Grid3X3,
  MinusCircle,
  Pause,
  Play,
  RotateCw,
  SlidersHorizontal,
  Wifi,
  Zap,
} from 'lucide-react';
import { MEDIA_TRACKS } from '../data/apps';
import type {
  AnchorEdge,
  DeviceRuntimeState,
  InstalledApp,
  LauncherConfig,
  PieAction,
  PieSlice,
  RingTarget,
  WallpaperOption,
} from '../types/launcher';
import { triggerTactileFeedback } from '../utils/haptics';
import { EdgePanel } from './EdgePanel';
import { useKinto } from './useIntelligence';
import { IntelligenceBrief } from './IntelligenceBrief';
import { KintoToolSheet } from './KintoTools';
import type { KintoTool } from '../utils/slicesArchitect';
import { getKintoNative, isNativeShell, type NativeMediaSession } from '../utils/nativeBridge';
import { useLocalWeather } from '../utils/weather';
import { WeatherLayer } from './WeatherLayer';
import { MediaVisualizer } from './MediaVisualizer';
import { evaluateEdgeHandleAvailability } from '../utils/launcherState';
import { computeSpineLayout, hitTestSpine } from '../utils/edgeControlGeometry';
import {
  computePieMetrics,
  type CurvedSliderType,
  hitTestPie,
  polarToCartesian,
  type Point2D,
  sliceArc,
} from '../utils/pieGeometry';
import {
  canTriggerArmedRadialOverPull,
  computePointerVelocityPxPerMs,
  computeQuickActionFanLayout,
  evaluateVaneOverPullEligibility,
  getAppQuickActions,
  hitTestQuickActionPills,
  isSliceQuickActionEligible,
  signedAngleDiffDeg,
  VANE_OVERPULL_ANGLE_TOLERANCE_DEG,
  type QuickActionTriggerMode,
  type VaneAppQuickAction,
  type VaneOverPullEligibility,
} from '../utils/vaneQuickActions';
import {
  SUB_RING_EXIT_GRACE_MS,
  createInitialVaneGestureState,
  evaluateSubRingExitGrace,
  makeVaneSliceKey,
  resetVaneGestureState,
  stepVaneGestureState,
  tickVaneGestureTimer,
  type SubRingExitGraceState,
  type VaneGestureSliceKind,
  type VaneGestureState,
  type VaneSubRingId,
} from '../utils/vaneGestureMachine';
import { evaluateEdgeInwardSwipe } from '../utils/vaneVisualCraft';
import { getArcThemeCssVars, getVaneThemePalette } from '../utils/vaneThemes';
import {isGroup} from '../utils/arcGroups';
import { AuraHomeCluster } from './AuraHomeCluster';
import { EdgeHandleVisual } from './EdgeHandleVisual';
import { OneHandAppDrawer } from './OneHandAppDrawer';
import { type PieInteractionState, SensuPieFan } from './SensuPieFan';
import { ShizukuSetupSheet } from './ShizukuSetupSheet';
import { getSudokuHomeSummary } from '../utils/sudokuStore';
import { type ShizukuActionId } from '../utils/shizukuBridge';
import type { ShieldTier } from '../utils/auraOrbital';
import type { KintoIncomingSource, KintoInfomaticStore } from '../utils/kintoAIBridge';
import { SimulateIncomingDrawer } from './SimulateIncomingDrawer';
import { SimulatedAppView } from './SimulatedAppView';

interface AndroidPhoneStageProps {
  config: LauncherConfig;
  wallpaper: WallpaperOption;
  apps: InstalledApp[];
  ring1Slices: PieSlice[];
  outerSlices: PieSlice[];
  runtime: DeviceRuntimeState;
  activeApp: InstalledApp | null;
  drawerOpen: boolean;
  practiceMode: boolean;
  fanSignal: { nonce: number; edge: AnchorEdge } | null;
  onLaunchApp: (app: InstalledApp) => void;
  onLaunchPreviousApp: () => void;
  onCloseApp: () => void;
  onSetDrawerOpen: (open: boolean) => void;
  onExitPractice: () => void;
  onPinApp: (appId: string, target: RingTarget) => void;
  onScrubBrightness: (val: number) => void;
  onScrubVolume: (val: number) => void;
  onToggleFlashlight: () => void;
  onToggleDnd: () => void;
  onToggleAutoRotate: () => void;
  onExecuteShizukuAction: (actionId: ShizukuActionId) => void;
  shizukuSetupOpen: boolean;
  pendingShizukuActionId: ShizukuActionId | null;
  shizukuStatusPill: string | null;
  onConfirmShizukuStarted: () => void;
  onCloseShizukuSetup: () => void;
  onSetScreenLocked: (locked: boolean) => void;
  onSetAssistantOpen: (open: boolean) => void;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onOpenSettings: () => void;
  shieldTier: ShieldTier;
  onSetShieldTier: (tier: ShieldTier) => void;
  infomaticStore: KintoInfomaticStore;
  onToggleCleanedOutreach: () => void;
  isParsingIncoming: boolean;
  parseError: string | null;
  onSimulateIncoming: (params: {
    text: string;
    source: KintoIncomingSource;
    sender?: string;
  }) => Promise<void> | void;
  showMobileSettingsButton?: boolean;
  mobileSettingsOpen?: boolean;
  mobileSettingsOverlay?: React.ReactNode;
  /** KinSys shell: the REAL media session, if one exists on the phone. */
  mediaSession?: NativeMediaSession | null;
  /** KinSys shell: open the exact source of a brief item. */
  onOpenBriefItem?: (item: import('../utils/auraOrbital').AuraBriefPriorityItem) => void;
  /** Orb drop on an anchor/satellite: actually act on it. */
  onAuraDropConfirm?: (target: import('../utils/auraOrbital').AuraDropTarget) => void;
  /** KinSys shell: real Shizuku state for the setup sheet. */
  shizukuNativeStatus?: {
    status: import('../utils/nativeBridge').NativeShizukuStatus;
    onOpenApp: () => void;
    onRequestPermission: () => void;
  } | null;
  /** True when this stage instance lives in the always-on-top Arc
   *  overlay: home content stays hidden, only handles + pie render. */
  arcOverlayMode?: boolean;
  /** Fired whenever the pie finishes closing (arc overlay collapses). */
  onPieClosed?: () => void;
}

const INITIAL_PIE_STATE: PieInteractionState = {
  isOpen: false,
  isSticky: false,
  edge: 'right',
  anchor: { x: 380, y: 490 },
  hoveredRing1Index: null,
  hoveredOuterIndex: null,
  activeSubRing: null,
  hoveredRing2Index: null,
  activeSlider: null,
  holdTriggered: false,
  inDeadZone: false,
  quickActions: null,
  dwellState: null,
  armedQuickActionSlice: null,
  gestureActiveSliceId: null,
  isArmedForPush: false,
  dwellProgress: 0,
};

export function AndroidPhoneStage({
  config,
  wallpaper,
  apps,
  ring1Slices,
  outerSlices,
  runtime,
  activeApp,
  drawerOpen,
  practiceMode,
  fanSignal,
  onLaunchApp,
  onLaunchPreviousApp,
  onCloseApp,
  onSetDrawerOpen,
  onExitPractice,
  onPinApp,
  onScrubBrightness,
  onScrubVolume,
  onToggleFlashlight,
  onToggleDnd,
  onToggleAutoRotate,
  onExecuteShizukuAction,
  shizukuSetupOpen,
  pendingShizukuActionId,
  shizukuStatusPill,
  onConfirmShizukuStarted,
  onCloseShizukuSetup,
  onSetScreenLocked,
  onSetAssistantOpen,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onOpenSettings,
  shieldTier,
  onSetShieldTier,
  infomaticStore,
  onToggleCleanedOutreach,
  isParsingIncoming,
  parseError,
  onSimulateIncoming,
  mediaSession = null,
  onOpenBriefItem,
  onAuraDropConfirm,
  shizukuNativeStatus = null,
  arcOverlayMode = false,
  onPieClosed,
  showMobileSettingsButton = false,
  mobileSettingsOpen = false,
  mobileSettingsOverlay,
}: AndroidPhoneStageProps) {
  const {smartSliceAction,executeSmartSlice} = useKinto();
  const stageRef = useRef<HTMLDivElement>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [tool, setTool] = useState<KintoTool | null>(null);
  const panelStart = useRef<{x:number; y:number} | null>(null);
  const panelLeft = config.panelSide === 'left';
  React.useLayoutEffect(() => {
    if (!arcOverlayMode || !config.panelEnabled) return;
    const open = (event: Event) => {
      event.preventDefault();
      setPanelOpen(true);
    };
    window.addEventListener('kinsys-edge-panel', open);
    return () => window.removeEventListener('kinsys-edge-panel', open);
  }, [arcOverlayMode, config.panelEnabled]);
  const [stageSize, setStageSize] = useState({ width: 384, height: 780 });
  const [pieState, setPieState] = useState<PieInteractionState>(INITIAL_PIE_STATE);
  const [imgFailed, setImgFailed] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [screenshotFlash, setScreenshotFlash] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [practiceLastPick, setPracticeLastPick] = useState<string | null>(null);
  const [practiceSliderTried, setPracticeSliderTried] = useState(false);

  const sudokuHomeSummary = useMemo(
    () => getSudokuHomeSummary(),
    // Re-read summary whenever returning from an app to the home screen
    [activeApp?.id]
  );
  const [sudokuIsLight, setSudokuIsLight] = useState<boolean>(sudokuHomeSummary.isLightTheme);

  const holdTimerRef = useRef<number | null>(null);
  const gestureRafRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const subRingExitTimerRef = useRef<number | null>(null);
  const subRingExitGraceRef = useRef<SubRingExitGraceState>({ exitStartedAtMs: null });

  // Single global gesture state for Vane: { activeSliceId, hoverStartTime, isArmedForPush, dwellProgress }
  const gestureStateRef = useRef<VaneGestureState>(createInitialVaneGestureState());

  // Armed app over-pull metadata strictly bound to gestureStateRef.current.activeSliceId
  const armedOverPullMetaRef = useRef<{
    sliceKey: string;
    ring: 'ring1' | 'ring2';
    index: number;
    app: InstalledApp;
    eligibility: VaneOverPullEligibility;
  } | null>(null);

  const pointerMotionRef = useRef<{
    x: number;
    y: number;
    t: number;
    smoothVel: number;
  } | null>(null);

  const dragRef = useRef<{
    mode: 'none' | 'edge-armed' | 'edge-fan' | 'swipe-up';
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
    edge: AnchorEdge;
    anchorY: number;
  }>({
    mode: 'none',
    pointerId: -1,
    startX: 0,
    startY: 0,
    moved: false,
    edge: 'right',
    anchorY: 480,
  });

  const pieStateRef = useRef(pieState);
  pieStateRef.current = pieState;

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const cancelGestureTimers = () => {
    if (gestureRafRef.current !== null) {
      window.cancelAnimationFrame(gestureRafRef.current);
      gestureRafRef.current = null;
    }
  };

  const clearSubRingExitTimer = () => {
    if (subRingExitTimerRef.current !== null) {
      window.clearTimeout(subRingExitTimerRef.current);
      subRingExitTimerRef.current = null;
    }
    subRingExitGraceRef.current = { exitStartedAtMs: null };
  };

  const scheduleSubRingExitGrace = (delayMs: number) => {
    if (subRingExitTimerRef.current !== null) return;
    subRingExitTimerRef.current = window.setTimeout(() => {
      subRingExitTimerRef.current = null;
      subRingExitGraceRef.current = { exitStartedAtMs: null };
      setPieState((prev) =>
        prev.activeSubRing
          ? {
              ...prev,
              activeSubRing: null,
              hoveredRing2Index: null,
            }
          : prev
      );
    }, Math.max(16, delayMs));
  };

  const resetGestureMachine = (syncUi = true) => {
    cancelGestureTimers();
    clearHoldTimer();
    clearSubRingExitTimer();
    gestureStateRef.current = resetVaneGestureState();
    armedOverPullMetaRef.current = null;
    if (syncUi) {
      setPieState((prev) =>
        prev.dwellState !== null ||
        prev.armedQuickActionSlice !== null ||
        prev.gestureActiveSliceId !== null ||
        prev.isArmedForPush ||
        prev.dwellProgress !== 0
          ? {
              ...prev,
              dwellState: null,
              armedQuickActionSlice: null,
              gestureActiveSliceId: null,
              isArmedForPush: false,
              dwellProgress: 0,
            }
          : prev
      );
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2200);
  };

  useEffect(() => {
    return () => {
      resetGestureMachine(false);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setImgFailed(false);
  }, [wallpaper.id]);

  const lastFeedbackIdRef = useRef<string | null>(null);
  useEffect(() => {
    const fb = infomaticStore.lastFeedback;
    if (!fb || fb.id === lastFeedbackIdRef.current) return;
    lastFeedbackIdRef.current = fb.id;
    triggerTactileFeedback(fb.outcome === 'shielded' ? 'tick' : 'confirm', config.hapticsEnabled);
    showToast(
      fb.outcome === 'shielded'
        ? `🛡️ Silenced (${fb.shieldCategory})`
        : `✨ ${fb.actionLabel}`
    );
  }, [infomaticStore.lastFeedback, config.hapticsEnabled]);

  useEffect(() => {
    if (!practiceMode) {
      setPracticeLastPick(null);
      setPracticeSliderTried(false);
    }
  }, [practiceMode]);

  useEffect(() => {
    let timer: number;
    const syncClock = () => {
      window.clearTimeout(timer);
      const current = new Date();
      setNow(current);
      timer = window.setTimeout(syncClock, 60_000 - current.getTime() % 60_000);
    };
    syncClock();
    window.addEventListener('kinsys-resume', syncClock);
    window.addEventListener('kinsys-home', syncClock);
    document.addEventListener('visibilitychange', syncClock);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('kinsys-resume', syncClock);
      window.removeEventListener('kinsys-home', syncClock);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 200) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /**
   * The Arc's anchor: the centre of the edge handle — the position
   * the user's handleVerticalPct setting names — never the fingertip.
   * (The drag path used to anchor at the touch point, so the fan
   * bloomed under the finger, visibly off the handle. Michael,
   * 2026-12-07: "the action of the arc opening not aligning with
   * the edge handle.") The clamp only keeps an extreme handle
   * position's fan usable on stage.
   */
  const graphiteOrbit = config.arcSkin === 'graphite' && config.edgeControlStyle === 'orbit';
  const metrics = useMemo(() => {
    // Fit the artwork and the hit map together, including short folded/landscape windows.
    const scale = config.pieScale * (graphiteOrbit ? 1.18 : 1);
    const radius = Math.min(stageSize.width, (stageSize.height - 74) / 2);
    return computePieMetrics(scale, config.deadZonePx, Math.max(80, radius), config.outerRingEnabled);
  }, [graphiteOrbit, config.pieScale, config.deadZonePx, stageSize, config.outerRingEnabled]);

  const handleAnchorY = (stageH: number) => {
    const radius = Math.max(metrics.sliderOuterPx, metrics.ring2OuterPx);
    const top = Math.min(stageH / 2, radius + 50);
    const bottom = Math.max(stageH / 2, stageH - radius - 12);
    return Math.min(bottom, Math.max(top, stageH * config.handleVerticalPct / 100));
  };

  const lastHandledFanNonceRef = useRef<number>(fanSignal?.nonce ?? 0);

  useEffect(() => {
    if (!fanSignal || fanSignal.nonce === lastHandledFanNonceRef.current) return;
    lastHandledFanNonceRef.current = fanSignal.nonce;
    onCloseApp();
    onSetDrawerOpen(false);
    onSetScreenLocked(false);
    onSetAssistantOpen(false);
    resetGestureMachine(false);
    pointerMotionRef.current = null;
    const anchorY = handleAnchorY(stageSize.height);
    const anchorX = fanSignal.edge === 'right' ? stageSize.width : 0;
    triggerTactileFeedback('tick', config.hapticsEnabled);
    setPieState({
      isOpen: true,
      isSticky: true,
      edge: fanSignal.edge,
      anchor: { x: anchorX, y: anchorY },
      hoveredRing1Index: null,
      hoveredOuterIndex: null,
      activeSubRing: null,
      hoveredRing2Index: null,
      activeSlider: null,
      holdTriggered: false,
      inDeadZone: false,
      quickActions: null,
      dwellState: null,
      armedQuickActionSlice: null,
      gestureActiveSliceId: null,
      isArmedForPush: false,
      dwellProgress: 0,
    });
  }, [fanSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  const appsById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const activeOuterSlices = config.outerRingEnabled ? outerSlices : [];
  const track = MEDIA_TRACKS[runtime.trackIndex % MEDIA_TRACKS.length];

  // KinSys shell: REAL local weather (Open-Meteo via the shell's coarse
  // location). Null outside the shell or when unavailable — the header
  // then shows no weather segment rather than a canned city.
  const weather = useLocalWeather(config.weatherEnabled);
  const weatherPrefix = !isNativeShell()
    ? 'Kyoto 14° · '
    : weather
      ? `${weather.label} ${Math.round(weather.tempF)}° · `
      : '';

  const pieClosedAtRef = useRef(-Infinity);

  // Release the overlay window only after the last visible frame. The timeout
  // covers a down/up batched into one React commit with no animation event.
  const exitTimer = useRef<number | null>(null);
  const cancelExit = () => {
    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    exitTimer.current = null;
  };
  const finishExit = () => {
    if (exitTimer.current === null || pieStateRef.current.isOpen) return;
    cancelExit();
    onPieClosed?.();
  };
  useEffect(() => cancelExit, []);

  const closePie = (haptic: 'cancel' | 'confirm' | 'none' = 'cancel', keepWindow = false) => {
    pieClosedAtRef.current = performance.now();
    dragRef.current.mode = 'none';
    pieStateRef.current = INITIAL_PIE_STATE;
    resetGestureMachine(false);
    pointerMotionRef.current = null;
    if (haptic !== 'none') triggerTactileFeedback(haptic, config.hapticsEnabled);
    setPieState(INITIAL_PIE_STATE);
    cancelExit();
    if (!keepWindow && onPieClosed) exitTimer.current = window.setTimeout(finishExit, 210);
  };

  const executeQuickAction = (app: InstalledApp, action: VaneAppQuickAction) => {
    closePie('confirm');
    if (practiceMode) {
      setPracticeLastPick(`${app.label} · ${action.label}`);
      return;
    }
    onLaunchApp(app);
    showToast(`${app.label} · ${action.label}`);
  };

  const resolveSliceQuickActionContext = (
    ring: 'ring1' | 'ring2',
    index: number,
    current: PieInteractionState
  ): { app: InstalledApp; eligibility: VaneOverPullEligibility } | null => {
    const slices = ring === 'ring1' ? ring1Slices : current.activeSubRing?.slices ?? [];
    const slice = slices[index];
    if (!isSliceQuickActionEligible(slice) || !slice?.appId) return null;
    const app = appsById.get(slice.appId);
    if (!app) return null;

    const isPodBased = config.edgeControlStyle === 'orbit';
    const popOut = isPodBased ? 9 : 7;
    const ring1MidR = (metrics.ring1InnerPx + metrics.ring1OuterPx) / 2 + (isPodBased ? 8 : 0);
    const ring2MidR = (metrics.ring2InnerPx + metrics.ring2OuterPx) / 2 + (isPodBased ? 6 : 0);
    const iconRadiusPx = (ring === 'ring1' ? ring1MidR : ring2MidR) + popOut;
    const { startDeg, sweepDeg } = sliceArc(current.edge, index, slices.length);
    const iconAngleDeg = startDeg + sweepDeg / 2;

    const eligibility = evaluateVaneOverPullEligibility({
      anchor: current.anchor,
      edge: current.edge,
      iconRadiusPx,
      iconAngleDeg,
      stageWidth: stageSize.width,
      stageHeight: stageSize.height,
    });

    return { app, eligibility };
  };

  const openQuickActionsForSlice = (
    ring: 'ring1' | 'ring2',
    index: number,
    triggerMode: QuickActionTriggerMode,
    touch?: Point2D
  ) => {
    const current = pieStateRef.current;
    if (!current.isOpen) return;
    const ctx = resolveSliceQuickActionContext(ring, index, current);
    if (!ctx) return;

    resetGestureMachine(false);
    const actions = getAppQuickActions(ctx.app.id, ctx.app.label);
    const fanDirection = ctx.eligibility.recommendedDirection;
    const pills = computeQuickActionFanLayout({
      anchor: current.anchor,
      edge: current.edge,
      iconCenter: ctx.eligibility.iconCenter,
      iconRadiusPx: ctx.eligibility.iconRadiusPx,
      iconAngleDeg: ctx.eligibility.iconAngleDeg,
      direction: fanDirection,
      actions,
      stageWidth: stageSize.width,
      stageHeight: stageSize.height,
    });
    const hoveredPillIndex = touch ? hitTestQuickActionPills(touch, pills) : null;

    triggerTactileFeedback('tick', config.hapticsEnabled);
    setPieState((prev) => ({
      ...prev,
      dwellState: null,
      armedQuickActionSlice: null,
      gestureActiveSliceId: null,
      isArmedForPush: false,
      dwellProgress: 0,
      quickActions: {
        app: ctx.app,
        sourceRing: ring,
        sliceIndex: index,
        triggerMode,
        fanDirection,
        iconCenter: ctx.eligibility.iconCenter,
        pills,
        hoveredPillIndex,
      },
    }));
  };

  const resolveSubRingNodeGeometry = (
    sliceIndex: number,
    current: PieInteractionState
  ): { iconRadiusPx: number; iconAngleDeg: number; center: Point2D } => {
    if (config.edgeControlStyle === 'spine') {
      const spineLayout = computeSpineLayout({
        anchor: current.anchor,
        edge: current.edge,
        stageWidth: stageSize.width,
        stageHeight: stageSize.height,
        ring1Count: ring1Slices.length,
        outerCount: activeOuterSlices.length,
        subRingCount: current.activeSubRing?.slices.length ?? 0,
        sliderMode: config.sliderMode,
      });
      const node = spineLayout.primaryNodes[sliceIndex];
      const center = node ? { x: node.x, y: node.y } : current.anchor;
      const dx = center.x - current.anchor.x;
      const dy = center.y - current.anchor.y;
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (deg < 0) deg += 360;
      return {
        iconRadiusPx: Math.hypot(dx, dy),
        iconAngleDeg: deg,
        center,
      };
    }

    const isPodBased = config.edgeControlStyle === 'orbit';
    const popOut = isPodBased ? 9 : 7;
    const ring1MidR = (metrics.ring1InnerPx + metrics.ring1OuterPx) / 2 + (isPodBased ? 8 : 0);
    const iconRadiusPx = ring1MidR + popOut;
    const { startDeg, sweepDeg } = sliceArc(current.edge, sliceIndex, ring1Slices.length);
    const iconAngleDeg = startDeg + sweepDeg / 2;
    const center = polarToCartesian(current.anchor, iconRadiusPx, iconAngleDeg);
    return { iconRadiusPx, iconAngleDeg, center };
  };

  const openSubRingNow = (action: Extract<PieAction, { type: 'open-sub-ring' }>) => {
    cancelGestureTimers();
    clearHoldTimer();
    clearSubRingExitTimer();
    gestureStateRef.current = {
      ...gestureStateRef.current,
      hoverStartTime: null,
      isArmedForPush: false,
      dwellProgress: 1,
    };
    armedOverPullMetaRef.current = null;
    triggerTactileFeedback('confirm', config.hapticsEnabled);
    setPieState((prev) => ({
      ...prev,
      activeSubRing: action,
      hoveredOuterIndex: null,
      hoveredRing2Index: null,
      activeSlider: null,
      holdTriggered: false,
      dwellState: null,
      armedQuickActionSlice: null,
      isArmedForPush: false,
      dwellProgress: 1,
    }));
  };

  /**
   * Single-Active-Timer rAF loop bound strictly to expectedSliceId.
   * Any slice change, pie exit, or velocity spike cancels this immediately so a timer
   * from a previous slice can NEVER fire on a new slice.
   */
  const startSingleGestureTimer = (params: {
    expectedSliceId: string;
    subRingAction?: Extract<PieAction, { type: 'open-sub-ring' }>;
    subRingCenter?: Point2D;
    subRingStartMs?: number;
  }) => {
    const { expectedSliceId, subRingAction, subRingCenter, subRingStartMs } = params;
    cancelGestureTimers();

    const stepFrame = () => {
      gestureRafRef.current = null;
      const latestPie = pieStateRef.current;
      if (!latestPie.isOpen || latestPie.quickActions) {
        resetGestureMachine(true);
        return;
      }

      const nowMs = performance.now();
      const transition = tickVaneGestureTimer({
        state: gestureStateRef.current,
        expectedSliceId,
        nowMs,
        subRingDwellMs: config.subRingDwellMs,
        quickActionArmMs: config.quickActionArmMs,
      });
      gestureStateRef.current = transition.nextState;

      if (transition.event?.type === 'open-sub-ring' && subRingAction) {
        openSubRingNow(subRingAction);
        return;
      }

      if (transition.event?.type === 'armed-for-push') {
        const ev = transition.event;
        const armedMeta = armedOverPullMetaRef.current;
        if (!armedMeta || armedMeta.sliceKey !== ev.sliceId) {
          resetGestureMachine(true);
          return;
        }
        triggerTactileFeedback('tick', config.hapticsEnabled);
        setPieState((prev) => ({
          ...prev,
          armedQuickActionSlice: { ring: ev.ring, index: ev.sliceIndex },
          gestureActiveSliceId: ev.sliceId,
          isArmedForPush: true,
          dwellProgress: 1,
        }));
        return;
      }

      if (transition.shouldCancelTimers || !transition.needsActiveTimer) {
        return;
      }

      // Update live circular dwell progress ring for Sub-Ring / Folder slices
      if (
        subRingAction &&
        subRingCenter &&
        transition.nextState.sliceKind === 'sub-ring' &&
        transition.nextState.sliceIndex !== null
      ) {
        const nextProgress = transition.nextState.dwellProgress;
        const nextIndex = transition.nextState.sliceIndex;
        setPieState((prev) => ({
          ...prev,
          gestureActiveSliceId: expectedSliceId,
          isArmedForPush: false,
          dwellProgress: nextProgress,
          dwellState: {
            ringId: subRingAction.ringId,
            sliceIndex: nextIndex,
            center: subRingCenter,
            startMs: subRingStartMs ?? nowMs,
            durationMs: config.subRingDwellMs,
            progress: nextProgress,
          },
        }));
      }

      gestureRafRef.current = window.requestAnimationFrame(stepFrame);
    };

    gestureRafRef.current = window.requestAnimationFrame(stepFrame);
  };

  useEffect(() => {
    if (!isNativeShell() || !pieState.isOpen) return;
    const dismiss = (event: Event) => {
      event.preventDefault();
      closePie('cancel');
    };
    window.addEventListener('kinsys-back', dismiss, true);
    window.addEventListener('kinsys-home', dismiss, true);
    return () => {
      window.removeEventListener('kinsys-back', dismiss, true);
      window.removeEventListener('kinsys-home', dismiss, true);
    };
  }, [pieState.isOpen, closePie]);

  const executeAction = (action: PieAction, displayLabel: string) => {
    if (action.type === 'open-sub-ring') {
      openSubRingNow(action);
      return;
    }

    if (!practiceMode && action.type === 'smart-slice' && executeSmartSlice(smartSliceAction)) {
      closePie('confirm');
      return;
    }
    if (isNativeShell() && !practiceMode && (action.type === 'smart-slice' || action.type === 'open-aura-brief' ||
        action.type === 'aura-smart' || action.type === 'open-assistant' ||
        (action.type === 'system-nav' && action.nav === 'notifications'))) {
      closePie('confirm', true);
      onSetDrawerOpen(false);
      onCloseApp();
      onSetAssistantOpen(true);
      return;
    }
    if (!practiceMode && (action.type === 'open-drawer' ||
        (action.type === 'system-nav' && action.nav === 'all-apps'))) {
      closePie('confirm', true);
      onSetDrawerOpen(true);
      return;
    }
    if (!practiceMode && action.type === 'system-nav' &&
        (action.nav === 'clipboard' || action.nav === 'people' || action.nav === 'compass' || action.nav === 'weather')) {
      closePie('confirm', true);
      setTool(action.nav);
      return;
    }
    closePie('confirm');

    // In guided Practice Mode, announce what was picked without navigating away!
    if (practiceMode) {
      setPracticeLastPick(displayLabel);
      return;
    }

    switch (action.type) {
      case 'launch-app': {
        const app = appsById.get(action.appId);
        if (app) onLaunchApp(app);
        break;
      }
      case 'open-drawer':
        onCloseApp();
        onSetDrawerOpen(true);
        break;
      case 'toggle-flashlight':
        onToggleFlashlight();
        showToast(runtime.flashlightOn ? 'Flashlight off' : 'Flashlight on');
        break;
      case 'toggle-dnd':
        onToggleDnd();
        showToast(runtime.dndEnabled ? 'Do Not Disturb off' : 'Do Not Disturb on');
        break;
      case 'toggle-autorotate':
        onToggleAutoRotate();
        showToast(runtime.autoRotateEnabled ? 'Auto-rotate locked' : 'Auto-rotate on');
        break;
      case 'take-screenshot':
        if (isNativeShell()) {
          getKintoNative()?.screenshotHelp?.();
          break;
        }
        setScreenshotFlash(true);
        window.setTimeout(() => setScreenshotFlash(false), 200);
        showToast('Screenshot captured');
        break;
      case 'lock-screen':
        onSetScreenLocked(true);
        break;
      case 'open-assistant':
      case 'open-aura-brief':
        onCloseApp();
        onSetDrawerOpen(false);
        onSetAssistantOpen(true);
        break;
      case 'aura-smart': {
        const item = infomaticStore.priorityItems[0];
        if (item?.sourcePackage && onOpenBriefItem) {
          onOpenBriefItem(item);
          break;
        }
        const smartApp = appsById.get(action.appId);
        if (smartApp) {
          onLaunchApp(smartApp);
        }
        showToast(`✨ ${action.actionToast}`);
        break;
      }
      case 'system-nav': {
        switch (action.nav) {
          case 'home':
            if (arcOverlayMode) getKintoNative()?.showLauncher?.();
            onCloseApp();
            onSetDrawerOpen(false);
            onSetAssistantOpen(false);
            showToast('Home');
            break;
          case 'back':
            if (drawerOpen) {
              onSetDrawerOpen(false);
            } else if (activeApp) {
              onCloseApp();
            } else if (runtime.assistantOpen) {
              onSetAssistantOpen(false);
            }
            setToastMessage(null);
            break;
          case 'quick-settings':
            showToast(
              `Quick Settings · Wi-Fi ${runtime.wifiEnabled ? 'On' : 'Off'} · BT ${runtime.bluetoothEnabled ? 'On' : 'Off'}`
            );
            break;
          case 'notifications':
            onCloseApp();
            onSetDrawerOpen(false);
            onSetAssistantOpen(true);
            showToast(
              `Notifications · ${infomaticStore.priorityItems.length} priority ${
                infomaticStore.priorityItems.length === 1 ? 'item' : 'items'
              }`
            );
            break;
          case 'recents':
            onLaunchPreviousApp();
            break;
          case 'close-panel':
            break;
          case 'all-apps':
            onCloseApp();
            onSetDrawerOpen(true);
            break;
        }
        break;
      }
      case 'previous-app':
        onLaunchPreviousApp();
        break;
      case 'toggle-play':
        onTogglePlay();
        showToast(runtime.isPlaying ? 'Playback paused' : 'Playback resumed');
        break;
      case 'open-settings':
        if (arcOverlayMode) getKintoNative()?.showLauncherSettings?.();
        else onOpenSettings();
        break;
      case 'shizuku-action':
        onExecuteShizukuAction(action.actionId);
        break;
    }
  };

  const executeSlice = (slice: PieSlice) => {
    executeAction(slice.action, slice.label);
  };

  const scheduleHoldIfSupported = (sliceIndex: number) => {
    clearHoldTimer();
    const slice = ring1Slices[sliceIndex];
    // Never hijack nested sub-ring nodes (Work / Media / Recents) — they use Sub-Ring Dwell Delay
    if (!slice?.holdAlternate || slice.action.type === 'open-sub-ring') return;

    holdTimerRef.current = window.setTimeout(() => {
      if (pieStateRef.current.isOpen && pieStateRef.current.hoveredRing1Index === sliceIndex) {
        triggerTactileFeedback('confirm', config.hapticsEnabled);
        setPieState((prev) => ({
          ...prev,
          holdTriggered: true,
        }));
      }
    }, config.holdDelayMs);
  };

  const applyPolarHit = (
    hit: ReturnType<typeof hitTestPie>,
    allowSliderScrub: boolean,
    touch?: Point2D,
    isDragging = false
  ) => {
    const current = pieStateRef.current;
    const nowMs = performance.now();

    // Sample instantaneous & smoothed pointer velocity (px/ms) for Velocity Gate
    let instVelPxPerMs = 0;
    let smoothVelPxPerMs = 0;
    if (touch) {
      const prevMotion = pointerMotionRef.current;
      if (prevMotion && nowMs - prevMotion.t <= 400) {
        instVelPxPerMs = computePointerVelocityPxPerMs(prevMotion, {
          x: touch.x,
          y: touch.y,
          t: nowMs,
        });
        smoothVelPxPerMs = prevMotion.smoothVel * 0.42 + instVelPxPerMs * 0.58;
      }
      pointerMotionRef.current = {
        x: touch.x,
        y: touch.y,
        t: nowMs,
        smoothVel: smoothVelPxPerMs,
      };
    }
    const effectiveVelPxPerMs = Math.max(instVelPxPerMs, smoothVelPxPerMs);

    // 1. If Quick Action pills are already fanned out, track magnetic pill selection
    if (current.quickActions) {
      if (hit.kind === 'dead-zone') {
        resetGestureMachine(false);
        if (!current.inDeadZone) triggerTactileFeedback('cancel', config.hapticsEnabled);
        setPieState((prev) => ({
          ...prev,
          inDeadZone: true,
          quickActions: null,
          hoveredRing1Index: null,
          hoveredOuterIndex: null,
          hoveredRing2Index: null,
          activeSlider: null,
          activeSubRing: null,
          holdTriggered: false,
          dwellState: null,
          armedQuickActionSlice: null,
          gestureActiveSliceId: null,
          isArmedForPush: false,
          dwellProgress: 0,
        }));
        return;
      }

      if (touch) {
        const pillIdx = hitTestQuickActionPills(touch, current.quickActions.pills, 12);
        if (pillIdx !== null) {
          if (pillIdx !== current.quickActions.hoveredPillIndex) {
            triggerTactileFeedback('tick', config.hapticsEnabled);
            setPieState((prev) =>
              prev.quickActions
                ? {
                    ...prev,
                    quickActions: { ...prev.quickActions, hoveredPillIndex: pillIdx },
                  }
                : prev
            );
          }
          return;
        }

        const nearSource =
          Math.hypot(
            touch.x - current.quickActions.iconCenter.x,
            touch.y - current.quickActions.iconCenter.y
          ) < 76;
        const nearAnyPill = current.quickActions.pills.some(
          (p) => Math.hypot(touch.x - p.x, touch.y - p.y) < 92
        );
        if (nearSource || nearAnyPill) {
          if (current.quickActions.hoveredPillIndex !== null) {
            setPieState((prev) =>
              prev.quickActions
                ? {
                    ...prev,
                    quickActions: { ...prev.quickActions, hoveredPillIndex: null },
                  }
                : prev
            );
          }
          return;
        }
      }

      // Pointer moved intentionally away from the fanned pills -> collapse quickActions cleanly
      setPieState((prev) => ({ ...prev, quickActions: null }));
    }

    // 2. Resolve canonical target slice identity for the Single-Active-Timer State Machine
    let targetSliceId: string | null = null;
    let targetKind: VaneGestureSliceKind | null = null;
    let targetRing: 'ring1' | 'ring2' | null = null;
    let targetIndex: number | null = null;
    let targetSubRingId: VaneSubRingId | null = null;
    let targetSubAction: Extract<PieAction, { type: 'open-sub-ring' }> | undefined;
    let targetQaCtx: { app: InstalledApp; eligibility: VaneOverPullEligibility } | null = null;

    if (hit.kind === 'ring1') {
      const slice = ring1Slices[hit.index];
      if (slice) {
        targetSliceId = makeVaneSliceKey('ring1', slice.id);
        targetRing = 'ring1';
        targetIndex = hit.index;
        if (slice.action.type === 'open-sub-ring') {
          targetKind = 'sub-ring';
          targetSubRingId = slice.action.ringId;
          targetSubAction = slice.action;
        } else {
          targetQaCtx = resolveSliceQuickActionContext('ring1', hit.index, current);
          targetKind = targetQaCtx ? 'app' : 'other';
        }
      }
    } else if (hit.kind === 'ring2' && current.activeSubRing) {
      const slice = current.activeSubRing.slices[hit.index];
      if (slice) {
        targetSliceId = makeVaneSliceKey('ring2', slice.id);
        targetRing = 'ring2';
        targetIndex = hit.index;
        targetQaCtx = resolveSliceQuickActionContext('ring2', hit.index, current);
        targetKind = targetQaCtx ? 'app' : 'other';
      }
    }

    // 3. Evaluate Armed Outward Radial Over-Pull corridor strictly for an ALREADY-ARMED app slice
    const prevGesture = gestureStateRef.current;
    const armedMeta = armedOverPullMetaRef.current;
    let inArmedPushCorridor = false;
    let crossedOverPullThreshold = false;

    if (
      isDragging &&
      touch &&
      prevGesture.isArmedForPush &&
      prevGesture.sliceKind === 'app' &&
      armedMeta &&
      armedMeta.sliceKey === prevGesture.activeSliceId &&
      hit.kind !== 'dead-zone' &&
      hit.kind !== 'slider'
    ) {
      const dist = Math.hypot(touch.x - current.anchor.x, touch.y - current.anchor.y);
      let touchDeg =
        (Math.atan2(touch.y - current.anchor.y, touch.x - current.anchor.x) * 180) / Math.PI;
      if (touchDeg < 0) touchDeg += 360;
      const angleDiff = Math.abs(signedAngleDiffDeg(touchDeg, armedMeta.eligibility.iconAngleDeg));
      const sameSliceOrOutwardRim =
        targetSliceId === prevGesture.activeSliceId || targetSliceId === null;

      inArmedPushCorridor =
        sameSliceOrOutwardRim &&
        dist >= armedMeta.eligibility.iconRadiusPx - 14 &&
        angleDiff <= VANE_OVERPULL_ANGLE_TOLERANCE_DEG;

      if (inArmedPushCorridor) {
        crossedOverPullThreshold = canTriggerArmedRadialOverPull({
          armed: true,
          anchor: current.anchor,
          touch,
          eligibility: armedMeta.eligibility,
        });
      }
    }

    // 4. Advance single global gesture state machine (Zero Bleed-Over guaranteed)
    const sliceChanged = targetSliceId !== prevGesture.activeSliceId;
    const subRingAlreadyOpen = Boolean(
      targetSubAction && current.activeSubRing?.ringId === targetSubAction.ringId
    );
    const transition = stepVaneGestureState(prevGesture, {
      nowMs,
      targetSliceId,
      targetKind,
      targetRing,
      targetIndex,
      targetSubRingId,
      velocityPxPerMs: effectiveVelPxPerMs,
      subRingDwellMs: config.subRingDwellMs,
      quickActionArmMs: config.quickActionArmMs,
      inArmedPushCorridor,
      crossedOverPullThreshold,
      subRingAlreadyOpen,
    });
    gestureStateRef.current = transition.nextState;

    if (transition.shouldCancelTimers) {
      cancelGestureTimers();
    }

    // Armed outward radial push crossed threshold -> open Quick Actions immediately!
    if (transition.event?.type === 'trigger-quick-actions') {
      openQuickActionsForSlice(
        transition.event.ring,
        transition.event.sliceIndex,
        'over-pull',
        touch
      );
      return;
    }

    // Bind or clear armedOverPullMeta strictly to activeSliceId
    if (
      transition.nextState.sliceKind === 'app' &&
      transition.nextState.activeSliceId !== null &&
      targetQaCtx &&
      targetRing &&
      targetIndex !== null
    ) {
      armedOverPullMetaRef.current = {
        sliceKey: transition.nextState.activeSliceId,
        ring: targetRing,
        index: targetIndex,
        app: targetQaCtx.app,
        eligibility: targetQaCtx.eligibility,
      };
    } else if (!transition.nextState.isArmedForPush) {
      armedOverPullMetaRef.current = null;
    }

    // If pointer just completed full Sub-Ring Dwell Delay on this move event, open now
    if (transition.event?.type === 'open-sub-ring' && targetSubAction) {
      openSubRingNow(targetSubAction);
      return;
    }

    // If pointer just completed full Quick-Action micro-pause on this move event, arm now (never open on dwell alone)
    if (transition.event?.type === 'armed-for-push') {
      triggerTactileFeedback('tick', config.hapticsEnabled);
    }

    // Start or maintain the SINGLE active timer for the activeSliceId when needed
    const nextGs = transition.nextState;
    const subRingCenter =
      nextGs.sliceKind === 'sub-ring' && targetIndex !== null && targetSubAction && !subRingAlreadyOpen
        ? resolveSubRingNodeGeometry(targetIndex, current).center
        : undefined;

    if (
      transition.needsActiveTimer &&
      nextGs.activeSliceId !== null &&
      (gestureRafRef.current === null || transition.shouldCancelTimers)
    ) {
      startSingleGestureTimer({
        expectedSliceId: nextGs.activeSliceId,
        subRingAction: targetSubAction,
        subRingCenter,
        subRingStartMs: nextGs.hoverStartTime ?? nowMs,
      });
    }

    const nextArmedSlice =
      nextGs.isArmedForPush && nextGs.ring !== null && nextGs.sliceIndex !== null
        ? { ring: nextGs.ring, index: nextGs.sliceIndex }
        : null;

    const nextDwellState =
      nextGs.sliceKind === 'sub-ring' &&
      targetSubAction &&
      subRingCenter &&
      !subRingAlreadyOpen &&
      nextGs.sliceIndex !== null
        ? {
            ringId: targetSubAction.ringId,
            sliceIndex: nextGs.sliceIndex,
            center: subRingCenter,
            startMs: nextGs.hoverStartTime ?? nowMs,
            durationMs: config.subRingDwellMs,
            progress: nextGs.dwellProgress,
          }
        : null;

    // 4b. Sticky Sub-Ring 140ms Exit Grace Debounce
    let collapseSubRingNow = false;
    if (current.activeSubRing) {
      const insideSubRingOrParent =
        hit.kind === 'ring2' ||
        (hit.kind === 'ring1' && targetSubAction?.ringId === current.activeSubRing.ringId);
      const graceResult = evaluateSubRingExitGrace(subRingExitGraceRef.current, {
        hasOpenSubRing: true,
        insideSubRingOrParent,
        inDeadZone: hit.kind === 'dead-zone',
        nowMs,
        graceMs: SUB_RING_EXIT_GRACE_MS,
      });
      subRingExitGraceRef.current = graceResult.nextState;
      if (graceResult.action === 'keep-open') {
        clearSubRingExitTimer();
      } else if (graceResult.action === 'collapse') {
        clearSubRingExitTimer();
        collapseSubRingNow = true;
      } else if (graceResult.action === 'start-grace') {
        scheduleSubRingExitGrace(graceResult.remainingMs);
      }
    } else {
      clearSubRingExitTimer();
    }

    // 5. Sync visual hover state cleanly with zero bleed-over
    if (hit.kind === 'dead-zone') {
      clearHoldTimer();
      if (!current.inDeadZone) triggerTactileFeedback('cancel', config.hapticsEnabled);
      setPieState((prev) => ({
        ...prev,
        inDeadZone: true,
        hoveredRing1Index: null,
        hoveredOuterIndex: null,
        hoveredRing2Index: null,
        activeSlider: null,
        activeSubRing: null,
        holdTriggered: false,
        quickActions: null,
        dwellState: null,
        armedQuickActionSlice: null,
        gestureActiveSliceId: null,
        isArmedForPush: false,
        dwellProgress: 0,
      }));
    } else if (hit.kind === 'ring1') {
      if (sliceChanged) {
        triggerTactileFeedback('tick', config.hapticsEnabled);
        scheduleHoldIfSupported(hit.index);
      }
      setPieState((prev) => ({
        ...prev,
        inDeadZone: false,
        hoveredRing1Index: hit.index,
        hoveredOuterIndex: null,
        hoveredRing2Index: null,
        activeSlider: null,
        activeSubRing:
          targetSubAction && prev.activeSubRing?.ringId === targetSubAction.ringId
            ? prev.activeSubRing
            : collapseSubRingNow
              ? null
              : prev.activeSubRing,
        holdTriggered: sliceChanged ? false : prev.holdTriggered,
        dwellState: nextDwellState,
        armedQuickActionSlice: nextArmedSlice,
        gestureActiveSliceId: nextGs.activeSliceId,
        isArmedForPush: nextGs.isArmedForPush,
        dwellProgress: nextGs.dwellProgress,
      }));
    } else if (hit.kind === 'outer') {
      clearHoldTimer();
      if (current.hoveredOuterIndex !== hit.index) {
        triggerTactileFeedback('tick', config.hapticsEnabled);
      }
      setPieState((prev) => ({
        ...prev,
        inDeadZone: false,
        hoveredRing1Index: nextArmedSlice?.ring === 'ring1' ? nextArmedSlice.index : null,
        hoveredOuterIndex: nextArmedSlice ? null : hit.index,
        hoveredRing2Index: null,
        activeSubRing: collapseSubRingNow ? null : prev.activeSubRing,
        activeSlider: null,
        holdTriggered: false,
        dwellState: null,
        armedQuickActionSlice: nextArmedSlice,
        gestureActiveSliceId: nextGs.activeSliceId,
        isArmedForPush: nextGs.isArmedForPush,
        dwellProgress: nextGs.dwellProgress,
      }));
    } else if (hit.kind === 'ring2') {
      clearHoldTimer();
      if (sliceChanged) {
        triggerTactileFeedback('tick', config.hapticsEnabled);
      }
      setPieState((prev) => ({
        ...prev,
        inDeadZone: false,
        hoveredOuterIndex: null,
        hoveredRing2Index: hit.index,
        activeSlider: null,
        holdTriggered: false,
        dwellState: null,
        armedQuickActionSlice: nextArmedSlice,
        gestureActiveSliceId: nextGs.activeSliceId,
        isArmedForPush: nextGs.isArmedForPush,
        dwellProgress: nextGs.dwellProgress,
      }));
    } else if (hit.kind === 'slider') {
      clearHoldTimer();
      if (allowSliderScrub) {
        if (practiceMode) setPracticeSliderTried(true);
        if (hit.sliderType === 'brightness') {
          onScrubBrightness(Math.max(0.12, hit.value));
        } else {
          onScrubVolume(hit.value);
        }
      }
      setPieState((prev) => ({
        ...prev,
        inDeadZone: false,
        hoveredRing1Index: null,
        hoveredOuterIndex: null,
        hoveredRing2Index: null,
        activeSubRing: collapseSubRingNow ? null : prev.activeSubRing,
        activeSlider: hit.sliderType,
        holdTriggered: false,
        dwellState: null,
        armedQuickActionSlice: null,
        gestureActiveSliceId: null,
        isArmedForPush: false,
        dwellProgress: 0,
      }));
    } else {
      clearHoldTimer();
      setPieState((prev) => ({
        ...prev,
        inDeadZone: false,
        hoveredRing1Index: nextArmedSlice?.ring === 'ring1' ? nextArmedSlice.index : null,
        hoveredOuterIndex: null,
        hoveredRing2Index: nextArmedSlice?.ring === 'ring2' ? nextArmedSlice.index : null,
        activeSubRing: collapseSubRingNow ? null : prev.activeSubRing,
        activeSlider: null,
        holdTriggered: false,
        dwellState: null,
        armedQuickActionSlice: nextArmedSlice,
        gestureActiveSliceId: nextGs.activeSliceId,
        isArmedForPush: nextGs.isArmedForPush,
        dwellProgress: nextGs.dwellProgress,
      }));
    }
  };

  const openStickyFan = (edge: AnchorEdge) => {
    resetGestureMachine(false);
    pointerMotionRef.current = null;
    const clampedY = handleAnchorY(stageSize.height);
    const anchorX = edge === 'right' ? stageSize.width : 0;

    triggerTactileFeedback('tick', config.hapticsEnabled);
    setPieState({
      isOpen: true,
      isSticky: true,
      edge,
      anchor: { x: anchorX, y: clampedY },
      hoveredRing1Index: null,
      hoveredOuterIndex: null,
      activeSubRing: null,
      hoveredRing2Index: null,
      activeSlider: null,
      holdTriggered: false,
      inDeadZone: false,
      quickActions: null,
      dwellState: null,
      armedQuickActionSlice: null,
      gestureActiveSliceId: null,
      isArmedForPush: false,
      dwellProgress: 0,
    });
  };

  const handleEdgePointerDown = (e: React.PointerEvent<HTMLButtonElement>, edge: AnchorEdge) => {
    e.stopPropagation();
    beginEdgeGesture(e, edge);
  };

  type EdgePoint = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>;
  const beginEdgeGesture = (e: EdgePoint, edge: AnchorEdge) => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    // The fan blooms out of the HANDLE — its centre is the anchor,
    // wherever on the tab the finger happened to land.
    const clampedY = handleAnchorY(rect.height);

    try {
      if (e.pointerId >= 0) stageEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }

    resetGestureMachine(false);
    pointerMotionRef.current = { x: localX, y: localY, t: performance.now(), smoothVel: 0 };
    // Arm edge swipe only — Vane blooms once the user slides inward past the threshold
    dragRef.current = {
      mode: 'edge-armed',
      pointerId: e.pointerId,
      startX: localX,
      startY: localY,
      moved: false,
      edge,
      anchorY: clampedY,
    };
  };

  const handleEdgeFanMove = (e: EdgePoint) => {
    const d = dragRef.current;
    if ((d.mode !== 'edge-armed' && d.mode !== 'edge-fan') || d.pointerId !== e.pointerId) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (d.mode === 'edge-armed') {
      if (Math.abs(x - d.startX) >= 8 || Math.abs(y - d.startY) >= 8) d.moved = true;
      const swipe = evaluateEdgeInwardSwipe({
        edge: d.edge,
        startX: d.startX,
        startY: d.startY,
        currentX: x,
        currentY: y,
      });
      if (!swipe.shouldOpen) return;

      d.mode = 'edge-fan';
      d.moved = true;
      const openAnchor: Point2D = {
        x: d.edge === 'right' ? rect.width : 0,
        y: d.anchorY,
      };
      const nextPieState: PieInteractionState = {
        isOpen: true,
        isSticky: false,
        edge: d.edge,
        anchor: openAnchor,
        hoveredRing1Index: null,
        hoveredOuterIndex: null,
        activeSubRing: null,
        hoveredRing2Index: null,
        activeSlider: null,
        holdTriggered: false,
        inDeadZone: true,
        quickActions: null,
        dwellState: null,
        armedQuickActionSlice: null,
        gestureActiveSliceId: null,
        isArmedForPush: false,
        dwellProgress: 0,
      };
      pieStateRef.current = nextPieState;
      triggerTactileFeedback('tick', config.hapticsEnabled);
      setPieState(nextPieState);
    }

    if (Math.hypot(x - d.startX, y - d.startY) > 10) {
      d.moved = true;
    }

    applyPolarHit(edgeHit(pieStateRef.current, x, y), true, { x, y }, true);
  };

  const edgeHit = (current: PieInteractionState, x: number, y: number) =>
      config.edgeControlStyle === 'spine'
        ? hitTestSpine(
            { x, y },
            computeSpineLayout({
              anchor: current.anchor,
              edge: current.edge,
              stageWidth: stageSize.width,
              stageHeight: stageSize.height,
              ring1Count: ring1Slices.length,
              outerCount: activeOuterSlices.length,
              subRingCount: current.activeSubRing?.slices.length ?? 0,
              sliderMode: config.sliderMode,
            })
          )
        : hitTestPie({
            anchor: current.anchor,
            touch: { x, y },
            edge: current.edge,
            metrics,
            ring1Count: ring1Slices.length,
            activeSubRingCount: current.activeSubRing?.slices.length ?? 0,
            outerRingCount: activeOuterSlices.length,
            sliderMode: config.sliderMode,
            flickToSelect: config.flickToSelect,
          });

  const handleEdgeFanEnd = (e: EdgePoint & { type: string }) => {
    const d = dragRef.current;
    if ((d.mode !== 'edge-armed' && d.mode !== 'edge-fan') || d.pointerId !== e.pointerId) return;
    const wasArmedOnly = d.mode === 'edge-armed';
    dragRef.current.mode = 'none';
    resetGestureMachine(true);

    try {
      if (stageRef.current?.hasPointerCapture(e.pointerId)) {
        stageRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if capture was already released
    }

    // A tap on Arc never opens the separate Edge Panel.
    if (wasArmedOnly) {
      pointerMotionRef.current = null;
      return;
    }

    if (e.type === 'pointercancel') {
      closePie('none');
      return;
    }
    const current = pieStateRef.current;

    if (current.quickActions) {
      const rect = stageRef.current?.getBoundingClientRect();
      const releasePt = rect
        ? { x: e.clientX - rect.left, y: e.clientY - rect.top }
        : null;
      const idx =
        current.quickActions.hoveredPillIndex ??
        (releasePt ? hitTestQuickActionPills(releasePt, current.quickActions.pills, 14) : null);
      if (idx !== null) {
        const picked = current.quickActions.pills[idx];
        if (picked) {
          executeQuickAction(current.quickActions.app, picked.action);
          return;
        }
      }
      closePie('cancel');
      return;
    }

    // The final MOVE may still be awaiting a React commit. Resolve the
    // release in the same geometry used to draw the current ring. Never
    // activate an underlying utility through an open sub-ring or slider.
    if (!current.activeSubRing && !current.activeSlider && !current.armedQuickActionSlice) {
      const rect = stageRef.current?.getBoundingClientRect();
      if (rect) {
        const hit = edgeHit(current, e.clientX - rect.left, e.clientY - rect.top);
        if (hit.kind === 'outer') {
          const slice = activeOuterSlices[hit.index];
          if (slice) { executeSlice(slice); return; }
        }
        if (hit.kind === 'dead-zone' || current.hoveredOuterIndex !== null) {
          closePie('cancel');
          return;
        }
      }
    }

    if (current.activeSlider || current.inDeadZone) {
      if (current.activeSlider && practiceMode) {
        setPracticeLastPick(
          current.activeSlider === 'brightness'
            ? `Brightness ${Math.round(runtime.brightness * 100)}%`
            : `Volume ${Math.round(runtime.volume * 100)}%`
        );
      }
      closePie('cancel');
      return;
    }

    if (current.hoveredRing2Index !== null && current.activeSubRing) {
      const target = current.activeSubRing.slices[current.hoveredRing2Index];
      if (target) {
        executeSlice(target);
        return;
      }
    }

    if (current.hoveredOuterIndex !== null && !current.activeSubRing) {
      const target = activeOuterSlices[current.hoveredOuterIndex];
      if (target) {
        executeSlice(target);
        return;
      }
    }

    if (current.hoveredRing1Index !== null) {
      const target = ring1Slices[current.hoveredRing1Index];
      if (target) {
        if (current.holdTriggered && target.holdAlternate) {
          executeAction(target.holdAlternate.action, target.holdAlternate.label);
          return;
        }
        if (target.action.type === 'open-sub-ring') {
          // Designed app groups have a primary app on release. Dwell and
          // secondary selection still use the original Arc gesture machine.
          if (isGroup(target.action.ringId) && target.action.slices[0] && !current.activeSubRing) {
            executeSlice(target.action.slices[0]);
            return;
          }
          // Strict sub-ring dwell enforcement: releasing a drag early over a sub-ring node
          // must NEVER bypass the configured Sub-Ring Dwell Delay.
          if (current.activeSubRing?.ringId === target.action.ringId) {
            setPieState((prev) => ({
              ...prev,
              isOpen: true,
              isSticky: true,
              inDeadZone: false,
              holdTriggered: false,
            }));
            return;
          }
          closePie('cancel');
          return;
        }
        executeSlice(target);
        return;
      }
    }

    closePie('cancel');
  };

  // Only a menu that remains after release needs keyboard and Back focus.
  useEffect(() => {
    if (arcOverlayMode && (runtime.assistantOpen || tool || drawerOpen || (pieState.isOpen && pieState.isSticky))) {
      getKintoNative()?.focusArcMenu?.();
    }
  }, [arcOverlayMode, runtime.assistantOpen, drawerOpen, tool, pieState.isOpen, pieState.isSticky]);

  const dismissDrawer = () => {
    onSetDrawerOpen(false);
    onPieClosed?.();
  };
  useEffect(() => {
    if (!drawerOpen || tool || pieState.isOpen) return;
    const back = (e: Event) => { e.preventDefault(); dismissDrawer(); };
    window.addEventListener('kinsys-back', back, true);
    return () => window.removeEventListener('kinsys-back', back, true);
  });

  // The small Android handle owns the initial touch stream even after
  // the full window appears. Feed it into the same gesture path as Home.
  React.useLayoutEffect(() => {
    if (!arcOverlayMode) return;
    const receive = (event: Event) => {
      event.preventDefault();
      const { phase, edge, x, y, startX, startY } = (event as CustomEvent).detail;
      const point = { pointerId: -1, clientX: x, clientY: y };
      if (phase === 'start') {
        beginEdgeGesture({ pointerId: -1, clientX: startX, clientY: startY }, edge);
      }
      if (phase === 'start' || phase === 'move') {
        handleEdgeFanMove(point);
      } else {
        const armed = dragRef.current.mode === 'edge-armed';
        handleEdgeFanEnd({ ...point, type: phase === 'up' ? 'pointerup' : 'pointercancel' });
        if (armed) onPieClosed?.();
      }
    };
    window.addEventListener('kinsys-arc-pointer', receive);
    return () => window.removeEventListener('kinsys-arc-pointer', receive);
  });

  const handleOverlayPolarRelease = (
    hit: ReturnType<typeof hitTestPie>,
    wasDragging: boolean,
    touchPoint: Point2D
  ) => {
    const current = pieStateRef.current;
    resetGestureMachine(true);

    if (current.quickActions) {
      const idx =
        current.quickActions.hoveredPillIndex ??
        hitTestQuickActionPills(touchPoint, current.quickActions.pills, 14);
      if (idx !== null) {
        const picked = current.quickActions.pills[idx];
        if (picked) {
          executeQuickAction(current.quickActions.app, picked.action);
          return;
        }
      }
      // In sticky mode, if user just fanned Quick Actions via Over-Pull/Dwell drag and lifted off-pill,
      // keep the Quick Action pills open so they can tap any pill cleanly; tapping outside dismisses.
      if (wasDragging) {
        return;
      }
      setPieState((prev) => ({ ...prev, quickActions: null }));
      return;
    }

    if (hit.kind === 'dead-zone' || hit.kind === 'outside') {
      closePie('cancel');
      return;
    }
    if (hit.kind === 'slider') {
      if (practiceMode) setPracticeSliderTried(true);
      triggerTactileFeedback('tick', config.hapticsEnabled);
      return;
    }
    if (hit.kind === 'ring2' && current.activeSubRing) {
      const target = current.activeSubRing.slices[hit.index];
      if (target) executeSlice(target);
      return;
    }
    if (hit.kind === 'outer' && !current.activeSubRing) {
      const target = activeOuterSlices[hit.index];
      if (target) executeSlice(target);
      return;
    }
    if (hit.kind === 'ring1') {
      const target = ring1Slices[hit.index];
      if (target) {
        if (current.holdTriggered && target.holdAlternate) {
          executeAction(target.holdAlternate.action, target.holdAlternate.label);
          return;
        }
        if (target.action.type === 'open-sub-ring') {
          if (!wasDragging) executeSlice(target);
        } else {
          executeSlice(target);
        }
      }
    }
  };

  const handleStageSwipeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    // Drawer opens on swipe-up ONLY from the bare home surface —
    // never over the pie, the settings sheet, the brief, an open app,
    // the drawer itself, the lock screen or practice mode.
    if (
      pieState.isOpen ||
      drawerOpen ||
      activeApp ||
      runtime.screenLocked ||
      practiceMode ||
      mobileSettingsOpen ||
      runtime.assistantOpen ||
      performance.now() - pieClosedAtRef.current < 400
    )
      return;
    dragRef.current = {
      mode: 'swipe-up',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      edge: 'right',
      anchorY: 0,
    };
  };

  const handleStageSwipeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (d.mode === 'edge-armed' || d.mode === 'edge-fan') {
      handleEdgeFanMove(e);
      return;
    }
    if (d.mode !== 'swipe-up' || d.pointerId !== e.pointerId) return;
    if (d.startY - e.clientY > 56) {
      dragRef.current.mode = 'none';
      triggerTactileFeedback('tick', config.hapticsEnabled);
      onSetDrawerOpen(true);
    }
  };

  const handleStageSwipeEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.mode === 'edge-armed' || dragRef.current.mode === 'edge-fan') {
      handleEdgeFanEnd(e);
      return;
    }
    if (dragRef.current.mode === 'swipe-up') {
      dragRef.current.mode = 'none';
    }
  };

  const handleScrubFromSticky = (type: CurvedSliderType, value: number) => {
    resetGestureMachine(true);
    triggerTactileFeedback('tick', config.hapticsEnabled);
    if (practiceMode) setPracticeSliderTried(true);
    if (type === 'brightness') {
      onScrubBrightness(Math.max(0.12, value));
    } else {
      onScrubVolume(value);
    }
    setPieState((prev) => ({ ...prev, activeSlider: type }));
  };

  const timeString = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: config.clock12,
  });
  const dateString = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const shortDateString = now.toLocaleDateString([], { day: 'numeric', weekday: 'short' });
  const showRightHandle = config.handedness === 'right' || config.handedness === 'both';
  const showLeftHandle = config.handedness === 'left' || config.handedness === 'both';
  const edgeAvailability = evaluateEdgeHandleAvailability({
    config,
    activeApp,
    settingsOpen: mobileSettingsOpen,
    screenLocked: runtime.screenLocked,
    pieOpen: pieState.isOpen,
  });
  const handlesVisible = !arcOverlayMode && !panelOpen && !tool && !runtime.assistantOpen && edgeAvailability.available;
  const homeScreenVisible =
    !arcOverlayMode &&
    !drawerOpen &&
    !activeApp &&
    !runtime.screenLocked &&
    !practiceMode;

  const dimOpacity = Math.max(0, Math.min(0.58, (1 - runtime.brightness) * 0.65));
  const handleOpacity = Math.max(0, Math.min(1, config.handleOpacityPct / 100));
  const handleTopPct = Math.max(4, Math.min(96, ((config.handleVerticalPct - 10) / 82) * 100));
  const activeThemePalette = useMemo(
    () => getVaneThemePalette(config.theme, wallpaper),
    [config.theme, wallpaper]
  );
  const arcThemeVars = useMemo(
    () => getArcThemeCssVars(activeThemePalette),
    [activeThemePalette]
  );
  const handleAccent = activeThemePalette.primary;

  return (
    <div
      ref={stageRef}
      data-testid="android-phone-stage"
      data-theme={config.theme}
      data-brightness={Math.round(runtime.brightness * 100)}
      data-volume={Math.round(runtime.volume * 100)}
      data-fan-open={pieState.isOpen ? 'true' : 'false'}
      onPointerDown={handleStageSwipeStart}
      onPointerMove={handleStageSwipeMove}
      onPointerUp={handleStageSwipeEnd}
      onPointerCancel={handleStageSwipeEnd}
      className="relative w-full h-full overflow-hidden select-none touch-none bg-[#0B0D12] text-white"
      style={{
        ...(arcThemeVars as React.CSSProperties),
        backgroundImage: isNativeShell() ? undefined : wallpaper.fallbackGradient,
      }}
    >
      {/* Live Wallpaper Layer */}
      {!isNativeShell() && !imgFailed && !practiceMode && (
        <img
          src={wallpaper.imageUrl}
          alt={`${wallpaper.name} wallpaper`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300"
        />
      )}

      {/* Keep the translucent contrast scrim on Home only. */}
      {!arcOverlayMode && <div
        data-testid="home-shading"
        className={`${isNativeShell() ? 'fixed' : 'absolute'} inset-0 pointer-events-none`}
        style={{
          background: practiceMode
            ? 'linear-gradient(180deg, #0E1520 0%, #0A1019 100%)'
            : isNativeShell() || runtime.darkThemeEnabled
              ? 'linear-gradient(180deg, rgba(6,8,14,0.62) 0%, rgba(6,8,14,0.16) 36%, rgba(6,8,14,0.12) 72%, rgba(6,8,14,0.68) 100%)'
              : 'linear-gradient(180deg, rgba(226,232,240,0.22) 0%, rgba(248,250,252,0.06) 36%, rgba(15,23,42,0.16) 72%, rgba(15,23,42,0.52) 100%)',
        }}
      />}

      {/* Android draws its own status bar in the shell. */}
      {!isNativeShell() && <div
        className={`relative flex items-center justify-between px-6 pt-3 pb-1 text-xs font-medium transition-colors duration-200 ${
          activeApp?.id === 'sudoku'
            ? sudokuIsLight
              ? 'z-[35] text-[#1C2229]'
              : 'z-[35] text-white/90'
            : 'z-10 text-white/90'
        }`}
      >
        <span className="tabular-nums">{timeString}</span>
        <div className="flex items-center gap-2">
          {runtime.wifiEnabled && (
            <Wifi size={12} className="opacity-85" aria-label="Wi-Fi on" />
          )}
          {runtime.bluetoothEnabled && (
            <Bluetooth size={11} className="opacity-75" aria-label="Bluetooth on" />
          )}
          {runtime.batterySaverEnabled && (
            <BatteryCharging
              size={12}
              className="text-amber-300"
              aria-label="Battery Saver on"
            />
          )}
          {runtime.flashlightOn && (
            <Flashlight
              size={12}
              className={
                activeApp?.id === 'sudoku' && sudokuIsLight ? 'text-amber-600' : 'text-amber-300'
              }
              aria-label="Torch on"
            />
          )}
          {runtime.dndEnabled && (
            <MinusCircle
              size={12}
              className={
                activeApp?.id === 'sudoku' && sudokuIsLight ? 'text-teal-700' : 'text-sky-300'
              }
              aria-label="Do Not Disturb on"
            />
          )}
          {runtime.autoRotateEnabled && (
            <RotateCw
              size={12}
              className={
                activeApp?.id === 'sudoku' && sudokuIsLight ? 'text-[#475569]' : 'text-white/80'
              }
              aria-label="Auto-rotate on"
            />
          )}
          <Wifi size={13} aria-hidden="true" />
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Battery size={14} aria-hidden="true" />
            <span>88%</span>
          </span>
        </div>
      </div>}

      {/* Live weather layer — real conditions over the wallpaper,
          under the home content (shell only) */}
      {isNativeShell() && weather && config.weatherEnabled && homeScreenVisible && (
        <WeatherLayer
          weather={weather}
          style={config.weatherStyle}
          intensity={config.weatherIntensity}
        />
      )}

      {/* Practice Sandbox Layer OR Ambient Launcher Home Screen */}
      {arcOverlayMode ? null : practiceMode ? (
        <div
          className="relative z-10 flex flex-col justify-between h-[calc(100%-36px)] px-6 pt-5 pb-6"
          data-testid="practice-mode-view"
        >
          <div className="space-y-2.5">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">
              {practiceLastPick
                ? `That was ${practiceLastPick}`
                : pieState.isOpen
                  ? 'Now slide to a slice'
                  : 'Swipe in from the edge'}
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              {practiceSliderTried
                ? 'Smooth! You just scrubbed the curved perimeter band. Try holding Recents for Previous app, or All Apps for Assistant.'
                : practiceLastPick
                  ? 'In practice mode the pie only announces what you picked. Next, slide onto Work or Media to open a sub-ring, or slide past the outer ring onto the curved brightness band.'
                  : 'Start on the edge handle and drag toward the middle of the screen. Lift on any slice to trigger it, or return to the center clock to cancel.'}
            </p>
          </div>

          {/* Floating Edge Gesture Hint Pill */}
          {!pieState.isOpen && (
            <div
              className={`self-end flex items-center gap-2 px-3.5 py-2 rounded-full bg-white text-[#111827] text-xs font-semibold shadow-lg ${
                config.handedness === 'left' ? 'self-start' : 'self-end'
              }`}
            >
              <span>
                {config.handedness === 'left'
                  ? 'Swipe in from left edge →'
                  : '← Swipe in from right edge'}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onExitPractice}
            className="w-full py-3 rounded-full bg-[#9EC5FE] text-[#0B1D36] text-xs font-semibold hover:bg-[#B4D4FF] transition-colors"
          >
            Done
          </button>
        </div>
      ) : (
        <div className="relative z-10 px-6 pt-2"
          style={config.artifactEnabled && config.artifactPlacement === 'top-ambient' ? { paddingTop: 182 } : undefined}>
          {/* Unobtrusive Top-Left '🧪' Live Context Simulator Pill */}
          {!isNativeShell() && homeScreenVisible && (
            <div className="mb-2 flex items-center justify-start">
              <SimulateIncomingDrawer
                shieldTier={shieldTier}
                onSetShieldTier={onSetShieldTier}
                isParsing={isParsingIncoming}
                lastFeedback={infomaticStore.lastFeedback}
                parseError={parseError}
                silencedCount={infomaticStore.silencedDigest.length}
                activeCount={infomaticStore.priorityItems.length}
                onSimulateIncoming={onSimulateIncoming}
              />
            </div>
          )}

          {config.showClock && <div data-testid="home-clock"
            className="font-display leading-none font-light tracking-[-0.03em] text-white tabular-nums"
            style={{ fontSize: 'clamp(44px, 7.5vh, 64px)' }}
          >
            {timeString}
          </div>}
          {config.showDate && <div className="mt-1.5 text-sm font-medium text-white/85">{dateString}</div>}
          <div className="mt-1 text-xs text-white/60 tabular-nums">
            {weatherPrefix.replace(/ · $/, '')}
            {config.showDeviceLevels && <>{weatherPrefix && ' · '}Brightness {runtime.brightnessKnown === false ? '—' : Math.round(runtime.brightness * 100) + '%'} · Volume{' '}
            {runtime.volumeKnown === false ? '—' : Math.round(runtime.volume * 100) + '%'}</>}
          </div>

          {/* Media slot — KinSys shell: REAL media sessions only. No
              session, no slot at all (Michael, 2026-12-07); a live
              session renders the Trap Nation-style visualizer with the
              controls folded in, not a card. Outside the shell the
              authored strip stays for the design preview. */}
          {isNativeShell() ? (
            config.showMedia && mediaSession ? (
              <MediaVisualizer
                session={mediaSession}
                onTogglePlay={onTogglePlay}
                onNextTrack={onNextTrack}
                onPrevTrack={onPrevTrack}
              />
            ) : null
          ) : (
            <div className="mt-5 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-black/35 backdrop-blur-md border border-white/12">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{track.title}</div>
                <div className="text-[11px] text-white/65 truncate">{track.artist}</div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePlay();
                }}
                aria-label={runtime.isPlaying ? 'Pause playback' : 'Resume playback'}
                className="w-10 h-10 rounded-full bg-white/14 hover:bg-white/24 flex items-center justify-center shrink-0 transition-colors"
              >
                {runtime.isPlaying ? (
                  <Pause size={15} aria-hidden="true" />
                ) : (
                  <Play size={15} aria-hidden="true" />
                )}
              </button>
            </div>
          )}

          {/* Native Built-in Focus Module: Sudoku */}
          {(() => {
            const sudokuApp = appsById.get('sudoku');
            if (!config.showSudoku || !sudokuApp) return null;
            return (
              <button
                type="button"
                data-testid="home-sudoku-widget"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerTactileFeedback('confirm', config.hapticsEnabled);
                  onLaunchApp(sudokuApp);
                }}
                className="mt-2.5 w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-black/32 hover:bg-black/44 backdrop-blur-md border border-white/12 text-left transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                    <Grid3X3 size={15} className="text-white/90" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">Sudoku</div>
                    <div className="text-[11px] text-white/65 tabular-nums truncate">
                      {sudokuHomeSummary.difficultyLabel} · {sudokuHomeSummary.filledCount}/81 ·{' '}
                      {sudokuHomeSummary.slotCount}{' '}
                      {sudokuHomeSummary.slotCount === 1 ? 'board' : 'boards'}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-teal-300 shrink-0">Play</span>
              </button>
            );
          })()}
        </div>
      )}

      {/* Kinto Aura — Opalescent Orb, Idle Pinned Anchors, Compact Tap Brief & Hold-to-Bloom Satellites */}
      {config.artifactEnabled &&
        config.artifactPlacement !== 'edge-only' &&
        (homeScreenVisible || (drawerOpen && !arcOverlayMode && !practiceMode && !activeApp && !runtime.screenLocked)) && (
          <div className={drawerOpen ? 'invisible' : 'contents'} inert={drawerOpen}>
          <AuraHomeCluster
            config={config}
            apps={apps}
            briefOpen={!isNativeShell() && runtime.assistantOpen}
            onSetBriefOpen={onSetAssistantOpen}
            onLaunchApp={onLaunchApp}
            onOpenBriefItem={onOpenBriefItem}
            onConfirmAuraAction={(target) => {
              // A drop must DO something: open the satellite's exact
              // notification, or launch the target app. (It used to
              // only toast — Michael: "does nothing".)
              if (onAuraDropConfirm) {
                onAuraDropConfirm(target);
              } else {
                showToast(`${target.actionPill} · ${target.app.label}`);
              }
            }}
            onBriefNotice={showToast}
            shieldTier={shieldTier}
            onSetShieldTier={onSetShieldTier}
            infomaticStore={infomaticStore}
            onToggleCleanedOutreach={onToggleCleanedOutreach}
          />
          </div>
        )}

      {/* System-Wide Always-On-Top Left Edge Swipe Zone (stays active over apps, drawer & Settings) */}
      {showLeftHandle && handlesVisible && (
        <button
          type="button"
          aria-label="Open Left Arc"
          data-testid="edge-handle-left"
          onPointerDown={(e) => handleEdgePointerDown(e, 'left')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openStickyFan('left');
            }
          }}
          className={`absolute left-0 top-[10%] bottom-[8%] z-[60] ${
            mobileSettingsOpen || drawerOpen ? 'w-4' : 'w-9'
          } group touch-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-white`}
        >
          <span
            className="absolute inset-x-0 pointer-events-none"
            style={{ top: `${handleTopPct}%` }}
          >
            <EdgeHandleVisual
              shape={config.handleShape}
              edge="left"
              lengthPx={config.handleLengthPx}
              thicknessPx={config.handleThicknessPx}
              opacity={handleOpacity}
              accentColor={handleAccent}
            />
          </span>
        </button>
      )}

      {/* System-Wide Always-On-Top Right Edge Swipe Zone (stays active over apps, drawer & Settings) */}
      {showRightHandle && handlesVisible && (
        <button
          type="button"
          aria-label="Open Right Arc"
          data-testid="edge-handle-right"
          onPointerDown={(e) => handleEdgePointerDown(e, 'right')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openStickyFan('right');
            }
          }}
          className={`absolute right-0 top-[10%] bottom-[8%] z-[60] ${
            mobileSettingsOpen || drawerOpen ? 'w-4' : 'w-9'
          } group touch-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-white`}
        >
          <span
            className="absolute inset-x-0 pointer-events-none"
            style={{ top: `${handleTopPct}%` }}
          >
            <EdgeHandleVisual
              shape={config.handleShape}
              edge="right"
              lengthPx={config.handleLengthPx}
              thicknessPx={config.handleThicknessPx}
              opacity={handleOpacity}
              accentColor={handleAccent}
            />
          </span>
        </button>
      )}

      {/* Bottom Natural Thumb Zone Affordance */}
      {homeScreenVisible && (
        <div className="absolute bottom-0 inset-x-0 z-10 px-5 pb-4 pt-3 flex items-end justify-between">
          <div className="w-11" />
          <button
            type="button"
            onClick={() => {
              triggerTactileFeedback('tick', config.hapticsEnabled);
              onSetDrawerOpen(true);
            }}
            aria-label="Open All Apps Drawer"
            className="flex flex-col items-center gap-1 min-h-[44px] px-4 py-1 text-white/75 hover:text-white transition-colors"
          >
            <ChevronUp size={16} aria-hidden="true" />
            <span className="text-[11px] font-medium tracking-wide">All Apps</span>
          </button>

          {showMobileSettingsButton ? (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Customize Kinto Launcher"
              className="relative w-11 h-11 rounded-full bg-white/16 backdrop-blur-md border border-white/18 flex items-center justify-center text-white hover:bg-white/26 transition-colors"
            >
              <SlidersHorizontal size={17} aria-hidden="true" />
              <UpdateDot/>
            </button>
          ) : (
            <div className="w-11" />
          )}
        </div>
      )}

      {config.panelEnabled && !arcOverlayMode && homeScreenVisible && !mobileSettingsOpen &&
        !pieState.isOpen && !tool && !panelOpen && (
          <button aria-label="Open Edge Panel" data-testid="panel-handle"
            className="absolute z-[61] touch-none h-[72px] w-[26px] -translate-y-1/2"
            style={{[panelLeft ? 'left':'right']: 0, top: config.handleVerticalPct < 50 ? '77%' : '23%'}}
            onPointerDown={e=>{
              e.stopPropagation();
              panelStart.current={x:e.clientX,y:e.clientY};
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerUp={e=>{
              e.stopPropagation();
              const start=panelStart.current;
              panelStart.current=null;
              if(!start) return;
              const dx=(e.clientX-start.x)*(panelLeft?1:-1), dy=Math.abs(e.clientY-start.y);
              if ((dx>=12 && dx>dy*.55) || (Math.abs(dx)<8 && dy<8)) setPanelOpen(true);
            }}
            onPointerCancel={()=>{panelStart.current=null}}
            onClick={e=>{if(e.detail===0) setPanelOpen(true)}}>
            <EdgeHandleVisual shape="pill" edge={config.panelSide} lengthPx={44}
              thicknessPx={4} opacity={0.82} accentColor="#CBD5E1"/>
          </button>
      )}
      {panelOpen && <EdgePanel apps={arcOverlayMode ? apps.filter(a=>a.id!=='sudoku') : apps}
        left={panelLeft} weather={weather} launch={onLaunchApp}
        dismiss={()=>{setPanelOpen(false);onPieClosed?.();}}/>}
      {isNativeShell() && runtime.assistantOpen && (
        <IntelligenceBrief apps={arcOverlayMode ? apps.filter(a=>a.id!=='sudoku') : apps}
          dismiss={() => { onSetAssistantOpen(false); onPieClosed?.(); }}
          launch={onLaunchApp} openItem={onOpenBriefItem} />
      )}
      {tool && <KintoToolSheet tool={tool} weather={weather} dismiss={()=>{setTool(null);onPieClosed?.();}}/>}

      {/* Sensu Radial Pie Overlay */}
      <SensuPieFan
        stageWidth={stageSize.width}
        stageHeight={stageSize.height}
        state={pieState}
        metrics={metrics}
        ring1Slices={ring1Slices}
        outerSlices={activeOuterSlices}
        appsById={appsById}
        edgeControlStyle={config.edgeControlStyle}
        arcSkin={config.arcSkin}
        theme={config.theme}
        wallpaper={wallpaper}
        sliderMode={config.sliderMode}
        cornerRadiusPx={config.cornerRadiusPx}
        dimOpacityPct={config.dimOpacityPct}
        centerContent={config.centerContent}
        motionStyle={config.motionStyle}
        flickToSelect={config.flickToSelect}
        brightness={runtime.brightness}
        volume={runtime.volume}
        isTorchOn={runtime.flashlightOn}
        isDndOn={runtime.dndEnabled}
        isAutoRotateOn={runtime.autoRotateEnabled}
        isWifiOn={runtime.wifiEnabled}
        isBluetoothOn={runtime.bluetoothEnabled}
        isMobileDataOn={runtime.mobileDataEnabled}
        isDarkThemeOn={runtime.darkThemeEnabled}
        isBatterySaverOn={runtime.batterySaverEnabled}
        shizukuConnected={config.shizukuConnected}
        timeString={timeString}
        shortDateString={shortDateString}
        onPolarHover={(hit, touchPoint, isDragging) =>
          applyPolarHit(hit, false, touchPoint, isDragging)
        }
        onPolarRelease={handleOverlayPolarRelease}
        onPolarLeave={() => {
          resetGestureMachine(false);
          setPieState((prev) => ({
            ...prev,
            hoveredRing1Index: null,
            hoveredOuterIndex: null,
            hoveredRing2Index: null,
            activeSlider: null,
            holdTriggered: false,
            dwellState: null,
            armedQuickActionSlice: null,
            gestureActiveSliceId: null,
            isArmedForPush: false,
            dwellProgress: 0,
          }));
        }}
        onTriggerSlice={executeSlice}
        onTriggerQuickAction={executeQuickAction}
        onHoverQuickAction={(idx) => {
          setPieState((prev) =>
            prev.quickActions
              ? { ...prev, quickActions: { ...prev.quickActions, hoveredPillIndex: idx } }
              : prev
          );
        }}
        onScrubSlider={handleScrubFromSticky}
        onExitComplete={finishExit}
        onClose={() => closePie('cancel')}
      />

      {/* One-Handed App Drawer */}
      {drawerOpen && (
        <OneHandAppDrawer
          apps={arcOverlayMode ? apps.filter(a => a.id !== 'sudoku') : apps}
          config={config}
          handedness={config.handedness}
          hapticsEnabled={config.hapticsEnabled}
          onLaunchApp={app => { dismissDrawer(); onLaunchApp(app); }}
          onTool={name => { onSetDrawerOpen(false); setTool(name); }}
          onPinApp={onPinApp}
          onOpenSettings={() => {
            dismissDrawer();
            if (arcOverlayMode) getKintoNative()?.showLauncherSettings?.();
            else onOpenSettings();
          }}
          onClose={dismissDrawer}
        />
      )}

      {/* Simulated Launched Android App Window */}
      {activeApp && (
        <SimulatedAppView
          app={activeApp}
          runtime={runtime}
          hapticsEnabled={config.hapticsEnabled}
          edgeSuppressedReason={edgeAvailability.suppressedReason}
          onTogglePlay={onTogglePlay}
          onNextTrack={onNextTrack}
          onPrevTrack={onPrevTrack}
          onChangeVolume={onScrubVolume}
          onOpenSettingsStudio={() => {
            onOpenSettings();
          }}
          onCloseHome={onCloseApp}
          onSudokuThemeLightChange={setSudokuIsLight}
        />
      )}

      {/* Mobile Settings Sheet rendered inside the stage at z-40 so Vane edge handle (z-[60]) stays LIVE on top */}
      {mobileSettingsOverlay}

      {/* Ambient Lock Screen (Triggered via Outer Ring Lock Screen slice) */}
      {runtime.screenLocked && (
        <button
          type="button"
          onClick={() => onSetScreenLocked(false)}
          aria-label="Unlock screen"
          data-testid="lock-screen-overlay"
          className="absolute inset-0 z-[75] bg-black flex flex-col items-center justify-between py-16 px-6 text-white cursor-pointer"
        >
          <div className="text-center">
            <div className="font-display text-6xl font-light tracking-tight tabular-nums">
              {timeString}
            </div>
            <div className="mt-2 text-xs text-slate-400">{dateString}</div>
          </div>
          <div className="flex flex-col items-center gap-2 text-slate-400">
            <span className="w-12 h-12 rounded-full border border-white/25 flex items-center justify-center">
              <Fingerprint size={22} aria-hidden="true" />
            </span>
            <span className="text-[11px]">Tap to wake</span>
          </div>
        </button>
      )}

      {/* Top Shizuku Status Confirmation Pill */}
      {shizukuStatusPill && (
        <div
          className="absolute top-11 left-1/2 -translate-x-1/2 z-[84] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0B1220]/92 backdrop-blur-xl text-white border border-amber-300/40 text-[11.5px] font-semibold shadow-[0_10px_28px_rgba(0,0,0,0.48)] pointer-events-none whitespace-nowrap"
          role="status"
          data-testid="shizuku-status-pill"
        >
          <Zap size={12} className="text-amber-300 fill-amber-300 shrink-0" aria-hidden="true" />
          <span>{shizukuStatusPill}</span>
        </div>
      )}

      {/* 3-Step Shizuku Setup Bottom Sheet (slides up when tapping a Shizuku action while Not Connected) */}
      <ShizukuSetupSheet
        open={shizukuSetupOpen}
        pendingActionId={pendingShizukuActionId}
        onConfirmStarted={onConfirmShizukuStarted}
        onClose={onCloseShizukuSetup}
        nativeStatus={shizukuNativeStatus}
      />

      {/* Screenshot Shutter Flash & System Toast */}
      {screenshotFlash && (
        <div
          className="absolute inset-0 z-[80] bg-white/85 pointer-events-none transition-opacity duration-150"
          aria-hidden="true"
        />
      )}
      {toastMessage && (
        <div
          className="absolute bottom-16 left-1/2 -translate-x-1/2 z-[80] px-3.5 py-1.5 rounded-full bg-[#0F172A]/92 backdrop-blur-md text-white border border-cyan-200/35 text-xs font-semibold shadow-lg pointer-events-none whitespace-nowrap"
          role="status"
          data-testid="stage-toast"
        >
          {toastMessage}
        </div>
      )}

      {/* Torch Rim Glow Overlay */}
      {runtime.flashlightOn && (
        <div
          className="absolute inset-0 z-[72] pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 42px rgba(251, 191, 36, 0.45)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Live Brightness Dimming Filter (keeps Sensu pie crisp above z-25) */}
      <div
        className="absolute inset-0 z-[25] bg-black pointer-events-none transition-opacity duration-100"
        style={{ opacity: isNativeShell() ? 0 : dimOpacity }}
        aria-hidden="true"
      />
    </div>
  );
}
