import { isNativeShell } from '../utils/nativeBridge';
import React, { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  ChevronRight,
  Clipboard,
  Clock,
  Grid3X3,
  Inbox,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  Mic,
  Music,
  Navigation,
  Play,
  Plus,
  ScanText,
  Search,
  Send,
  Shield,
  Sparkles,
  StickyNote,
  Sun,
  Video,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type {
  AnchorEdge,
  CurvedSliderMode,
  EdgeControlStyle,
  InstalledApp,
  PieAction,
  PieCenterContent,
  PieMotionStyle,
  PieSlice,
  SensuTheme,
  WallpaperOption,
} from '../types/launcher';
import {
  buildFacetedBladeSvgPath,
  computeSpineLayout,
  hitTestSpine,
  type SpineSliderRect,
} from '../utils/edgeControlGeometry';
import {
  arcSegmentForFractionRange,
  BRIGHTNESS_BOT_FRAC,
  BRIGHTNESS_TOP_FRAC,
  buildAnnularSectorSvgPath,
  buildArcSvgPath,
  type CurvedSliderType,
  fanStartDeg,
  FAN_SWEEP_DEG,
  hitTestPie,
  type PieMetrics,
  polarToCartesian,
  type Point2D,
  sliceArc,
  VOLUME_BOT_FRAC,
  VOLUME_TOP_FRAC,
} from '../utils/pieGeometry';
import {
  type ArcSkinId,
  buildTacticalOscilloscopePoints,
  computeSegmentedBlocks,
  FROSTBITE_HUD_MOTION,
  getArcSkinConfig,
  LOS_SANTOS_MOTION,
  MW2_TF141_MOTION,
  resolveArcSkinSurface,
  resolveEffectiveSkinAtmosphere,
  withAlpha,
} from '../utils/arcSkins';
import {
  formatTelemetryLabel,
  getArcThemeCssVars,
  getVaneThemePalette,
  type ThemePalette,
} from '../utils/vaneThemes';
import {
  getArchitectureSliderSpec,
  getSkinSurfaceSpec,
} from '../utils/vaneVisualCraft';
import {
  evaluateVaneOverPullEligibility,
  isSliceQuickActionEligible,
  type PositionedQuickActionPill,
  type QuickActionFanDirection,
  type QuickActionTriggerMode,
  type VaneAppQuickAction,
} from '../utils/vaneQuickActions';
import { AppIconGlyph, SliceSymbol } from './AppIconGlyph';
import { ArcVerticalSlider } from './ArcVerticalSlider';
import { VaneCurvedSliderArc } from './VaneCurvedSliderArc';

export interface VaneQuickActionState {
  app: InstalledApp;
  sourceRing: 'ring1' | 'ring2';
  sliceIndex: number;
  triggerMode: QuickActionTriggerMode;
  fanDirection: QuickActionFanDirection;
  iconCenter: Point2D;
  pills: PositionedQuickActionPill[];
  hoveredPillIndex: number | null;
}

export interface VaneDwellState {
  ringId: import('../utils/slicesArchitect').SubRingSourceId;
  sliceIndex: number;
  center: Point2D;
  startMs: number;
  durationMs: number;
  progress: number;
}

export interface PieInteractionState {
  isOpen: boolean;
  isSticky: boolean;
  edge: AnchorEdge;
  anchor: Point2D;
  hoveredRing1Index: number | null;
  hoveredOuterIndex: number | null;
  activeSubRing: Extract<PieAction, { type: 'open-sub-ring' }> | null;
  hoveredRing2Index: number | null;
  activeSlider: CurvedSliderType | null;
  holdTriggered: boolean;
  inDeadZone: boolean;
  quickActions: VaneQuickActionState | null;
  dwellState: VaneDwellState | null;
  armedQuickActionSlice: { ring: 'ring1' | 'ring2'; index: number } | null;
  gestureActiveSliceId: string | null;
  isArmedForPush: boolean;
  dwellProgress: number;
}

function renderQuickActionIcon(iconName: VaneAppQuickAction['iconName'], color: string) {
  const props = { size: 13, color, strokeWidth: 2, 'aria-hidden': true as const };
  switch (iconName) {
    case 'MessageSquare':
      return <MessageSquare {...props} />;
    case 'Send':
      return <Send {...props} />;
    case 'Mic':
      return <Mic {...props} />;
    case 'Plus':
      return <Plus {...props} />;
    case 'Link2':
      return <Link2 {...props} />;
    case 'Shield':
      return <Shield {...props} />;
    case 'Camera':
      return <Camera {...props} />;
    case 'ScanText':
      return <ScanText {...props} />;
    case 'Sparkles':
      return <Sparkles {...props} />;
    case 'Mail':
      return <Mail {...props} />;
    case 'Inbox':
      return <Inbox {...props} />;
    case 'Search':
      return <Search {...props} />;
    case 'Calendar':
      return <Calendar {...props} />;
    case 'Video':
      return <Video {...props} />;
    case 'Clock':
      return <Clock {...props} />;
    case 'StickyNote':
      return <StickyNote {...props} />;
    case 'Clipboard':
      return <Clipboard {...props} />;
    case 'Navigation':
      return <Navigation {...props} />;
    case 'MapPin':
      return <MapPin {...props} />;
    case 'Music':
      return <Music {...props} />;
    case 'Play':
      return <Play {...props} />;
    case 'Grid3X3':
      return <Grid3X3 {...props} />;
    case 'Zap':
    default:
      return <Zap {...props} />;
  }
}

interface SensuPieFanProps {
  stageWidth: number;
  stageHeight: number;
  state: PieInteractionState;
  metrics: PieMetrics;
  ring1Slices: PieSlice[];
  outerSlices: PieSlice[];
  appsById: Map<string, InstalledApp>;
  arcSkin: ArcSkinId;
  edgeControlStyle: EdgeControlStyle;
  theme: SensuTheme;
  wallpaper: WallpaperOption;
  sliderMode: CurvedSliderMode;
  cornerRadiusPx: number;
  dimOpacityPct: number;
  centerContent: PieCenterContent;
  motionStyle: PieMotionStyle;
  flickToSelect: boolean;
  brightness: number;
  volume: number;
  isTorchOn: boolean;
  isDndOn: boolean;
  isAutoRotateOn: boolean;
  isWifiOn: boolean;
  isBluetoothOn: boolean;
  isMobileDataOn: boolean;
  isDarkThemeOn: boolean;
  isBatterySaverOn: boolean;
  shizukuConnected: boolean;
  timeString: string;
  shortDateString: string;
  onPolarHover: (
    hit: ReturnType<typeof hitTestPie>,
    touchPoint: Point2D,
    isDragging: boolean
  ) => void;
  onPolarRelease: (
    hit: ReturnType<typeof hitTestPie>,
    wasDragging: boolean,
    touchPoint: Point2D
  ) => void;
  onPolarLeave?: () => void;
  onTriggerSlice: (slice: PieSlice) => void;
  onTriggerQuickAction: (app: InstalledApp, action: VaneAppQuickAction) => void;
  onHoverQuickAction: (index: number | null) => void;
  onScrubSlider: (type: CurvedSliderType, value: number) => void;
  onExitComplete?: () => void;
  onClose: () => void;
}

export { getVaneThemePalette as getThemePalette, type ThemePalette } from '../utils/vaneThemes';
const getThemePalette = getVaneThemePalette;

export function SensuPieFan({
  stageWidth,
  stageHeight,
  state,
  metrics,
  ring1Slices,
  outerSlices,
  appsById,
  arcSkin,
  edgeControlStyle,
  theme,
  wallpaper,
  sliderMode,
  cornerRadiusPx,
  dimOpacityPct,
  centerContent,
  motionStyle,
  flickToSelect,
  brightness,
  volume,
  isTorchOn,
  isDndOn,
  isAutoRotateOn,
  isWifiOn,
  isBluetoothOn,
  isMobileDataOn,
  isDarkThemeOn,
  isBatterySaverOn,
  shizukuConnected,
  timeString,
  shortDateString,
  onPolarHover,
  onPolarRelease,
  onPolarLeave,
  onTriggerSlice,
  onTriggerQuickAction,
  onHoverQuickAction,
  onScrubSlider,
  onExitComplete,
  onClose,
}: SensuPieFanProps) {
  const palette = useMemo(() => getThemePalette(theme, wallpaper), [theme, wallpaper]);
  const graphite = arcSkin === 'graphite' && edgeControlStyle === 'orbit';
  const skin = useMemo(() => getArcSkinConfig(arcSkin), [arcSkin]);
  const surface = useMemo(() => resolveArcSkinSurface(skin, palette), [skin, palette]);
  const arcThemeVars = useMemo(() => getArcThemeCssVars(palette), [palette]);
  const overlayRef = useRef<HTMLDivElement>(null);
  const suppressClickUntilRef = useRef(0);
  const pointerDragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    dragged: boolean;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, dragged: false });

  const [closingState, setClosingState] = useState<PieInteractionState | null>(null);
  const lastOpenStateRef = useRef<PieInteractionState | null>(null);
  const collapseTimerRef = useRef<number | null>(null);
  const [blinkingSliceId, setBlinkingSliceId] = useState<string | null>(null);
  const blinkTimerRef = useRef<number | null>(null);
  const [isOscBursting, setIsOscBursting] = useState(false);
  const [oscBurstSeed, setOscBurstSeed] = useState(1);
  const oscTimerRef = useRef<number | null>(null);
  const prevOscKeyRef = useRef<string | null>(null);

  const oscActivityKey =
    skin.sliceTopology === 'mil-spec-brackets' && state.isOpen
      ? `${state.hoveredRing1Index ?? 'n'}:${state.hoveredOuterIndex ?? 'n'}:${state.hoveredRing2Index ?? 'n'}:${state.activeSubRing?.ringId ?? 'n'}:${state.activeSlider ?? 'n'}:${Math.round(brightness * 40)}:${Math.round(volume * 40)}`
      : null;

  useEffect(() => {
    if (!oscActivityKey) {
      prevOscKeyRef.current = null;
      setIsOscBursting(false);
      if (oscTimerRef.current !== null) {
        window.clearTimeout(oscTimerRef.current);
        oscTimerRef.current = null;
      }
      return;
    }
    if (prevOscKeyRef.current === null) {
      prevOscKeyRef.current = oscActivityKey;
      return;
    }
    if (prevOscKeyRef.current !== oscActivityKey) {
      prevOscKeyRef.current = oscActivityKey;
      setOscBurstSeed((s) => s + 1);
      setIsOscBursting(true);
      if (oscTimerRef.current !== null) window.clearTimeout(oscTimerRef.current);
      oscTimerRef.current = window.setTimeout(() => {
        setIsOscBursting(false);
        oscTimerRef.current = null;
      }, MW2_TF141_MOTION.oscilloscopeBurstMs);
    }
  }, [oscActivityKey]);

  useLayoutEffect(() => {
    if (state.isOpen) {
      lastOpenStateRef.current = state;
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
        collapseTimerRef.current = null;
      }
      setClosingState(null);
      return;
    }

    if (lastOpenStateRef.current) {
      const snap = lastOpenStateRef.current;
      lastOpenStateRef.current = null;
      setClosingState(snap);
      collapseTimerRef.current = window.setTimeout(
        () => {
          setClosingState(null);
          collapseTimerRef.current = null;
        },
        skin.sliceTopology === 'mil-spec-brackets' ? MW2_TF141_MOTION.collapseMs + 40 : 190
      );
    } else {
      lastOpenStateRef.current = null;
      setClosingState(null);
    }
  }, [state, skin.sliceTopology]);

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current !== null) window.clearTimeout(collapseTimerRef.current);
      if (blinkTimerRef.current !== null) window.clearTimeout(blinkTimerRef.current);
      if (oscTimerRef.current !== null) window.clearTimeout(oscTimerRef.current);
    };
  }, []);

  // Keep the same DOM on the release commit, before the effect transfers
  // the last frame to closingState. A null render restarts every entry animation.
  const renderState = state.isOpen ? state : closingState ?? lastOpenStateRef.current;
  const isCollapsing = !state.isOpen && Boolean(renderState);

  const spineLayout = useMemo(
    () =>
      computeSpineLayout({
        anchor: (renderState ?? state).anchor,
        edge: (renderState ?? state).edge,
        stageWidth,
        stageHeight,
        ring1Count: ring1Slices.length,
        outerCount: outerSlices.length,
        subRingCount: (renderState ?? state).activeSubRing?.slices.length ?? 0,
        sliderMode,
      }),
    [
      renderState,
      state,
      stageWidth,
      stageHeight,
      ring1Slices.length,
      outerSlices.length,
      sliderMode,
    ]
  );

  if (!renderState) return null;

  const {
    anchor,
    edge,
    hoveredRing1Index,
    hoveredOuterIndex,
    activeSubRing,
    hoveredRing2Index,
    activeSlider,
    holdTriggered,
  } = renderState;

  const isSpine = edgeControlStyle === 'spine';
  const isOrbit = edgeControlStyle === 'orbit';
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
  const popOut =
    skin.sliceTopology === 'monolith-wheel' || isWeaponWheel
      ? 0
      : isMilSpec
        ? MW2_TF141_MOTION.hoverDetentPx
        : isFrostbite
          ? FROSTBITE_HUD_MOTION.hoverSlidePx
          : 6;

  const triggerSliceWithFx = (slice: PieSlice) => {
    const isToggleAction =
      slice.action.type === 'toggle-flashlight' ||
      slice.action.type === 'toggle-dnd' ||
      slice.action.type === 'toggle-autorotate' ||
      (slice.action.type === 'shizuku-action' &&
        slice.action.actionId !== 'shizuku-close-bg-app');
    if (isMilSpec && isToggleAction) {
      if (blinkTimerRef.current !== null) window.clearTimeout(blinkTimerRef.current);
      setBlinkingSliceId(slice.id);
      blinkTimerRef.current = window.setTimeout(() => {
        setBlinkingSliceId(null);
        blinkTimerRef.current = null;
      }, MW2_TF141_MOTION.toggleDoubleBlinkMs);
    }
    onTriggerSlice(slice);
  };
  const isOuterToggleActive = (slice: PieSlice): boolean => {
    if (slice.action.type === 'toggle-flashlight') return isTorchOn;
    if (slice.action.type === 'toggle-dnd') return isDndOn;
    if (slice.action.type === 'toggle-autorotate') return isAutoRotateOn;
    if (slice.action.type === 'shizuku-action') {
      switch (slice.action.actionId) {
        case 'shizuku-wifi':
          return isWifiOn;
        case 'shizuku-bluetooth':
          return isBluetoothOn;
        case 'shizuku-mobile-data':
          return isMobileDataOn;
        case 'shizuku-dark-theme':
          return isDarkThemeOn;
        case 'shizuku-battery-saver':
          return isBatterySaverOn;
        case 'shizuku-close-bg-app':
          return false;
      }
    }
    return false;
  };

  const { quickActions, dwellState } = state;

  const hudLabel = (() => {
    if (quickActions) {
      if (quickActions.hoveredPillIndex !== null) {
        const qa = quickActions.pills[quickActions.hoveredPillIndex]?.action;
        if (qa) return `${quickActions.app.label} · ${qa.label}`;
      }
      return `${quickActions.app.label} · Quick Actions`;
    }
    if (activeSlider === 'brightness') return `Brightness ${Math.round(brightness * 100)}%`;
    if (activeSlider === 'volume') return `Volume ${Math.round(volume * 100)}%`;
    if (hoveredRing2Index !== null && activeSubRing) {
      return activeSubRing.slices[hoveredRing2Index]?.label ?? null;
    }
    if (hoveredOuterIndex !== null && !activeSubRing) {
      const s = outerSlices[hoveredOuterIndex];
      if (!s) return null;
      if (s.action.type === 'take-screenshot' && isNativeShell()) return 'Screenshot shortcut help';
      if (s.action.type === 'toggle-flashlight') return `Flashlight · ${isTorchOn ? 'On' : 'Off'}`;
      if (s.action.type === 'toggle-dnd') return `Do Not Disturb · ${isDndOn ? 'On' : 'Off'}`;
      if (s.action.type === 'toggle-autorotate')
        return `Auto-rotate · ${isAutoRotateOn ? 'On' : 'Off'}`;
      if (s.action.type === 'shizuku-action') {
        if (!shizukuConnected) return `⚡ ${s.label} · Setup Shizuku`;
        if (s.action.actionId === 'shizuku-close-bg-app') return `⚡ ${s.label}`;
        return `⚡ ${s.label} · ${isOuterToggleActive(s) ? 'On' : 'Off'}`;
      }
      return s.label;
    }
    if (hoveredRing1Index !== null) {
      const s = ring1Slices[hoveredRing1Index];
      if (!s) return null;
      if (holdTriggered && s.holdAlternate) {
        return s.holdAlternate.label;
      }
      if (s.action.type === 'open-sub-ring') return `${s.label} ›`;
      return s.label;
    }
    if (renderState.inDeadZone) return 'Release to cancel';
    if (isSpine) return renderState.isSticky ? 'Tap a node or drag sliders' : 'Slide along spine';
    return renderState.isSticky ? `Arc · ${skin.name}` : 'Slide onto a slice';
  })();

  const isCancelHud =
    renderState.inDeadZone &&
    hoveredRing1Index === null &&
    hoveredOuterIndex === null &&
    hoveredRing2Index === null &&
    !activeSlider &&
    !quickActions;

  const activeHudIndex = (() => {
    if (isCancelHud) return '00';
    if (hoveredRing2Index !== null && activeSubRing) {
      return String(hoveredRing2Index + 1).padStart(2, '0');
    }
    if (hoveredOuterIndex !== null && !activeSubRing) {
      return String(hoveredOuterIndex + 1).padStart(2, '0');
    }
    if (hoveredRing1Index !== null) {
      return String(hoveredRing1Index + 1).padStart(2, '0');
    }
    if (activeSlider === 'brightness') return '01';
    if (activeSlider === 'volume') return '02';
    return '00';
  })();

  const { overlayEffect, telemetryStyle, fontVariant } = resolveEffectiveSkinAtmosphere(
    skin,
    palette
  );
  const formattedHudLabel = hudLabel ? formatTelemetryLabel(hudLabel, telemetryStyle) : null;
  const atmospherePatternFill =
    overlayEffect === 'crt-scanlines'
      ? `url(#atm-crt-scanlines-${edge})`
      : overlayEffect === 'sheikah-filigree'
        ? `url(#atm-sheikah-filigree-${edge})`
        : overlayEffect === 'carbon-stripe'
          ? `url(#atm-carbon-stripe-${edge})`
          : overlayEffect === 'nvg-carbon'
            ? `url(#atm-nvg-carbon-${edge})`
            : overlayEffect === 'frost-grid'
              ? `url(#atm-frost-grid-${edge})`
              : null;
  const protagonistTriad = palette.atmosphere.auraParticlePalette;

  const outerBoundary =
    sliderMode !== 'off' && !activeSubRing ? metrics.sliderOuterPx : metrics.ring2OuterPx;
  const hudTop = isSpine
    ? Math.max(54, spineLayout.topY - 42)
    : Math.max(56, anchor.y - outerBoundary - 42);

  // Align icon centers directly with polar hit-test ring midpoints across all skins
  const ring1MidR = (metrics.ring1InnerPx + metrics.ring1OuterPx) / 2;
  const ring2MidR = (metrics.ring2InnerPx + metrics.ring2OuterPx) / 2;
  const sliderMidR = (metrics.sliderInnerPx + metrics.sliderOuterPx) / 2;

  // Sculpted liquid-glass curved capsule slider geometry (all radial architectures)
  const isLightTheme = palette.isLight;
  const sliderFanStart = fanStartDeg(edge);
  const degForFrac = (frac: number) =>
    edge === 'left'
      ? (sliderFanStart + frac * FAN_SWEEP_DEG) % 360
      : (sliderFanStart + (1 - frac) * FAN_SWEEP_DEG) % 360;

  const iconClearanceDeg = Math.max(5.8, (19.5 / Math.max(120, sliderMidR)) * (180 / Math.PI));

  const bTop = sliderMode === 'brightness' ? 0.07 : BRIGHTNESS_TOP_FRAC;
  const bBot = sliderMode === 'brightness' ? 0.93 : BRIGHTNESS_BOT_FRAC;
  const bTrackArc = arcSegmentForFractionRange(edge, bTop, bBot);
  const bFilledTop = bBot - brightness * (bBot - bTop);
  const bFillArc = arcSegmentForFractionRange(edge, bFilledTop, bBot);
  const bBasePt = polarToCartesian(anchor, sliderMidR, degForFrac(bBot));
  const bTopPt = polarToCartesian(anchor, sliderMidR, degForFrac(bTop));
  const bHeadDeg = degForFrac(bFilledTop);
  const bHeadPt = polarToCartesian(anchor, sliderMidR, bHeadDeg);
  const bIconPt = polarToCartesian(
    anchor,
    sliderMidR,
    edge === 'right'
      ? bTrackArc.startDeg + bTrackArc.sweepDeg + iconClearanceDeg
      : bTrackArc.startDeg - iconClearanceDeg
  );

  const vTop = sliderMode === 'volume' ? 0.07 : VOLUME_TOP_FRAC;
  const vBot = sliderMode === 'volume' ? 0.93 : VOLUME_BOT_FRAC;
  const vTrackArc = arcSegmentForFractionRange(edge, vTop, vBot);
  const vFilledTop = vBot - volume * (vBot - vTop);
  const vFillArc = arcSegmentForFractionRange(edge, vFilledTop, vBot);
  const vBasePt = polarToCartesian(anchor, sliderMidR, degForFrac(vBot));
  const vTopPt = polarToCartesian(anchor, sliderMidR, degForFrac(vTop));
  const vHeadDeg = degForFrac(vFilledTop);
  const vHeadPt = polarToCartesian(anchor, sliderMidR, vHeadDeg);
  const vIconPt = polarToCartesian(
    anchor,
    sliderMidR,
    edge === 'right'
      ? vTrackArc.startDeg - iconClearanceDeg
      : vTrackArc.startDeg + vTrackArc.sweepDeg + iconClearanceDeg
  );

  const showBrightnessArc = sliderMode === 'dual' || sliderMode === 'brightness';
  const showVolumeArc = sliderMode === 'dual' || sliderMode === 'volume';
  const sliderSpec = getArchitectureSliderSpec(edgeControlStyle, theme, palette);
  const skinSpec = getSkinSurfaceSpec(theme, palette);
  const podSurfaceFinishCss: React.CSSProperties = skinSpec.useSpecularGlassRim
    ? {
        backdropFilter: 'blur(16px) saturate(140%)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.34), 0 8px 20px rgba(0,0,0,0.26)',
      }
    : skinSpec.useMatteBevel
      ? {
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,0.72), 0 4px 12px rgba(15,23,42,0.12)',
        }
      : {};

  // Active node center for Orbit tether ray, Chrono Dial needle, and Star-Dust light thread
  const activeTetherTarget = ((): Point2D | null => {
    if (
      skin.sliceTopology !== 'floating-nodes' &&
      !isOrbit &&
      !isDial
    ) {
      return null;
    }
    if (hoveredRing2Index !== null && activeSubRing) {
      const { startDeg, sweepDeg } = sliceArc(edge, hoveredRing2Index, activeSubRing.slices.length);
      return polarToCartesian(anchor, ring2MidR + popOut, startDeg + sweepDeg / 2);
    }
    if (hoveredOuterIndex !== null && !activeSubRing && outerSlices.length > 0) {
      const { startDeg, sweepDeg } = sliceArc(edge, hoveredOuterIndex, outerSlices.length);
      return polarToCartesian(anchor, ring2MidR + popOut - 2, startDeg + sweepDeg / 2);
    }
    if (hoveredRing1Index !== null && ring1Slices.length > 0) {
      const { startDeg, sweepDeg } = sliceArc(edge, hoveredRing1Index, ring1Slices.length);
      return polarToCartesian(anchor, ring1MidR + popOut, startDeg + sweepDeg / 2);
    }
    return null;
  })();

  const activeParentOrbitPt = ((): Point2D | null => {
    if (!activeSubRing) return null;
    const parentIdx = ring1Slices.findIndex(
      (s) => s.action.type === 'open-sub-ring' && s.action.ringId === activeSubRing.ringId
    );
    if (parentIdx < 0) return null;
    if (isSpine) {
      const n = spineLayout.primaryNodes[parentIdx];
      return n ? { x: n.x, y: n.y } : null;
    }
    const { startDeg, sweepDeg } = sliceArc(edge, parentIdx, ring1Slices.length);
    return polarToCartesian(anchor, ring1MidR + popOut, startDeg + sweepDeg / 2);
  })();

  const scrubArcSlider = (
    svg: SVGSVGElement | null,
    clientX: number,
    clientY: number,
    type: CurvedSliderType
  ) => {
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const deg = ((Math.atan2(py - anchor.y, px - anchor.x) * 180) / Math.PI + 360) % 360;
    const fanStart = fanStartDeg(edge);
    const rel = (deg - fanStart + 360) % 360;
    const norm = Math.min(1, Math.max(0, rel / FAN_SWEEP_DEG));
    const topFrac = edge === 'left' ? norm : 1 - norm;
    if (type === 'brightness') {
      const val = Math.min(1, Math.max(0.12, (bBot - topFrac) / (bBot - bTop)));
      onScrubSlider('brightness', val);
    } else {
      const val = Math.min(1, Math.max(0, (vBot - topFrac) / (vBot - vTop)));
      onScrubSlider('volume', val);
    }
  };

  const scrubVerticalSlider = (
    el: HTMLElement | null,
    clientY: number,
    sliderRect: SpineSliderRect,
    type: CurvedSliderType
  ) => {
    if (!el) return;
    const overlayBounds = overlayRef.current?.getBoundingClientRect();
    if (!overlayBounds) return;
    const localY = clientY - overlayBounds.top;
    const raw = (sliderRect.bottomY - localY) / Math.max(1, sliderRect.bottomY - sliderRect.topY);
    const val = Math.min(1, Math.max(type === 'brightness' ? 0.12 : 0, raw));
    onScrubSlider(type, val);
  };

  // Subtle outer radial threshold arc (~28px past the hovered individual app icon)
  // Appears ONLY once the icon is armed via the Velocity-Gated 'Arm & Push' micro-pause!
  const overPullHintArc = (() => {
    if (isSpine || quickActions || !state.armedQuickActionSlice) return null;
    const armed = state.armedQuickActionSlice;
    let slice: PieSlice | undefined;
    let sliceIdx = -1;
    let totalSlices = 0;
    let iconRadiusPx = 0;

    if (armed.ring === 'ring1' && !activeSubRing && hoveredRing1Index === armed.index) {
      slice = ring1Slices[hoveredRing1Index];
      sliceIdx = hoveredRing1Index;
      totalSlices = ring1Slices.length;
      iconRadiusPx = ring1MidR + popOut;
    } else if (armed.ring === 'ring2' && activeSubRing && hoveredRing2Index === armed.index) {
      slice = activeSubRing.slices[hoveredRing2Index];
      sliceIdx = hoveredRing2Index;
      totalSlices = activeSubRing.slices.length;
      iconRadiusPx = ring2MidR + popOut;
    }

    if (!isSliceQuickActionEligible(slice) || sliceIdx < 0 || totalSlices <= 0) return null;
    const { startDeg, sweepDeg } = sliceArc(edge, sliceIdx, totalSlices);
    const midDeg = startDeg + sweepDeg / 2;
    const elig = evaluateVaneOverPullEligibility({
      anchor,
      edge,
      iconRadiusPx,
      iconAngleDeg: midDeg,
      stageWidth,
      stageHeight,
    });
    const insetDeg = Math.min(5, sweepDeg * 0.16);
    const arcStart = startDeg + insetDeg;
    const arcSweep = Math.max(4, sweepDeg - insetDeg * 2);
    const tipPt = polarToCartesian(anchor, elig.overPullThresholdRadiusPx + 5, midDeg);
    const tickBase = polarToCartesian(anchor, elig.overPullThresholdRadiusPx - 1, midDeg);
    return {
      radius: elig.overPullThresholdRadiusPx,
      startDeg: arcStart,
      sweepDeg: arcSweep,
      tipPt,
      tickBase,
    };
  })();

  const getLocalPointFromClient = (clientX: number, clientY: number): Point2D | null => {
    const el = overlayRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const computeHitFromLocal = (touch: Point2D) => {
    if (isSpine) {
      return hitTestSpine(touch, spineLayout);
    }
    return hitTestPie({
      anchor,
      touch,
      edge,
      metrics,
      ring1Count: ring1Slices.length,
      activeSubRingCount: activeSubRing?.slices.length ?? 0,
      outerRingCount: outerSlices.length,
      sliderMode,
      flickToSelect,
    });
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!state.isSticky) {
      onClose();
      return;
    }
    const targetEl = e.target as HTMLElement;
    // Let Cancel button & Quick Action pills handle their direct clicks cleanly;
    // allow Ring 1 / Sub-Ring app buttons to initiate sticky Radial Over-Pull or 300ms Dwell drag!
    if (targetEl.closest('[data-vane-direct-click="true"]')) return;
    const touch = getLocalPointFromClient(e.clientX, e.clientY);
    if (!touch) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }
    pointerDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dragged: false,
    };
    const hit = computeHitFromLocal(touch);
    if (hit.kind === 'slider' && !quickActions && !state.armedQuickActionSlice) {
      onScrubSlider(hit.sliderType, hit.value);
    } else {
      onPolarHover(hit, touch, true);
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!state.isSticky) return;
    const touch = getLocalPointFromClient(e.clientX, e.clientY);
    if (!touch) return;
    const hit = computeHitFromLocal(touch);
    const pd = pointerDragRef.current;

    if (pd.active && pd.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - pd.startX, e.clientY - pd.startY) > 6) {
        pd.dragged = true;
      }
      if (hit.kind === 'slider' && !quickActions && !state.armedQuickActionSlice) {
        onScrubSlider(hit.sliderType, hit.value);
      } else {
        onPolarHover(hit, touch, true);
      }
      return;
    }

    if (e.pointerType === 'mouse') {
      onPolarHover(hit, touch, false);
    }
  };

  const handleOverlayPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const pd = pointerDragRef.current;
    if (!pd.active || pd.pointerId !== e.pointerId) return;
    pointerDragRef.current.active = false;
    suppressClickUntilRef.current = performance.now() + 120;
    const touch = getLocalPointFromClient(e.clientX, e.clientY);
    if (!touch) return;
    const hit = computeHitFromLocal(touch);
    onPolarRelease(hit, pd.dragged, touch);
  };

  const getSliceDelayMs = (idx: number, total: number): number => {
    if (motionStyle === 'cascade') return idx * 24;
    if (motionStyle === 'ripple') {
      const mid = (total - 1) / 2;
      return Math.round(Math.abs(idx - mid) * 28);
    }
    return 0;
  };

  const bloomAnimClass = isMilSpec
    ? ''
    : isFrostbite
      ? 'frostbite-beam-enter'
      : isWeaponWheel
        ? 'gtav-wheel-pop'
        : isSpine
          ? edge === 'right'
            ? 'sensu-spine-enter-right'
            : 'sensu-spine-enter-left'
          : motionStyle === 'sweep'
            ? edge === 'right'
              ? 'sensu-sweep-enter-right'
              : 'sensu-sweep-enter-left'
            : 'sensu-bloom-enter';
  const scrimAlpha = Math.max(0.14, Math.min(0.75, dimOpacityPct / 100));
  const fStart = fanStartDeg(edge);

  // Ambient backdrop tuned to BOTH active Arc Skin material AND active Theme palette
  const radialAuraBg = isMilSpec
    ? 'linear-gradient(180deg, rgba(12, 16, 10, 0.74) 0%, rgba(16, 20, 14, 0.72) 55%, rgba(10, 13, 9, 0.84) 100%)'
    : isFrostbite
      ? `radial-gradient(circle at ${anchor.x}px ${anchor.y}px, rgba(56, 189, 248, 0.14) 0%, rgba(6, 14, 24, 0.62) 48%, rgba(4, 10, 18, 0.76) 100%)`
      : isWeaponWheel
        ? `radial-gradient(circle at ${anchor.x}px ${anchor.y}px, rgba(16, 18, 22, 0.34) 0%, rgba(11, 13, 16, 0.56) 62%, rgba(8, 10, 12, 0.74) 100%)`
        : skin.surfaceMaterial === 'crt-bezel' || skin.surfaceMaterial === 'cyber-deck'
          ? `radial-gradient(circle at ${anchor.x}px ${anchor.y}px, ${withAlpha(palette.primary, 0.14)} 0%, ${withAlpha(palette.surfaceTint, Math.min(0.86, scrimAlpha + 0.22))} 52%, rgba(4, 6, 12, ${Math.min(0.90, scrimAlpha + 0.28)}) 100%)`
          : `radial-gradient(circle at ${anchor.x}px ${anchor.y}px, ${withAlpha(palette.primary, 0.16)} 0%, ${withAlpha(palette.surfaceTint, scrimAlpha * 0.88)} 46%, rgba(4, 6, 12, ${scrimAlpha}) 100%)`;

  const idleStrokeColor = surface.wedgeStroke;

  const gtavActiveStatVal = activeSlider === 'volume' ? volume : brightness;
  const gtavActiveStatLabel = activeSlider === 'volume' ? 'VOL' : 'BRI';
  const gtavActiveStatColor =
    activeSlider === 'volume'
      ? surface.secondaryColor
      : activeSlider === 'brightness'
        ? surface.primaryColor
        : '#FFFFFF';

  return (
    <div
      className={`absolute inset-0 z-[70] ${
        isCollapsing ? (isMilSpec ? 'tf141-collapse-exit' : 'sensu-collapse-exit') : ''
      }`}
      style={{ transformOrigin: `${anchor.x}px ${anchor.y}px` }}
      inert={isCollapsing}
      onAnimationEnd={event => {
        if (!isCollapsing || event.currentTarget !== event.target) return;
        if (collapseTimerRef.current !== null) window.clearTimeout(collapseTimerRef.current);
        collapseTimerRef.current = null;
        setClosingState(null);
        onExitComplete?.();
      }}
    >
    <div
      ref={overlayRef}
      className={`absolute inset-0 select-none touch-none ${
        isMilSpec ? 'tf141-scrim-enter'
          : isFrostbite ? 'frostbite-scrim-enter'
          : isWeaponWheel ? 'gtav-scrim-enter'
          : 'sensu-scrim-enter'
      }`}
      data-testid="sensu-pie-overlay"
      data-graphite={graphite}
      data-edge={edge}
      data-style={edgeControlStyle}
      data-theme={theme}
      data-theme-primary={palette.primary}
      data-theme-secondary={palette.secondary}
      data-overlay-effect={overlayEffect}
      data-telemetry-style={telemetryStyle}
      data-font-variant={fontVariant}
      data-arc-skin={skin.id}
      data-slice-topology={skin.sliceTopology}
      data-surface-material={skin.surfaceMaterial}
      data-slider-track-style={skin.sliderTrackStyle}
      data-outer-button-shape={skin.outerButtonShape}
      data-motion={
        isMilSpec
          ? 'mw2-snap'
          : isFrostbite
            ? 'frostbite-beam'
            : isWeaponWheel
              ? 'gtav-wheel-pop'
              : motionStyle
      }
      data-bloom-class={isMilSpec ? 'tf141-stagger-lockon' : bloomAnimClass}
      data-collapsing={String(isCollapsing)}
      data-subring={activeSubRing?.ringId ?? 'none'}
      data-active-slice-id={renderState.gestureActiveSliceId ?? ''}
      data-armed-for-push={String(renderState.isArmedForPush)}
      data-dwell-progress={renderState.dwellProgress.toFixed(2)}
      onPointerDown={isCollapsing ? undefined : handleOverlayPointerDown}
      onPointerMove={isCollapsing ? undefined : handleOverlayPointerMove}
      onPointerUp={isCollapsing ? undefined : handleOverlayPointerUp}
      onPointerLeave={() => {
        if (!isCollapsing && renderState.isSticky && !pointerDragRef.current.active) {
          onPolarLeave?.();
        }
      }}
      onPointerCancel={() => {
        pointerDragRef.current.active = false;
        if (!isCollapsing) onPolarLeave?.();
      }}
      style={{
        ...(arcThemeVars as React.CSSProperties),
        transformOrigin: `${anchor.x}px ${anchor.y}px`,
        background: graphite ? 'transparent' : radialAuraBg,
        backdropFilter: graphite ? 'none' : isWeaponWheel
          ? LOS_SANTOS_MOTION.backdropFilter
          : overlayEffect === 'spatial-specular'
            ? `blur(${Math.max(20, skin.scrimBlurPx + 6)}px) saturate(165%)`
            : isMilSpec
              ? `blur(${skin.scrimBlurPx}px) saturate(72%)`
              : isFrostbite
                ? `blur(${skin.scrimBlurPx}px) saturate(112%)`
                : skin.surfaceMaterial === 'frosted-glass'
                  ? `blur(${skin.scrimBlurPx}px) saturate(140%)`
                  : `blur(${skin.scrimBlurPx}px)`,
      }}
    >
      {/* Tactical Uplink (CoD: MW2 2009): Olive-Black Satellite Coordinate Grid, Trajectory Arcs & Film Wash */}
      {isMilSpec && (
        <div
          aria-hidden="true"
          data-testid="tf141-backdrop-grain"
          className="absolute inset-0 pointer-events-none overflow-hidden"
        >
          {/* Subtle olive-black coordinate grid + fine CRT/NVG scanline micro-grain */}
          <div
            data-testid="tf141-satellite-grid"
            className="absolute inset-0"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(118, 185, 0, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(118, 185, 0, 0.08) 1px, transparent 1px), repeating-linear-gradient(to bottom, rgba(232, 232, 220, 0.025) 0px, rgba(232, 232, 220, 0.025) 1px, rgba(0, 0, 0, 0.03) 1px, rgba(0, 0, 0, 0.03) 3px)',
              backgroundSize: '28px 28px, 28px 28px, 100% 3px',
            }}
          />

          {/* Faint parabolic satellite trajectory arc lines & orbital lock nodes */}
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <path
              d="M -60 760 Q 340 160 1060 320"
              fill="none"
              stroke="rgba(118, 185, 0, 0.10)"
              strokeWidth="1.2"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d="M -40 840 Q 440 240 1050 440"
              fill="none"
              stroke="rgba(118, 185, 0, 0.10)"
              strokeWidth="1"
              strokeDasharray="6 6"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d="M 80 -30 Q 460 520 960 980"
              fill="none"
              stroke="rgba(118, 185, 0, 0.09)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
            <circle
              cx="360"
              cy="370"
              r="3.5"
              fill="none"
              stroke="rgba(163, 230, 53, 0.24)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
            <circle
              cx="680"
              cy="312"
              r="3"
              fill="rgba(163, 230, 53, 0.22)"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* Subtle satellite uplink coordinate readouts */}
          <div
            className="absolute top-3 left-3.5 font-mono text-[8.5px] leading-tight tracking-[0.14em] uppercase"
            style={{ color: 'rgba(163, 230, 53, 0.34)' }}
          >
            <div>SAT-UPLINK // KH-11</div>
            <div style={{ color: 'rgba(210, 210, 195, 0.26)' }}>34°08&apos;22&quot;N · 118°24&apos;19&quot;W</div>
          </div>
          <div
            className="absolute bottom-3 left-3.5 font-mono text-[8.5px] leading-tight tracking-[0.14em] uppercase"
            style={{ color: 'rgba(210, 210, 195, 0.26)' }}
          >
            GRID 42S-PR · SIG 98.4%
          </div>
        </div>
      )}

      {/* Frostbite HUD (Battlefield 3/4/2042): Faint Horizontal HUD Horizon Lines + Anamorphic Beam */}
      {isFrostbite && (
        <div
          aria-hidden="true"
          data-testid="frostbite-backdrop-horizon"
          className="absolute inset-0 pointer-events-none overflow-hidden"
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, rgba(56, 189, 248, 0.05) 0px, rgba(56, 189, 248, 0.05) 1px, transparent 1px, transparent 28px)',
            }}
          />
          {/* Primary horizontal HUD horizon guide aligned with anchor */}
          <div
            className="absolute inset-x-4"
            style={{
              top: anchor.y,
              height: 1,
              background:
                'linear-gradient(90deg, transparent 0%, rgba(56, 189, 248, 0.22) 25%, rgba(125, 211, 252, 0.34) 50%, rgba(56, 189, 248, 0.22) 75%, transparent 100%)',
            }}
          />
          {/* Fast horizontal cyan anamorphic beam sweep on open */}
          <div
            className="frostbite-flare-beam absolute inset-x-0"
            style={{
              top: anchor.y - 1.5,
              height: 3,
              transformOrigin: `${anchor.x}px 50%`,
              background:
                'linear-gradient(90deg, transparent 0%, rgba(56, 189, 248, 0.35) 25%, rgba(125, 211, 252, 0.92) 50%, rgba(56, 189, 248, 0.35) 75%, transparent 100%)',
              boxShadow: '0 0 18px rgba(56, 189, 248, 0.72)',
            }}
          />
        </div>
      )}

      {/* Skin + Theme + Universe Atmosphere Composed Telemetry Pill / MW2 / Frostbite / GTA V Banners */}
      {formattedHudLabel &&
        (graphite ? (
          <div className="arc-readout" data-testid="pie-hud"
            style={{
              top: Math.max(8, anchor.y - Math.max(metrics.sliderOuterPx, metrics.ring2OuterPx) - 45),
              [edge]: Math.min(stageWidth / 2, metrics.ring2OuterPx * 0.62),
              translate: edge === 'right' ? '50% 0' : '-50% 0',
              maxWidth: Math.min(stageWidth - 20, metrics.ring2OuterPx * 1.2),
            }}>
            {hudLabel?.replace(/^✨\s*/, '').replace(/ Ring ›$/, '').replace(/ ›$/, '')}
          </div>
        ) : isMilSpec ? (
          <div
            className="tf141-banner-wipe absolute left-1/2 -translate-x-1/2 px-4 pt-1.5 pb-2.5 flex flex-col items-center pointer-events-none whitespace-nowrap rounded-none min-w-[168px]"
            style={{
              top: hudTop,
              background:
                'linear-gradient(90deg, rgba(16, 20, 14, 0.78) 0%, rgba(16, 20, 14, 0.94) 16%, rgba(16, 20, 14, 0.94) 84%, rgba(16, 20, 14, 0.78) 100%)',
              color: isCancelHud ? MW2_TF141_MOTION.cancelReticleColor : surface.hudText,
              borderTop: `1px solid ${withAlpha(surface.borderColor, 0.28)}`,
              borderBottom: `1px solid ${withAlpha(surface.primaryColor, 0.32)}`,
              borderLeft: 'none',
              borderRight: 'none',
              boxShadow: '0 4px 18px rgba(0, 0, 0, 0.48)',
            }}
            data-testid="pie-hud"
            data-banner-variant="mw2-objective"
            data-cancel-hud={String(isCancelHud)}
            data-telemetry-style={telemetryStyle}
            data-overlay-effect={overlayEffect}
            data-font-variant="tactical"
          >
            <div className="flex items-center gap-2">
              <span
                data-testid="tf141-banner-reticle"
                className={`w-1 h-1 rounded-none shrink-0 ${isCancelHud ? 'tf141-cancel-strobe' : ''}`}
                style={{
                  backgroundColor: isCancelHud
                    ? MW2_TF141_MOTION.cancelReticleColor
                    : surface.primaryColor,
                  boxShadow: isCancelHud
                    ? '0 0 6px rgba(249, 191, 180, 0.75)'
                    : MW2_TF141_MOTION.phosphorBloomShadow,
                }}
                aria-hidden="true"
              />
              <span
                key={formattedHudLabel}
                className="tf141-text-flash font-tactical uppercase text-[13px] font-semibold leading-none tracking-[0.14em] tabular-nums"
                style={{
                  textShadow: isCancelHud
                    ? '0 0 8px rgba(249, 191, 180, 0.55)'
                    : '0 0 8px rgba(163, 230, 53, 0.45)',
                }}
              >
                {formattedHudLabel}
              </span>
            </div>

            {/* 2009 MW2 1px Phosphor Green Oscilloscope Waveform along bottom edge */}
            <svg
              data-testid="tf141-oscilloscope"
              data-osc-state={isOscBursting ? 'burst' : 'idle'}
              viewBox="0 0 180 12"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="absolute inset-x-0 bottom-[1px] w-full h-[10px] pointer-events-none overflow-visible"
            >
              <line
                x1="0"
                y1="6"
                x2="180"
                y2="6"
                stroke={isCancelHud ? MW2_TF141_MOTION.cancelReticleColor : surface.secondaryColor}
                strokeOpacity="0.34"
                strokeWidth="0.8"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                className={isOscBursting ? undefined : 'tf141-osc-idle'}
                points={buildTacticalOscilloscopePoints(
                  isOscBursting ? 'burst' : 'idle',
                  oscBurstSeed,
                  180,
                  12
                )}
                fill="none"
                stroke={isCancelHud ? MW2_TF141_MOTION.cancelReticleColor : surface.primaryColor}
                strokeWidth="1"
                strokeLinejoin="miter"
                strokeLinecap="square"
                vectorEffect="non-scaling-stroke"
                style={{
                  filter: isCancelHud
                    ? 'drop-shadow(0 0 3px rgba(249, 191, 180, 0.6))'
                    : 'drop-shadow(0 0 3px rgba(163, 230, 53, 0.65))',
                }}
              />
            </svg>
          </div>
        ) : isFrostbite ? (
          <div
            className="frostbite-beam-enter absolute left-1/2 -translate-x-1/2 pl-3.5 pr-4 py-1.5 flex items-center gap-2 pointer-events-none whitespace-nowrap rounded-none backdrop-blur-md"
            style={{
              top: hudTop,
              backgroundColor: 'rgba(8, 18, 28, 0.88)',
              color: isCancelHud ? '#FCA5A5' : surface.hudText,
              borderTop: `1px solid ${withAlpha(isCancelHud ? FROSTBITE_HUD_MOTION.cancelAccentColor : surface.primaryColor, 0.28)}`,
              borderBottom: `1px solid ${withAlpha(isCancelHud ? FROSTBITE_HUD_MOTION.cancelAccentColor : surface.primaryColor, 0.28)}`,
              borderRight: `1px solid ${withAlpha(isCancelHud ? FROSTBITE_HUD_MOTION.cancelAccentColor : surface.primaryColor, 0.22)}`,
              boxShadow: isCancelHud
                ? '0 0 16px rgba(239, 68, 68, 0.35), 0 6px 20px rgba(0, 0, 0, 0.45)'
                : '0 0 16px rgba(56, 189, 248, 0.32), 0 6px 20px rgba(0, 0, 0, 0.45)',
            }}
            data-testid="pie-hud"
            data-banner-variant="frostbite-hud"
            data-cancel-hud={String(isCancelHud)}
            data-telemetry-style={telemetryStyle}
            data-overlay-effect={overlayEffect}
            data-font-variant="frostbite"
          >
            {/* Glowing 3px vertical left accent bar (#38BDF8, shifting to #EF4444 on cancel) */}
            <span
              data-testid="frostbite-banner-accent"
              aria-hidden="true"
              className="absolute left-0 inset-y-0 w-[3px]"
              style={{
                backgroundColor: isCancelHud
                  ? FROSTBITE_HUD_MOTION.cancelAccentColor
                  : surface.primaryColor,
                boxShadow: isCancelHud
                  ? '0 0 10px rgba(239, 68, 68, 0.85)'
                  : '0 0 10px rgba(56, 189, 248, 0.88)',
              }}
            />
            <span
              key={`${activeHudIndex}-${hudLabel}`}
              className="frostbite-text-scan inline-flex items-center gap-1.5 font-frostbite uppercase text-[12px] font-semibold leading-none tracking-[0.12em] tabular-nums"
              style={{
                textShadow: isCancelHud
                  ? '0 0 8px rgba(239, 68, 68, 0.55)'
                  : '0 0 10px rgba(56, 189, 248, 0.48)',
              }}
            >
              <span
                style={{
                  color: isCancelHud
                    ? FROSTBITE_HUD_MOTION.cancelAccentColor
                    : surface.primaryColor,
                }}
              >
                {`${activeHudIndex} //`}
              </span>
              <span>{hudLabel?.toUpperCase()}</span>
            </span>
          </div>
        ) : isWeaponWheel ? (
          <div
            className="gtav-wheel-pop absolute left-1/2 -translate-x-1/2 px-3.5 py-1.5 flex items-center gap-3 pointer-events-none whitespace-nowrap rounded-[2px]"
            style={{
              top: hudTop,
              backgroundColor: 'rgba(11, 13, 16, 0.85)',
              color: '#FFFFFF',
              border: 'none',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.55)',
            }}
            data-testid="pie-hud"
            data-banner-variant="gtav-weapon-hud"
            data-cancel-hud={String(isCancelHud)}
            data-telemetry-style={telemetryStyle}
            data-overlay-effect={overlayEffect}
            data-font-variant="gtav"
          >
            <span className="font-gtav uppercase text-[14px] font-bold leading-none tracking-[0.06em]">
              {hudLabel}
            </span>
            {/* 5-bar GTA stat meter flanking the title showing Brightness/Volume */}
            <div
              data-testid="gtav-banner-stat-meter"
              className="flex items-center gap-1.5 pl-2.5 border-l border-white/15"
              aria-hidden="true"
            >
              <span className="font-gtav text-[10px] font-semibold tracking-[0.08em] text-white/65 leading-none">
                {gtavActiveStatLabel}
              </span>
              <div className="flex items-center gap-[2px]">
                {computeSegmentedBlocks(gtavActiveStatVal, 5, 0.16).map((blk) => (
                  <span
                    key={`hud-gta-stat-${blk.index}`}
                    className="w-[10px] h-[5px]"
                    style={{
                      backgroundColor: blk.lit
                        ? gtavActiveStatColor
                        : 'rgba(255, 255, 255, 0.18)',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`sensu-hud-enter absolute left-1/2 -translate-x-1/2 px-3.5 py-1.5 flex items-center gap-2 pointer-events-none transition-all duration-150 whitespace-nowrap backdrop-blur-xl ${
              telemetryStyle === 'terminal-brackets' || telemetryStyle === 'hud-slash'
                ? 'rounded-md'
                : 'rounded-full'
            }`}
            style={{
              top: hudTop,
              backgroundColor: surface.hudBg,
              color: surface.hudText,
              border:
                overlayEffect === 'spatial-specular'
                  ? '1px solid rgba(255, 255, 255, 0.42)'
                  : `1px solid ${surface.hudBorder}`,
              boxShadow:
                overlayEffect === 'spatial-specular'
                  ? 'inset 0 1px 0 rgba(255,255,255,0.62), inset 0 -1px 0 rgba(255,255,255,0.18), 0 12px 30px rgba(0,0,0,0.34)'
                  : overlayEffect === 'cyber-glitch'
                    ? `-1.5px 0 0 rgba(0, 240, 255, 0.65), 1.5px 0 0 rgba(255, 42, 109, 0.65), 0 8px 24px rgba(0,0,0,0.44)`
                    : overlayEffect === 'crt-scanlines'
                      ? `0 0 18px ${withAlpha(palette.primary, 0.32)}, inset 0 0 10px ${withAlpha(palette.primary, 0.12)}`
                      : overlayEffect === 'discord-pill'
                        ? `0 8px 24px rgba(0,0,0,0.42), 0 0 0 1px ${withAlpha(palette.primary, 0.28)}`
                        : `0 8px 24px rgba(0,0,0,0.34), 0 0 18px ${withAlpha(palette.primary, 0.16)}`,
            }}
            data-testid="pie-hud"
            data-telemetry-style={telemetryStyle}
            data-overlay-effect={overlayEffect}
            data-font-variant={fontVariant}
          >
            {activeSlider === 'brightness' ? (
              <Sun size={12} style={{ color: surface.brightnessEnd }} aria-hidden="true" />
            ) : activeSlider === 'volume' ? (
              <Volume2 size={12} style={{ color: surface.volumeEnd }} aria-hidden="true" />
            ) : overlayEffect === 'discord-pill' ? (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor: palette.secondary,
                  boxShadow: `0 0 6px ${withAlpha(palette.secondary, 0.72)}`,
                }}
                aria-hidden="true"
              />
            ) : (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor: surface.primaryColor,
                  boxShadow:
                    overlayEffect === 'crt-scanlines'
                      ? `0 0 6px ${palette.primary}`
                      : undefined,
                }}
                aria-hidden="true"
              />
            )}
            <span
              className={`text-[13px] tabular-nums ${
                fontVariant === 'mono' || palette.monoHud
                  ? 'font-mono font-semibold tracking-[0.1em]'
                  : fontVariant === 'display'
                    ? 'font-display font-semibold tracking-[0.06em]'
                    : 'font-medium tracking-wide'
              }`}
              style={{
                textShadow:
                  overlayEffect === 'crt-scanlines'
                    ? `0 0 8px ${withAlpha(palette.primary, 0.78)}`
                    : overlayEffect === 'cyber-glitch'
                      ? '-0.75px 0 0 rgba(0,240,255,0.55), 0.75px 0 0 rgba(255,42,109,0.55)'
                      : undefined,
              }}
            >
              {formattedHudLabel}
            </span>
          </div>
        ))}

      {/* Anchor-Origin Radial Bloom / Unfurl Container */}
      <div
        className={`absolute inset-0 pointer-events-none ${bloomAnimClass}`}
        data-testid="vane-bloom-container"
        style={{
          transformOrigin: `${anchor.x}px ${anchor.y}px`,
        }}
      >
      {/* =====================================================================
          DECOUPLED SKIN × LAYOUT × THEME RADIAL ARC SVG LAYER
          - Arc Skin controls slice topology, surface material, outer button shape & slider tracks
          - Arc Layout controls structural layout accents (Orbit rail/tether, Aperture iris blades,
            Tactical Wheel lock-on & crosshair, Chrono Dial bezel ticks & needle)
          - Theme supplies 100% of color tokens (primary, secondary, surfaceTint, border, glow)
          - Polar hitboxes & gesture physics remain 100% identical
         ===================================================================== */}
      {!isSpine && (
        <svg
          width={stageWidth}
          height={stageHeight}
          viewBox={`0 0 ${stageWidth} ${stageHeight}`}
          className="absolute inset-0 pointer-events-none"
        >
          <defs>
            <radialGradient id={`stardust-node-idle-${edge}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={palette.primary} stopOpacity="0.28" />
              <stop offset="48%" stopColor={palette.secondary} stopOpacity="0.14" />
              <stop offset="100%" stopColor={palette.secondary} stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`stardust-node-hover-${edge}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.58" />
              <stop offset="45%" stopColor={palette.primary} stopOpacity="0.38" />
              <stop offset="100%" stopColor={palette.secondary} stopOpacity="0" />
            </radialGradient>
            <linearGradient
              id={`slider-b-grad-${edge}`}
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
              id={`slider-v-grad-${edge}`}
              gradientUnits="userSpaceOnUse"
              x1={vBasePt.x}
              y1={vBasePt.y}
              x2={vTopPt.x}
              y2={vTopPt.y}
            >
              <stop offset="0%" stopColor={surface.volumeStart} />
              <stop offset="100%" stopColor={surface.volumeEnd} />
            </linearGradient>
            <filter id={`slider-glow-${edge}`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            {/* Universe Atmosphere Patterns & Gradients (Composited cleanly over any Arc Skin) */}
            <pattern
              id={`atm-crt-scanlines-${edge}`}
              width="6"
              height="3.5"
              patternUnits="userSpaceOnUse"
            >
              <rect x="0" y="0" width="6" height="1.2" fill={palette.primary} fillOpacity="0.18" />
              <rect x="0" y="1.7" width="6" height="1.5" fill="#000000" fillOpacity="0.38" />
            </pattern>
            <radialGradient id={`atm-crt-vignette-${edge}`} cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor={palette.primary} stopOpacity="0.14" />
              <stop offset="68%" stopColor="#040805" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#020503" stopOpacity="0.58" />
            </radialGradient>
            <pattern
              id={`atm-sheikah-filigree-${edge}`}
              width="22"
              height="22"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 0 11 L 7 11 L 11 7 L 15 11 L 22 11 M 11 0 L 11 7 M 11 15 L 11 22"
                fill="none"
                stroke={palette.primary}
                strokeOpacity="0.26"
                strokeWidth="0.85"
              />
              <polygon
                points="11,8.6 13.4,11 11,13.4 8.6,11"
                fill="none"
                stroke={palette.secondary}
                strokeOpacity="0.42"
                strokeWidth="0.75"
              />
              <circle cx="11" cy="11" r="1.1" fill={palette.primary} fillOpacity="0.48" />
            </pattern>
            <linearGradient
              id={`atm-sheikah-active-${edge}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={palette.primary} stopOpacity="0.46" />
              <stop offset="56%" stopColor={palette.primary} stopOpacity="0.28" />
              <stop offset="100%" stopColor={palette.secondary} stopOpacity="0.54" />
            </linearGradient>
            {/* N7 Omni-Tool: Fine holographic projection grid + subtle diagonal weave */}
            <pattern
              id={`atm-carbon-stripe-${edge}`}
              width="7"
              height="7"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 7 0 L 0 0 0 7"
                fill="none"
                stroke={palette.primary}
                strokeOpacity="0.24"
                strokeWidth="0.65"
              />
              <line
                x1="0"
                y1="7"
                x2="7"
                y2="0"
                stroke={palette.secondary}
                strokeOpacity="0.1"
                strokeWidth="0.55"
              />
            </pattern>
            {/* Task Force 141 (2009 MW2): Subtle hardware scanline micro-grain & phosphor hover glow */}
            <pattern
              id={`atm-nvg-carbon-${edge}`}
              width="6"
              height="3"
              patternUnits="userSpaceOnUse"
            >
              <rect x="0" y="0" width="6" height="1" fill="#E8E8DC" fillOpacity="0.025" />
              <rect x="0" y="1.5" width="6" height="1" fill="#000000" fillOpacity="0.06" />
            </pattern>
            <filter id={`tf141-phosphor-glow-${edge}`} x="-35%" y="-35%" width="170%" height="170%">
              <feDropShadow
                dx="0"
                dy="0"
                stdDeviation="2.6"
                floodColor="#A3E635"
                floodOpacity="0.48"
              />
            </filter>
            {/* Frostbite HUD: Faint 4px Horizontal Scan-Grid + Anamorphic Horizontal Cyan Lens-Flare */}
            <pattern
              id={`atm-frost-grid-${edge}`}
              width="12"
              height="4"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0.8" x2="12" y2="0.8" stroke={palette.primary} strokeOpacity="0.16" strokeWidth="0.65" />
            </pattern>
            <filter id={`frostbite-lens-flare-${edge}`} x="-45%" y="-35%" width="190%" height="170%">
              <feGaussianBlur in="SourceAlpha" stdDeviation="8 1.5" result="horizBlur" />
              <feFlood floodColor="#38BDF8" floodOpacity="0.62" result="flareColor" />
              <feComposite in="flareColor" in2="horizBlur" operator="in" result="coloredFlare" />
              <feMerge>
                <feMergeNode in="coloredFlare" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id={`gtav-rim-glow-${edge}`} x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="2.6" result="rimBlur" />
              <feMerge>
                <feMergeNode in="rimBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient
              id={`atm-frost-active-${edge}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={palette.primary} stopOpacity="0.34" />
              <stop offset="65%" stopColor={palette.primary} stopOpacity="0.22" />
              <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0.30" />
            </linearGradient>
            <linearGradient
              id={`atm-spatial-rim-${edge}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.56" />
            </linearGradient>
          </defs>

          {/* -------------------------------------------------------------------
              ARC LAYOUT STRUCTURAL GUIDES (Orbit rail, Dial rotary bezel ticks)
             ------------------------------------------------------------------- */}
          {isOrbit && !graphite && (
            <g data-testid="arc-layout-orbit-guides" aria-hidden="true">
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: ring1MidR,
                  startDeg: fStart + 4,
                  sweepDeg: FAN_SWEEP_DEG - 8,
                })}
                fill="none"
                stroke={withAlpha(surface.borderColor, 0.30)}
                strokeWidth={1}
                strokeDasharray="2 5"
              />
              {activeTetherTarget && (
                <line
                  x1={anchor.x}
                  y1={anchor.y}
                  x2={activeTetherTarget.x}
                  y2={activeTetherTarget.y}
                  stroke={surface.primaryColor}
                  strokeWidth={1.4}
                  strokeOpacity={0.55}
                />
              )}
            </g>
          )}

          {isDial && (
            <g data-testid="arc-layout-dial-bezel" aria-hidden="true">
              {Array.from({ length: 25 }).map((_, idx) => {
                const deg = fStart + (idx / 24) * FAN_SWEEP_DEG;
                const major = idx % 4 === 0;
                const p1 = polarToCartesian(anchor, metrics.ring1OuterPx + 1.5, deg);
                const p2 = polarToCartesian(
                  anchor,
                  metrics.ring1OuterPx + (major ? 8 : 4.5),
                  deg
                );
                return (
                  <line
                    key={`dial-tick-${idx}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={major ? surface.secondaryColor : withAlpha(surface.borderColor, 0.44)}
                    strokeWidth={major ? 1.4 : 0.85}
                  />
                );
              })}
              {activeTetherTarget && (
                <line
                  x1={anchor.x}
                  y1={anchor.y}
                  x2={activeTetherTarget.x}
                  y2={activeTetherTarget.y}
                  stroke={surface.primaryColor}
                  strokeWidth={2}
                  strokeOpacity={0.78}
                  strokeLinecap="round"
                />
              )}
            </g>
          )}

          {/* -------------------------------------------------------------------
              INNER RING STRUCTURAL TOPOLOGY (All 12 Core & Universe Skins)
             ------------------------------------------------------------------- */}

          {/* 1A. SPATIAL ORBS (Spatial Glass / visionOS: Deep frosted circular glass orbs with specular rim) */}
          {isSpatialOrbs && (
            <g data-testid="arc-topology-spatial-orbs">
              {ring1Slices.map((slice, idx) => {
                const isHovered = hoveredRing1Index === idx;
                const isSubActive =
                  slice.action.type === 'open-sub-ring' &&
                  activeSubRing?.ringId === slice.action.ringId;
                if (activeSubRing && !isSubActive) return null;
                const isHoldActive = isHovered && holdTriggered && Boolean(slice.holdAlternate);
                const { startDeg, sweepDeg } = sliceArc(edge, idx, ring1Slices.length);
                const midDeg = startDeg + sweepDeg / 2;
                const pt = polarToCartesian(
                  anchor,
                  ring1MidR + (isHovered || isSubActive ? popOut : 0),
                  midDeg
                );
                const orbR = isHovered || isSubActive ? 25 : 22;
                const delay = getSliceDelayMs(idx, ring1Slices.length);
                return (
                  <g
                    key={slice.id}
                    className={delay > 0 ? 'sensu-slice-stagger' : undefined}
                    style={{
                      transformOrigin: `${anchor.x}px ${anchor.y}px`,
                      animationDelay: delay > 0 ? `${delay}ms` : undefined,
                    }}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y + 3}
                      r={orbR}
                      fill="rgba(0,0,0,0.28)"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={orbR}
                      fill={
                        isHoldActive
                          ? surface.secondaryColor
                          : isHovered || isSubActive
                            ? surface.wedgeHoverFill
                            : surface.wedgeFill
                      }
                      stroke={`url(#atm-spatial-rim-${edge})`}
                      strokeWidth={isHovered || isSubActive ? 2 : 1.35}
                      style={{ transition: 'fill 110ms ease' }}
                    />
                    {/* Upper inner white specular crescent */}
                    <path
                      d={buildArcSvgPath({
                        anchor: pt,
                        radius: orbR - 2.2,
                        startDeg: 215,
                        sweepDeg: 110,
                      })}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeOpacity={isHovered ? 0.86 : 0.56}
                      strokeWidth={1.35}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* 1B. MONOLITH WHEEL (Continuous solid matte wheel + 1px themed hairline dividers) */}
          {skin.sliceTopology === 'monolith-wheel' && (
            <g data-testid="arc-topology-monolith-wheel">
              <path
                d={buildAnnularSectorSvgPath({
                  anchor,
                  innerRadius: metrics.ring1InnerPx,
                  outerRadius: metrics.ring1OuterPx,
                  startDeg: fStart,
                  sweepDeg: FAN_SWEEP_DEG,
                  gapDeg: 0,
                  cornerRadius: 3,
                })}
                fill={surface.wedgeFill}
                stroke={surface.wedgeStroke}
                strokeWidth={1}
              />
              {ring1Slices.map((slice, idx) => {
                const isHovered = hoveredRing1Index === idx;
                const isSubActive =
                  slice.action.type === 'open-sub-ring' &&
                  activeSubRing?.ringId === slice.action.ringId;
                if (!isHovered && !isSubActive) return null;
                const isHoldActive = isHovered && holdTriggered && Boolean(slice.holdAlternate);
                const { startDeg, sweepDeg } = sliceArc(edge, idx, ring1Slices.length);
                const monoActivePath = buildAnnularSectorSvgPath({
                  anchor,
                  innerRadius: metrics.ring1InnerPx + 0.5,
                  outerRadius: metrics.ring1OuterPx - 0.5,
                  startDeg,
                  sweepDeg,
                  gapDeg: 0,
                  cornerRadius: 0,
                });
                return (
                  <g key={`mono-act-${slice.id}`}>
                    <path
                      d={monoActivePath}
                      fill={isHoldActive ? surface.secondaryColor : surface.wedgeHoverFill}
                    />
                    <path
                      d={buildArcSvgPath({
                        anchor,
                        radius: metrics.ring1OuterPx - 1.5,
                        startDeg: startDeg + 1,
                        sweepDeg: Math.max(1, sweepDeg - 2),
                      })}
                      fill="none"
                      stroke={surface.primaryColor}
                      strokeWidth={2.2}
                      strokeLinecap="butt"
                    />
                  </g>
                );
              })}
              {ring1Slices.length > 1 &&
                Array.from({ length: ring1Slices.length - 1 }).map((_, idx) => {
                  const { startDeg, sweepDeg } = sliceArc(edge, idx, ring1Slices.length);
                  const boundaryDeg = startDeg + sweepDeg;
                  const p1 = polarToCartesian(anchor, metrics.ring1InnerPx, boundaryDeg);
                  const p2 = polarToCartesian(anchor, metrics.ring1OuterPx, boundaryDeg);
                  return (
                    <line
                      key={`mono-div-${idx}`}
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={surface.dividerStroke}
                      strokeWidth={1}
                    />
                  );
                })}
            </g>
          )}

          {/* 1C. FLOATING NODES (Star-Dust: Zero solid wedge fills — open space + themed radial glow) */}
          {skin.sliceTopology === 'floating-nodes' && (
            <g data-testid="arc-topology-floating-nodes">
              {Array.from({ length: 13 }).map((_, idx) => {
                const deg = fStart + (idx / 12) * FAN_SWEEP_DEG;
                const pt = polarToCartesian(
                  anchor,
                  ring1MidR + (idx % 2 === 0 ? -15 : 17),
                  deg
                );
                return (
                  <circle
                    key={`sd-speck-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={idx % 3 === 0 ? 1.3 : 0.85}
                    fill={idx % 2 === 0 ? surface.primaryColor : surface.secondaryColor}
                    fillOpacity={idx % 3 === 0 ? 0.52 : 0.28}
                  />
                );
              })}
              {ring1Slices.map((slice, idx) => {
                const isHovered = hoveredRing1Index === idx;
                const isSubActive =
                  slice.action.type === 'open-sub-ring' &&
                  activeSubRing?.ringId === slice.action.ringId;
                if (activeSubRing && !isSubActive) return null;
                const { startDeg, sweepDeg } = sliceArc(edge, idx, ring1Slices.length);
                const pt = polarToCartesian(
                  anchor,
                  ring1MidR + (isHovered || isSubActive ? popOut : 0),
                  startDeg + sweepDeg / 2
                );
                return (
                  <g key={`sd-glow-${slice.id}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered || isSubActive ? 32 : 23}
                      fill={
                        isHovered || isSubActive
                          ? `url(#stardust-node-hover-${edge})`
                          : `url(#stardust-node-idle-${edge})`
                      }
                    />
                    {(isHovered || isSubActive) && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={21}
                        fill="none"
                        stroke={withAlpha(surface.borderColor, 0.72)}
                        strokeWidth={1.1}
                        strokeDasharray="2 3"
                      />
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* 1D. ALL WEDGE / BLADE / BEZEL / UNIVERSE SECTOR TOPOLOGIES */}
          {skin.sliceTopology !== 'monolith-wheel' &&
            skin.sliceTopology !== 'floating-nodes' &&
            !isSpatialOrbs && (
              <g
                data-testid={`arc-topology-${skin.sliceTopology}`}
                className={isMilSpec ? 'tf141-ring-inner-enter' : undefined}
                style={
                  isMilSpec
                    ? { transformOrigin: `${anchor.x}px ${anchor.y}px` }
                    : undefined
                }
              >
                {/* Radial degree ticks for Tactical Wheel, Pip-Boy CRT & Night City Net */}
                {skin.showRadialTicks &&
                  !isDial &&
                  Array.from({ length: 25 }).map((_, idx) => {
                    const deg = fStart + (idx / 24) * FAN_SWEEP_DEG;
                    const major = idx % 4 === 0;
                    const p1 = polarToCartesian(anchor, metrics.ring1OuterPx + 2, deg);
                    const p2 = polarToCartesian(
                      anchor,
                      metrics.ring1OuterPx + (major ? 6 : 3.5),
                      deg
                    );
                    return (
                      <line
                        key={`rad-tick-${idx}`}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={
                          isMilSpec
                            ? major
                              ? withAlpha(surface.borderColor, 0.42)
                              : withAlpha(surface.borderColor, 0.22)
                            : major
                              ? surface.secondaryColor
                              : surface.wedgeStroke
                        }
                        strokeOpacity={isMilSpec ? 1 : major ? 0.80 : 0.42}
                        strokeWidth={major ? 1.1 : 0.75}
                      />
                    );
                  })}

                {ring1Slices.map((slice, idx) => {
                  const isHovered = hoveredRing1Index === idx;
                  const isSubActive =
                    slice.action.type === 'open-sub-ring' &&
                    activeSubRing?.ringId === slice.action.ringId;
                  if (activeSubRing && !isSubActive) return null;

                  const isHoldActive = isHovered && holdTriggered && Boolean(slice.holdAlternate);
                  const { startDeg, sweepDeg } = sliceArc(edge, idx, ring1Slices.length);
                  const midRad = ((startDeg + sweepDeg / 2) * Math.PI) / 180;
                  const slideDistance = isMilSpec
                    ? MW2_TF141_MOTION.hoverDetentPx
                    : isFrostbite
                      ? FROSTBITE_HUD_MOTION.hoverSlidePx
                      : 0;
                  const slideDx = (isMilSpec || isFrostbite) && (isHovered || isSubActive) ? Math.cos(midRad) * slideDistance : 0;
                  const slideDy = (isMilSpec || isFrostbite) && (isHovered || isSubActive) ? Math.sin(midRad) * slideDistance : 0;
                  const outerR =
                    metrics.ring1OuterPx +
                    (!isMilSpec && !isFrostbite && !isWeaponWheel && (isHovered || isSubActive) ? popOut : 0);

                  const useBladePath =
                    isAperture || isCyberClipped || isHoloPlates || isFrostbite;
                  const d = useBladePath
                    ? buildFacetedBladeSvgPath({
                        anchor,
                        innerRadius: metrics.ring1InnerPx,
                        outerRadius: outerR,
                        startDeg,
                        sweepDeg,
                        gapDeg: skin.wedgeGapDeg,
                        shearDeg: isAperture
                          ? edge === 'right'
                            ? 3.2
                            : -3.2
                          : isFrostbite
                            ? edge === 'right'
                              ? 3.8
                              : -3.8
                            : isHoloPlates
                              ? edge === 'right'
                                ? 1.8
                                : -1.8
                              : 0,
                        chamferPx: isCyberClipped
                          ? 8.5
                          : isAperture
                            ? 7
                            : isFrostbite
                              ? 6.5
                              : 5.5,
                      })
                    : buildAnnularSectorSvgPath({
                        anchor,
                        innerRadius: metrics.ring1InnerPx,
                        outerRadius: outerR,
                        startDeg,
                        sweepDeg,
                        gapDeg: isWeaponWheel ? 0 : skin.wedgeGapDeg,
                        cornerRadius: isMilSpec ? 1 : isWeaponWheel ? 1 : skin.wedgeCornerRadius,
                      });

                  const weaponAccentColor =
                    protagonistTriad[idx % protagonistTriad.length] ?? surface.primaryColor;
                  const fill = isHoldActive
                    ? surface.secondaryColor
                    : isMilSpec && isSubActive && !isHovered
                      ? surface.wedgeSubFill
                      : isFrostbite && isSubActive && !isHovered
                        ? surface.wedgeSubFill
                        : isWeaponWheel && isSubActive && !isHovered
                          ? weaponAccentColor
                          : isHovered || isSubActive
                            ? isSheikahSlate
                              ? `url(#atm-sheikah-active-${edge})`
                              : isFrostbite
                                ? surface.wedgeHoverFill
                                : isWeaponWheel
                                  ? surface.wedgeFill
                                  : surface.wedgeHoverFill
                            : surface.wedgeFill;
                  const stroke = isHoldActive
                    ? '#FFFFFF'
                    : isMilSpec && isSubActive && !isHovered
                      ? surface.primaryColor
                      : isFrostbite && isSubActive && !isHovered
                        ? surface.secondaryColor
                        : isWeaponWheel
                          ? '#0B0D10'
                          : isHovered || isSubActive
                            ? isSheikahSlate
                              ? palette.secondary
                              : surface.wedgeActiveStroke
                            : surface.wedgeStroke;
                  const delay =
                    isMilSpec || isFrostbite || isWeaponWheel
                      ? 0
                      : getSliceDelayMs(idx, ring1Slices.length);

                  return (
                    <g
                      key={slice.id}
                      className={delay > 0 ? 'sensu-slice-stagger' : undefined}
                      style={{
                        transformOrigin: `${anchor.x}px ${anchor.y}px`,
                        animationDelay: delay > 0 ? `${delay}ms` : undefined,
                        transform:
                          isMilSpec || isFrostbite
                            ? `translate(${slideDx.toFixed(2)}px, ${slideDy.toFixed(2)}px)`
                            : isWeaponWheel && (isHovered || isSubActive)
                              ? `scale(${LOS_SANTOS_MOTION.hoverPopScale})`
                              : undefined,
                        transition: isMilSpec
                          ? `transform ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}`
                          : isFrostbite
                            ? `transform ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}`
                            : isWeaponWheel
                              ? `transform ${LOS_SANTOS_MOTION.hoverPopMs}ms ${LOS_SANTOS_MOTION.easing}`
                              : undefined,
                      }}
                    >
                      {/* Pip-Boy CRT: Thick Olive-Gunmetal Bezel Housing behind screen */}
                      {isTerminalBezel && (
                        <path
                          d={d}
                          fill="none"
                          stroke="#3B4538"
                          strokeWidth={4.4}
                          strokeLinejoin="round"
                          pointerEvents="none"
                        />
                      )}

                      {/* Sheikah Slate: Engraved Stone Bevel Outer Rim */}
                      {isSheikahSlate && (
                        <path
                          d={d}
                          fill="none"
                          stroke="#1B2638"
                          strokeWidth={3.6}
                          strokeLinejoin="round"
                          pointerEvents="none"
                        />
                      )}

                      {isFrostbite ? (
                        <>
                          {/* Glass fill fades in 20ms after razor-thin cyan border illuminates */}
                          <path
                            d={d}
                            className="frostbite-fill-delayed"
                            fill={fill}
                            stroke="none"
                            style={{ transition: 'fill 70ms ease-out' }}
                          />
                          <path
                            d={d}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={isHovered || isSubActive ? 1.35 : 1}
                            filter={
                              isHovered
                                ? `url(#frostbite-lens-flare-${edge})`
                                : undefined
                            }
                            style={{ transition: 'stroke 50ms ease-out' }}
                          />
                        </>
                      ) : (
                        <path
                          d={d}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={
                            isWeaponWheel
                              ? LOS_SANTOS_MOTION.spokeWidthPx
                              : isHovered || isSubActive || isHoldActive
                                ? skin.wedgeActiveStrokeWidth
                                : skin.wedgeStrokeWidth
                          }
                          filter={
                            isMilSpec && (isHovered || isSubActive)
                              ? `url(#tf141-phosphor-glow-${edge})`
                              : undefined
                          }
                          style={{
                            transition: isMilSpec
                              ? `stroke 0ms linear, fill ${MW2_TF141_MOTION.hoverGlowExitMs}ms ease-out`
                              : isWeaponWheel
                                ? 'none'
                                : 'fill 110ms ease, stroke 110ms ease',
                          }}
                        />
                      )}

                      {/* Tactical Uplink: Tight razor-sharp inner phosphor core inset on active hover */}
                      {isMilSpec && (isHovered || isSubActive) && (
                        <path
                          d={buildAnnularSectorSvgPath({
                            anchor,
                            innerRadius: metrics.ring1InnerPx + 2.2,
                            outerRadius: outerR - 2.2,
                            startDeg,
                            sweepDeg,
                            gapDeg: skin.wedgeGapDeg + 1.1,
                            cornerRadius: 0.8,
                          })}
                          fill="none"
                          stroke="#E4F5C8"
                          strokeOpacity={0.55}
                          strokeWidth={0.85}
                          pointerEvents="none"
                        />
                      )}

                      {/* Los Santos Wheel: Bright white 16% inner wash over smoked asphalt on hover (0ms snap) */}
                      {isWeaponWheel && isHovered && (
                        <path
                          d={d}
                          fill="rgba(255, 255, 255, 0.16)"
                          stroke="none"
                          pointerEvents="none"
                        />
                      )}

                      {/* Pip-Boy CRT: Inner CRT Vignette, Phosphor Frame & Corner Rivet Dots */}
                      {isTerminalBezel && (() => {
                        const rA = polarToCartesian(anchor, outerR - 4.2, startDeg + skin.wedgeGapDeg * 0.85);
                        const rB = polarToCartesian(anchor, outerR - 4.2, startDeg + sweepDeg - skin.wedgeGapDeg * 0.85);
                        return (
                          <g pointerEvents="none">
                            <path d={d} fill={`url(#atm-crt-vignette-${edge})`} />
                            <path
                              d={buildAnnularSectorSvgPath({
                                anchor,
                                innerRadius: metrics.ring1InnerPx + 3.4,
                                outerRadius: outerR - 3.4,
                                startDeg,
                                sweepDeg,
                                gapDeg: skin.wedgeGapDeg + 1.8,
                                cornerRadius: 1.5,
                              })}
                              fill="none"
                              stroke={withAlpha(surface.primaryColor, isHovered ? 0.92 : 0.48)}
                              strokeWidth={1}
                            />
                            <circle cx={rA.x} cy={rA.y} r={1.35} fill="#8A9985" fillOpacity={0.85} />
                            <circle cx={rB.x} cy={rB.y} r={1.35} fill="#8A9985" fillOpacity={0.85} />
                          </g>
                        );
                      })()}

                      {/* Universe Atmosphere Texture Overlay (CRT Scanlines / Sheikah Filigree / N7 Grid / NVG Carbon / Frostbite Grid) */}
                      {atmospherePatternFill && (
                        <path d={d} fill={atmospherePatternFill} pointerEvents="none" />
                      )}

                      {/* N7 Omni-Tool: Inner Angled Hex Plate Contour */}
                      {isHoloPlates && (
                        <path
                          d={buildFacetedBladeSvgPath({
                            anchor,
                            innerRadius: metrics.ring1InnerPx + 3,
                            outerRadius: outerR - 3,
                            startDeg,
                            sweepDeg,
                            gapDeg: skin.wedgeGapDeg + 1.6,
                            shearDeg: edge === 'right' ? 1.8 : -1.8,
                            chamferPx: 4.5,
                          })}
                          fill="none"
                          stroke={withAlpha(surface.primaryColor, isHovered ? 0.85 : 0.34)}
                          strokeWidth={0.85}
                          strokeDasharray="6 3"
                          pointerEvents="none"
                        />
                      )}

                      {/* Sheikah Slate: Gold Diamond Corner Vertices on each wedge */}
                      {isSheikahSlate &&
                        [startDeg + skin.wedgeGapDeg * 0.72, startDeg + sweepDeg - skin.wedgeGapDeg * 0.72].map(
                          (cornerDeg, cIdx) => {
                            const dp = polarToCartesian(anchor, outerR - 4.2, cornerDeg);
                            return (
                              <polygon
                                key={`sh-dia-${cIdx}`}
                                points={`${dp.x},${dp.y - 2.8} ${dp.x + 2.8},${dp.y} ${dp.x},${dp.y + 2.8} ${dp.x - 2.8},${dp.y}`}
                                fill={palette.secondary}
                                fillOpacity={isHovered || isSubActive ? 1 : 0.82}
                                stroke={palette.primary}
                                strokeWidth={0.55}
                                pointerEvents="none"
                              />
                            );
                          }
                        )}

                      {/* Night City Net: Micro Telemetry Edge Labels (NET.01..) & Chromatic Offset */}
                      {isCyberClipped && (() => {
                        const lblPt = polarToCartesian(
                          anchor,
                          outerR - 7.5,
                          startDeg + sweepDeg * 0.5
                        );
                        return (
                          <g pointerEvents="none">
                            <text
                              x={lblPt.x}
                              y={lblPt.y}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fontSize="6.5"
                              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                              fontWeight={700}
                              letterSpacing="0.06em"
                              fill={isHovered || isSubActive ? surface.primaryColor : withAlpha(surface.borderColor, 0.72)}
                            >
                              {`NET.0${idx + 1}`}
                            </text>
                            {(isHovered || isSubActive) && (
                              <g data-testid="arc-atmosphere-cyber-glitch">
                                <path
                                  d={d}
                                  fill="none"
                                  stroke="#00F0FF"
                                  strokeWidth={1.5}
                                  strokeOpacity={0.92}
                                  transform="translate(-2.4, -1.2)"
                                />
                                <path
                                  d={d}
                                  fill="none"
                                  stroke="#FF2A6D"
                                  strokeWidth={1.5}
                                  strokeOpacity={0.92}
                                  transform="translate(2.4, 1.2)"
                                />
                              </g>
                            )}
                          </g>
                        );
                      })()}

                      {/* Task Force 141: Subtle Crisp Hardware Corner L-Brackets (⌜ ⌝) */}
                      {isMilSpec &&
                        [
                          { deg: startDeg + skin.wedgeGapDeg * 0.6, dir: 1 },
                          { deg: startDeg + sweepDeg - skin.wedgeGapDeg * 0.6, dir: -1 },
                        ].map((corner, cIdx) => {
                          const pIn = polarToCartesian(anchor, outerR - 7.5, corner.deg);
                          const pCorner = polarToCartesian(anchor, outerR - 1.5, corner.deg);
                          const pArc = polarToCartesian(
                            anchor,
                            outerR - 1.5,
                            corner.deg + corner.dir * Math.min(4.5, sweepDeg * 0.16)
                          );
                          return (
                            <polyline
                              key={`tf-brk-${cIdx}`}
                              points={`${pIn.x},${pIn.y} ${pCorner.x},${pCorner.y} ${pArc.x},${pArc.y}`}
                              fill="none"
                              stroke={
                                isHovered
                                  ? surface.wedgeActiveStroke
                                  : isSubActive
                                    ? surface.primaryColor
                                    : withAlpha(surface.borderColor, 0.48)
                              }
                              strokeWidth={isHovered || isSubActive ? 1.35 : 0.95}
                              strokeLinecap="square"
                              pointerEvents="none"
                            />
                          );
                        })}

                      {/* Frostbite HUD: Anamorphic Horizontal Cyan Lens-Flare Streak on Hover */}
                      {isFrostbite && isHovered && (() => {
                        const flareCenter = polarToCartesian(anchor, ring1MidR, startDeg + sweepDeg / 2);
                        return (
                          <g pointerEvents="none" filter={`url(#frostbite-lens-flare-${edge})`}>
                            <line
                              x1={flareCenter.x - 28}
                              y1={flareCenter.y}
                              x2={flareCenter.x + 28}
                              y2={flareCenter.y}
                              stroke="#7DD3FC"
                              strokeWidth={1.6}
                              strokeOpacity={0.85}
                            />
                            <path
                              d={buildArcSvgPath({
                                anchor,
                                radius: outerR + 2.5,
                                startDeg: startDeg + skin.wedgeGapDeg * 0.8,
                                sweepDeg: Math.max(2, sweepDeg - skin.wedgeGapDeg * 1.6),
                              })}
                              fill="none"
                              stroke="#7DD3FC"
                              strokeWidth={1.6}
                              strokeLinecap="butt"
                            />
                          </g>
                        );
                      })()}

                      {/* Los Santos Wheel: Thick 3px Glowing Outer Arc Rim in Protagonist Color (0ms snap) */}
                      {isWeaponWheel && (isHovered || isSubActive) && (
                        <path
                          d={buildArcSvgPath({
                            anchor,
                            radius: outerR - 2.6,
                            startDeg: startDeg + 1.4,
                            sweepDeg: Math.max(2, sweepDeg - 2.8),
                          })}
                          fill="none"
                          stroke={weaponAccentColor}
                          strokeWidth={LOS_SANTOS_MOTION.outerArcRimPx + 0.4}
                          strokeLinecap="butt"
                          filter={`url(#gtav-rim-glow-${edge})`}
                          pointerEvents="none"
                        />
                      )}

                      {/* Discord Blurple: Squircle Status Dot Indicator on each inner slice */}
                      {isSquircleCards && (() => {
                        const dotPt = polarToCartesian(
                          anchor,
                          outerR - 6,
                          startDeg + sweepDeg * 0.22
                        );
                        return (
                          <g pointerEvents="none">
                            <circle
                              cx={dotPt.x}
                              cy={dotPt.y}
                              r={isHovered || isSubActive ? 3.2 : 2.3}
                              fill={isHovered || isSubActive ? surface.secondaryColor : withAlpha(surface.secondaryColor, 0.72)}
                              stroke={surface.wedgeFill}
                              strokeWidth={1}
                            />
                            {(isHovered || isSubActive) && (
                              <path
                                d={buildArcSvgPath({
                                  anchor,
                                  radius: metrics.ring1InnerPx + 2.5,
                                  startDeg: startDeg + skin.wedgeGapDeg * 1.1,
                                  sweepDeg: Math.max(2, sweepDeg - skin.wedgeGapDeg * 2.2),
                                })}
                                fill="none"
                                stroke={surface.secondaryColor}
                                strokeWidth={2.2}
                                strokeLinecap="round"
                              />
                            )}
                          </g>
                        );
                      })()}

                      {/* Frosted Glass: Subtle top specular rim lip */}
                      {!graphite && skin.surfaceMaterial === 'frosted-glass' && (
                        <path
                          d={buildArcSvgPath({
                            anchor,
                            radius: outerR - 1.5,
                            startDeg: startDeg + skin.wedgeGapDeg * 0.9,
                            sweepDeg: Math.max(2, sweepDeg - skin.wedgeGapDeg * 1.8),
                          })}
                          fill="none"
                          stroke={isHovered ? '#FFFFFF' : surface.borderColor}
                          strokeOpacity={isHovered ? 0.58 : 0.28}
                          strokeWidth={1}
                          strokeLinecap="round"
                        />
                      )}

                      {/* Tactical Wheel: Target lock-on outer arc */}
                      {isWheel && (isHovered || isSubActive) && (
                        <path
                          d={buildArcSvgPath({
                            anchor,
                            radius: outerR + 4.5,
                            startDeg: startDeg + skin.wedgeGapDeg * 0.8,
                            sweepDeg: Math.max(2, sweepDeg - skin.wedgeGapDeg * 1.6),
                          })}
                          fill="none"
                          stroke={surface.secondaryColor}
                          strokeWidth={2.3}
                          strokeLinecap="round"
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            )}

          {/* -------------------------------------------------------------------
              OUTER RING STRUCTURAL SHAPES (4 Distinct Outer Button Shapes)
             ------------------------------------------------------------------- */}
          {!activeSubRing && outerSlices.length > 0 && (
            <g
              data-testid={`arc-outer-shape-${skin.outerButtonShape}`}
              className={isMilSpec ? 'tf141-ring-outer-enter' : undefined}
              style={
                isMilSpec ? { transformOrigin: `${anchor.x}px ${anchor.y}px` } : undefined
              }
            >
              {/* 2A. ARC PILLS / BEZEL KEYS / SQUIRCLE BADGES */}
              {(skin.outerButtonShape === 'arc-pills' ||
                skin.outerButtonShape === 'bezel-keys' ||
                skin.outerButtonShape === 'squircle-badges') &&
                outerSlices.map((slice, idx) => {
                  const isHovered = hoveredOuterIndex === idx;
                  const isToggleOn = isOuterToggleActive(slice);
                  const { startDeg, sweepDeg } = sliceArc(edge, idx, outerSlices.length);
                  const outerR = metrics.ring2OuterPx + (isHovered ? 4 : 0);
                  const d = buildAnnularSectorSvgPath({
                    anchor,
                    innerRadius: metrics.ring2InnerPx + 2,
                    outerRadius: outerR - 2,
                    startDeg,
                    sweepDeg,
                    gapDeg: skin.outerGapDeg,
                    cornerRadius: skin.outerCornerRadius,
                  });
                  const fill = isHovered
                    ? surface.outerHoverFill
                    : isToggleOn
                      ? surface.outerToggleOnFill
                      : surface.outerFill;
                  const stroke = isHovered
                    ? surface.wedgeActiveStroke
                    : isToggleOn
                      ? surface.outerToggleOnFill
                      : surface.outerStroke;
                  return (
                    <g key={`outer-pill-${slice.id}`}>
                      <path
                        d={d}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isHovered ? skin.wedgeActiveStrokeWidth : skin.wedgeStrokeWidth}
                        style={{ transition: 'fill 110ms ease, stroke 110ms ease' }}
                      />
                      {atmospherePatternFill && (
                        <path
                          d={d}
                          fill={atmospherePatternFill}
                          fillOpacity={0.7}
                          pointerEvents="none"
                        />
                      )}
                      {skin.outerButtonShape === 'squircle-badges' && isToggleOn && (() => {
                        const dotPt = polarToCartesian(anchor, outerR - 7, startDeg + sweepDeg * 0.22);
                        return (
                          <circle
                            cx={dotPt.x}
                            cy={dotPt.y}
                            r={2.5}
                            fill="#FFFFFF"
                            pointerEvents="none"
                          />
                        );
                      })()}
                    </g>
                  );
                })}

              {/* 2B. FLOATING PEBBLES (Star-Dust & Spatial Glass: Isolated floating circles / glass orbs) */}
              {skin.outerButtonShape === 'floating-pebbles' &&
                outerSlices.map((slice, idx) => {
                  const isHovered = hoveredOuterIndex === idx;
                  const isToggleOn = isOuterToggleActive(slice);
                  const { startDeg, sweepDeg } = sliceArc(edge, idx, outerSlices.length);
                  const pt = polarToCartesian(
                    anchor,
                    ring2MidR + (isHovered ? 4 : 0),
                    startDeg + sweepDeg / 2
                  );
                  return (
                    <g key={`outer-pebble-${slice.id}`}>
                      {(isHovered || isToggleOn) && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 22 : 19}
                          fill={isToggleOn ? surface.secondaryColor : surface.primaryColor}
                          fillOpacity={isHovered ? 0.28 : 0.18}
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 17.5 : 15.5}
                        fill={
                          isHovered
                            ? surface.outerHoverFill
                            : isToggleOn
                              ? surface.outerToggleOnFill
                              : surface.outerFill
                        }
                        stroke={
                          isSpatialOrbs
                            ? `url(#atm-spatial-rim-${edge})`
                            : isHovered
                              ? surface.wedgeActiveStroke
                              : isToggleOn
                                ? surface.outerToggleOnFill
                                : surface.outerStroke
                        }
                        strokeWidth={isHovered || isSpatialOrbs ? 1.5 : 1}
                      />
                    </g>
                  );
                })}

              {/* 2C. FLUSH RIM (Monolith & Los Santos Wheel: Continuous outer band + 3.5px #0B0D10 spokes) */}
              {skin.outerButtonShape === 'flush-rim' && (
                <g>
                  <path
                    d={buildAnnularSectorSvgPath({
                      anchor,
                      innerRadius: metrics.ring1OuterPx + 2,
                      outerRadius: metrics.ring2OuterPx,
                      startDeg: fStart,
                      sweepDeg: FAN_SWEEP_DEG,
                      gapDeg: 0,
                      cornerRadius: isWeaponWheel ? 1 : 3,
                    })}
                    fill={surface.outerFill}
                    stroke={isWeaponWheel ? '#0B0D10' : surface.outerStroke}
                    strokeWidth={isWeaponWheel ? LOS_SANTOS_MOTION.spokeWidthPx : 1}
                  />
                  {outerSlices.map((slice, idx) => {
                    const isHovered = hoveredOuterIndex === idx;
                    const isToggleOn = isOuterToggleActive(slice);
                    if (!isHovered && !isToggleOn) return null;
                    const { startDeg, sweepDeg } = sliceArc(edge, idx, outerSlices.length);
                    const lsColor =
                      protagonistTriad[idx % protagonistTriad.length] ?? surface.primaryColor;
                    const segD = buildAnnularSectorSvgPath({
                      anchor,
                      innerRadius: metrics.ring1OuterPx + 2.5,
                      outerRadius: metrics.ring2OuterPx - 0.5,
                      startDeg,
                      sweepDeg,
                      gapDeg: 0,
                      cornerRadius: 0,
                    });
                    return (
                      <g key={`flush-act-${slice.id}`}>
                        <path
                          d={segD}
                          fill={
                            isWeaponWheel
                              ? isToggleOn
                                ? lsColor
                                : 'rgba(255, 255, 255, 0.16)'
                              : isHovered
                                ? surface.outerHoverFill
                                : surface.outerToggleOnFill
                          }
                        />
                        {isWeaponWheel && isHovered && isToggleOn && (
                          <path d={segD} fill="rgba(255, 255, 255, 0.14)" />
                        )}
                        {isWeaponWheel && isHovered && (
                          <path
                            d={buildArcSvgPath({
                              anchor,
                              radius: metrics.ring2OuterPx + 0.8,
                              startDeg: startDeg + 1,
                              sweepDeg: Math.max(2, sweepDeg - 2),
                            })}
                            fill="none"
                            stroke={lsColor}
                            strokeWidth={LOS_SANTOS_MOTION.outerArcRimPx}
                            strokeLinecap="butt"
                            filter={`url(#gtav-rim-glow-${edge})`}
                          />
                        )}
                      </g>
                    );
                  })}
                  {outerSlices.length > 1 &&
                    Array.from({ length: outerSlices.length - 1 }).map((_, idx) => {
                      const { startDeg, sweepDeg } = sliceArc(edge, idx, outerSlices.length);
                      const boundaryDeg = startDeg + sweepDeg;
                      const p1 = polarToCartesian(anchor, metrics.ring1OuterPx + 2, boundaryDeg);
                      const p2 = polarToCartesian(anchor, metrics.ring2OuterPx, boundaryDeg);
                      return (
                        <line
                          key={`flush-div-${idx}`}
                          x1={p1.x}
                          y1={p1.y}
                          x2={p2.x}
                          y2={p2.y}
                          stroke={isWeaponWheel ? '#0B0D10' : surface.dividerStroke}
                          strokeWidth={isWeaponWheel ? LOS_SANTOS_MOTION.spokeWidthPx : 1}
                        />
                      );
                    })}
                </g>
              )}

              {/* 2D. CHAMFERED BADGES (Aperture, Tactical Wheel, Pip-Boy, Sheikah, Night City, N7, TF141) */}
              {skin.outerButtonShape === 'chamfered-badges' &&
                outerSlices.map((slice, idx) => {
                  const isHovered = hoveredOuterIndex === idx;
                  const isToggleOn = isOuterToggleActive(slice);
                  const isBlinking = isMilSpec && blinkingSliceId === slice.id;
                  const { startDeg, sweepDeg } = sliceArc(edge, idx, outerSlices.length);
                  const midRad = ((startDeg + sweepDeg / 2) * Math.PI) / 180;
                  const mw2DetentDx =
                    isMilSpec && isHovered ? Math.cos(midRad) * MW2_TF141_MOTION.hoverDetentPx : 0;
                  const mw2DetentDy =
                    isMilSpec && isHovered ? Math.sin(midRad) * MW2_TF141_MOTION.hoverDetentPx : 0;
                  const outerR = metrics.ring2OuterPx + (!isMilSpec && isHovered ? 4 : 0);
                  const d = isMilSpec
                    ? buildAnnularSectorSvgPath({
                        anchor,
                        innerRadius: metrics.ring2InnerPx + 2,
                        outerRadius: outerR - 1,
                        startDeg,
                        sweepDeg,
                        gapDeg: skin.outerGapDeg,
                        cornerRadius: 1,
                      })
                    : buildFacetedBladeSvgPath({
                        anchor,
                        innerRadius: metrics.ring2InnerPx + 2,
                        outerRadius: outerR - 1,
                        startDeg,
                        sweepDeg,
                        gapDeg: skin.outerGapDeg,
                        shearDeg: isAperture ? (edge === 'right' ? 2 : -2) : 0,
                        chamferPx: isCyberClipped ? 7 : 6,
                      });
                  const outerStrokeColor = isMilSpec
                    ? isHovered
                      ? surface.wedgeActiveStroke
                      : isToggleOn
                        ? surface.secondaryColor
                        : surface.outerStroke
                    : isHovered || isToggleOn
                      ? surface.wedgeActiveStroke
                      : surface.outerStroke;
                  return (
                    <g
                      key={`outer-chamfer-${slice.id}`}
                      className={isBlinking ? 'tf141-toggle-blink' : undefined}
                      style={{
                        transform: isMilSpec
                          ? `translate(${mw2DetentDx.toFixed(2)}px, ${mw2DetentDy.toFixed(2)}px)`
                          : undefined,
                        transition: isMilSpec
                          ? `transform ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}`
                          : undefined,
                      }}
                    >
                      <path
                        d={d}
                        fill={
                          isHovered
                            ? surface.outerHoverFill
                            : isToggleOn
                              ? surface.outerToggleOnFill
                              : surface.outerFill
                        }
                        stroke={outerStrokeColor}
                        strokeWidth={isHovered ? skin.wedgeActiveStrokeWidth : skin.wedgeStrokeWidth}
                        filter={
                          isMilSpec && isHovered
                            ? `url(#tf141-phosphor-glow-${edge})`
                            : undefined
                        }
                        style={{
                          transition: isMilSpec
                            ? `stroke 0ms linear, fill ${MW2_TF141_MOTION.hoverGlowExitMs}ms ease-out`
                            : 'fill 110ms ease, stroke 110ms ease',
                        }}
                      />
                      {atmospherePatternFill && (
                        <path
                          d={d}
                          fill={atmospherePatternFill}
                          fillOpacity={0.7}
                          pointerEvents="none"
                        />
                      )}
                    </g>
                  );
                })}

              {/* 2E. DIAMOND FRAMES (Frostbite HUD: Rotated 45° objective diamonds ◇ with cyan/amber frames) */}
              {skin.outerButtonShape === 'diamond-frames' &&
                outerSlices.map((slice, idx) => {
                  const isHovered = hoveredOuterIndex === idx;
                  const isToggleOn = isOuterToggleActive(slice);
                  const { startDeg, sweepDeg } = sliceArc(edge, idx, outerSlices.length);
                  const midDeg = startDeg + sweepDeg / 2;
                  const midRad = (midDeg * Math.PI) / 180;
                  const dx = isHovered ? Math.cos(midRad) * FROSTBITE_HUD_MOTION.hoverSlidePx : 0;
                  const dy = isHovered ? Math.sin(midRad) * FROSTBITE_HUD_MOTION.hoverSlidePx : 0;
                  const pt = polarToCartesian(anchor, ring2MidR, midDeg);
                  const half = isHovered ? 17.5 : 15.8;
                  const pts = `${pt.x},${pt.y - half} ${pt.x + half},${pt.y} ${pt.x},${pt.y + half} ${pt.x - half},${pt.y}`;
                  return (
                    <g
                      key={`outer-diamond-${slice.id}`}
                      style={{
                        transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`,
                        transition: `transform ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}`,
                      }}
                    >
                      {(isHovered || isToggleOn) && (
                        <polygon
                          points={`${pt.x},${pt.y - (half + 3.5)} ${pt.x + (half + 3.5)},${pt.y} ${pt.x},${pt.y + (half + 3.5)} ${pt.x - (half + 3.5)},${pt.y}`}
                          fill="none"
                          stroke={isHovered ? '#7DD3FC' : surface.secondaryColor}
                          strokeWidth={0.95}
                          strokeOpacity={0.72}
                        />
                      )}
                      <polygon
                        points={pts}
                        className="frostbite-fill-delayed"
                        fill={
                          isHovered
                            ? surface.outerHoverFill
                            : isToggleOn
                              ? surface.outerToggleOnFill
                              : surface.outerFill
                        }
                        stroke="none"
                      />
                      <polygon
                        points={pts}
                        fill="none"
                        stroke={
                          isHovered
                            ? surface.wedgeActiveStroke
                            : isToggleOn
                              ? surface.secondaryColor
                              : surface.outerStroke
                        }
                        strokeWidth={isHovered || isToggleOn ? 1.35 : 1}
                        filter={isHovered ? `url(#frostbite-lens-flare-${edge})` : undefined}
                        style={{ transition: 'stroke 50ms ease-out' }}
                      />
                    </g>
                  );
                })}
            </g>
          )}

          {/* -------------------------------------------------------------------
              SUB-RING EXPANDED SLICES (Matches Active Skin Material & Theme)
             ------------------------------------------------------------------- */}
          {activeSubRing && (
            <g data-testid="arc-subring-geometry">
              {skin.sliceTopology === 'floating-nodes'
                ? activeSubRing.slices.map((slice, idx) => {
                    const isHovered = hoveredRing2Index === idx;
                    const { startDeg, sweepDeg } = sliceArc(
                      edge,
                      idx,
                      activeSubRing.slices.length
                    );
                    const pt = polarToCartesian(
                      anchor,
                      ring2MidR + (isHovered ? 6 : 0),
                      startDeg + sweepDeg / 2
                    );
                    return (
                      <g key={`sub-sd-${slice.id}`}>
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 30 : 22}
                          fill={
                            isHovered
                              ? `url(#stardust-node-hover-${edge})`
                              : `url(#stardust-node-idle-${edge})`
                          }
                        />
                        {activeParentOrbitPt && (
                          <line
                            x1={activeParentOrbitPt.x}
                            y1={activeParentOrbitPt.y}
                            x2={pt.x}
                            y2={pt.y}
                            stroke={surface.primaryColor}
                            strokeOpacity={isHovered ? 0.7 : 0.28}
                            strokeWidth={1}
                            strokeDasharray="2 3"
                          />
                        )}
                      </g>
                    );
                  })
                : activeSubRing.slices.map((slice, idx) => {
                    const isHovered = hoveredRing2Index === idx;
                    const { startDeg, sweepDeg } = sliceArc(
                      edge,
                      idx,
                      activeSubRing.slices.length
                    );
                    const midRad = ((startDeg + sweepDeg / 2) * Math.PI) / 180;
                    const subSlide = isMilSpec
                      ? MW2_TF141_MOTION.hoverDetentPx
                      : isFrostbite
                        ? FROSTBITE_HUD_MOTION.hoverSlidePx
                        : 0;
                    const subDx = (isMilSpec || isFrostbite) && isHovered ? Math.cos(midRad) * subSlide : 0;
                    const subDy = (isMilSpec || isFrostbite) && isHovered ? Math.sin(midRad) * subSlide : 0;
                    const outerR =
                      metrics.ring2OuterPx +
                      (!isMilSpec && !isFrostbite && !isWeaponWheel && isHovered ? popOut : 0);
                    const weaponAccentColor =
                      protagonistTriad[idx % protagonistTriad.length] ?? surface.primaryColor;
                    const d = isAperture || isFrostbite
                      ? buildFacetedBladeSvgPath({
                          anchor,
                          innerRadius: metrics.ring2InnerPx,
                          outerRadius: outerR,
                          startDeg,
                          sweepDeg,
                          gapDeg: skin.sliceTopology === 'monolith-wheel' ? 0 : skin.wedgeGapDeg,
                          shearDeg: isFrostbite
                            ? edge === 'right'
                              ? 3.2
                              : -3.2
                            : edge === 'right'
                              ? 2.5
                              : -2.5,
                          chamferPx: isFrostbite ? 6 : 5,
                        })
                      : buildAnnularSectorSvgPath({
                          anchor,
                          innerRadius: metrics.ring2InnerPx,
                          outerRadius: outerR,
                          startDeg,
                          sweepDeg,
                          gapDeg:
                            skin.sliceTopology === 'monolith-wheel' || isWeaponWheel
                              ? 0
                              : skin.wedgeGapDeg,
                          cornerRadius: isMilSpec || isWeaponWheel ? 1 : skin.wedgeCornerRadius,
                        });
                    return (
                      <g
                        key={`sub-sector-${slice.id}`}
                        style={{
                          transformOrigin: `${anchor.x}px ${anchor.y}px`,
                          transform:
                            isMilSpec || isFrostbite
                              ? `translate(${subDx.toFixed(2)}px, ${subDy.toFixed(2)}px)`
                              : isWeaponWheel && isHovered
                                ? `scale(${LOS_SANTOS_MOTION.hoverPopScale})`
                                : undefined,
                          transition: isMilSpec
                            ? `transform ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}`
                            : isFrostbite
                              ? `transform ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}`
                              : isWeaponWheel
                                ? `transform ${LOS_SANTOS_MOTION.hoverPopMs}ms ${LOS_SANTOS_MOTION.easing}`
                                : undefined,
                        }}
                      >
                        <path
                          d={d}
                          fill={
                            isWeaponWheel
                              ? surface.wedgeFill
                              : isHovered
                                ? surface.wedgeHoverFill
                                : surface.wedgeSubFill
                          }
                          stroke={
                            isWeaponWheel
                              ? '#0B0D10'
                              : isHovered
                                ? surface.wedgeActiveStroke
                                : isMilSpec
                                  ? surface.primaryColor
                                  : isFrostbite
                                    ? surface.secondaryColor
                                    : surface.wedgeStroke
                          }
                          strokeWidth={
                            isWeaponWheel
                              ? LOS_SANTOS_MOTION.spokeWidthPx
                              : isHovered
                                ? skin.wedgeActiveStrokeWidth
                                : skin.wedgeStrokeWidth
                          }
                          filter={
                            isMilSpec && isHovered
                              ? `url(#tf141-phosphor-glow-${edge})`
                              : isFrostbite && isHovered
                                ? `url(#frostbite-lens-flare-${edge})`
                                : undefined
                          }
                          style={{
                            transition: isMilSpec
                              ? `stroke 0ms linear, fill ${MW2_TF141_MOTION.hoverGlowExitMs}ms ease-out`
                              : isWeaponWheel
                                ? 'none'
                                : 'fill 110ms ease, stroke 110ms ease',
                          }}
                        />
                        {isWeaponWheel && isHovered && (
                          <>
                            <path d={d} fill="rgba(255, 255, 255, 0.16)" pointerEvents="none" />
                            <path
                              d={buildArcSvgPath({
                                anchor,
                                radius: outerR - 0.5,
                                startDeg: startDeg + 1.2,
                                sweepDeg: Math.max(2, sweepDeg - 2.4),
                              })}
                              fill="none"
                              stroke={weaponAccentColor}
                              strokeWidth={LOS_SANTOS_MOTION.outerArcRimPx}
                              strokeLinecap="butt"
                              filter={`url(#gtav-rim-glow-${edge})`}
                              pointerEvents="none"
                            />
                          </>
                        )}
                      </g>
                    );
                  })}
            </g>
          )}

          {/* Skin + Theme + Layout Composed Pivot Hub / MW2 Compass / Frostbite Horizon / GTA V Protagonist Ring */}
          {!activeSubRing && (
            <g
              data-testid={
                isMilSpec
                  ? 'tf141-compass-pivot'
                  : isFrostbite
                    ? 'frostbite-horizon-pivot'
                    : isWeaponWheel
                      ? 'gtav-protagonist-pivot'
                      : undefined
              }
            >
              <circle
                cx={anchor.x}
                cy={anchor.y}
                r={metrics.deadZoneRadiusPx}
                fill={surface.pivotFill}
                stroke={
                  isMilSpec
                    ? renderState.inDeadZone
                      ? MW2_TF141_MOTION.cancelReticleColor
                      : withAlpha(surface.borderColor, 0.35)
                    : isFrostbite
                      ? renderState.inDeadZone
                        ? FROSTBITE_HUD_MOTION.cancelAccentColor
                        : withAlpha(surface.primaryColor, 0.45)
                      : isWeaponWheel
                        ? '#0B0D10'
                        : renderState.inDeadZone
                          ? surface.wedgeActiveStroke
                          : surface.pivotStroke
                }
                strokeWidth={
                  isMilSpec
                    ? renderState.inDeadZone
                      ? 1.4
                      : 1
                    : isWeaponWheel
                      ? 3.5
                      : renderState.inDeadZone
                        ? 1.8
                        : isTerminalBezel
                          ? 1.8
                          : 1.15
                }
              />
              {/* Frostbite HUD: Artificial-Horizon Pitch-Ladder Reticle with Flanking Horizontal Wings */}
              {isFrostbite && (() => {
                const hzColor = renderState.inDeadZone
                  ? FROSTBITE_HUD_MOTION.cancelAccentColor
                  : surface.primaryColor;
                const hzCenterX =
                  edge === 'right'
                    ? anchor.x - metrics.deadZoneRadiusPx * 0.48
                    : anchor.x + metrics.deadZoneRadiusPx * 0.48;
                return (
                  <g pointerEvents="none" stroke={hzColor}>
                    {/* Flanking horizontal artificial-horizon wings */}
                    <line
                      x1={hzCenterX - 30}
                      y1={anchor.y}
                      x2={hzCenterX - 18}
                      y2={anchor.y}
                      strokeWidth={1.3}
                      strokeOpacity={0.85}
                    />
                    <line
                      x1={hzCenterX - 18}
                      y1={anchor.y}
                      x2={hzCenterX - 18}
                      y2={anchor.y + 3.5}
                      strokeWidth={1.1}
                      strokeOpacity={0.85}
                    />
                    <line
                      x1={hzCenterX + 18}
                      y1={anchor.y}
                      x2={hzCenterX + 30}
                      y2={anchor.y}
                      strokeWidth={1.3}
                      strokeOpacity={0.85}
                    />
                    <line
                      x1={hzCenterX + 18}
                      y1={anchor.y}
                      x2={hzCenterX + 18}
                      y2={anchor.y + 3.5}
                      strokeWidth={1.1}
                      strokeOpacity={0.85}
                    />
                    {/* Upper & lower pitch-ladder rungs */}
                    <line
                      x1={hzCenterX - 10}
                      y1={anchor.y - 16}
                      x2={hzCenterX + 10}
                      y2={anchor.y - 16}
                      strokeWidth={0.95}
                      strokeOpacity={0.55}
                    />
                    <line
                      x1={hzCenterX - 6}
                      y1={anchor.y - 21}
                      x2={hzCenterX + 6}
                      y2={anchor.y - 21}
                      strokeWidth={0.85}
                      strokeOpacity={0.38}
                    />
                    <line
                      x1={hzCenterX - 10}
                      y1={anchor.y + 16}
                      x2={hzCenterX + 10}
                      y2={anchor.y + 16}
                      strokeWidth={0.95}
                      strokeOpacity={0.55}
                      strokeDasharray="3 2"
                    />
                    <line
                      x1={hzCenterX - 6}
                      y1={anchor.y + 21}
                      x2={hzCenterX + 6}
                      y2={anchor.y + 21}
                      strokeWidth={0.85}
                      strokeOpacity={0.38}
                      strokeDasharray="2 2"
                    />
                  </g>
                );
              })()}
              {/* Los Santos Wheel: 3-Segment Protagonist Color Ring (#3B82F6 / #22C55E / #F97316) */}
              {isWeaponWheel && (
                <g data-testid="gtav-protagonist-ring" pointerEvents="none">
                  {LOS_SANTOS_MOTION.protagonistColors.map((segColor, segIdx) => {
                    const segSweep = FAN_SWEEP_DEG / 3 - 6;
                    const segStart = fStart + segIdx * (FAN_SWEEP_DEG / 3) + 3;
                    return (
                      <path
                        key={`gtav-pivot-arc-${segIdx}`}
                        d={buildArcSvgPath({
                          anchor,
                          radius: metrics.deadZoneRadiusPx - 3.5,
                          startDeg: segStart,
                          sweepDeg: segSweep,
                        })}
                        fill="none"
                        stroke={segColor}
                        strokeWidth={3.2}
                        strokeLinecap="butt"
                      />
                    );
                  })}
                </g>
              )}
              {/* Task Force 141 (2009 MW2): Rotating Tactical Compass Degree Ticks (20deg / 120ms snap) */}
              {isMilSpec && (
                <g
                  data-testid="tf141-compass-ticks"
                  className="tf141-compass-lock"
                  style={{ transformOrigin: `${anchor.x}px ${anchor.y}px` }}
                >
                  <circle
                    cx={anchor.x}
                    cy={anchor.y}
                    r={Math.max(12, metrics.deadZoneRadiusPx - 5.5)}
                    fill="none"
                    stroke={withAlpha(surface.borderColor, 0.22)}
                    strokeWidth={0.75}
                  />
                  {Array.from({ length: 24 }).map((_, idx) => {
                    const deg = idx * 15;
                    const major = idx % 3 === 0;
                    const rOuter = metrics.deadZoneRadiusPx - 2;
                    const rInner = metrics.deadZoneRadiusPx - (major ? 7.5 : 4.8);
                    const p1 = polarToCartesian(anchor, rInner, deg);
                    const p2 = polarToCartesian(anchor, rOuter, deg);
                    return (
                      <line
                        key={`mw2-cmp-${idx}`}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={
                          major
                            ? withAlpha(surface.primaryColor, 0.72)
                            : withAlpha(surface.borderColor, 0.32)
                        }
                        strokeWidth={major ? 1.15 : 0.7}
                      />
                    );
                  })}
                </g>
              )}
              {skin.surfaceMaterial === 'frosted-glass' && (
                <path
                  d={buildArcSvgPath({
                    anchor,
                    radius: metrics.deadZoneRadiusPx - 1.5,
                    startDeg: fStart + 20,
                    sweepDeg: FAN_SWEEP_DEG - 40,
                  })}
                  fill="none"
                  stroke={surface.borderColor}
                  strokeOpacity={0.38}
                  strokeWidth={1}
                  strokeLinecap="round"
                />
              )}
              {(isTerminalBezel || isWheel) && (
                <circle
                  cx={anchor.x}
                  cy={anchor.y}
                  r={metrics.deadZoneRadiusPx - 5}
                  fill="none"
                  stroke={surface.pivotStroke}
                  strokeOpacity={0.42}
                  strokeWidth={0.85}
                  strokeDasharray="2 3"
                />
              )}
              {overlayEffect === 'spatial-specular' && (
                <circle
                  cx={anchor.x}
                  cy={anchor.y}
                  r={metrics.deadZoneRadiusPx - 1}
                  fill="none"
                  stroke={`url(#atm-spatial-rim-${edge})`}
                  strokeWidth={1.6}
                  pointerEvents="none"
                />
              )}
              {isWheel && (
                <g stroke={withAlpha(surface.secondaryColor, 0.56)} strokeWidth={1}>
                  <line
                    x1={anchor.x - metrics.deadZoneRadiusPx + 6}
                    y1={anchor.y}
                    x2={anchor.x - metrics.deadZoneRadiusPx + 13}
                    y2={anchor.y}
                  />
                  <line
                    x1={anchor.x + metrics.deadZoneRadiusPx - 13}
                    y1={anchor.y}
                    x2={anchor.x + metrics.deadZoneRadiusPx - 6}
                    y2={anchor.y}
                  />
                  <line
                    x1={anchor.x}
                    y1={anchor.y - metrics.deadZoneRadiusPx + 6}
                    x2={anchor.x}
                    y2={anchor.y - metrics.deadZoneRadiusPx + 13}
                  />
                  <line
                    x1={anchor.x}
                    y1={anchor.y + metrics.deadZoneRadiusPx - 13}
                    x2={anchor.x}
                    y2={anchor.y + metrics.deadZoneRadiusPx - 6}
                  />
                </g>
              )}
            </g>
          )}

          {/* -------------------------------------------------------------------
              UNIVERSE ATMOSPHERE PERIMETER ACCENTS & RETICLE CORNER TICKS
             ------------------------------------------------------------------- */}
          {/* N7 Omni-Tool: Signature Triple-Stripe Outer Rim Accent (Red + White + Primary) */}
          {overlayEffect === 'carbon-stripe' && (
            <g data-testid="arc-atmosphere-n7-stripe" aria-hidden="true">
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: metrics.ring2OuterPx + 2.8,
                  startDeg: fStart + 6,
                  sweepDeg: FAN_SWEEP_DEG - 12,
                })}
                fill="none"
                stroke="#EF4444"
                strokeWidth={2.6}
                strokeLinecap="butt"
              />
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: metrics.ring2OuterPx + 5.6,
                  startDeg: fStart + 9,
                  sweepDeg: FAN_SWEEP_DEG - 18,
                })}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={0.94}
                strokeWidth={1.35}
                strokeLinecap="butt"
              />
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: metrics.ring2OuterPx + 8.0,
                  startDeg: fStart + 13,
                  sweepDeg: FAN_SWEEP_DEG - 26,
                })}
                fill="none"
                stroke={surface.primaryColor}
                strokeOpacity={0.86}
                strokeWidth={1.35}
                strokeLinecap="butt"
              />
            </g>
          )}

          {/* Spatial Glass: Soft Multi-Layered White Specular Rim Highlight */}
          {overlayEffect === 'spatial-specular' && (
            <g data-testid="arc-atmosphere-spatial-rim" aria-hidden="true">
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: metrics.ring2OuterPx + 2.5,
                  startDeg: fStart + 4,
                  sweepDeg: FAN_SWEEP_DEG - 8,
                })}
                fill="none"
                stroke={`url(#atm-spatial-rim-${edge})`}
                strokeWidth={1.8}
                strokeLinecap="round"
              />
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: metrics.ring1OuterPx + 1,
                  startDeg: fStart + 6,
                  sweepDeg: FAN_SWEEP_DEG - 12,
                })}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={0.34}
                strokeWidth={0.9}
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Reticle Corner Ticks & Sacred Runes (CRT / Cyberpunk / N7 / Sheikah / Discord) */}
          {(overlayEffect === 'crt-scanlines' ||
            overlayEffect === 'cyber-glitch' ||
            overlayEffect === 'carbon-stripe' ||
            overlayEffect === 'sheikah-filigree' ||
            overlayEffect === 'discord-pill') && (
            <g data-testid="arc-atmosphere-reticle" aria-hidden="true">
              {[fStart - 2, fStart + FAN_SWEEP_DEG + 2].map((deg, idx) => {
                const rInner = metrics.ring1InnerPx + 4;
                const rOuter = metrics.ring2OuterPx + 9;
                const pA = polarToCartesian(anchor, rOuter - 12, deg);
                const pB = polarToCartesian(anchor, rOuter, deg);
                const pCorner = polarToCartesian(
                  anchor,
                  rOuter,
                  idx === 0 ? deg + 6 : deg - 6
                );
                const pMid = polarToCartesian(anchor, rInner, deg);

                if (overlayEffect === 'sheikah-filigree') {
                  const pDia = polarToCartesian(anchor, rOuter - 2, deg);
                  return (
                    <g key={`reticle-sheikah-${idx}`}>
                      <polygon
                        points={`${pDia.x},${pDia.y - 4.5} ${pDia.x + 4.5},${pDia.y} ${pDia.x},${pDia.y + 4.5} ${pDia.x - 4.5},${pDia.y}`}
                        fill={idx === 0 ? palette.primary : palette.secondary}
                        fillOpacity={0.85}
                        stroke="#FFFFFF"
                        strokeOpacity={0.5}
                        strokeWidth={0.7}
                      />
                      <line
                        x1={pMid.x}
                        y1={pMid.y}
                        x2={pA.x}
                        y2={pA.y}
                        stroke={palette.primary}
                        strokeOpacity={0.32}
                        strokeWidth={0.9}
                        strokeDasharray="2 4"
                      />
                    </g>
                  );
                }

                if (overlayEffect === 'discord-pill') {
                  const pDot = polarToCartesian(anchor, rOuter - 2, deg);
                  return (
                    <circle
                      key={`reticle-discord-${idx}`}
                      cx={pDot.x}
                      cy={pDot.y}
                      r={3.2}
                      fill={idx === 0 ? palette.primary : palette.secondary}
                      stroke="#1E1F22"
                      strokeWidth={1.2}
                    />
                  );
                }

                return (
                  <g key={`reticle-corner-${idx}`}>
                    <polyline
                      points={`${pA.x},${pA.y} ${pB.x},${pB.y} ${pCorner.x},${pCorner.y}`}
                      fill="none"
                      stroke={idx === 0 ? palette.primary : palette.secondary}
                      strokeWidth={1.6}
                      strokeOpacity={0.88}
                      strokeLinecap="square"
                    />
                    <circle
                      cx={pMid.x}
                      cy={pMid.y}
                      r={1.6}
                      fill={palette.primary}
                      fillOpacity={0.78}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* Skin + Theme Crafted Curved Sliders (Brightness & Volume) */}
          {!activeSubRing && sliderMode !== 'off' && (
            <g
              className={`${renderState.isSticky ? 'pointer-events-auto cursor-pointer touch-none' : ''} ${
                isMilSpec ? 'tf141-ring-slider-enter' : ''
              }`}
              style={isMilSpec ? { transformOrigin: `${anchor.x}px ${anchor.y}px` } : undefined}
            >
              {showBrightnessArc && (
                <VaneCurvedSliderArc
                  kind="brightness"
                  edge={edge}
                  anchor={anchor}
                  radius={sliderMidR}
                  trackArc={bTrackArc}
                  fillArc={bFillArc}
                  headPt={bHeadPt}
                  headDeg={bHeadDeg}
                  value={brightness}
                  isActive={activeSlider === 'brightness'}
                  palette={palette}
                  arcSkin={skin}
                  surface={surface}
                  sliderSpec={sliderSpec}
                  skinSpec={skinSpec}
                  hitWidth={Math.max(28, metrics.sliderOuterPx - metrics.sliderInnerPx + 12)}
                  gradientId={`slider-b-grad-${edge}`}
                  glowFilterId={`slider-glow-${edge}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    scrubArcSlider(
                      e.currentTarget.ownerSVGElement,
                      e.clientX,
                      e.clientY,
                      'brightness'
                    );
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons !== 1) return;
                    e.stopPropagation();
                    scrubArcSlider(
                      e.currentTarget.ownerSVGElement,
                      e.clientX,
                      e.clientY,
                      'brightness'
                    );
                  }}
                />
              )}

              {showVolumeArc && (
                <VaneCurvedSliderArc
                  kind="volume"
                  edge={edge}
                  anchor={anchor}
                  radius={sliderMidR}
                  trackArc={vTrackArc}
                  fillArc={vFillArc}
                  headPt={vHeadPt}
                  headDeg={vHeadDeg}
                  value={volume}
                  isActive={activeSlider === 'volume'}
                  palette={palette}
                  arcSkin={skin}
                  surface={surface}
                  sliderSpec={sliderSpec}
                  skinSpec={skinSpec}
                  hitWidth={Math.max(28, metrics.sliderOuterPx - metrics.sliderInnerPx + 12)}
                  gradientId={`slider-v-grad-${edge}`}
                  glowFilterId={`slider-glow-${edge}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    scrubArcSlider(e.currentTarget.ownerSVGElement, e.clientX, e.clientY, 'volume');
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons !== 1) return;
                    e.stopPropagation();
                    scrubArcSlider(e.currentTarget.ownerSVGElement, e.clientX, e.clientY, 'volume');
                  }}
                />
              )}
            </g>
          )}

          {/* Subtle Outer Radial Threshold Arc (appears once individual app icon is armed) */}
          {overPullHintArc && (
            <g
              data-testid="vane-overpull-threshold-arc"
              data-armed="true"
              className="pointer-events-none"
            >
              <path
                d={buildArcSvgPath({
                  anchor,
                  radius: overPullHintArc.radius,
                  startDeg: overPullHintArc.startDeg,
                  sweepDeg: overPullHintArc.sweepDeg,
                })}
                fill="none"
                stroke={surface.primaryColor}
                strokeWidth={1.35}
                strokeOpacity={0.54}
                strokeDasharray="3 4"
                strokeLinecap="round"
              />
              <line
                x1={overPullHintArc.tickBase.x}
                y1={overPullHintArc.tickBase.y}
                x2={overPullHintArc.tipPt.x}
                y2={overPullHintArc.tipPt.y}
                stroke={surface.primaryColor}
                strokeWidth={1.35}
                strokeOpacity={0.72}
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Intentional Sub-Ring Dwell Circular Progress Ring (Apps / Work / Media / Recents) */}
          {dwellState && !quickActions && (
            <g
              key={`dwell-${dwellState.ringId}-${dwellState.sliceIndex}-${dwellState.startMs}`}
              data-testid="vane-dwell-progress-ring"
              data-dwell-target="sub-ring"
              data-dwell-ring-id={dwellState.ringId}
              data-dwell-ms={dwellState.durationMs}
              data-dwell-progress={dwellState.progress.toFixed(2)}
              className="pointer-events-none"
            >
              <circle
                cx={dwellState.center.x}
                cy={dwellState.center.y}
                r={22}
                fill="none"
                stroke={surface.primaryColor}
                strokeWidth={1.35}
                strokeOpacity={0.28}
              />
              <circle
                cx={dwellState.center.x}
                cy={dwellState.center.y}
                r={22}
                fill="none"
                stroke={surface.primaryColor}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeDasharray="138.23"
                strokeDashoffset={138.23 * (1 - Math.max(0, Math.min(1, dwellState.progress)))}
                transform={`rotate(-90 ${dwellState.center.x} ${dwellState.center.y})`}
              />
            </g>
          )}

          {/* Quick Action Fan Connector Threads */}
          {quickActions && (
            <g className="pointer-events-none">
              {quickActions.pills.map((pill) => {
                const isHov = quickActions.hoveredPillIndex === pill.index;
                return (
                  <line
                    key={`qa-spoke-${pill.action.id}`}
                    x1={quickActions.iconCenter.x}
                    y1={quickActions.iconCenter.y}
                    x2={pill.x}
                    y2={pill.y}
                    stroke={isHov ? '#FFFFFF' : surface.primaryColor}
                    strokeWidth={isHov ? 1.8 : 1.1}
                    strokeOpacity={isHov ? 0.92 : 0.46}
                    strokeDasharray={isHov ? undefined : '2 3'}
                    strokeLinecap="round"
                  />
                );
              })}
            </g>
          )}
        </svg>
      )}

      {/* =====================================================================
          MODE 2 SVG + CONTROLS: CURVED SPINE DECK (Vertical Ergonomic Ribbon)
         ===================================================================== */}
      {isSpine && (
        <>
          <svg
            width={stageWidth}
            height={stageHeight}
            viewBox={`0 0 ${stageWidth} ${stageHeight}`}
            className="absolute inset-0 pointer-events-none"
          >
            {/* Primary curved thumb rail */}
            <path
              d={spineLayout.spineCurvePath}
              fill="none"
              stroke={palette.railStroke}
              strokeWidth={1.5}
              strokeLinecap="round"
            />
            {/* Secondary quick-action / sub-deck rail */}
            {(spineLayout.outerNodes.length > 0 || spineLayout.subNodes.length > 0) && (
              <path
                d={spineLayout.outerCurvePath}
                fill="none"
                stroke={palette.railStroke}
                strokeWidth={1}
                strokeDasharray="2 5"
                strokeLinecap="round"
              />
            )}
            {/* Sub-deck connecting light threads from active parent node */}
            {activeSubRing &&
              activeParentOrbitPt &&
              spineLayout.subNodes.map((sn) => {
                const isHov = hoveredRing2Index === sn.index;
                return (
                  <line
                    key={`spine-spoke-${sn.index}`}
                    x1={activeParentOrbitPt.x}
                    y1={activeParentOrbitPt.y}
                    x2={sn.x}
                    y2={sn.y}
                    stroke={isHov ? palette.tetherColor : palette.railStroke}
                    strokeWidth={isHov ? 1.8 : 1}
                    strokeOpacity={isHov ? 0.9 : 0.45}
                  />
                );
              })}
            {/* Intentional Sub-Ring Dwell Circular Progress Ring in Spine Mode */}
            {dwellState && !quickActions && (
              <g
                key={`spine-dwell-${dwellState.ringId}-${dwellState.sliceIndex}-${dwellState.startMs}`}
                data-testid="vane-dwell-progress-ring"
                data-dwell-target="sub-ring"
                data-dwell-ring-id={dwellState.ringId}
                data-dwell-ms={dwellState.durationMs}
                data-dwell-progress={dwellState.progress.toFixed(2)}
                className="pointer-events-none"
              >
                <circle
                  cx={dwellState.center.x}
                  cy={dwellState.center.y}
                  r={22}
                  fill="none"
                  stroke={palette.tetherColor}
                  strokeWidth={1.35}
                  strokeOpacity={0.26}
                />
                <circle
                  cx={dwellState.center.x}
                  cy={dwellState.center.y}
                  r={22}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeDasharray="138.23"
                  strokeDashoffset={138.23 * (1 - Math.max(0, Math.min(1, dwellState.progress)))}
                  transform={`rotate(-90 ${dwellState.center.x} ${dwellState.center.y})`}
                />
              </g>
            )}
          </svg>

          {/* Flush Bezel Cancel / Clock Dock (Skin + Theme Composed) */}
          <button
            type="button"
            data-vane-direct-click="true"
            data-testid={
              isFrostbite
                ? 'frostbite-horizon-pivot'
                : isWeaponWheel
                  ? 'gtav-protagonist-pivot'
                  : undefined
            }
            aria-label="Cancel Arc"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className={`absolute -translate-y-1/2 flex flex-col items-center justify-center ${
              isMilSpec || isFrostbite
                ? 'rounded-none transition-[border-color] duration-0'
                : isWeaponWheel
                  ? 'rounded-[2px] transition-none'
                  : `transition-all ${edge === 'right' ? 'right-0 rounded-l-2xl' : 'left-0 rounded-r-2xl'}`
            } ${edge === 'right' ? 'right-0' : 'left-0'} ${
              renderState.isSticky ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
            }`}
            style={{
              top: spineLayout.deadZoneY,
              width: 28,
              height: 76,
              backgroundColor: renderState.inDeadZone
                ? isMilSpec
                  ? 'rgba(249, 191, 180, 0.16)'
                  : isFrostbite
                    ? 'rgba(239, 68, 68, 0.18)'
                    : isWeaponWheel
                      ? 'rgba(255, 255, 255, 0.16)'
                      : surface.wedgeHoverFill
                : surface.pivotFill,
              border: `${isWeaponWheel ? 2.5 : 1}px solid ${
                renderState.inDeadZone
                  ? isMilSpec
                    ? MW2_TF141_MOTION.cancelReticleColor
                    : isFrostbite
                      ? FROSTBITE_HUD_MOTION.cancelAccentColor
                      : surface.wedgeActiveStroke
                  : isWeaponWheel
                    ? '#0B0D10'
                    : surface.pivotStroke
              }`,
              color:
                isMilSpec && renderState.inDeadZone
                  ? MW2_TF141_MOTION.cancelReticleColor
                  : isFrostbite && renderState.inDeadZone
                    ? FROSTBITE_HUD_MOTION.cancelAccentColor
                    : renderState.inDeadZone
                      ? surface.iconHoverColor
                      : surface.pivotText,
            }}
          >
            {isMilSpec && (
              <span
                aria-hidden="true"
                className={`absolute inset-y-1 ${edge === 'right' ? 'left-0.5' : 'right-0.5'} flex flex-col justify-between pointer-events-none`}
              >
                {Array.from({ length: 9 }).map((_, tIdx) => (
                  <span
                    key={`sp-cmp-${tIdx}`}
                    style={{
                      width: tIdx % 2 === 0 ? 4 : 2,
                      height: 1,
                      backgroundColor:
                        tIdx % 2 === 0
                          ? withAlpha(surface.primaryColor, 0.72)
                          : withAlpha(surface.borderColor, 0.34),
                    }}
                  />
                ))}
              </span>
            )}
            {/* Frostbite HUD: Artificial-horizon horizontal wing ticks */}
            {isFrostbite && (
              <span
                aria-hidden="true"
                className={`absolute inset-y-2 ${edge === 'right' ? 'left-0.5' : 'right-0.5'} flex flex-col justify-between pointer-events-none`}
              >
                {[5, 3, 6, 3, 5].map((w, tIdx) => (
                  <span
                    key={`sp-fb-${tIdx}`}
                    style={{
                      width: w,
                      height: tIdx === 2 ? 1.5 : 1,
                      backgroundColor: renderState.inDeadZone
                        ? FROSTBITE_HUD_MOTION.cancelAccentColor
                        : surface.primaryColor,
                      opacity: tIdx === 2 ? 0.95 : 0.55,
                    }}
                  />
                ))}
              </span>
            )}
            {/* Los Santos Wheel: 3-segment vertical protagonist color strip (#3B82F6 / #22C55E / #F97316) */}
            {isWeaponWheel && (
              <span
                data-testid="gtav-protagonist-ring"
                aria-hidden="true"
                className={`absolute inset-y-1 ${edge === 'right' ? 'left-0' : 'right-0'} w-[3px] flex flex-col gap-[2px] pointer-events-none`}
              >
                {LOS_SANTOS_MOTION.protagonistColors.map((segColor, segIdx) => (
                  <span
                    key={`sp-gtav-seg-${segIdx}`}
                    className="flex-1 w-full"
                    style={{ backgroundColor: segColor }}
                  />
                ))}
              </span>
            )}
            <X size={14} aria-hidden="true" />
            <span
              className={`mt-1 [writing-mode:vertical-rl] tabular-nums ${
                isMilSpec
                  ? 'font-tactical text-[10px] font-semibold tracking-[0.12em]'
                  : isFrostbite
                    ? 'font-frostbite text-[10px] font-semibold tracking-[0.12em]'
                    : isWeaponWheel
                      ? 'font-gtav text-[11px] font-bold tracking-[0.06em]'
                      : 'text-[8px] font-mono opacity-75'
              }`}
              style={
                isMilSpec
                  ? { textShadow: '0 0 8px rgba(152, 216, 102, 0.5)' }
                  : isFrostbite
                    ? {
                        textShadow: renderState.inDeadZone
                          ? '0 0 8px rgba(239, 68, 68, 0.65)'
                          : '0 0 8px rgba(56, 189, 248, 0.68)',
                      }
                    : undefined
              }
            >
              {timeString}
            </span>
          </button>

          {/* Primary Curved Spine Column (All 15 Core & Universe Skins Adapted Vertically) */}
          {ring1Slices.map((slice, idx) => {
            const node = spineLayout.primaryNodes[idx];
            if (!node) return null;
            const isHovered = hoveredRing1Index === idx;
            const isSubActive =
              slice.action.type === 'open-sub-ring' &&
              activeSubRing?.ringId === slice.action.ringId;
            const isHoldActive = isHovered && holdTriggered && Boolean(slice.holdAlternate);
            const app = slice.appId ? appsById.get(slice.appId) : undefined;
            const isSubRing = slice.action.type === 'open-sub-ring';
            const delay = getSliceDelayMs(idx, ring1Slices.length);

            const isMonolithSpine = skin.sliceTopology === 'monolith-wheel';
            const isStarDustSpine = skin.sliceTopology === 'floating-nodes';
            const lsAccent = protagonistTriad[idx % protagonistTriad.length] ?? surface.primaryColor;
            const spineClipPath = isCyberClipped
              ? 'polygon(9px 0, 100% 0, 100% calc(100% - 9px), calc(100% - 9px) 100%, 0 100%, 0 9px)'
              : isFrostbite
                ? 'polygon(14% 0, 100% 0, 86% 100%, 0 100%)'
                : isAperture
                  ? 'polygon(7px 0, 100% 2px, calc(100% - 7px) 100%, 0 calc(100% - 2px))'
                  : isHoloPlates
                    ? 'polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%)'
                    : undefined;

            const spineBgImage =
              overlayEffect === 'crt-scanlines'
                ? `radial-gradient(circle, ${withAlpha(palette.primary, 0.14)} 0%, rgba(2,5,3,0.48) 100%), repeating-linear-gradient(to bottom, ${withAlpha(palette.primary, 0.14)} 0 1.5px, rgba(0,0,0,0.28) 1.5px 3.5px)`
                : overlayEffect === 'carbon-stripe'
                  ? `linear-gradient(${withAlpha(palette.primary, 0.18)} 1px, transparent 1px), linear-gradient(90deg, ${withAlpha(palette.primary, 0.18)} 1px, transparent 1px)`
                  : overlayEffect === 'nvg-carbon'
                    ? 'repeating-linear-gradient(to bottom, rgba(232,232,220,0.03) 0 1px, rgba(0,0,0,0.06) 1px 3px)'
                    : overlayEffect === 'frost-grid'
                      ? `repeating-linear-gradient(to bottom, ${withAlpha(palette.primary, 0.16)} 0 1px, transparent 1px 4px)`
                      : isWeaponWheel && isHovered
                        ? 'linear-gradient(rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.16))'
                        : isStarDustSpine
                          ? `radial-gradient(circle, ${withAlpha(surface.primaryColor, isHovered ? 0.36 : 0.22)} 0%, transparent 72%)`
                          : undefined;

            const nodeRadius =
              isMilSpec || isFrostbite
                ? 1
                : isWeaponWheel
                  ? 2
                  : isStarDustSpine || isSpatialOrbs || isDial
                    ? 999
                    : isMonolithSpine
                      ? idx === 0
                        ? '12px 12px 2px 2px'
                        : idx === ring1Slices.length - 1
                          ? '2px 2px 12px 12px'
                          : 2
                      : isSquircleCards
                        ? 14
                        : Math.min(18, Math.max(3, skin.wedgeCornerRadius + 1));

            const spineSlideX =
              isMilSpec && (isHovered || isSubActive)
                ? edge === 'right'
                  ? -MW2_TF141_MOTION.hoverDetentPx
                  : MW2_TF141_MOTION.hoverDetentPx
                : isFrostbite && (isHovered || isSubActive)
                  ? edge === 'right'
                    ? -FROSTBITE_HUD_MOTION.hoverSlidePx
                    : FROSTBITE_HUD_MOTION.hoverSlidePx
                  : 0;

            const frostStrokeColor = isHoldActive
              ? '#FFFFFF'
              : isHovered
                ? surface.wedgeActiveStroke
                : isSubActive
                  ? surface.secondaryColor
                  : surface.wedgeStroke;

            const spineIconColor = isWeaponWheel
              ? isSubActive && !isHovered
                ? '#0B0D10'
                : '#FFFFFF'
              : isHovered || isSubActive
                ? surface.iconHoverColor
                : surface.iconColor;

            const buttonEl = (
              <button
                key={isFrostbite ? undefined : slice.id}
                type="button"
                aria-label={
                  isHoldActive && slice.holdAlternate ? slice.holdAlternate.label : slice.label
                }
                aria-expanded={isSubRing ? isSubActive : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerSliceWithFx(slice);
                }}
                className={`${
                  isFrostbite
                    ? 'relative w-full h-full'
                    : 'absolute -translate-x-1/2 -translate-y-1/2'
                } flex items-center justify-center focus-visible:outline-2 focus-visible:outline-white ${
                  renderState.isSticky ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                } ${
                  isMilSpec
                    ? edge === 'right'
                      ? 'tf141-spine-inner-right'
                      : 'tf141-spine-inner-left'
                    : isFrostbite || isWeaponWheel
                      ? ''
                      : `transition-all duration-150 ${isHovered || isSubActive ? 'scale-110 z-10' : 'scale-100'}`
                } ${isHovered || isSubActive ? 'z-10' : ''} ${
                  activeSubRing && !isSubActive ? 'opacity-45' : 'opacity-100'
                }`}
                style={{
                  ...(isFrostbite
                    ? {}
                    : {
                        left: node.x + spineSlideX,
                        top: node.y,
                        width: node.size,
                        height: isMonolithSpine || isWeaponWheel ? node.size + 4 : node.size,
                      }),
                  borderRadius: spineClipPath ? 0 : nodeRadius,
                  clipPath: spineClipPath,
                  transform:
                    isWeaponWheel && (isHovered || isSubActive)
                      ? `scale(${LOS_SANTOS_MOTION.hoverPopScale})`
                      : undefined,
                  backgroundColor: isStarDustSpine
                    ? 'transparent'
                    : isHoldActive
                      ? surface.secondaryColor
                      : isMilSpec && isSubActive && !isHovered
                        ? surface.wedgeSubFill
                        : isFrostbite && isSubActive && !isHovered
                          ? surface.wedgeSubFill
                          : isWeaponWheel && isSubActive && !isHovered
                            ? lsAccent
                            : isWeaponWheel
                              ? surface.wedgeFill
                              : isHovered || isSubActive
                                ? surface.wedgeHoverFill
                                : surface.wedgeFill,
                  backgroundImage: spineBgImage,
                  backgroundSize: overlayEffect === 'carbon-stripe' ? '6px 6px' : undefined,
                  border:
                    isStarDustSpine
                      ? isHovered || isSubActive
                        ? `1px dashed ${withAlpha(surface.borderColor, 0.72)}`
                        : 'none'
                      : isFrostbite
                        ? 'none'
                        : isTerminalBezel
                          ? '2.5px solid #4A5647'
                          : isWeaponWheel
                            ? `${LOS_SANTOS_MOTION.spokeWidthPx}px solid #0B0D10`
                            : `${skin.wedgeStrokeWidth || 1}px solid ${
                                isHoldActive
                                  ? '#FFFFFF'
                                  : isMilSpec && isSubActive && !isHovered
                                    ? surface.primaryColor
                                    : isHovered || isSubActive
                                      ? isSheikahSlate
                                        ? palette.secondary
                                        : surface.wedgeActiveStroke
                                      : idleStrokeColor
                              }`,
                  boxShadow:
                    isStarDustSpine || isFrostbite
                      ? 'none'
                      : isMilSpec
                        ? isHovered || isSubActive
                          ? `inset 0 0 0 1px rgba(228, 245, 200, 0.36), ${MW2_TF141_MOTION.phosphorBloomShadow}`
                          : 'none'
                        : isWeaponWheel
                          ? isHovered || isSubActive
                            ? `0 0 14px ${withAlpha(lsAccent, 0.42)}`
                            : '0 4px 12px rgba(0,0,0,0.48)'
                          : isSpatialOrbs
                            ? 'inset 0 1.5px 0 rgba(255,255,255,0.68), inset 0 -1px 0 rgba(255,255,255,0.22), 0 8px 20px rgba(0,0,0,0.34)'
                            : isCyberClipped && (isHovered || isSubActive)
                              ? '-2px 0 0 rgba(0,240,255,0.85), 2px 0 0 rgba(255,42,109,0.85), 0 0 18px rgba(0,0,0,0.45)'
                              : isTerminalBezel
                                ? `inset 0 0 0 1.5px ${withAlpha(surface.primaryColor, isHovered ? 0.85 : 0.45)}, 0 0 14px ${withAlpha(surface.primaryColor, isHovered ? 0.48 : 0.18)}`
                                : isSheikahSlate
                                  ? `inset 0 0 0 1.5px #1B2638, 0 0 12px ${withAlpha(isHovered ? palette.secondary : palette.primary, 0.35)}`
                                  : isHovered || isSubActive
                                    ? `0 0 18px ${withAlpha(surface.primaryColor, 0.48)}`
                                    : '0 6px 16px rgba(0,0,0,0.32)',
                  transition: isMilSpec
                    ? `border-color 0ms linear, left ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}, box-shadow ${MW2_TF141_MOTION.hoverGlowExitMs}ms ease-out, background-color ${MW2_TF141_MOTION.hoverGlowExitMs}ms ease-out`
                    : isWeaponWheel
                      ? `transform ${LOS_SANTOS_MOTION.hoverPopMs}ms ${LOS_SANTOS_MOTION.easing}`
                      : undefined,
                  ...(isMilSpec || isFrostbite || isWeaponWheel ? {} : podSurfaceFinishCss),
                  animationDelay:
                    !isMilSpec && !isFrostbite && !isWeaponWheel && delay > 0 ? `${delay}ms` : undefined,
                }}
              >
                {/* Frostbite HUD: Crisp 1px slanted parallelogram SVG border (never cropped by clip-path) */}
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
                      stroke={frostStrokeColor}
                      strokeWidth={isHovered || isSubActive ? 1.5 : 1}
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                )}
                {/* Pip-Boy CRT corner rivet dots */}
                {isTerminalBezel && (
                  <>
                    <span aria-hidden="true" className="absolute top-1 left-1 w-1 h-1 rounded-full bg-[#8A9985]/80 pointer-events-none" />
                    <span aria-hidden="true" className="absolute top-1 right-1 w-1 h-1 rounded-full bg-[#8A9985]/80 pointer-events-none" />
                    <span aria-hidden="true" className="absolute bottom-1 left-1 w-1 h-1 rounded-full bg-[#8A9985]/80 pointer-events-none" />
                    <span aria-hidden="true" className="absolute bottom-1 right-1 w-1 h-1 rounded-full bg-[#8A9985]/80 pointer-events-none" />
                  </>
                )}
                {/* Sheikah Slate gold diamond corner vertices */}
                {isSheikahSlate && (
                  <>
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 w-1.5 h-1.5 rotate-45 pointer-events-none"
                      style={{ backgroundColor: palette.secondary }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1 left-1 w-1.5 h-1.5 rotate-45 pointer-events-none"
                      style={{ backgroundColor: palette.secondary }}
                    />
                  </>
                )}
                {/* Night City Net micro telemetry edge tag */}
                {isCyberClipped && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0.5 right-1 font-mono text-[6px] font-bold leading-none pointer-events-none"
                    style={{ color: isHovered || isSubActive ? surface.primaryColor : withAlpha(surface.borderColor, 0.72) }}
                  >
                    {`0${idx + 1}`}
                  </span>
                )}
                {/* Task Force 141 subtle crisp hardware corner L-brackets (⌜ ⌝) */}
                {isMilSpec && (
                  <>
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 left-0.5 w-1.5 h-1.5 border-t border-l pointer-events-none"
                      style={{
                        borderColor: isHovered
                          ? surface.wedgeActiveStroke
                          : isSubActive
                            ? surface.primaryColor
                            : withAlpha(surface.borderColor, 0.45),
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute top-0.5 right-0.5 w-1.5 h-1.5 border-t border-r pointer-events-none"
                      style={{
                        borderColor: isHovered
                          ? surface.wedgeActiveStroke
                          : isSubActive
                            ? surface.primaryColor
                            : withAlpha(surface.borderColor, 0.45),
                      }}
                    />
                  </>
                )}
                {/* Los Santos Wheel thick 3px glowing protagonist outer edge rim (0ms snap) */}
                {isWeaponWheel && (isHovered || isSubActive) && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-0 ${edge === 'right' ? 'left-0' : 'right-0'} w-[3px] pointer-events-none`}
                    style={{
                      backgroundColor: lsAccent,
                      boxShadow: `0 0 10px ${lsAccent}`,
                    }}
                  />
                )}
                {/* Discord Blurple status-dot indicator */}
                {isSquircleCards && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 right-1 w-2 h-2 rounded-full pointer-events-none"
                    style={{
                      backgroundColor: surface.secondaryColor,
                      border: `1.2px solid ${surface.wedgeFill}`,
                    }}
                  />
                )}
                {/* N7 Omni-Tool triple-stripe accent bar along outer side */}
                {isHoloPlates && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-1.5 ${edge === 'right' ? 'left-0.5' : 'right-0.5'} w-[3px] flex flex-col gap-[1px] pointer-events-none`}
                  >
                    <span className="flex-1 bg-red-500" />
                    <span className="flex-[0.6] bg-white" />
                    <span className="flex-1" style={{ backgroundColor: surface.primaryColor }} />
                  </span>
                )}
                {isHoldActive && slice.holdAlternate ? (
                  <SliceSymbol
                    iconType={slice.holdAlternate.iconType}
                    size={18}
                    color={surface.iconHoverColor}
                  />
                ) : app ? (
                  <AppIconGlyph
                    app={app}
                    size={26}
                    monochrome={isWeaponWheel || (skin.monochromeIcons && !isHovered)}
                    monochromeColor={
                      isWeaponWheel
                        ? spineIconColor
                        : isMilSpec
                          ? isHovered || isSubActive
                            ? surface.iconHoverColor
                            : surface.iconColor
                          : undefined
                    }
                  />
                ) : (
                  <span className="relative inline-flex items-center justify-center">
                    <SliceSymbol
                      iconType={slice.iconType}
                      size={18}
                      color={spineIconColor}
                      isTorchOn={isTorchOn}
                    />
                    {isSubRing && (
                      <ChevronRight
                        size={10}
                        className="absolute -right-2.5 opacity-80"
                        style={{ color: spineIconColor }}
                        aria-hidden="true"
                      />
                    )}
                  </span>
                )}
              </button>
            );

            // Frostbite HUD: Wrap slanted parallelogram in non-clipped container so anamorphic cyan lens-flare glows cleanly outside edges
            if (isFrostbite) {
              return (
                <div
                  key={slice.id}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                    isHovered || isSubActive ? 'z-10' : ''
                  }`}
                  style={{
                    left: node.x + spineSlideX,
                    top: node.y,
                    width: node.size + 6,
                    height: node.size,
                    filter: isHovered
                      ? 'drop-shadow(0 0 12px rgba(56, 189, 248, 0.62))'
                      : undefined,
                    transition: `left ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}`,
                  }}
                >
                  {isHovered && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 -translate-y-1/2 -inset-x-3 h-[1.5px] pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(90deg, transparent 0%, rgba(125, 211, 252, 0.85) 50%, transparent 100%)',
                        boxShadow: '0 0 12px rgba(56, 189, 248, 0.8)',
                      }}
                    />
                  )}
                  {buttonEl}
                </div>
              );
            }

            return buttonEl;
          })}

          {/* Secondary Quick-Actions Curved Rail */}
          {!activeSubRing &&
            outerSlices.map((slice, idx) => {
              const node = spineLayout.outerNodes[idx];
              if (!node) return null;
              const isHovered = hoveredOuterIndex === idx;
              const isToggleOn = isOuterToggleActive(slice);
              const isBlinking = isMilSpec && blinkingSliceId === slice.id;
              const isDiamondOuter = skin.outerButtonShape === 'diamond-frames';
              const lsOuterColor =
                protagonistTriad[idx % protagonistTriad.length] ?? surface.primaryColor;
              const iconColor = isWeaponWheel
                ? isToggleOn
                  ? '#0B0D10'
                  : '#FFFFFF'
                : isHovered
                  ? surface.iconHoverColor
                  : isToggleOn
                    ? surface.outerToggleOnIcon
                    : surface.iconColor;
              const outerRadius =
                isMilSpec
                  ? 1
                  : isWeaponWheel
                    ? 2
                    : isDiamondOuter
                      ? 1
                      : skin.outerButtonShape === 'floating-pebbles'
                        ? 999
                        : skin.outerButtonShape === 'chamfered-badges'
                          ? 5
                          : skin.outerButtonShape === 'squircle-badges'
                            ? 12
                            : 999;
              const outerSlideX =
                isMilSpec && isHovered
                  ? edge === 'right'
                    ? -MW2_TF141_MOTION.hoverDetentPx
                    : MW2_TF141_MOTION.hoverDetentPx
                  : isFrostbite && isHovered
                    ? edge === 'right'
                      ? -FROSTBITE_HUD_MOTION.hoverSlidePx
                      : FROSTBITE_HUD_MOTION.hoverSlidePx
                    : 0;
              return (
                <button
                  key={slice.id}
                  type="button"
                  aria-label={slice.label}
                  aria-pressed={
                    slice.action.type === 'toggle-flashlight' ||
                    slice.action.type === 'toggle-dnd' ||
                    slice.action.type === 'toggle-autorotate'
                      ? isToggleOn
                      : undefined
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerSliceWithFx(slice);
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-white ${
                    renderState.isSticky ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                  } ${
                    isMilSpec
                      ? isBlinking
                        ? 'tf141-toggle-blink'
                        : edge === 'right'
                          ? 'tf141-spine-outer-right'
                          : 'tf141-spine-outer-left'
                      : isFrostbite || isWeaponWheel
                        ? ''
                        : `transition-all duration-150 ${isHovered ? 'scale-110' : 'scale-100'}`
                  } ${isDiamondOuter ? 'rotate-45' : ''}`}
                  style={{
                    left: node.x + outerSlideX,
                    top: node.y,
                    width: isDiamondOuter ? Math.round(node.size * 0.82) : node.size,
                    height: isDiamondOuter ? Math.round(node.size * 0.82) : node.size,
                    borderRadius: outerRadius,
                    transform:
                      isWeaponWheel && isHovered
                        ? `scale(${LOS_SANTOS_MOTION.hoverPopScale})`
                        : undefined,
                    backgroundColor: isWeaponWheel
                      ? isToggleOn
                        ? lsOuterColor
                        : surface.outerFill
                      : isHovered
                        ? surface.outerHoverFill
                        : isToggleOn
                          ? surface.outerToggleOnFill
                          : surface.outerFill,
                    backgroundImage:
                      isWeaponWheel && isHovered
                        ? 'linear-gradient(rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.16))'
                        : undefined,
                    border: `${isWeaponWheel ? LOS_SANTOS_MOTION.spokeWidthPx : skin.wedgeStrokeWidth || 1}px solid ${
                      isMilSpec
                        ? isHovered
                          ? surface.wedgeActiveStroke
                          : isToggleOn
                            ? surface.secondaryColor
                            : surface.outerStroke
                        : isWeaponWheel
                          ? '#0B0D10'
                          : isDiamondOuter
                            ? isHovered
                              ? surface.wedgeActiveStroke
                              : isToggleOn
                                ? surface.secondaryColor
                                : surface.outerStroke
                            : isHovered
                              ? surface.wedgeActiveStroke
                              : isToggleOn
                                ? surface.outerToggleOnFill
                                : surface.outerStroke
                    }`,
                    boxShadow: isMilSpec
                      ? isHovered
                        ? `inset 0 0 0 1px rgba(228, 245, 200, 0.36), ${MW2_TF141_MOTION.phosphorBloomShadow}`
                        : 'none'
                      : isDiamondOuter
                        ? isHovered
                          ? FROSTBITE_HUD_MOTION.lensFlareShadow
                          : isToggleOn
                            ? '0 0 12px rgba(249, 115, 22, 0.42)'
                            : '0 4px 12px rgba(0,0,0,0.38)'
                        : isWeaponWheel
                          ? isHovered
                            ? `0 0 12px ${withAlpha(lsOuterColor, 0.55)}`
                            : '0 4px 12px rgba(0,0,0,0.45)'
                          : isSpatialOrbs
                            ? 'inset 0 1px 0 rgba(255,255,255,0.62), 0 4px 14px rgba(0,0,0,0.32)'
                            : '0 4px 14px rgba(0,0,0,0.32)',
                    transition: isMilSpec
                      ? `border-color 0ms linear, left ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}, box-shadow ${MW2_TF141_MOTION.hoverGlowExitMs}ms ease-out, background-color ${MW2_TF141_MOTION.hoverGlowExitMs}ms ease-out`
                      : isFrostbite
                        ? `left ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}`
                        : isWeaponWheel
                          ? `transform ${LOS_SANTOS_MOTION.hoverPopMs}ms ${LOS_SANTOS_MOTION.easing}`
                          : undefined,
                  }}
                >
                  {/* Los Santos Wheel 3px protagonist outer edge rim on hover */}
                  {isWeaponWheel && isHovered && (
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-0 ${edge === 'right' ? 'left-0' : 'right-0'} w-[3px] pointer-events-none`}
                      style={{
                        backgroundColor: lsOuterColor,
                        boxShadow: `0 0 8px ${lsOuterColor}`,
                      }}
                    />
                  )}
                  <span className={isDiamondOuter ? '-rotate-45 inline-flex' : 'inline-flex'}>
                    <SliceSymbol
                      iconType={slice.iconType}
                      size={16}
                      color={iconColor}
                      isTorchOn={isTorchOn}
                    />
                  </span>
                </button>
              );
            })}

          {/* Sub-Deck Cascade Column */}
          {activeSubRing &&
            activeSubRing.slices.map((slice, idx) => {
              const node = spineLayout.subNodes[idx];
              if (!node) return null;
              const isHovered = hoveredRing2Index === idx;
              const app = slice.appId ? appsById.get(slice.appId) : undefined;
              const lsSubColor =
                protagonistTriad[idx % protagonistTriad.length] ?? surface.primaryColor;
              const subSlideX =
                isMilSpec && isHovered
                  ? edge === 'right'
                    ? -MW2_TF141_MOTION.hoverDetentPx
                    : MW2_TF141_MOTION.hoverDetentPx
                  : isFrostbite && isHovered
                    ? edge === 'right'
                      ? -FROSTBITE_HUD_MOTION.hoverSlidePx
                      : FROSTBITE_HUD_MOTION.hoverSlidePx
                    : 0;
              return (
                <button
                  key={slice.id}
                  type="button"
                  aria-label={slice.label}
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerSliceWithFx(slice);
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-white ${
                    isMilSpec || isFrostbite
                      ? 'rounded-[1px]'
                      : isWeaponWheel
                        ? 'rounded-[2px]'
                        : 'rounded-2xl transition-all duration-150'
                  } ${
                    renderState.isSticky ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                  } ${!isMilSpec && !isFrostbite && !isWeaponWheel && isHovered ? 'scale-110' : 'scale-100'}`}
                  style={{
                    left: node.x + subSlideX,
                    top: node.y,
                    width: isFrostbite ? node.size + 6 : node.size,
                    height: node.size,
                    clipPath: isFrostbite
                      ? 'polygon(14% 0, 100% 0, 86% 100%, 0 100%)'
                      : undefined,
                    transform:
                      isWeaponWheel && isHovered
                        ? `scale(${LOS_SANTOS_MOTION.hoverPopScale})`
                        : undefined,
                    backgroundColor: isWeaponWheel
                      ? surface.wedgeFill
                      : isHovered
                        ? surface.wedgeHoverFill
                        : surface.wedgeSubFill,
                    backgroundImage:
                      isWeaponWheel && isHovered
                        ? 'linear-gradient(rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.16))'
                        : isFrostbite
                          ? `repeating-linear-gradient(to bottom, ${withAlpha(palette.primary, 0.16)} 0 1px, transparent 1px 4px)`
                          : undefined,
                    border: isFrostbite
                      ? 'none'
                      : `${isWeaponWheel ? LOS_SANTOS_MOTION.spokeWidthPx : skin.wedgeStrokeWidth || 1.2}px solid ${
                          isWeaponWheel
                            ? '#0B0D10'
                            : isHovered
                              ? surface.wedgeActiveStroke
                              : isMilSpec
                                ? surface.primaryColor
                                : surface.wedgeStroke
                        }`,
                    boxShadow: isMilSpec
                      ? isHovered
                        ? `inset 0 0 0 1px rgba(228, 245, 200, 0.36), ${MW2_TF141_MOTION.phosphorBloomShadow}`
                        : 'none'
                      : isWeaponWheel
                        ? isHovered
                          ? `0 0 12px ${withAlpha(lsSubColor, 0.5)}`
                          : '0 4px 12px rgba(0,0,0,0.48)'
                        : isHovered
                          ? `0 0 18px ${withAlpha(surface.primaryColor, 0.48)}`
                          : '0 6px 18px rgba(0,0,0,0.36)',
                    transition: isMilSpec
                      ? `border-color 0ms linear, left ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}, box-shadow ${MW2_TF141_MOTION.hoverGlowExitMs}ms ease-out`
                      : isFrostbite
                        ? `left ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}`
                        : isWeaponWheel
                          ? `transform ${LOS_SANTOS_MOTION.hoverPopMs}ms ${LOS_SANTOS_MOTION.easing}`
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
                        stroke={isHovered ? surface.wedgeActiveStroke : surface.secondaryColor}
                        strokeWidth={isHovered ? 1.5 : 1}
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  )}
                  {isWeaponWheel && isHovered && (
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-0 ${edge === 'right' ? 'left-0' : 'right-0'} w-[3px] pointer-events-none`}
                      style={{ backgroundColor: lsSubColor }}
                    />
                  )}
                  {app ? (
                    <AppIconGlyph
                      app={app}
                      size={25}
                      monochrome={isWeaponWheel || (skin.monochromeIcons && !isHovered)}
                      monochromeColor={
                        isWeaponWheel
                          ? '#FFFFFF'
                          : isMilSpec
                            ? isHovered
                              ? surface.iconHoverColor
                              : surface.iconColor
                            : undefined
                      }
                    />
                  ) : (
                    <SliceSymbol
                      iconType={slice.iconType}
                      size={17}
                      color={
                        isWeaponWheel
                          ? '#FFFFFF'
                          : isHovered
                            ? surface.iconHoverColor
                            : surface.iconColor
                      }
                      isTorchOn={isTorchOn}
                    />
                  )}
                </button>
              );
            })}

          {/* Skin-Adapted Vertical Sliders (All 10 Skin Slider Track Styles in Curved Spine) */}
          <div
            className={
              isMilSpec
                ? edge === 'right'
                  ? 'tf141-spine-slider-right absolute inset-0 pointer-events-none'
                  : 'tf141-spine-slider-left absolute inset-0 pointer-events-none'
                : 'contents'
            }
          >
            {spineLayout.brightnessSlider && (
              <ArcVerticalSlider
                kind="brightness"
                value={brightness}
                isActive={activeSlider === 'brightness'}
                skin={skin}
                surface={surface}
                isLightTheme={isLightTheme}
                left={spineLayout.brightnessSlider.x}
                top={spineLayout.brightnessSlider.topY}
                width={spineLayout.brightnessSlider.width}
                height={spineLayout.brightnessSlider.bottomY - spineLayout.brightnessSlider.topY}
                interactive={renderState.isSticky}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  scrubVerticalSlider(
                    e.currentTarget,
                    e.clientY,
                    spineLayout.brightnessSlider!,
                    'brightness'
                  );
                }}
                onPointerMove={(e) => {
                  if (e.buttons !== 1) return;
                  e.stopPropagation();
                  scrubVerticalSlider(
                    e.currentTarget,
                    e.clientY,
                    spineLayout.brightnessSlider!,
                    'brightness'
                  );
                }}
              />
            )}

            {spineLayout.volumeSlider && (
              <ArcVerticalSlider
                kind="volume"
                value={volume}
                isActive={activeSlider === 'volume'}
                skin={skin}
                surface={surface}
                isLightTheme={isLightTheme}
                left={spineLayout.volumeSlider.x}
                top={spineLayout.volumeSlider.topY}
                width={spineLayout.volumeSlider.width}
                height={spineLayout.volumeSlider.bottomY - spineLayout.volumeSlider.topY}
                interactive={renderState.isSticky}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  scrubVerticalSlider(
                    e.currentTarget,
                    e.clientY,
                    spineLayout.volumeSlider!,
                    'volume'
                  );
                }}
                onPointerMove={(e) => {
                  if (e.buttons !== 1) return;
                  e.stopPropagation();
                  scrubVerticalSlider(
                    e.currentTarget,
                    e.clientY,
                    spineLayout.volumeSlider!,
                    'volume'
                  );
                }}
              />
            )}
          </div>
        </>
      )}

      {/* =====================================================================
          RADIAL ARC INTERACTIVE ICON ANCHORS, SLIDER END-CAPS & PIVOT HUB
         ===================================================================== */}
      {!isSpine && (
        <>
          {/* Skin + Theme Matched Slider End-Cap Icons */}
          {!activeSubRing && sliderMode !== 'off' && (
            <>
              {showBrightnessArc && (
                <span
                  className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none w-5 h-5 flex items-center justify-center backdrop-blur-md transition-all duration-150 ${
                    isMilSpec
                      ? 'rounded-none tf141-ring-slider-enter'
                      : isFrostbite || isWeaponWheel
                        ? 'rounded-[2px]'
                        : 'rounded-full'
                  }`}
                  style={{
                    left: bIconPt.x,
                    top: bIconPt.y,
                    backgroundColor:
                      skin.surfaceMaterial === 'opalescent-liquid'
                        ? 'transparent'
                        : isWeaponWheel
                          ? '#0B0D10'
                          : surface.pivotFill,
                    border:
                      skin.surfaceMaterial === 'opalescent-liquid'
                        ? 'none'
                        : `1px solid ${
                            activeSlider === 'brightness'
                              ? isWeaponWheel
                                ? surface.primaryColor
                                : surface.brightnessEnd
                              : surface.sliderTrackBorder
                          }`,
                  }}
                  aria-hidden="true"
                >
                  <Sun
                    size={graphite ? 14 : 10.5}
                    color={
                      isFrostbite
                        ? surface.pivotText
                        : isWeaponWheel
                          ? activeSlider === 'brightness'
                            ? surface.primaryColor
                            : '#FFFFFF'
                          : surface.brightnessEnd
                    }
                    strokeWidth={2.4}
                  />
                </span>
              )}
              {showVolumeArc && (
                <span
                  className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none w-5 h-5 flex items-center justify-center backdrop-blur-md transition-all duration-150 ${
                    isMilSpec
                      ? 'rounded-none tf141-ring-slider-enter'
                      : isFrostbite || isWeaponWheel
                        ? 'rounded-[2px]'
                        : 'rounded-full'
                  }`}
                  style={{
                    left: vIconPt.x,
                    top: vIconPt.y,
                    backgroundColor:
                      skin.surfaceMaterial === 'opalescent-liquid'
                        ? 'transparent'
                        : isWeaponWheel
                          ? '#0B0D10'
                          : surface.pivotFill,
                    border:
                      skin.surfaceMaterial === 'opalescent-liquid'
                        ? 'none'
                        : `1px solid ${
                            activeSlider === 'volume'
                              ? isWeaponWheel
                                ? surface.secondaryColor
                                : surface.volumeEnd
                              : surface.sliderTrackBorder
                          }`,
                  }}
                  aria-hidden="true"
                >
                  <Volume2
                    size={graphite ? 14 : 10.5}
                    color={
                      isFrostbite
                        ? surface.pivotText
                        : isWeaponWheel
                          ? activeSlider === 'volume'
                            ? surface.secondaryColor
                            : '#FFFFFF'
                          : surface.volumeEnd
                    }
                    strokeWidth={2.4}
                  />
                </span>
              )}
            </>
          )}

          {/* Center Pivot Lens / Cancel Button */}
          {!activeSubRing && (
            <button
              type="button"
              data-vane-direct-click="true"
              aria-label="Cancel Arc"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex flex-col items-center justify-center transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-white ${
                renderState.isSticky
                  ? 'pointer-events-auto cursor-pointer hover:scale-105'
                  : 'pointer-events-none'
              }`}
              style={{
                left:
                  edge === 'right'
                    ? anchor.x - metrics.deadZoneRadiusPx * 0.48
                    : anchor.x + metrics.deadZoneRadiusPx * 0.48,
                top: anchor.y,
                width: Math.max(40, metrics.deadZoneRadiusPx * 0.9),
                height: Math.max(40, metrics.deadZoneRadiusPx * 0.9),
                color:
                  isMilSpec && renderState.inDeadZone
                    ? MW2_TF141_MOTION.cancelReticleColor
                    : isFrostbite && renderState.inDeadZone
                      ? FROSTBITE_HUD_MOTION.cancelAccentColor
                      : surface.pivotText,
                textShadow: isMilSpec
                  ? renderState.inDeadZone
                    ? '0 0 8px rgba(249, 191, 180, 0.55)'
                    : '0 0 8px rgba(152, 216, 102, 0.5)'
                  : isFrostbite
                    ? renderState.inDeadZone
                      ? '0 0 10px rgba(239, 68, 68, 0.65)'
                      : '0 0 10px rgba(56, 189, 248, 0.68)'
                    : overlayEffect === 'crt-scanlines'
                      ? `0 0 8px ${withAlpha(palette.primary, 0.78)}`
                      : undefined,
              }}
            >
              {centerContent === 'clock' ? (
                <>
                  <span
                    className={`leading-none tabular-nums ${
                      isMilSpec
                        ? 'font-tactical text-[13px] font-bold tracking-[0.1em]'
                        : isFrostbite
                          ? 'font-frostbite text-[12.5px] font-bold tracking-[0.1em]'
                          : isWeaponWheel
                            ? 'font-gtav text-[14px] font-bold tracking-[0.04em]'
                            : `text-[12px] font-semibold tracking-tight ${
                                fontVariant === 'mono' ? 'font-mono' : ''
                              }`
                    }`}
                  >
                    {timeString}
                  </span>
                  <span
                    className={`mt-0.5 leading-none ${
                      isMilSpec
                        ? 'font-tactical uppercase text-[9.5px] font-semibold tracking-[0.12em] opacity-85'
                        : isFrostbite
                          ? 'font-frostbite uppercase text-[9px] font-semibold tracking-[0.12em] opacity-85'
                          : isWeaponWheel
                            ? 'font-gtav uppercase text-[9.5px] font-semibold tracking-[0.08em] text-white/70'
                            : `text-[9px] opacity-65 ${fontVariant === 'mono' ? 'font-mono' : ''}`
                    }`}
                  >
                    {shortDateString}
                  </span>
                </>
              ) : centerContent === 'cancel' ? (
                <X size={16} aria-hidden="true" />
              ) : (
                <span className="sr-only">Cancel</span>
              )}
            </button>
          )}

          {/* Ring 1 Interactive Icon Anchors (Positioned directly on exact polar slice centers) */}
          {ring1Slices.map((slice, idx) => {
            const isHovered = hoveredRing1Index === idx;
            const isSubActive =
              slice.action.type === 'open-sub-ring' &&
              activeSubRing?.ringId === slice.action.ringId;
            if (activeSubRing && !isSubActive) return null;

            const isHoldActive = isHovered && holdTriggered && Boolean(slice.holdAlternate);
            const { startDeg, sweepDeg } = sliceArc(edge, idx, ring1Slices.length);
            const apertureShearOffset =
              isAperture ? (edge === 'right' ? 1.5 : -1.5) : 0;
            const midDeg = startDeg + sweepDeg / 2 + apertureShearOffset;
            const midR = ring1MidR + (isHovered || isSubActive ? popOut : 0);
            const pt = polarToCartesian(anchor, midR, midDeg);
            const app = slice.appId ? appsById.get(slice.appId) : undefined;
            const isSubRing = slice.action.type === 'open-sub-ring';
            const delay =
              isMilSpec || isFrostbite || isWeaponWheel
                ? 0
                : getSliceDelayMs(idx, ring1Slices.length);

            const isAuraSmart = Boolean(slice.isAuraSmart);
            const isPrivRing1 = Boolean(slice.privileged);
            const resolvedIconColor = isHoldActive
              ? '#000000'
              : isWeaponWheel
                ? isSubActive && !isHovered
                  ? '#0B0D10'
                  : '#FFFFFF'
                : isHovered || isSubActive
                  ? surface.iconHoverColor
                  : isAuraSmart && !isMilSpec && !graphite
                    ? surface.primaryColor
                    : surface.iconColor;

            return (
              <button
                key={slice.id}
                type="button"
                data-testid={`vane-ring1-slice-${idx}`}
                data-slice-id={slice.id}
                data-app-id={slice.appId ?? ''}
                aria-label={
                  isHoldActive && slice.holdAlternate ? slice.holdAlternate.label : slice.label
                }
                aria-expanded={isSubRing ? isSubActive : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  if (quickActions) return;
                  if (e.detail !== 0 && performance.now() < suppressClickUntilRef.current) return;
                  triggerSliceWithFx(slice);
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center focus-visible:outline-2 focus-visible:outline-white ${
                  isMilSpec
                    ? 'tf141-ring-inner-enter'
                    : isFrostbite || isWeaponWheel
                      ? ''
                      : `transition-all duration-150 ${isHovered || isSubActive ? 'scale-115' : 'scale-100'} ${
                          delay > 0 ? 'sensu-slice-stagger' : ''
                        }`
                } ${isHovered || isSubActive ? 'z-10' : ''} ${
                  renderState.isSticky ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                }`}
                style={{
                  left: pt.x,
                  top: pt.y,
                  width: 40,
                  height: 40,
                  transform:
                    isWeaponWheel && (isHovered || isSubActive)
                      ? `scale(${LOS_SANTOS_MOTION.hoverPopScale})`
                      : undefined,
                  animationDelay:
                    !isMilSpec && !isFrostbite && !isWeaponWheel && delay > 0 ? `${delay}ms` : undefined,
                  transition: isMilSpec
                    ? `left ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}, top ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}`
                    : isFrostbite
                      ? `left ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}, top ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}`
                      : isWeaponWheel
                        ? `transform ${LOS_SANTOS_MOTION.hoverPopMs}ms ${LOS_SANTOS_MOTION.easing}`
                        : undefined,
                  filter:
                    overlayEffect === 'crt-scanlines'
                      ? `drop-shadow(0 0 5px ${withAlpha(palette.primary, 0.72)})`
                      : undefined,
                }}
              >
                {isHoldActive && slice.holdAlternate ? (
                  <SliceSymbol
                    iconType={slice.holdAlternate.iconType}
                    size={graphite ? 22 : 17}
                    color={graphite ? "#FFFFFF" : "#000000"}
                  />
                ) : app ? (
                  <AppIconGlyph
                    app={app}
                    size={graphite ? 28 : 24}
                    monochrome={isWeaponWheel || (skin.monochromeIcons && !isHovered)}
                    monochromeColor={graphite || isMilSpec || isWeaponWheel ? resolvedIconColor : undefined}
                  />
                ) : (
                  <span className="relative inline-flex items-center justify-center">
                    <SliceSymbol
                      iconType={slice.iconType}
                      size={graphite ? 22 : 17}
                      color={resolvedIconColor}
                      isTorchOn={isTorchOn}
                    />
                    {isSubRing && !graphite && (
                      <ChevronRight
                        size={9}
                        className="absolute -right-2.5 opacity-80"
                        style={{ color: resolvedIconColor }}
                        aria-hidden="true"
                      />
                    )}
                  </span>
                )}
                {isPrivRing1 && !isHoldActive && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] leading-none pointer-events-none"
                    style={{
                      backgroundColor: surface.pivotFill,
                      border: `1px solid ${surface.secondaryColor}`,
                      color: surface.secondaryColor,
                    }}
                  >
                    ⚡
                  </span>
                )}
              </button>
            );
          })}

          {/* Outer Quick-Action Interactive Icon Anchors */}
          {!activeSubRing &&
            outerSlices.map((slice, idx) => {
              const isHovered = hoveredOuterIndex === idx;
              const isToggleOn = isOuterToggleActive(slice);
              const { startDeg, sweepDeg } = sliceArc(edge, idx, outerSlices.length);
              const midDeg = startDeg + sweepDeg / 2;
              const midR =
                skin.outerButtonShape === 'flush-rim'
                  ? (metrics.ring1OuterPx + 2 + metrics.ring2OuterPx) / 2
                  : ring2MidR +
                    (isHovered
                      ? isMilSpec
                        ? MW2_TF141_MOTION.hoverDetentPx
                        : isFrostbite
                          ? FROSTBITE_HUD_MOTION.hoverSlidePx
                          : 4
                      : 0);
              const pt = polarToCartesian(anchor, midR, midDeg);
              const iconColor = isWeaponWheel
                ? isToggleOn
                  ? '#0B0D10'
                  : '#FFFFFF'
                : isHovered
                  ? surface.iconHoverColor
                  : isToggleOn
                    ? surface.outerToggleOnIcon
                    : surface.iconColor;
              const delay =
                isMilSpec || isFrostbite || isWeaponWheel
                  ? 0
                  : getSliceDelayMs(idx, outerSlices.length);

              return (
                <button
                  key={slice.id}
                  type="button"
                  data-testid={`vane-outer-slice-${slice.id}`}
                  aria-label={slice.label}
                  aria-pressed={
                    slice.action.type === 'toggle-flashlight' ||
                    slice.action.type === 'toggle-dnd' ||
                    slice.action.type === 'toggle-autorotate' ||
                    (slice.action.type === 'shizuku-action' &&
                      slice.action.actionId !== 'shizuku-close-bg-app')
                      ? isToggleOn
                      : undefined
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerSliceWithFx(slice);
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-white ${
                    isMilSpec
                      ? 'tf141-ring-outer-enter'
                      : isFrostbite || isWeaponWheel
                        ? ''
                        : `transition-all duration-150 ${isHovered ? 'scale-110' : 'scale-100'}`
                  } ${
                    renderState.isSticky ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                  }`}
                  style={{
                    left: pt.x,
                    top: pt.y,
                    width: 36,
                    height: 36,
                    transform:
                      isWeaponWheel && isHovered
                        ? `scale(${LOS_SANTOS_MOTION.hoverPopScale})`
                        : undefined,
                    animationDelay:
                      !isMilSpec && !isFrostbite && !isWeaponWheel && delay > 0 ? `${delay + 25}ms` : undefined,
                    transition: isMilSpec
                      ? `left ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}, top ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}`
                      : isFrostbite
                        ? `left ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}, top ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}`
                        : isWeaponWheel
                          ? `transform ${LOS_SANTOS_MOTION.hoverPopMs}ms ${LOS_SANTOS_MOTION.easing}`
                          : undefined,
                  }}
                >
                  <SliceSymbol
                    iconType={slice.iconType}
                    size={graphite ? 22 : skin.outerButtonShape === 'floating-pebbles' ? 15 : 16}
                    color={iconColor}
                    isTorchOn={isTorchOn}
                  />
                  {slice.privileged && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center pointer-events-none"
                      style={{
                        backgroundColor: surface.pivotFill,
                        border: `1px solid ${surface.secondaryColor}`,
                      }}
                      aria-hidden="true"
                    >
                      <Zap
                        size={8}
                        style={{ color: surface.secondaryColor, fill: surface.secondaryColor }}
                      />
                    </span>
                  )}
                </button>
              );
            })}

          {/* Nested Sub-Ring Icon Anchors */}
          {activeSubRing &&
            activeSubRing.slices.map((slice, idx) => {
              const isHovered = hoveredRing2Index === idx;
              const { startDeg, sweepDeg } = sliceArc(edge, idx, activeSubRing.slices.length);
              const midDeg = startDeg + sweepDeg / 2;
              const midR = ring2MidR + (isHovered ? popOut : 0);
              const pt = polarToCartesian(anchor, midR, midDeg);
              const app = slice.appId ? appsById.get(slice.appId) : undefined;

              return (
                <button
                  key={slice.id}
                  type="button"
                  data-testid={`vane-ring2-slice-${idx}`}
                  data-app-id={slice.appId ?? ''}
                  aria-label={slice.label}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (quickActions) return;
                    if (e.detail !== 0 && performance.now() < suppressClickUntilRef.current) return;
                    triggerSliceWithFx(slice);
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-white ${
                    isMilSpec || isFrostbite || isWeaponWheel
                      ? ''
                      : `transition-all duration-150 ${isHovered ? 'scale-110' : 'scale-100'}`
                  } ${
                    renderState.isSticky ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                  }`}
                  style={{
                    left: pt.x,
                    top: pt.y,
                    width: 42,
                    height: 42,
                    transform:
                      isWeaponWheel && isHovered
                        ? `scale(${LOS_SANTOS_MOTION.hoverPopScale})`
                        : undefined,
                    transition: isMilSpec
                      ? `left ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}, top ${MW2_TF141_MOTION.hoverDetentMs}ms ${MW2_TF141_MOTION.easing}`
                      : isFrostbite
                        ? `left ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}, top ${FROSTBITE_HUD_MOTION.hoverSlideMs}ms ${FROSTBITE_HUD_MOTION.easing}`
                        : isWeaponWheel
                          ? `transform ${LOS_SANTOS_MOTION.hoverPopMs}ms ${LOS_SANTOS_MOTION.easing}`
                          : undefined,
                  }}
                >
                  {app ? (
                    <AppIconGlyph
                      app={app}
                      size={25}
                      monochrome={isWeaponWheel || (skin.monochromeIcons && !isHovered)}
                      monochromeColor={
                        isWeaponWheel
                          ? '#FFFFFF'
                          : isMilSpec
                            ? isHovered
                              ? surface.iconHoverColor
                              : surface.iconColor
                            : undefined
                      }
                    />
                  ) : (
                    <SliceSymbol
                      iconType={slice.iconType}
                      size={18}
                      color={
                        isWeaponWheel
                          ? '#FFFFFF'
                          : isHovered
                            ? surface.iconHoverColor
                            : surface.iconColor
                      }
                      isTorchOn={isTorchOn}
                    />
                  )}
                </button>
              );
            })}
        </>
      )}
      </div>

      {/* =====================================================================
          CONTEXT-AWARE QUICK ACTION PILLS FAN (RADIAL OVER-PULL & SMART EDGE DWELL)
         ===================================================================== */}
      {quickActions && (
        <div
          data-testid="vane-quick-actions-fan"
          data-app-id={quickActions.app.id}
          data-trigger-mode={quickActions.triggerMode}
          data-fan-direction={quickActions.fanDirection}
          className="absolute inset-0 z-[78] pointer-events-none"
        >
          {quickActions.pills.map((pill) => {
            const isHovered = quickActions.hoveredPillIndex === pill.index;
            return (
              <button
                key={pill.action.id}
                type="button"
                data-vane-direct-click="true"
                data-testid={`vane-quick-action-pill-${pill.index}`}
                data-hovered={isHovered ? 'true' : 'false'}
                aria-label={`${quickActions.app.label}: ${pill.action.label}`}
                onMouseEnter={() => state.isSticky && onHoverQuickAction(pill.index)}
                onClick={(e) => {
                  e.stopPropagation();
                  onTriggerQuickAction(quickActions.app, pill.action);
                }}
                className={`vane-pill-fan-in absolute flex items-center gap-2 px-3 rounded-full backdrop-blur-xl border transition-colors duration-100 whitespace-nowrap ${
                  state.isSticky ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
                }`}
                style={{
                  left: pill.x,
                  top: pill.y,
                  minWidth: pill.width,
                  height: pill.height,
                  transform: `translate(-50%, -50%) scale(${isHovered ? 1.07 : 1})`,
                  animationDelay: `${pill.index * 28}ms`,
                  backgroundColor: isHovered ? surface.wedgeHoverFill : surface.hudBg,
                  borderColor: isHovered ? surface.wedgeActiveStroke : surface.hudBorder,
                  color: isHovered ? surface.iconHoverColor : surface.hudText,
                  boxShadow: isHovered
                    ? `0 0 24px ${withAlpha(surface.primaryColor, 0.50)}, 0 8px 22px rgba(0,0,0,0.45)`
                    : '0 8px 22px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.14)',
                }}
              >
                <span className="shrink-0 flex items-center justify-center">
                  {renderQuickActionIcon(
                    pill.action.iconName,
                    isHovered ? surface.iconHoverColor : surface.primaryColor
                  )}
                </span>
                <span className="text-[11px] font-semibold tracking-tight truncate">
                  {pill.action.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
    </div>
  );
}
