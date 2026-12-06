import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  type ArtifactCognitiveState,
  type ArtifactMorphology,
  type ArtifactPaletteMode,
  getCognitiveStatePhysics,
  getMorphologyIndex,
  sampleArtifactColors,
  sampleThemeAuraColors,
} from '../utils/artifactConfig';
import type { Point2D } from '../utils/auraDustMorph';
import {
  createAuraThreeController,
  type AuraFrameUniforms,
  type AuraThreeController,
} from '../utils/auraThreeScene';

export type ContextDustPhase = 'orbiting' | 'frozen' | 'morphed';

export interface SensuAiArtifactHandle {
  setContextDustPhase: (phase: ContextDustPhase) => void;
  getContextSpeckOffsets: (count?: number) => Point2D[];
}

interface SensuAiArtifactProps {
  morphology?: ArtifactMorphology;
  palette: ArtifactPaletteMode;
  themeAuraPalette?: [string, string, string];
  cognitiveState: ArtifactCognitiveState;
  fluidity?: number; // 0.5 .. 1.6
  starDensity?: number; // 0 .. 1.0
  contextReadyCount?: number; // 0 = ambient only; 1..3 = highlight N existing dust specks
  backdropTone?: 'dark' | 'light';
  interactive?: boolean;
  externalPointerControl?: boolean;
  onTap?: () => void;
  className?: string;
  ariaLabel?: string;
  testId?: string;
}

export const SensuAiArtifact = forwardRef<SensuAiArtifactHandle, SensuAiArtifactProps>(
  function SensuAiArtifact(
    {
      morphology = 'caustic-veil',
      palette,
      themeAuraPalette,
      cognitiveState,
      fluidity = 1.0,
      starDensity = 0.72,
      contextReadyCount = 0,
      backdropTone = 'dark',
      interactive = true,
      externalPointerControl = false,
      onTap,
      className = '',
      ariaLabel = 'Kinto Aura Opalescent Orb',
      testId = 'sensu-ai-artifact',
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const controllerRef = useRef<AuraThreeController | null>(null);
    const contextPhaseRef = useRef<ContextDustPhase>('orbiting');
    const propsRef = useRef({
      morphology,
      palette,
      themeAuraPalette,
      cognitiveState,
      fluidity,
      starDensity,
      contextReadyCount,
      backdropTone,
    });
    propsRef.current = {
      morphology,
      palette,
      themeAuraPalette,
      cognitiveState,
      fluidity,
      starDensity,
      contextReadyCount,
      backdropTone,
    };

    const pointerRef = useRef({
      targetX: 0,
      targetY: 0,
      x: 0,
      y: 0,
      activeTarget: 0,
      active: 0,
      downX: 0,
      downY: 0,
      downTime: 0,
    });

    useImperativeHandle(
      ref,
      () => ({
        setContextDustPhase: (phase: ContextDustPhase) => {
          contextPhaseRef.current = phase;
        },
        getContextSpeckOffsets: (count?: number) => {
          const n = count ?? propsRef.current.contextReadyCount;
          return controllerRef.current?.getContextSpeckOffsets(n) ?? [];
        },
      }),
      []
    );

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const controller = createAuraThreeController(container);
      if (!controller) return;
      controllerRef.current = controller;

      let disposed = false;
      let cancelScheduled: (() => void) | null = null;

      const syncSize = () => {
        const rect = container.getBoundingClientRect();
        if (rect.width >= 10 && rect.height >= 10) {
          controller.resize(rect.width, rect.height);
        }
      };

      syncSize();
      const ro = new ResizeObserver(syncSize);
      ro.observe(container);

      let simTime = 2.4;
      let contextSimTime = 2.4;
      let lastTs = performance.now();
      let smoothDisp = 1.0;
      let smoothBright = 1.0;
      let smoothBreathe = 1.0;
      let smoothAudio = 0.0;
      let smoothOpal =
        !propsRef.current.themeAuraPalette && propsRef.current.palette === 'opal-pearl' ? 1.0 : 0.0;

      // Pre-allocated uniform state object (zero per-frame allocations)
      const frameUniforms: AuraFrameUniforms = {
        time: simTime,
        contextTime: contextSimTime,
        contextReadyCount: propsRef.current.contextReadyCount,
        contextHidden: 0.0,
        morph: getMorphologyIndex(propsRef.current.morphology),
        fluidity: propsRef.current.fluidity,
        starDensity: propsRef.current.starDensity,
        dispersion: 1.0,
        brightness: 1.0,
        breathe: 1.0,
        audioPulse: 0.0,
        opalBlend: smoothOpal,
        lightBackdrop: propsRef.current.backdropTone === 'light' ? 1.0 : 0.0,
        pointerX: 0,
        pointerY: 0,
        pointerActive: 0,
        primary: { r: 0.66, g: 0.92, b: 1.0 },
        secondary: { r: 0.88, g: 0.78, b: 0.98 },
        highlight: { r: 0.98, g: 0.99, b: 1.0 },
        starColor: { r: 1.0, g: 0.96, b: 0.92 },
      };

      const tick = () => {
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min(0.08, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        const cur = propsRef.current;
        const phys = getCognitiveStatePhysics(cur.cognitiveState);
        const motionMul = prefersReducedMotion ? 0.14 : 1.0;

        const step = dt * phys.speed * motionMul;
        simTime += step;

        // Pause ONLY the N context-bound dust specks on touch-down & during shared-element morph;
        // resume smoothly from the exact paused orbital angle once reverse-morph finishes.
        const dustPhase = contextPhaseRef.current;
        if (dustPhase === 'orbiting') {
          contextSimTime += step;
        }

        const k = Math.min(1, dt * 6.0);
        smoothDisp += (phys.dispersion - smoothDisp) * k;
        smoothBright += (phys.brightness - smoothBright) * k;
        smoothBreathe += (phys.breatheScale - smoothBreathe) * k;

        const targetOpal = cur.themeAuraPalette
          ? 0.0
          : cur.palette === 'opal-pearl'
            ? 1.0
            : 0.0;
        smoothOpal += (targetOpal - smoothOpal) * Math.min(1, dt * 14.0);

        const targetAudio =
          cur.cognitiveState === 'listening'
            ? 0.45 * (0.5 + 0.5 * Math.sin(simTime * 5.2))
            : cur.cognitiveState === 'responding'
              ? 0.65 * (0.5 + 0.5 * Math.sin(simTime * 3.8))
              : cur.cognitiveState === 'thinking'
                ? 0.38 * (0.5 + 0.5 * Math.sin(simTime * 6.5))
                : 0;
        smoothAudio += (targetAudio - smoothAudio) * k;

        const ptr = pointerRef.current;
        ptr.x += (ptr.targetX - ptr.x) * Math.min(1, dt * 8.0);
        ptr.y += (ptr.targetY - ptr.y) * Math.min(1, dt * 8.0);
        ptr.active += (ptr.activeTarget - ptr.active) * Math.min(1, dt * 5.5);

        const colors = cur.themeAuraPalette
          ? sampleThemeAuraColors(cur.themeAuraPalette, simTime * 1.25)
          : sampleArtifactColors(cur.palette, simTime * 1.25);

        frameUniforms.time = simTime;
        frameUniforms.contextTime = contextSimTime;
        frameUniforms.contextReadyCount = cur.contextReadyCount;
        frameUniforms.contextHidden = dustPhase === 'morphed' ? 1.0 : 0.0;
        frameUniforms.morph = getMorphologyIndex(cur.morphology);
        frameUniforms.fluidity = cur.fluidity;
        frameUniforms.starDensity = cur.starDensity;
        frameUniforms.dispersion = smoothDisp;
        frameUniforms.brightness = smoothBright;
        frameUniforms.breathe = smoothBreathe;
        frameUniforms.audioPulse = smoothAudio;
        frameUniforms.opalBlend = smoothOpal;
        frameUniforms.lightBackdrop = cur.backdropTone === 'light' ? 1.0 : 0.0;
        frameUniforms.pointerX = ptr.x;
        frameUniforms.pointerY = ptr.y;
        frameUniforms.pointerActive = ptr.active;
        frameUniforms.primary = colors.primary;
        frameUniforms.secondary = colors.secondary;
        frameUniforms.highlight = colors.highlight;
        frameUniforms.starColor = colors.starColor;

        controller.render(frameUniforms, dt);

        if (!disposed) {
          cancelScheduled = controller.scheduleNext(tick);
        }
      };

      // Draw initial frame immediately so first paint is populated without blank delay
      tick();

      return () => {
        disposed = true;
        controllerRef.current = null;
        if (cancelScheduled) cancelScheduled();
        ro.disconnect();
        controller.dispose();
      };
    }, []);

    const updatePointer = (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const minDim = Math.min(rect.width, rect.height);
      pointerRef.current.targetX = ((e.clientX - rect.left - rect.width / 2) / minDim) * 2.0;
      pointerRef.current.targetY = -((e.clientY - rect.top - rect.height / 2) / minDim) * 2.0;
      pointerRef.current.activeTarget = 1;
    };

    const handleInternalTap = interactive && !externalPointerControl;

    return (
      <div
        ref={containerRef}
        role={handleInternalTap && onTap ? 'button' : 'img'}
        tabIndex={handleInternalTap && onTap ? 0 : undefined}
        aria-label={ariaLabel}
        data-testid={testId}
        data-morphology={morphology}
        data-palette={palette}
        data-aura-primary={themeAuraPalette?.[0] ?? ''}
        data-aura-secondary={themeAuraPalette?.[1] ?? ''}
        data-aura-core={themeAuraPalette?.[2] ?? ''}
        data-cognitive-state={cognitiveState}
        data-context-ready={contextReadyCount}
        onPointerMove={interactive ? updatePointer : undefined}
        onPointerDown={
          handleInternalTap
            ? (e) => {
                e.stopPropagation();
                updatePointer(e);
                pointerRef.current.downX = e.clientX;
                pointerRef.current.downY = e.clientY;
                pointerRef.current.downTime = performance.now();
              }
            : undefined
        }
        onPointerUp={
          handleInternalTap
            ? (e) => {
                e.stopPropagation();
                const dist = Math.hypot(
                  e.clientX - pointerRef.current.downX,
                  e.clientY - pointerRef.current.downY
                );
                const dt = performance.now() - pointerRef.current.downTime;
                if (onTap && dist < 14 && dt < 450) {
                  onTap();
                }
              }
            : undefined
        }
        onPointerLeave={
          interactive
            ? () => {
                pointerRef.current.activeTarget = 0;
              }
            : undefined
        }
        onKeyDown={
          handleInternalTap && onTap
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onTap();
                }
              }
            : undefined
        }
        className={`block relative select-none touch-none ${
          handleInternalTap && onTap
            ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-white/70 rounded-full'
            : ''
        } ${className}`}
      />
    );
  }
);
