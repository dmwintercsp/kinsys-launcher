import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUB_RING_EXIT_GRACE_MS,
  createInitialVaneGestureState,
  evaluateSubRingExitGrace,
  makeVaneSliceKey,
  stepVaneGestureState,
  tickVaneGestureTimer,
} from './vaneGestureMachine';

test('Zero Bleed-Over: switching slices or leaving pie cancels timers and resets isArmedForPush & dwellProgress', () => {
  let state = createInitialVaneGestureState();

  // Enter Work Ring at t = 1000ms
  const enterWork = stepVaneGestureState(state, {
    nowMs: 1000,
    targetSliceId: makeVaneSliceKey('ring1', 'slice-work'),
    targetKind: 'sub-ring',
    targetRing: 'ring1',
    targetIndex: 3,
    targetSubRingId: 'work',
    velocityPxPerMs: 0.1,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: false,
  });
  state = enterWork.nextState;
  assert.equal(state.activeSliceId, 'ring1:slice-work');
  assert.equal(state.dwellProgress, 0);
  assert.equal(enterWork.event, null);
  assert.equal(enterWork.needsActiveTimer, true);

  // Dwell 600ms (80% of 750ms) — must NOT open yet!
  const midTick = tickVaneGestureTimer({
    state,
    expectedSliceId: 'ring1:slice-work',
    nowMs: 1600,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
  });
  state = midTick.nextState;
  assert.equal(midTick.event, null);
  assert.ok(state.dwellProgress >= 0.79 && state.dwellProgress <= 0.81);

  // Move pointer to Messages before 750ms completes -> immediate timer cancellation & reset!
  const enterMessages = stepVaneGestureState(state, {
    nowMs: 1620,
    targetSliceId: makeVaneSliceKey('ring1', 'slice-messages'),
    targetKind: 'app',
    targetRing: 'ring1',
    targetIndex: 2,
    targetSubRingId: null,
    velocityPxPerMs: 0.1,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: false,
  });
  state = enterMessages.nextState;
  assert.equal(enterMessages.shouldCancelTimers, true);
  assert.equal(state.activeSliceId, 'ring1:slice-messages');
  assert.equal(state.dwellProgress, 0);
  assert.equal(state.isArmedForPush, false);

  // Even if a stale timer callback from Work Ring were invoked at t = 2500ms, it MUST be ignored!
  const staleWorkTick = tickVaneGestureTimer({
    state,
    expectedSliceId: 'ring1:slice-work',
    nowMs: 2500,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
  });
  assert.equal(staleWorkTick.event, null);
  assert.equal(staleWorkTick.shouldCancelTimers, true);

  // Leaving the pie completely resets everything
  const leavePie = stepVaneGestureState(state, {
    nowMs: 1700,
    targetSliceId: null,
    targetKind: null,
    targetRing: null,
    targetIndex: null,
    targetSubRingId: null,
    velocityPxPerMs: 0.05,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: false,
  });
  assert.equal(leavePie.shouldCancelTimers, true);
  assert.equal(leavePie.nextState.activeSliceId, null);
  assert.equal(leavePie.nextState.hoverStartTime, null);
  assert.equal(leavePie.nextState.isArmedForPush, false);
  assert.equal(leavePie.nextState.dwellProgress, 0);
});

test('Strict Sub-Ring Dwell Delay: never opens early on hover/push and obeys custom Sub-Ring Dwell Delay slider', () => {
  let state = createInitialVaneGestureState();
  const customDwellMs = 1100;

  // Enter Media Ring
  state = stepVaneGestureState(state, {
    nowMs: 2000,
    targetSliceId: makeVaneSliceKey('ring1', 'slice-media'),
    targetKind: 'sub-ring',
    targetRing: 'ring1',
    targetIndex: 4,
    targetSubRingId: 'media',
    velocityPxPerMs: 0.9,
    subRingDwellMs: customDwellMs,
    quickActionArmMs: 220,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: true, // Even if pushing outward, sub-ring MUST NOT bypass dwell!
  }).nextState;
  assert.equal(state.dwellProgress, 0);

  // At 750ms (< 1100ms custom delay): still NOT open
  const at750 = tickVaneGestureTimer({
    state,
    expectedSliceId: 'ring1:slice-media',
    nowMs: 2750,
    subRingDwellMs: customDwellMs,
    quickActionArmMs: 220,
  });
  state = at750.nextState;
  assert.equal(at750.event, null);
  assert.ok(state.dwellProgress > 0.65 && state.dwellProgress < 0.72);

  // At 1099ms: still NOT open
  const at1099 = tickVaneGestureTimer({
    state,
    expectedSliceId: 'ring1:slice-media',
    nowMs: 3099,
    subRingDwellMs: customDwellMs,
    quickActionArmMs: 220,
  });
  state = at1099.nextState;
  assert.equal(at1099.event, null);

  // At 1100ms (100% continuous residence): opens cleanly!
  const at1100 = tickVaneGestureTimer({
    state,
    expectedSliceId: 'ring1:slice-media',
    nowMs: 3100,
    subRingDwellMs: customDwellMs,
    quickActionArmMs: 220,
  });
  assert.deepEqual(at1100.event, {
    type: 'open-sub-ring',
    sliceId: 'ring1:slice-media',
    sliceIndex: 4,
    subRingId: 'media',
  });
  assert.equal(at1100.nextState.dwellProgress, 1);
  assert.equal(at1100.shouldCancelTimers, true);
});

test('Strict Individual App Velocity Gate + Arm & Push: fast pass-through blocked, dwell alone never opens, armed outward push opens', () => {
  let state = createInitialVaneGestureState();

  // 1. Fast pass-through swipe across Messages (1.1 px/ms) -> NEVER starts arming
  const fastEnter = stepVaneGestureState(state, {
    nowMs: 100,
    targetSliceId: makeVaneSliceKey('ring1', 'slice-messages'),
    targetKind: 'app',
    targetRing: 'ring1',
    targetIndex: 2,
    targetSubRingId: null,
    velocityPxPerMs: 1.1,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: false,
  });
  state = fastEnter.nextState;
  assert.equal(state.hoverStartTime, null);
  assert.equal(state.isArmedForPush, false);
  assert.equal(state.lastFastMotionTime, 100);

  // Fast swipe continues past outer threshold -> MUST NOT trigger Quick Actions!
  const fastPushOut = stepVaneGestureState(state, {
    nowMs: 140,
    targetSliceId: null,
    targetKind: null,
    targetRing: null,
    targetIndex: null,
    targetSubRingId: null,
    velocityPxPerMs: 1.0,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: true,
    crossedOverPullThreshold: true,
  });
  state = fastPushOut.nextState;
  assert.equal(fastPushOut.event, null);
  assert.equal(state.activeSliceId, null);

  // 1b. Fast arrival onto Messages followed by a dead-still stop -> settles first, then counts full quickActionArmMs
  state = stepVaneGestureState(state, {
    nowMs: 300,
    targetSliceId: makeVaneSliceKey('ring1', 'slice-messages'),
    targetKind: 'app',
    targetRing: 'ring1',
    targetIndex: 2,
    targetSubRingId: null,
    velocityPxPerMs: 1.2,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: false,
  }).nextState;
  // After 48ms stillness, velocity settles and hoverStartTime begins at 348ms
  state = tickVaneGestureTimer({
    state,
    expectedSliceId: 'ring1:slice-messages',
    nowMs: 348,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
  }).nextState;
  assert.equal(state.hoverStartTime, 348);
  assert.equal(state.isArmedForPush, false);
  // Leave before full 220ms completes -> resets cleanly
  state = stepVaneGestureState(state, {
    nowMs: 420,
    targetSliceId: null,
    targetKind: null,
    targetRing: null,
    targetIndex: null,
    targetSubRingId: null,
    velocityPxPerMs: 0.2,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: false,
  }).nextState;
  assert.equal(state.activeSliceId, null);

  // 2. Deliberate slow hover on Messages (0.08 px/ms) -> starts micro-pause countdown
  const slowEnter = stepVaneGestureState(state, {
    nowMs: 500,
    targetSliceId: makeVaneSliceKey('ring1', 'slice-messages'),
    targetKind: 'app',
    targetRing: 'ring1',
    targetIndex: 2,
    targetSubRingId: null,
    velocityPxPerMs: 0.08,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: false,
  });
  state = slowEnter.nextState;
  assert.equal(state.hoverStartTime, 500);
  assert.equal(state.isArmedForPush, false);

  // After 150ms (< 220ms): not armed yet
  const at150 = tickVaneGestureTimer({
    state,
    expectedSliceId: 'ring1:slice-messages',
    nowMs: 650,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
  });
  state = at150.nextState;
  assert.equal(state.isArmedForPush, false);
  assert.equal(at150.event, null);

  // After 220ms: becomes ARMED, but Quick Actions MUST NOT open from dwell alone!
  const at220 = tickVaneGestureTimer({
    state,
    expectedSliceId: 'ring1:slice-messages',
    nowMs: 720,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
  });
  state = at220.nextState;
  assert.equal(state.isArmedForPush, true);
  assert.equal(at220.event?.type, 'armed-for-push');

  // Continuing to rest on Messages for 2 more seconds STILL does NOT open Quick Actions!
  const longDwell = stepVaneGestureState(state, {
    nowMs: 2720,
    targetSliceId: makeVaneSliceKey('ring1', 'slice-messages'),
    targetKind: 'app',
    targetRing: 'ring1',
    targetIndex: 2,
    targetSubRingId: null,
    velocityPxPerMs: 0.01,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: true,
    crossedOverPullThreshold: false,
  });
  state = longDwell.nextState;
  assert.equal(longDwell.event, null);
  assert.equal(state.isArmedForPush, true);

  // 3. Now push radially outward past Messages' outer threshold while armed -> triggers Quick Actions!
  const pushOut = stepVaneGestureState(state, {
    nowMs: 2780,
    targetSliceId: null, // Crossing past ring1 outer boundary along Messages' ray
    targetKind: null,
    targetRing: null,
    targetIndex: null,
    targetSubRingId: null,
    velocityPxPerMs: 0.45,
    subRingDwellMs: 750,
    quickActionArmMs: 220,
    inArmedPushCorridor: true,
    crossedOverPullThreshold: true,
  });
  assert.deepEqual(pushOut.event, {
    type: 'trigger-quick-actions',
    sliceId: 'ring1:slice-messages',
    ring: 'ring1',
    sliceIndex: 2,
  });
  assert.equal(pushOut.nextState.activeSliceId, null);
  assert.equal(pushOut.nextState.isArmedForPush, false);
  assert.equal(pushOut.nextState.dwellProgress, 0);
});

test('Armed individual app immediately disarms if pointer moves to a different slice instead of pushing outward', () => {
  let state = createInitialVaneGestureState();

  // Arm Messages
  state = stepVaneGestureState(state, {
    nowMs: 100,
    targetSliceId: makeVaneSliceKey('ring1', 'slice-messages'),
    targetKind: 'app',
    targetRing: 'ring1',
    targetIndex: 2,
    targetSubRingId: null,
    velocityPxPerMs: 0.05,
    subRingDwellMs: 750,
    quickActionArmMs: 140,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: false,
  }).nextState;
  state = tickVaneGestureTimer({
    state,
    expectedSliceId: 'ring1:slice-messages',
    nowMs: 250,
    subRingDwellMs: 750,
    quickActionArmMs: 140,
  }).nextState;
  assert.equal(state.isArmedForPush, true);

  // Slide sideways into Work Ring -> immediately cancels armed state and starts fresh on Work Ring
  const slideToWork = stepVaneGestureState(state, {
    nowMs: 280,
    targetSliceId: makeVaneSliceKey('ring1', 'slice-work'),
    targetKind: 'sub-ring',
    targetRing: 'ring1',
    targetIndex: 3,
    targetSubRingId: 'work',
    velocityPxPerMs: 0.2,
    subRingDwellMs: 750,
    quickActionArmMs: 140,
    inArmedPushCorridor: false,
    crossedOverPullThreshold: false,
  });
  assert.equal(slideToWork.shouldCancelTimers, true);
  assert.equal(slideToWork.nextState.isArmedForPush, false);
  assert.equal(slideToWork.nextState.activeSliceId, 'ring1:slice-work');
  assert.equal(slideToWork.nextState.dwellProgress, 0);
});

test('Sub-Ring Exit Grace Debounce (140ms): holds sub-ring open during brief edge slips, cancels on re-entry, collapses in dead-zone', () => {
  assert.equal(SUB_RING_EXIT_GRACE_MS, 140);

  // 1. Inside sub-ring -> stays open cleanly
  const inside = evaluateSubRingExitGrace(
    { exitStartedAtMs: null },
    { hasOpenSubRing: true, nowMs: 1000, insideSubRingOrParent: true, inDeadZone: false }
  );
  assert.equal(inside.action, 'keep-open');
  assert.equal(inside.remainingMs, 0);
  assert.equal(inside.nextState.exitStartedAtMs, null);

  // 2. Slip briefly outside expanded zone -> starts 140ms grace countdown, does NOT collapse immediately
  const slipOut = evaluateSubRingExitGrace(inside.nextState, {
    hasOpenSubRing: true,
    nowMs: 1100,
    insideSubRingOrParent: false,
    inDeadZone: false,
  });
  assert.equal(slipOut.action, 'start-grace');
  assert.equal(slipOut.remainingMs, 140);
  assert.equal(slipOut.nextState.exitStartedAtMs, 1100);

  // 3. Still outside at 90ms elapsed -> still in grace window, 50ms remaining
  const at90 = evaluateSubRingExitGrace(slipOut.nextState, {
    hasOpenSubRing: true,
    nowMs: 1190,
    insideSubRingOrParent: false,
    inDeadZone: false,
  });
  assert.equal(at90.action, 'start-grace');
  assert.equal(at90.remainingMs, 50);

  // 4. Re-enter sub-ring at 110ms (< 140ms) -> cancels grace timer and keeps sub-ring open!
  const reEnter = evaluateSubRingExitGrace(at90.nextState, {
    hasOpenSubRing: true,
    nowMs: 1210,
    insideSubRingOrParent: true,
    inDeadZone: false,
  });
  assert.equal(reEnter.action, 'keep-open');
  assert.equal(reEnter.remainingMs, 0);
  assert.equal(reEnter.nextState.exitStartedAtMs, null);

  // 5. Leave and stay outside >= 140ms -> collapses cleanly
  const leaveAgain = evaluateSubRingExitGrace(reEnter.nextState, {
    hasOpenSubRing: true,
    nowMs: 1500,
    insideSubRingOrParent: false,
    inDeadZone: false,
  });
  const expired = evaluateSubRingExitGrace(leaveAgain.nextState, {
    hasOpenSubRing: true,
    nowMs: 1640,
    insideSubRingOrParent: false,
    inDeadZone: false,
  });
  assert.equal(expired.action, 'collapse');
  assert.equal(expired.nextState.exitStartedAtMs, null);

  // 6. Entering dead-zone collapses immediately with zero grace delay
  const deadZone = evaluateSubRingExitGrace(leaveAgain.nextState, {
    hasOpenSubRing: true,
    nowMs: 1520,
    insideSubRingOrParent: false,
    inDeadZone: true,
  });
  assert.equal(deadZone.action, 'collapse');
  assert.equal(deadZone.remainingMs, 0);
});

