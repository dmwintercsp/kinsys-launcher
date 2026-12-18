import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Lock, Sparkles, Trash2 } from 'lucide-react';
import { WALLPAPERS } from '../data/apps';
import type { InstalledApp, LauncherConfig } from '../types/launcher';
import { withAlpha } from '../utils/arcSkins';
import type { ArtifactCognitiveState } from '../utils/artifactConfig';
import {
  AURA_MORPH_DURATION_MS,
  AURA_SPECK_SIZE_PX,
  evalBloomSpringProgress,
  evalCollapseReturnProgress,
  interpolateDustMorphFrame,
  type Point2D,
} from '../utils/auraDustMorph';
import {
  AURA_HOLD_BLOOM_MS,
  type AuraDropTarget,
  type ShieldTier,
  buildAuraDropTargets,
  resolveOrbDrag,
  resolveContextSatellites,
  resolvePinnedAnchors,
  type AuraBriefPriorityItem,
} from '../utils/auraOrbital';
import {
  type KintoInfomaticStore,
  buildLiveAuraBriefSummary,
  getActiveStarDustCount,
} from '../utils/kintoAIBridge';
import { triggerTactileFeedback } from '../utils/haptics';
import { getVaneThemePalette } from '../utils/vaneThemes';
import { useKinto } from './useIntelligence';
import { isNativeShell } from '../utils/nativeBridge';
import { AppIconGlyph, renderLucideAppIcon } from './AppIconGlyph';
import { SensuAiArtifact, type SensuAiArtifactHandle } from './SensuAiArtifact';

type MorphPhase = 'idle' | 'bloomed' | 'collapsing';

interface AuraHomeClusterProps {
  config: LauncherConfig;
  apps: InstalledApp[];
  briefOpen: boolean;
  onSetBriefOpen: (open: boolean) => void;
  onLaunchApp: (app: InstalledApp) => void;
  onConfirmAuraAction: (target: AuraDropTarget) => void;
  onBriefNotice?: (message: string) => void;
  shieldTier: ShieldTier;
  onSetShieldTier: (tier: ShieldTier) => void;
  infomaticStore: KintoInfomaticStore;
  onToggleCleanedOutreach: () => void;
  activeContextCount?: number;
  /** KinSys shell: open the exact conversation/event a brief item came
   *  from. When provided it replaces the launch-the-app fallback. */
  onOpenBriefItem?: (item: AuraBriefPriorityItem) => void;
}

function readEffectiveContextCount(storeCount: number, propCount?: number): number {
  if (typeof propCount === 'number' && Number.isFinite(propCount)) {
    return Math.max(0, Math.min(3, Math.floor(propCount)));
  }
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('auraContext');
    if (param !== null) {
      const parsed = Number(param);
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(3, Math.floor(parsed)));
      }
    }
  }
  return Math.max(0, Math.min(3, storeCount));
}

export function AuraHomeCluster({
  config,
  apps,
  briefOpen,
  onSetBriefOpen,
  onLaunchApp,
  onConfirmAuraAction,
  onBriefNotice,
  shieldTier,
  onSetShieldTier,
  infomaticStore,
  onToggleCleanedOutreach,
  activeContextCount,
  onOpenBriefItem,
}: AuraHomeClusterProps) {
  const [digestOpen, setDigestOpen] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [morphPhase, setMorphPhase] = useState<MorphPhase>('idle');
  const [dragOffset, setDragOffset] = useState<Point2D>({ x: 0, y: 0 });
  const [snappedTarget, setSnappedTarget] = useState<AuraDropTarget | null>(null);
  const [respondingPulse, setRespondingPulse] = useState(false);
  const [capturedOrigins, setCapturedOrigins] = useState<Point2D[]>([]);

  const liveDustCount = getActiveStarDustCount(infomaticStore);
  const resolvedContextCount = useMemo(
    () => readEffectiveContextCount(liveDustCount, activeContextCount),
    [liveDustCount, activeContextCount]
  );

  const artifactRef = useRef<SensuAiArtifactHandle | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const respondTimerRef = useRef<number | null>(null);
  const morphRafRef = useRef<number | null>(null);
  const morphProgressRef = useRef(0);
  const capturedOriginsRef = useRef<Point2D[]>([]);

  // Direct DOM refs for zero-re-render ~280ms shared-element spring morph
  const pillRootRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pillBodyRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pillCoreRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const pillIconRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const pillLabelRefs = useRef<(HTMLDivElement | null)[]>([]);

  const center=useRef({x:0,y:0});
  const pointerStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    downX: number;
    downY: number;
    bloomed: boolean;
    lastSnappedId: string | null;
  }>({
    active: false,
    pointerId: null,
    downX: 0,
    downY: 0,
    bloomed: false,
    lastSnappedId: null,
  });

  // Resolve 4 Pinned Anchors from Inner Ring apps & N strictly deduplicated live-context items
  const {memory} = useKinto();
  const pinnedAnchors = useMemo(() => resolvePinnedAnchors(config, apps, 4, undefined, memory.hidden).map(anchor =>
    isNativeShell() ? { ...anchor, actionPill: `Open ${anchor.app.label}` } : anchor), [config, apps, memory.hidden]);
  const pinnedAnchorIds = useMemo(() => pinnedAnchors.map((a) => a.app.id), [pinnedAnchors]);
  const liveSatellites = useMemo(
    () =>
      resolveContextSatellites(
        pinnedAnchorIds,
        apps,
        resolvedContextCount,
        infomaticStore.priorityItems
      ),
    [pinnedAnchorIds, apps, resolvedContextCount, infomaticStore.priorityItems]
  );
  // Hold the visible targets stable through the return animation, even if
  // Nano finishes or Android reposts a notification during the gesture.
  const frozen = useRef(liveSatellites);
  if (morphPhase==='idle' && !isHolding) frozen.current=liveSatellites;
  const contextSatellites = frozen.current;
  const contextSatellitesRef = useRef(contextSatellites);
  contextSatellitesRef.current = contextSatellites;

  const dropTargets = useMemo(
    () => buildAuraDropTargets(pinnedAnchors, contextSatellites),
    [pinnedAnchors, contextSatellites]
  );
  const briefSummary = useMemo(
    () => buildLiveAuraBriefSummary(infomaticStore, shieldTier),
    [infomaticStore, shieldTier]
  );
  const cleanedOutreach = infomaticStore.cleanedOutreach;
  const appsById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const activeWallpaper = useMemo(
    () => WALLPAPERS.find((w) => w.id === config.wallpaperId) ?? WALLPAPERS[0],
    [config.wallpaperId]
  );
  const activeThemePalette = useMemo(
    () => getVaneThemePalette(config.theme, activeWallpaper),
    [config.theme, activeWallpaper]
  );
  const auraPalette = activeThemePalette.atmosphere.auraParticlePalette;
  const [auraPrimary, auraSecondary, auraCore] = auraPalette;

  // Collapse Pro AI digest whenever switching back to Free or closing the popover
  useEffect(() => {
    if (!briefOpen || shieldTier === 'free') {
      setDigestOpen(false);
    }
  }, [briefOpen, shieldTier]);

  const isBloomed = morphPhase === 'bloomed';
  const showMorphLayer = morphPhase !== 'idle' && contextSatellites.length > 0;

  const cancelMorphAnimation = useCallback(() => {
    if (morphRafRef.current !== null) {
      window.cancelAnimationFrame(morphRafRef.current);
      morphRafRef.current = null;
    }
  }, []);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  // Applies the interpolated shared-element spring frame directly to DOM nodes (zero React re-renders)
  const applyMorphFrameToDom = useCallback((progress: number) => {
    morphProgressRef.current = progress;
    const sats = contextSatellitesRef.current;
    const origins = capturedOriginsRef.current;

    for (let i = 0; i < sats.length; i += 1) {
      const sat = sats[i];
      const origin = origins[i] ?? { x: 0, y: -32 };
      const frame = interpolateDustMorphFrame(origin, { x: sat.x, y: sat.y }, progress);

      const rootEl = pillRootRefs.current[i];
      if (rootEl) {
        rootEl.style.transform = `translate(calc(-50% + ${frame.x.toFixed(1)}px), calc(-50% + ${frame.y.toFixed(1)}px))`;
        rootEl.dataset.morphProgress = progress.toFixed(3);
      }

      const bodyEl = pillBodyRefs.current[i];
      if (bodyEl) {
        const sizeStr = `${frame.sizePx.toFixed(1)}px`;
        bodyEl.style.width = sizeStr;
        bodyEl.style.height = sizeStr;
        bodyEl.style.borderRadius = `${frame.borderRadiusPx.toFixed(1)}px`;
        bodyEl.style.borderColor = `rgba(255, 255, 255, ${(0.24 * frame.glassOpacity).toFixed(3)})`;
        bodyEl.style.backgroundColor = `rgba(12, 18, 32, ${(0.82 * frame.glassOpacity).toFixed(3)})`;
        bodyEl.style.boxShadow =
          frame.glassOpacity > 0.1
            ? `0 10px 26px rgba(0, 0, 0, ${(0.48 * frame.glassOpacity).toFixed(3)}), inset 0 1px 0 rgba(255, 255, 255, ${(0.22 * frame.glassOpacity).toFixed(3)})`
            : 'none';
      }

      const coreEl = pillCoreRefs.current[i];
      if (coreEl) {
        coreEl.style.opacity = frame.coreGlowOpacity.toFixed(3);
      }

      const iconEl = pillIconRefs.current[i];
      if (iconEl) {
        iconEl.style.opacity = frame.iconOpacity.toFixed(3);
        const iconScale = 0.35 + 0.65 * frame.iconOpacity;
        iconEl.style.transform = `scale(${iconScale.toFixed(3)})`;
      }

      const labelEl = pillLabelRefs.current[i];
      if (labelEl) {
        labelEl.style.opacity = frame.labelOpacity.toFixed(3);
        labelEl.style.transform = `translate(-50%, ${((1 - frame.labelOpacity) * -4).toFixed(1)}px)`;
      }
    }
  }, []);

  // Run the continuous ~280ms outward spring bloom or reverse collapse whenever morphPhase changes
  useEffect(() => {
    cancelMorphAnimation();
    if (morphPhase === 'idle' || contextSatellites.length === 0) {
      if (morphPhase === 'idle') {
        morphProgressRef.current = 0;
      }
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (morphPhase === 'bloomed') {
      if (prefersReduced) {
        applyMorphFrameToDom(1);
        return;
      }
      const startTime = performance.now();
      applyMorphFrameToDom(0);

      const step = (now: number) => {
        const elapsed = now - startTime;
        const p = evalBloomSpringProgress(elapsed, AURA_MORPH_DURATION_MS);
        applyMorphFrameToDom(p);
        if (elapsed < AURA_MORPH_DURATION_MS) {
          morphRafRef.current = window.requestAnimationFrame(step);
        } else {
          morphRafRef.current = null;
          applyMorphFrameToDom(1);
        }
      };
      morphRafRef.current = window.requestAnimationFrame(step);
      return () => cancelMorphAnimation();
    }

    // morphPhase === 'collapsing': exact reverse spring morph back into each 3px dust speck
    // Refresh live frozen speck offsets so landing coordinates match WebGL to 0.0px precision
    const freshFrozenOrigins =
      artifactRef.current?.getContextSpeckOffsets(contextSatellites.length) ?? [];
    if (freshFrozenOrigins.length === contextSatellites.length) {
      capturedOriginsRef.current = freshFrozenOrigins;
      setCapturedOrigins(freshFrozenOrigins);
    }

    if (prefersReduced) {
      applyMorphFrameToDom(0);
      artifactRef.current?.setContextDustPhase('orbiting');
      setMorphPhase('idle');
      return;
    }

    const startProgress = Math.max(0.05, Math.min(1, morphProgressRef.current));
    const startTime = performance.now();

    const stepCollapse = (now: number) => {
      const elapsed = now - startTime;
      const p = evalCollapseReturnProgress(elapsed, AURA_MORPH_DURATION_MS) * startProgress;
      applyMorphFrameToDom(p);
      if (elapsed < AURA_MORPH_DURATION_MS) {
        morphRafRef.current = window.requestAnimationFrame(stepCollapse);
      } else {
        morphRafRef.current = null;
        applyMorphFrameToDom(0);
        // Seamless handoff: unhide & unfreeze the N specks in WebGL at their exact paused coordinates
        artifactRef.current?.setContextDustPhase('orbiting');
        setMorphPhase('idle');
      }
    };
    morphRafRef.current = window.requestAnimationFrame(stepCollapse);
    return () => cancelMorphAnimation();
  }, [morphPhase, contextSatellites.length, applyMorphFrameToDom, cancelMorphAnimation]);

  const startReverseCollapse = useCallback(() => {
    clearHoldTimer();
    pointerStateRef.current.active = false;
    pointerStateRef.current.pointerId = null;
    pointerStateRef.current.bloomed = false;
    pointerStateRef.current.lastSnappedId = null;
    setIsHolding(false);
    setDragOffset({ x: 0, y: 0 });
    setSnappedTarget(null);

    if (contextSatellitesRef.current.length === 0) {
      artifactRef.current?.setContextDustPhase('orbiting');
      setMorphPhase('idle');
      return;
    }
    setMorphPhase('collapsing');
  }, [clearHoldTimer]);

  const cancelToIdleImmediately = useCallback(() => {
    clearHoldTimer();
    cancelMorphAnimation();
    pointerStateRef.current.active = false;
    pointerStateRef.current.pointerId = null;
    pointerStateRef.current.bloomed = false;
    pointerStateRef.current.lastSnappedId = null;
    setIsHolding(false);
    setDragOffset({ x: 0, y: 0 });
    setSnappedTarget(null);
    artifactRef.current?.setContextDustPhase('orbiting');
    setMorphPhase('idle');
  }, [clearHoldTimer, cancelMorphAnimation]);

  // Dismiss popover or reverse-collapse bloom on Escape
  useEffect(() => {
    if (!briefOpen && morphPhase === 'idle') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSetBriefOpen(false);
        if (morphPhase === 'bloomed') {
          startReverseCollapse();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [briefOpen, morphPhase, onSetBriefOpen, startReverseCollapse]);

  // Clean up timers and rAF on unmount
  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (respondTimerRef.current !== null) window.clearTimeout(respondTimerRef.current);
      if (morphRafRef.current !== null) window.cancelAnimationFrame(morphRafRef.current);
    };
  }, []);

  const handleOrbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerStateRef.current.active) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events in automated tests may not have an active pointerId to capture
    }

    clearHoldTimer();
    cancelMorphAnimation();

    // At the exact moment of touch-down: pause the N highlighted dust specks and capture their live (x, y)
    const count = contextSatellitesRef.current.length;
    if (count > 0) {
      artifactRef.current?.setContextDustPhase('frozen');
      const liveOffsets = artifactRef.current?.getContextSpeckOffsets(count) ?? [];
      capturedOriginsRef.current = liveOffsets;
      setCapturedOrigins(liveOffsets);
    } else {
      capturedOriginsRef.current = [];
      setCapturedOrigins([]);
    }

    const bounds=e.currentTarget.parentElement!.getBoundingClientRect();
    center.current={x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2};
    pointerStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      downX: e.clientX,
      downY: e.clientY,
      bloomed: false,
      lastSnappedId: null,
    };
    setIsHolding(true);

    holdTimerRef.current = window.setTimeout(() => {
      if (!pointerStateRef.current.active) return;
      pointerStateRef.current.bloomed = true;
      onSetBriefOpen(false);

      // Re-sample exact frozen dust offsets right at handoff and hide them in WebGL
      const n = contextSatellitesRef.current.length;
      if (n > 0) {
        const handoffOffsets = artifactRef.current?.getContextSpeckOffsets(n) ?? [];
        if (handoffOffsets.length === n) {
          capturedOriginsRef.current = handoffOffsets;
          setCapturedOrigins(handoffOffsets);
        }
        artifactRef.current?.setContextDustPhase('morphed');
      }

      setMorphPhase('bloomed');
      triggerTactileFeedback('tick', config.hapticsEnabled);
    }, AURA_HOLD_BLOOM_MS);
  };

  const handleOrbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    if (!st.active || e.pointerId!==st.pointerId) return;

    const rawDx = e.clientX - st.downX;
    const rawDy = e.clientY - st.downY;

    // If user drags substantially before the 250ms threshold, cancel hold-to-bloom & unfreeze specks
    if (!st.bloomed) {
      if (Math.hypot(rawDx, rawDy) > 18) {
        clearHoldTimer();
        artifactRef.current?.setContextDustPhase('orbiting');
      }
      return;
    }

    const snap=resolveOrbDrag({x:rawDx,y:rawDy},
      {x:e.clientX-center.current.x,y:e.clientY-center.current.y},dropTargets);
    setDragOffset(snap.snappedOffset);
    setSnappedTarget(snap.target);

    const nextSnapId = snap.target?.id ?? null;
    if (nextSnapId !== st.lastSnappedId) {
      st.lastSnappedId = nextSnapId;
      if (nextSnapId) {
        triggerTactileFeedback('tick', config.hapticsEnabled);
      }
    }
  };

  const handleOrbPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    if (!st.active || e.pointerId!==st.pointerId) return;
    e.stopPropagation();

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic event release errors
    }

    const dist = Math.hypot(e.clientX - st.downX, e.clientY - st.downY);

    if (st.bloomed) {
      // A final pointermove can be coalesced before React renders.
      const committedTarget=resolveOrbDrag({x:e.clientX-st.downX,y:e.clientY-st.downY},
        {x:e.clientX-center.current.x,y:e.clientY-center.current.y},dropTargets).target;
      startReverseCollapse();
      if (committedTarget) {
        triggerTactileFeedback('confirm', config.hapticsEnabled);
        setRespondingPulse(true);
        if (respondTimerRef.current !== null) window.clearTimeout(respondTimerRef.current);
        respondTimerRef.current = window.setTimeout(() => setRespondingPulse(false), 720);
        onConfirmAuraAction(committedTarget);
      }
      return;
    }

    cancelToIdleImmediately();
    // Single tap opens/toggles Compact Contextual Brief Popover
    if (dist < 16) {
      triggerTactileFeedback('tick', config.hapticsEnabled);
      onSetBriefOpen(!briefOpen);
    }
  };

  const cognitiveState: ArtifactCognitiveState = respondingPulse
    ? 'responding'
    : snappedTarget
      ? 'thinking'
      : isBloomed || isHolding
        ? 'listening'
        : 'idle';

  const isTopPlacement = config.artifactPlacement === 'top-ambient';
  const anchorContainerClass =
    config.artifactPlacement === 'docked'
      ? 'absolute inset-x-0 bottom-[70px] z-[22] flex flex-col items-center justify-end pointer-events-none'
      : config.artifactPlacement === 'top-ambient'
        ? 'absolute inset-x-0 top-[62px] z-[22] flex flex-col items-center justify-start pointer-events-none'
        : 'absolute inset-x-0 top-1/2 -translate-y-1/2 z-[22] flex flex-col items-center pointer-events-none';

  // Clamp the floating 3-word AI action pill horizontally so it never clips off the phone edge
  const pillX = isNativeShell() ? 0 : Math.max(-82, Math.min(82, dragOffset.x));
  const pillY = isNativeShell() ? -255 : dragOffset.y - 68;

  return (
    <>
      {/* Transparent Outside-Tap Dismiss Backdrop for Compact Brief Popover */}
      {briefOpen && (
        <div
          className="absolute inset-0 z-[18] bg-black/15 transition-opacity"
          data-testid="aura-brief-backdrop"
          onClick={() => onSetBriefOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Subtle Dimming Vignette During Press & Hold Orbital Bloom */}
      <div
        className={`absolute inset-0 z-[19] bg-[#040710]/45 pointer-events-none transition-opacity duration-250 ${
          isBloomed ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />

      <div className={anchorContainerClass}
        style={{ alignItems: config.auraAlignment === 'left' ? 'flex-start' :
          config.auraAlignment === 'right' ? 'flex-end' : 'center',
          paddingInline: 'max(0px, min(120px, (100% - 112px) / 2))' }}>
        {/* Local Coordinate Anchor Centered Exactly on the AURA Orb */}
        <div
          data-testid="aura-home-cluster"
          data-morph-phase={morphPhase}
          data-context-count={contextSatellites.length}
          data-aura-theme={config.theme}
          data-aura-palette={auraPalette.join(',')}
          className="relative w-[112px] h-[112px] flex items-center justify-center pointer-events-none"
        >
          {/* Theme-Tinted Ambient Core Aura Halo behind the 3D Opalescent Orb */}
          <div
            aria-hidden="true"
            className="absolute inset-1 rounded-full pointer-events-none transition-all duration-300"
            style={{
              background: `radial-gradient(circle, ${withAlpha(auraPrimary, 0.24)} 0%, ${withAlpha(auraSecondary, 0.12)} 48%, transparent 74%)`,
              filter: 'blur(10px)',
            }}
          />

          {/* Magnetic Energy Tether Line while dragging AURA in bloomed state */}
          {isBloomed && (Math.abs(dragOffset.x) > 4 || Math.abs(dragOffset.y) > 4) && (
            <svg
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible pointer-events-none z-[20]"
              width="4"
              height="4"
              viewBox="-2 -2 4 4"
              aria-hidden="true"
            >
              <line
                x1={0}
                y1={0}
                x2={dragOffset.x}
                y2={dragOffset.y}
                stroke={snappedTarget ? withAlpha(auraPrimary, 0.88) : 'rgba(255, 255, 255, 0.28)'}
                strokeWidth={snappedTarget ? 2 : 1.25}
                strokeDasharray={snappedTarget ? undefined : '3 4'}
                strokeLinecap="round"
              />
              <circle cx={0} cy={0} r={3} fill={withAlpha(auraCore, 0.65)} />
            </svg>
          )}

          {/* 4 Pinned Anchor Slots (Inner Ring Apps) in an Ergonomic Arc Above AURA
              Idle: 80% opacity · Press & Hold: 100% focus */}
          {pinnedAnchors.map((anchor) => {
              const isSnapped = snappedTarget?.id === `anchor-${anchor.app.id}`;
              return (
                <button
                  key={anchor.app.id}
                  type="button"
                  data-testid={`aura-pinned-anchor-${anchor.slotIndex}`}
                  data-app-id={anchor.app.id}
                  data-bloomed={isBloomed ? 'true' : 'false'}
                  data-snapped={isSnapped ? 'true' : 'false'}
                  aria-label={`Pinned anchor ${anchor.app.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isBloomed) {
                      triggerTactileFeedback('confirm', config.hapticsEnabled);
                      onLaunchApp(anchor.app);
                    }
                  }}
                  className={`absolute left-1/2 top-1/2 flex flex-col items-center transition-all duration-250 ease-out ${
                    briefOpen
                      ? 'opacity-0 scale-75 pointer-events-none'
                      : isBloomed
                        ? 'opacity-100 pointer-events-none z-[23]'
                        : 'opacity-80 hover:opacity-100 pointer-events-auto z-[20]'
                  }`}
                  style={{
                    transform: `translate(calc(-50% + ${anchor.x}px), calc(-50% + ${anchor.y}px)) scale(${
                      isSnapped ? 1.18 : isBloomed ? 1.0 : 0.92
                    })`,
                  }}
                >
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border transition-all duration-150 ${
                      isSnapped
                        ? ''
                        : isBloomed
                          ? 'bg-[#0E1525]/78 border-white/28 shadow-[0_8px_22px_rgba(0,0,0,0.45)]'
                          : 'bg-white/10 border-white/25'
                    }`}
                    style={
                      isSnapped
                        ? {
                            backgroundColor: withAlpha(auraPrimary, 0.28),
                            borderColor: auraCore,
                            boxShadow: `0 0 24px ${withAlpha(auraPrimary, 0.58)}, 0 0 0 2px ${withAlpha(auraPrimary, 0.65)}`,
                          }
                        : undefined
                    }
                  >
                    {isNativeShell() ? <AppIconGlyph app={anchor.app} size={30} /> : renderLucideAppIcon(anchor.app.iconName, 17, '#FFFFFF')}
                  </span>
                  <span
                    className={`mt-1 text-[10px] font-medium tracking-tight text-white/90 whitespace-nowrap drop-shadow transition-opacity duration-200 ${
                      isBloomed ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    {anchor.app.label}
                  </span>
                </button>
              );
            })}

          {/* Continuous Shared-Element Dust Morph Layer:
              Mounted ONLY during active Press & Hold bloom and reverse-collapse.
              Zero idle circles/blobs exist outside the orb's original WebGL dust cloud. */}
          {showMorphLayer &&
            contextSatellites.map((sat, idx) => {
              const origin = capturedOrigins[idx] ?? { x: 0, y: -32 };
              const isSnapped = isBloomed && snappedTarget?.id === sat.id;

              return (
                <div
                  key={sat.id}
                  ref={(el) => {
                    pillRootRefs.current[idx] = el;
                  }}
                  data-testid={`aura-context-satellite-${sat.contextType}`}
                  data-app-id={sat.app.id}
                  data-bloomed={isBloomed ? 'true' : 'false'}
                  data-morph-phase={morphPhase}
                  data-snapped={isSnapped ? 'true' : 'false'}
                  data-origin-x={origin.x.toFixed(1)}
                  data-origin-y={origin.y.toFixed(1)}
                  data-target-x={sat.x.toFixed(1)}
                  data-target-y={sat.y.toFixed(1)}
                  aria-label={`${sat.contextLabel}: ${sat.app.label}`}
                  className="absolute left-1/2 top-1/2 pointer-events-none z-[24] flex flex-col items-center"
                  style={{
                    transform: `translate(calc(-50% + ${origin.x.toFixed(1)}px), calc(-50% + ${origin.y.toFixed(1)}px))`,
                  }}
                >
                  {/* Shared-Element Morph Body: 3px glowing dust speck -> 48px frosted-glass app pill */}
                  <div
                    ref={(el) => {
                      pillBodyRefs.current[idx] = el;
                    }}
                    className={`relative flex items-center justify-center border backdrop-blur-xl transition-transform duration-150 ${
                      isSnapped
                        ? 'scale-[1.14] ring-2 ring-cyan-200/85 shadow-[0_0_26px_rgba(103,232,249,0.55)]'
                        : 'scale-100'
                    }`}
                    style={{
                      width: `${AURA_SPECK_SIZE_PX}px`,
                      height: `${AURA_SPECK_SIZE_PX}px`,
                      borderRadius: `${AURA_SPECK_SIZE_PX * 0.5}px`,
                      backgroundColor: 'rgba(12, 18, 32, 0)',
                      borderColor: 'rgba(255, 255, 255, 0)',
                    }}
                  >
                    {/* Luminous 3px dust speck core (visible at progress ≈ 0, fades out as glass expands) */}
                    <span
                      ref={(el) => {
                        pillCoreRefs.current[idx] = el;
                      }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full"
                      style={{
                        background: `radial-gradient(circle, ${auraCore} 22%, ${withAlpha(auraPrimary, 0.92)} 72%, ${withAlpha(auraSecondary, 0)} 100%)`,
                        boxShadow: `0 0 7px ${withAlpha(auraPrimary, 0.92)}`,
                        opacity: 1,
                      }}
                    />

                    {/* Crisp App Icon inside the 48px frosted-glass app pill */}
                    <span
                      ref={(el) => {
                        pillIconRefs.current[idx] = el;
                      }}
                      className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center"
                      style={{
                        backgroundColor: sat.app.accentBg,
                        color: sat.app.accentFg,
                        opacity: 0,
                        transform: 'scale(0.35)',
                      }}
                    >
                      {isNativeShell() ? <AppIconGlyph app={sat.app} size={32} /> : renderLucideAppIcon(sat.app.iconName, 16, sat.app.accentFg)}
                    </span>
                  </div>

                  {/* Subtle Context Micro-Caption anchored cleanly above the 48px pill without touching inner anchors */}
                  <div
                    ref={(el) => {
                      pillLabelRefs.current[idx] = el;
                    }}
                    className="absolute bottom-full left-1/2 mb-1.5 text-center leading-tight pointer-events-none"
                    style={{ opacity: 0, transform: 'translate(-50%, -4px)' }}
                  >
                    <div className="text-[9.5px] font-semibold text-cyan-200 whitespace-nowrap drop-shadow">
                      {sat.contextLabel}
                    </div>
                    <div className="text-[10px] max-w-[92px] truncate text-white/85 drop-shadow">
                      {sat.app.label}
                    </div>
                  </div>
                </div>
              );
            })}

          {/* Floating Frosted-Glass 3-Word AI Action Pill Above Thumb During Magnetic Snap */}
          {isBloomed && snappedTarget && (
            <div
              data-testid="aura-action-pill"
              className="absolute left-1/2 top-1/2 z-[32] pointer-events-none transition-transform duration-100 ease-out"
              style={{
                transform: `translate(calc(-50% + ${pillX.toFixed(1)}px), calc(-50% + ${pillY.toFixed(1)}px))`,
              }}
            >
              <div
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0C1628]/88 backdrop-blur-xl border whitespace-nowrap"
                style={{
                  borderColor: withAlpha(auraPrimary, 0.68),
                  boxShadow: `0 10px 28px rgba(0,0,0,0.55), 0 0 20px ${withAlpha(auraPrimary, 0.34)}`,
                }}
              >
                <Sparkles size={11} style={{ color: auraCore }} className="shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-semibold tracking-tight text-white">
                  {snappedTarget.actionPill}
                  {snappedTarget.kind==='satellite' && <span className="block text-center text-[10px] max-w-[210px] truncate text-cyan-100 font-normal">
                    {snappedTarget.label}{snappedTarget.subtitle && snappedTarget.subtitle!==snappedTarget.label ? ' · '+snappedTarget.subtitle : ''}
                  </span>}
                </span>
              </div>
            </div>
          )}

          {/* Compact 'RIGHT NOW' Infomatic Brief Popover (Single Tap on AURA — Floating Directly Above Orb) */}
          {briefOpen && !isBloomed && (
            <div
              role="dialog"
              aria-label="Kinto Aura Right Now Brief"
              data-testid="aura-brief-popover"
              style={{ maxHeight: isTopPlacement ? 'calc(100dvh - 210px)' :
                config.artifactPlacement === 'center' ? 'calc(50dvh - 100px)' : 'calc(100dvh - 225px)',
                overflowY: 'auto' }}
              onClick={(e) => e.stopPropagation()}
              className={`absolute left-1/2 -translate-x-1/2 z-[30] w-[312px] max-w-[calc(100vw-32px)] pointer-events-auto rounded-2xl bg-[#0B101C]/88 backdrop-blur-xl border border-white/18 shadow-[0_24px_56px_rgba(0,0,0,0.68)] p-3.5 text-left ${
                isTopPlacement ? 'top-[calc(100%+12px)]' : 'bottom-[calc(100%+14px)]'
              }`}
            >
              {/* Sleek Header: RIGHT NOW + Compact Free / Pro Preview Pill Toggle */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div
                  className="text-[11px] font-semibold tracking-[0.14em] text-white/90"
                  data-testid="aura-brief-header"
                >
                  {briefSummary.headerLabel}
                </div>

                <div
                  role="group"
                  aria-label="Preview tier toggle"
                  className="inline-flex items-center p-0.5 rounded-full bg-black/50 border border-white/12 shrink-0"
                >
                  <button
                    type="button"
                    data-testid="aura-shield-toggle-free"
                    aria-pressed={shieldTier === 'free'}
                    onClick={() => {
                      triggerTactileFeedback('tick', config.hapticsEnabled);
                      onSetShieldTier('free');
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      shieldTier === 'free'
                        ? 'bg-white text-[#0B101C]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Free
                  </button>
                  <button
                    type="button"
                    data-testid="aura-shield-toggle-pro"
                    aria-pressed={shieldTier === 'pro'}
                    onClick={() => {
                      triggerTactileFeedback('tick', config.hapticsEnabled);
                      onSetShieldTier('pro');
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      shieldTier === 'pro'
                        ? 'bg-cyan-300 text-[#07131E]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Pro
                  </button>
                </div>
              </div>

              {/* Solicitation Shield Bar */}
              <div
                className={`mt-2.5 rounded-xl p-2.5 border transition-colors ${
                  shieldTier === 'pro'
                    ? 'bg-cyan-400/10 border-cyan-300/32'
                    : 'bg-white/[0.05] border-white/10'
                }`}
              >
                <div
                  className="text-[11px] font-medium text-white leading-snug"
                  data-testid="aura-shield-badge"
                >
                  {briefSummary.shieldBadgeText}
                </div>

                {shieldTier === 'free' ? (
                  <button
                    type="button"
                    data-testid="aura-deep-shield-locked"
                    onClick={() => {
                      triggerTactileFeedback('tick', config.hapticsEnabled);
                      onSetShieldTier('pro');
                    }}
                    className="mt-2 w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-left transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-slate-400 min-w-0 truncate">
                      <Lock size={11} className="text-slate-400 shrink-0" aria-hidden="true" />
                      <span className="truncate">{briefSummary.deepShieldLabel}</span>
                    </span>
                    <span className="text-[9.5px] font-semibold text-slate-400 shrink-0">
                      Pro
                    </span>
                  </button>
                ) : (
                  <div className="mt-2 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="aura-pro-digest-btn"
                        aria-expanded={digestOpen}
                        onClick={() => {
                          triggerTactileFeedback('tick', config.hapticsEnabled);
                          setDigestOpen((prev) => !prev);
                        }}
                        className="flex-1 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-300/18 hover:bg-cyan-300/28 border border-cyan-200/35 text-[10.5px] font-semibold text-cyan-100 transition-colors"
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Sparkles size={11} className="text-cyan-200 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {digestOpen
                              ? 'Hide AI Digest'
                              : `1-Tap AI Digest (${briefSummary.silencedDigest.length} silenced)`}
                          </span>
                        </span>
                        {digestOpen ? (
                          <ChevronUp size={12} className="shrink-0 text-cyan-200" aria-hidden="true" />
                        ) : (
                          <ChevronDown size={12} className="shrink-0 text-cyan-200" aria-hidden="true" />
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid="aura-pro-batch-clean-btn"
                        onClick={() => {
                          triggerTactileFeedback('confirm', config.hapticsEnabled);
                          const next = !cleanedOutreach;
                          onToggleCleanedOutreach();
                          const total = briefSummary.silencedDigest.length;
                          onBriefNotice?.(
                            next
                              ? `Batch cleaned ${total} silenced texts`
                              : `Restored ${total} silenced texts to shield log`
                          );
                        }}
                        className={`px-2 py-1.5 rounded-lg border text-[10px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                          cleanedOutreach
                            ? 'bg-emerald-400/20 border-emerald-300/40 text-emerald-200'
                            : 'bg-white/8 hover:bg-white/16 border-white/15 text-white'
                        }`}
                      >
                        {cleanedOutreach ? (
                          <>
                            <Check size={11} aria-hidden="true" />
                            <span>Cleaned</span>
                          </>
                        ) : (
                          <>
                            <Trash2 size={11} aria-hidden="true" />
                            <span>Clean</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Compact Pro controls */}
                  </div>
                )}
              </div>

              {/* Body: Either 1-Tap Pro AI Digest OR the 3 AI-Parsed 'Right-Now' Priority Items (keeps card compact above Orb) */}
              {shieldTier === 'pro' && digestOpen ? (
                <div
                  data-testid="aura-pro-digest-panel"
                  className="mt-2.5 rounded-xl bg-black/45 border border-cyan-300/20 divide-y divide-white/8 max-h-[186px] overflow-y-auto sensu-scroll"
                >
                  {briefSummary.silencedDigest.map((entry) => (
                    <div key={entry.id} className="px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="font-semibold text-white/95 truncate">
                          {entry.sender}
                        </span>
                        <span className="text-slate-400 shrink-0 tabular-nums text-[9.5px]">
                          {entry.category} · {entry.timeLabel}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-300 leading-snug mt-0.5">
                        {entry.summary}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-2.5 space-y-1.5" data-testid="aura-brief-items">
                  {briefSummary.priorityItems.length === 0 ? (
                    <div className="px-3 py-3 rounded-xl bg-white/[0.04] border border-white/8 text-[11px] text-slate-300 text-center">
                      All clear right now — no urgent items waiting.
                    </div>
                  ) : (
                    briefSummary.priorityItems.map((item) => {
                      const targetApp = item.sourcePackage ? apps.find(a => a.packageName === item.sourcePackage) : appsById.get(item.appId);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`aura-brief-item-${item.id}`}
                          onClick={() => {
                            onSetBriefOpen(false);
                            triggerTactileFeedback('confirm', config.hapticsEnabled);
                            if (onOpenBriefItem) {
                              onOpenBriefItem(item);
                              return;
                            }
                            onBriefNotice?.(item.actionToast);
                            if (targetApp) {
                              onLaunchApp(targetApp);
                            }
                          }}
                          className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/8 text-left transition-colors"
                        >
                          <span
                            className="text-[14px] leading-none mt-0.5 shrink-0 select-none"
                            aria-hidden="true"
                          >
                            {targetApp && isNativeShell() ? <AppIconGlyph app={targetApp} size={22} /> : item.emoji}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11.5px] font-semibold text-white leading-snug truncate">
                              {item.title}
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-0.5 text-[10px] text-slate-300">
                              <span className="truncate">{item.summary}</span>
                              <span className="text-cyan-200/80 shrink-0 tabular-nums">
                                {item.timeLabel}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {/* Subtle Pointer Caret Anchored Toward the Orb */}
              <div
                className={`absolute left-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-[#0B101C]/90 border-white/18 ${
                  isTopPlacement
                    ? '-top-[5px] border-l border-t'
                    : '-bottom-[5px] border-r border-b'
                }`}
                aria-hidden="true"
              />
            </div>
          )}

          {/* Draggable / Tappable 3D Three.js Opalescent Orb (Sole Polished Form)
              Keeps scale=1.0 during initial touch-down so frozen 3px dust handoff aligns at 0.0px */}
          <div
            role="button"
            tabIndex={0}
            data-testid="aura-orb-trigger"
            data-bloomed={isBloomed ? 'true' : 'false'}
            data-morph-phase={morphPhase}
            aria-label="Kinto Aura — tap for brief, press and hold to bloom orbital anchors"
            onPointerDown={handleOrbPointerDown}
            onPointerMove={handleOrbPointerMove}
            onPointerUp={handleOrbPointerUp}
            onPointerCancel={cancelToIdleImmediately}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerTactileFeedback('tick', config.hapticsEnabled);
                onSetBriefOpen(!briefOpen);
              }
            }}
            className={`relative z-[26] w-[112px] h-[112px] rounded-full pointer-events-auto select-none touch-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-cyan-200/80 ${
              isBloomed
                ? 'transition-transform duration-75 ease-out'
                : 'transition-transform duration-280 ease-[cubic-bezier(0.22,1,0.36,1)]'
            }`}
            style={{
              transform: `translate3d(${dragOffset.x.toFixed(1)}px, ${dragOffset.y.toFixed(1)}px, 0) scale(${
                isBloomed ? (snappedTarget ? 0.62 : 0.84) : 1
              })`,
            }}
          >
            <SensuAiArtifact
              ref={artifactRef}
              morphology="caustic-veil"
              palette={config.artifactPalette}
              cognitiveState={cognitiveState}
              fluidity={config.artifactFluidity}
              starDensity={config.artifactStarDensity}
              contextReadyCount={contextSatellites.length}
              interactive={true}
              externalPointerControl={true}
              ariaLabel="Kinto Aura Opalescent Orb"
              testId="home-ai-artifact"
              className="w-full h-full pointer-events-none"
            />
          </div>
        </div>
      </div>
    </>
  );
}
