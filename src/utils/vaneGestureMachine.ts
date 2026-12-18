import {
  isFastPassThroughVelocity,
  VANE_ARM_SLOW_VELOCITY_PX_PER_MS,
} from './vaneQuickActions';

export type VaneGestureSliceKind = 'sub-ring' | 'app' | 'other';
export type VaneSubRingId = import('./slicesArchitect').SubRingSourceId;

/** Quiet-window duration (ms) confirming a fast pointer has genuinely stopped inside an app slice */
export const VANE_VELOCITY_SETTLE_MS = 48;

/**
 * 140ms Exit Grace Debounce for open nested sub-rings:
 * Prevents accidental collapse when the thumb briefly slips outside the expanded sub-ring zone.
 */
export const SUB_RING_EXIT_GRACE_MS = 140;

export interface SubRingExitGraceState {
  exitStartedAtMs: number | null;
}

export interface SubRingExitGraceResult {
  nextState: SubRingExitGraceState;
  action: 'keep-open' | 'start-grace' | 'collapse';
  remainingMs: number;
}

/**
 * Pure deterministic evaluator for nested sub-ring 140ms exit grace debounce.
 */
export function evaluateSubRingExitGrace(
  state: SubRingExitGraceState,
  params: {
    hasOpenSubRing: boolean;
    insideSubRingOrParent: boolean;
    inDeadZone: boolean;
    nowMs: number;
    graceMs?: number;
  }
): SubRingExitGraceResult {
  const {
    hasOpenSubRing,
    insideSubRingOrParent,
    inDeadZone,
    nowMs,
    graceMs = SUB_RING_EXIT_GRACE_MS,
  } = params;

  if (!hasOpenSubRing) {
    return { nextState: { exitStartedAtMs: null }, action: 'keep-open', remainingMs: 0 };
  }
  if (inDeadZone) {
    return { nextState: { exitStartedAtMs: null }, action: 'collapse', remainingMs: 0 };
  }
  if (insideSubRingOrParent) {
    return { nextState: { exitStartedAtMs: null }, action: 'keep-open', remainingMs: 0 };
  }

  if (state.exitStartedAtMs === null) {
    return {
      nextState: { exitStartedAtMs: nowMs },
      action: 'start-grace',
      remainingMs: graceMs,
    };
  }

  const elapsed = Math.max(0, nowMs - state.exitStartedAtMs);
  if (elapsed >= graceMs) {
    return { nextState: { exitStartedAtMs: null }, action: 'collapse', remainingMs: 0 };
  }

  return {
    nextState: state,
    action: 'start-grace',
    remainingMs: Math.max(0, graceMs - elapsed),
  };
}

/**
 * Single global gesture state for Vane (zero bleed-over across slices).
 * Whenever activeSliceId changes or the pointer leaves the pie, all timers are cleared,
 * isArmedForPush resets to false, and dwellProgress resets to 0.
 */
export interface VaneGestureState {
  activeSliceId: string | null;
  hoverStartTime: number | null;
  isArmedForPush: boolean;
  dwellProgress: number;
  sliceKind: VaneGestureSliceKind | null;
  ring: 'ring1' | 'ring2' | null;
  sliceIndex: number | null;
  subRingId: VaneSubRingId | null;
  lastFastMotionTime: number | null;
}

export interface VaneGestureStepInput {
  nowMs: number;
  /** Canonical unique ID of the slice currently under the pointer (e.g. 'ring1:slice-work'), or null outside/dead-zone/slider */
  targetSliceId: string | null;
  targetKind: VaneGestureSliceKind | null;
  targetRing: 'ring1' | 'ring2' | null;
  targetIndex: number | null;
  targetSubRingId: VaneSubRingId | null;
  /** Instantaneous or smoothed pointer velocity in px/ms */
  velocityPxPerMs: number;
  /** User-configured Sub-Ring Dwell Delay (300ms–1500ms, default 750ms) */
  subRingDwellMs: number;
  /** User-configured Quick-Action Push Sensitivity micro-pause (140ms / 220ms / 340ms) */
  quickActionArmMs: number;
  /**
   * True ONLY when state.isArmedForPush is true for an individual app AND the pointer is
   * actively pushing outward within that exact armed app's narrow angular corridor.
   */
  inArmedPushCorridor: boolean;
  /**
   * True ONLY when state.isArmedForPush is true AND the pointer has crossed that armed app's
   * outer radial threshold along its angular corridor.
   */
  crossedOverPullThreshold: boolean;
  /** True when the sub-ring for targetSliceId is already open (no need to re-dwell it) */
  subRingAlreadyOpen?: boolean;
}

export type VaneGestureEvent =
  | {
      type: 'open-sub-ring';
      sliceId: string;
      sliceIndex: number;
      subRingId: VaneSubRingId;
    }
  | {
      type: 'armed-for-push';
      sliceId: string;
      ring: 'ring1' | 'ring2';
      sliceIndex: number;
    }
  | {
      type: 'trigger-quick-actions';
      sliceId: string;
      ring: 'ring1' | 'ring2';
      sliceIndex: number;
    };

export interface VaneGestureTransition {
  nextState: VaneGestureState;
  event: VaneGestureEvent | null;
  /** True whenever any existing setTimeout / requestAnimationFrame loop MUST be cancelled immediately */
  shouldCancelTimers: boolean;
  /** True when a single active rAF timer should be running for the current activeSliceId */
  needsActiveTimer: boolean;
}

export function createInitialVaneGestureState(): VaneGestureState {
  return {
    activeSliceId: null,
    hoverStartTime: null,
    isArmedForPush: false,
    dwellProgress: 0,
    sliceKind: null,
    ring: null,
    sliceIndex: null,
    subRingId: null,
    lastFastMotionTime: null,
  };
}

export function resetVaneGestureState(): VaneGestureState {
  return createInitialVaneGestureState();
}

export function makeVaneSliceKey(
  ring: 'ring1' | 'ring2',
  sliceId: string
): string {
  return `${ring}:${sliceId}`;
}

function isVelocityAboveArmCeiling(velocityPxPerMs: number): boolean {
  return (
    isFastPassThroughVelocity(velocityPxPerMs) ||
    velocityPxPerMs > VANE_ARM_SLOW_VELOCITY_PX_PER_MS
  );
}

/**
 * Pure deterministic pointer transition for Vane's single-active-timer gesture state machine.
 */
export function stepVaneGestureState(
  state: VaneGestureState,
  input: VaneGestureStepInput
): VaneGestureTransition {
  const {
    nowMs,
    targetSliceId,
    targetKind,
    targetRing,
    targetIndex,
    targetSubRingId,
    velocityPxPerMs,
    subRingDwellMs,
    quickActionArmMs,
    inArmedPushCorridor,
    crossedOverPullThreshold,
    subRingAlreadyOpen = false,
  } = input;

  // 1. ARMED RADIAL OVER-PULL CHECK (Strictly for an already-armed individual app slice)
  // Quick Actions can ONLY open when isArmedForPush is ALREADY true AND the user pushes outward
  // past that exact slice's outer radial threshold within its narrow angular corridor.
  if (
    state.isArmedForPush &&
    state.sliceKind === 'app' &&
    state.activeSliceId !== null &&
    state.ring !== null &&
    state.sliceIndex !== null
  ) {
    if (crossedOverPullThreshold && inArmedPushCorridor) {
      return {
        nextState: resetVaneGestureState(),
        event: {
          type: 'trigger-quick-actions',
          sliceId: state.activeSliceId,
          ring: state.ring,
          sliceIndex: state.sliceIndex,
        },
        shouldCancelTimers: true,
        needsActiveTimer: false,
      };
    }

    // While pushing radially outward from an armed app across its rim toward the threshold arc
    // (before crossing into a different slice or leaving its angular corridor), preserve the armed lock.
    if (inArmedPushCorridor && (targetSliceId === state.activeSliceId || targetSliceId === null)) {
      return {
        nextState: state,
        event: null,
        shouldCancelTimers: false,
        needsActiveTimer: false,
      };
    }
  }

  // 2. ZERO BLEED-OVER ON SLICE CHANGE OR LEAVING THE PIE
  // Whenever activeSliceId changes (including leaving to null / dead-zone / slider / outside),
  // immediately cancel all timers, reset isArmedForPush = false, and reset dwellProgress = 0.
  if (targetSliceId !== state.activeSliceId) {
    if (targetSliceId === null || targetKind === null || targetRing === null || targetIndex === null) {
      return {
        nextState: resetVaneGestureState(),
        event: null,
        shouldCancelTimers: true,
        needsActiveTimer: false,
      };
    }

    // Entered a Sub-Ring / Folder slice (Apps, Work Ring, Media Ring, Recents):
    // Never opens immediately; starts dwell timer from 0 strictly for subRingDwellMs.
    if (targetKind === 'sub-ring' && targetSubRingId !== null) {
      if (subRingAlreadyOpen) {
        return {
          nextState: {
            activeSliceId: targetSliceId,
            hoverStartTime: null,
            isArmedForPush: false,
            dwellProgress: 0,
            sliceKind: 'sub-ring',
            ring: targetRing,
            sliceIndex: targetIndex,
            subRingId: targetSubRingId,
            lastFastMotionTime: null,
          },
          event: null,
          shouldCancelTimers: true,
          needsActiveTimer: false,
        };
      }

      return {
        nextState: {
          activeSliceId: targetSliceId,
          hoverStartTime: nowMs,
          isArmedForPush: false,
          dwellProgress: 0,
          sliceKind: 'sub-ring',
          ring: targetRing,
          sliceIndex: targetIndex,
          subRingId: targetSubRingId,
          lastFastMotionTime: null,
        },
        event: null,
        shouldCancelTimers: true,
        needsActiveTimer: true,
      };
    }

    // Entered an Individual App slice:
    // Enforce Velocity Gate immediately — fast pass-through swipes NEVER start arming!
    if (targetKind === 'app') {
      const fast = isVelocityAboveArmCeiling(velocityPxPerMs);
      return {
        nextState: {
          activeSliceId: targetSliceId,
          hoverStartTime: fast ? null : nowMs,
          isArmedForPush: false,
          dwellProgress: 0,
          sliceKind: 'app',
          ring: targetRing,
          sliceIndex: targetIndex,
          subRingId: null,
          lastFastMotionTime: fast ? nowMs : null,
        },
        event: null,
        shouldCancelTimers: true,
        needsActiveTimer: true,
      };
    }

    // Entered any other slice (System Nav, AURA Smart, Shizuku Toggle):
    return {
      nextState: {
        activeSliceId: targetSliceId,
        hoverStartTime: nowMs,
        isArmedForPush: false,
        dwellProgress: 0,
        sliceKind: 'other',
        ring: targetRing,
        sliceIndex: targetIndex,
        subRingId: null,
        lastFastMotionTime: null,
      },
      event: null,
      shouldCancelTimers: true,
      needsActiveTimer: false,
    };
  }

  // 3. CONTINUOUS RESIDENCE INSIDE THE EXACT SAME SLICE
  if (state.activeSliceId === null) {
    return {
      nextState: state,
      event: null,
      shouldCancelTimers: false,
      needsActiveTimer: false,
    };
  }

  // 3a. Sub-Ring / Folder slice: strictly require continuous residence for full subRingDwellMs
  if (state.sliceKind === 'sub-ring' && state.subRingId !== null && state.sliceIndex !== null) {
    if (subRingAlreadyOpen) {
      return {
        nextState: { ...state, hoverStartTime: null, dwellProgress: 0, isArmedForPush: false },
        event: null,
        shouldCancelTimers: true,
        needsActiveTimer: false,
      };
    }

    const startTime = state.hoverStartTime ?? nowMs;
    const safeDwellMs = Math.max(50, subRingDwellMs);
    const elapsed = Math.max(0, nowMs - startTime);
    const progress = Math.min(1, elapsed / safeDwellMs);

    if (progress >= 1) {
      return {
        nextState: {
          ...state,
          hoverStartTime: null,
          dwellProgress: 1,
          isArmedForPush: false,
        },
        event: {
          type: 'open-sub-ring',
          sliceId: state.activeSliceId,
          sliceIndex: state.sliceIndex,
          subRingId: state.subRingId,
        },
        shouldCancelTimers: true,
        needsActiveTimer: false,
      };
    }

    return {
      nextState: {
        ...state,
        hoverStartTime: startTime,
        dwellProgress: progress,
        isArmedForPush: false,
      },
      event: null,
      shouldCancelTimers: false,
      needsActiveTimer: true,
    };
  }

  // 3b. Individual App slice: Velocity Gate + Micro-Pause Arming (NEVER opens Quick Actions on dwell alone)
  if (state.sliceKind === 'app' && state.ring !== null && state.sliceIndex !== null) {
    if (state.isArmedForPush) {
      // Already armed while still inside this exact slice — stay armed and wait for outward radial push
      return {
        nextState: state,
        event: null,
        shouldCancelTimers: false,
        needsActiveTimer: false,
      };
    }

    // If thumb velocity exceeds ceiling while crossing this slice, reset arming clock completely!
    if (isVelocityAboveArmCeiling(velocityPxPerMs)) {
      return {
        nextState: {
          ...state,
          hoverStartTime: null,
          isArmedForPush: false,
          dwellProgress: 0,
          lastFastMotionTime: nowMs,
        },
        event: null,
        shouldCancelTimers: false,
        needsActiveTimer: true,
      };
    }

    // Velocity is below threshold — start or advance micro-pause clock
    const startTime = state.hoverStartTime ?? nowMs;
    const safeArmMs = Math.max(50, quickActionArmMs);
    const elapsed = Math.max(0, nowMs - startTime);
    const progress = Math.min(1, elapsed / safeArmMs);

    if (elapsed >= safeArmMs) {
      return {
        nextState: {
          ...state,
          hoverStartTime: startTime,
          isArmedForPush: true,
          dwellProgress: 1,
          lastFastMotionTime: null,
        },
        event: {
          type: 'armed-for-push',
          sliceId: state.activeSliceId,
          ring: state.ring,
          sliceIndex: state.sliceIndex,
        },
        shouldCancelTimers: true,
        needsActiveTimer: false,
      };
    }

    return {
      nextState: {
        ...state,
        hoverStartTime: startTime,
        isArmedForPush: false,
        dwellProgress: progress,
        lastFastMotionTime: null,
      },
      event: null,
      shouldCancelTimers: false,
      needsActiveTimer: true,
    };
  }

  return {
    nextState: state,
    event: null,
    shouldCancelTimers: false,
    needsActiveTimer: false,
  };
}

/**
 * Pure frame tick for the single active requestAnimationFrame loop while the pointer
 * rests inside activeSliceId. Verifies activeSliceId matches expectedSliceId so a stale
 * timer callback can NEVER fire on a different slice.
 */
export function tickVaneGestureTimer(params: {
  state: VaneGestureState;
  expectedSliceId: string;
  nowMs: number;
  subRingDwellMs: number;
  quickActionArmMs: number;
}): VaneGestureTransition {
  const { state, expectedSliceId, nowMs, subRingDwellMs, quickActionArmMs } = params;

  // Hard zero bleed-over guard: if slice changed or left pie, abort immediately
  if (state.activeSliceId === null || state.activeSliceId !== expectedSliceId) {
    return {
      nextState: state,
      event: null,
      shouldCancelTimers: true,
      needsActiveTimer: false,
    };
  }

  // If pointer arrived fast on an app slice and has now come to a dead stop inside that exact slice,
  // start the micro-pause arming clock once velocity has settled for VANE_VELOCITY_SETTLE_MS.
  if (
    state.sliceKind === 'app' &&
    !state.isArmedForPush &&
    state.hoverStartTime === null &&
    state.lastFastMotionTime !== null
  ) {
    if (nowMs - state.lastFastMotionTime < VANE_VELOCITY_SETTLE_MS) {
      return {
        nextState: state,
        event: null,
        shouldCancelTimers: false,
        needsActiveTimer: true,
      };
    }
    return {
      nextState: {
        ...state,
        hoverStartTime: nowMs,
        lastFastMotionTime: null,
        dwellProgress: 0,
      },
      event: null,
      shouldCancelTimers: false,
      needsActiveTimer: true,
    };
  }

  if (state.hoverStartTime === null) {
    return {
      nextState: state,
      event: null,
      shouldCancelTimers: true,
      needsActiveTimer: false,
    };
  }

  if (state.sliceKind === 'sub-ring' && state.subRingId !== null && state.sliceIndex !== null) {
    const safeDwellMs = Math.max(50, subRingDwellMs);
    const elapsed = Math.max(0, nowMs - state.hoverStartTime);
    const progress = Math.min(1, elapsed / safeDwellMs);

    if (progress >= 1) {
      return {
        nextState: {
          ...state,
          hoverStartTime: null,
          dwellProgress: 1,
          isArmedForPush: false,
        },
        event: {
          type: 'open-sub-ring',
          sliceId: state.activeSliceId,
          sliceIndex: state.sliceIndex,
          subRingId: state.subRingId,
        },
        shouldCancelTimers: true,
        needsActiveTimer: false,
      };
    }

    return {
      nextState: {
        ...state,
        dwellProgress: progress,
      },
      event: null,
      shouldCancelTimers: false,
      needsActiveTimer: true,
    };
  }

  if (
    state.sliceKind === 'app' &&
    !state.isArmedForPush &&
    state.ring !== null &&
    state.sliceIndex !== null
  ) {
    const safeArmMs = Math.max(50, quickActionArmMs);
    const elapsed = Math.max(0, nowMs - state.hoverStartTime);
    const progress = Math.min(1, elapsed / safeArmMs);

    if (elapsed >= safeArmMs) {
      return {
        nextState: {
          ...state,
          isArmedForPush: true,
          dwellProgress: 1,
        },
        event: {
          type: 'armed-for-push',
          sliceId: state.activeSliceId,
          ring: state.ring,
          sliceIndex: state.sliceIndex,
        },
        shouldCancelTimers: true,
        needsActiveTimer: false,
      };
    }

    return {
      nextState: {
        ...state,
        dwellProgress: progress,
      },
      event: null,
      shouldCancelTimers: false,
      needsActiveTimer: true,
    };
  }

  return {
    nextState: state,
    event: null,
    shouldCancelTimers: true,
    needsActiveTimer: false,
  };
}
