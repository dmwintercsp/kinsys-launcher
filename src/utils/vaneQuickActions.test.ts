import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTriggerArmedRadialOverPull,
  computePointerVelocityPxPerMs,
  computeQuickActionFanLayout,
  evaluateVaneOverPullEligibility,
  getAppQuickActions,
  hasCrossedRadialOverPullThreshold,
  hasFlickedSubRingOutward,
  hitTestQuickActionPills,
  isFastPassThroughVelocity,
  shouldArmQuickActionOnIcon,
  VANE_DEFAULT_QUICK_ACTION_ARM_MS,
  VANE_OVERPULL_THRESHOLD_PX,
  VANE_SUBRING_FLICK_THRESHOLD_PX,
} from './vaneQuickActions';
import { polarToCartesian } from './pieGeometry';

test('getAppQuickActions returns context-aware 2-3 Quick Action pills for Messages, Browser, and fallback apps', () => {
  const msgActions = getAppQuickActions('messages');
  assert.ok(msgActions.length >= 2 && msgActions.length <= 3);
  assert.ok(msgActions.some((a) => a.label === 'New Text'));
  assert.ok(msgActions.some((a) => a.label === 'Reply to Krissy'));

  const browserActions = getAppQuickActions('chrome');
  assert.ok(browserActions.length >= 2 && browserActions.length <= 3);
  assert.ok(browserActions.some((a) => a.label === 'New Tab'));
  assert.ok(browserActions.some((a) => a.label === 'Open Copied Link'));

  const fallback = getAppQuickActions('unknown-app', 'Custom');
  assert.equal(fallback.length, 2);
});

test('Radial Over-Pull threshold triggers ~28px past an Inner Ring icon along the same angle and ignores side-sweeps', () => {
  const anchor = { x: 384, y: 490 };
  const iconRadiusPx = 96;
  const iconAngleDeg = 180; // Directly left from right edge

  const elig = evaluateVaneOverPullEligibility({
    anchor,
    edge: 'right',
    iconRadiusPx,
    iconAngleDeg,
    stageWidth: 384,
    stageHeight: 780,
  });

  assert.equal(elig.eligible, true);
  assert.equal(elig.edgeConstrained, false);
  assert.equal(elig.recommendedDirection, 'outward');
  assert.equal(elig.overPullThresholdRadiusPx, iconRadiusPx + VANE_OVERPULL_THRESHOLD_PX);

  // Hovering directly on the icon (not yet over-pulled) must NOT trigger (Zero Hover Flicker)
  const onIcon = polarToCartesian(anchor, iconRadiusPx + 8, iconAngleDeg);
  assert.equal(
    hasCrossedRadialOverPullThreshold({ anchor, touch: onIcon, eligibility: elig }),
    false
  );

  // Pushing outward past ~28px along the same angle triggers Radial Over-Pull
  const overPulled = polarToCartesian(
    anchor,
    iconRadiusPx + VANE_OVERPULL_THRESHOLD_PX + 4,
    iconAngleDeg + 5
  );
  assert.equal(
    hasCrossedRadialOverPullThreshold({ anchor, touch: overPulled, eligibility: elig }),
    true
  );

  // Sweeping diagonally into a neighbor icon's angle must NOT trigger over-pull for this icon
  const sweptAway = polarToCartesian(
    anchor,
    iconRadiusPx + VANE_OVERPULL_THRESHOLD_PX + 10,
    iconAngleDeg + 38
  );
  assert.equal(
    hasCrossedRadialOverPullThreshold({ anchor, touch: sweptAway, eligibility: elig }),
    false
  );
});

test('Edge-constrained individual apps still support Radial Over-Pull and fan pills inward without icon overlap', () => {
  const anchor = { x: 384, y: 490 };
  const farIconRadius = 215;
  const farAngleDeg = 180;

  const elig = evaluateVaneOverPullEligibility({
    anchor,
    edge: 'right',
    iconRadiusPx: farIconRadius,
    iconAngleDeg: farAngleDeg,
    stageWidth: 384,
    stageHeight: 780,
  });

  assert.equal(elig.edgeConstrained, true);
  assert.equal(elig.recommendedDirection, 'inward');

  // Pushing outward across threshold still triggers Radial Over-Pull (no dwell timer on individual apps)
  const pastFar = polarToCartesian(anchor, farIconRadius + VANE_OVERPULL_THRESHOLD_PX + 4, farAngleDeg);
  assert.equal(
    hasCrossedRadialOverPullThreshold({ anchor, touch: pastFar, eligibility: elig }),
    true
  );

  const actions = getAppQuickActions('messages');
  const pills = computeQuickActionFanLayout({
    anchor,
    edge: 'right',
    iconCenter: elig.iconCenter,
    iconRadiusPx: farIconRadius,
    iconAngleDeg: farAngleDeg,
    direction: 'inward',
    actions,
    stageWidth: 384,
    stageHeight: 780,
  });

  assert.equal(pills.length, actions.length);
  for (const pill of pills) {
    assert.ok(pill.x >= elig.iconCenter.x, 'Inward pills should move toward screen center');
    assert.ok(pill.x - pill.width / 2 >= 10, 'Pill must never clip left bezel');
    assert.ok(pill.x + pill.width / 2 <= 374, 'Pill must never clip right bezel');
    assert.ok(pill.y - pill.height / 2 >= 40, 'Pill must never clip top status bar');
    assert.ok(pill.y + pill.height / 2 <= 760, 'Pill must never clip bottom edge');
  }

  // Hit-testing directly on the 2nd pill resolves index 1
  const hitIdx = hitTestQuickActionPills({ x: pills[1].x, y: pills[1].y }, pills);
  assert.equal(hitIdx, 1);

  // Mid-screen Ring 2 icon on compact 328x710 phone stage must never overlap its own icon
  const compactIconCenter = { x: 174, y: 395 };
  const compactPills = computeQuickActionFanLayout({
    anchor: { x: 328, y: 395 },
    edge: 'right',
    iconCenter: compactIconCenter,
    iconRadiusPx: 154,
    iconAngleDeg: 180,
    direction: 'inward',
    actions: getAppQuickActions('notes'),
    stageWidth: 328,
    stageHeight: 710,
  });
  for (const pill of compactPills) {
    const overlapsX =
      pill.x + pill.width / 2 > compactIconCenter.x - 21 &&
      pill.x - pill.width / 2 < compactIconCenter.x + 21;
    const overlapsY =
      pill.y + pill.height / 2 > compactIconCenter.y - 21 &&
      pill.y - pill.height / 2 < compactIconCenter.y + 21;
    assert.equal(overlapsX && overlapsY, false, 'Inward Quick Action pill must never cover source app icon');
  }
});

test('hasFlickedSubRingOutward allows immediate outward radial flick to open Work/Media/Recents early', () => {
  const anchor = { x: 328, y: 426 };
  const iconRadiusPx = 94;
  const iconAngleDeg = 148;

  // Hovering directly on the sub-ring node must NOT open immediately
  const onNode = polarToCartesian(anchor, iconRadiusPx + 6, iconAngleDeg);
  assert.equal(
    hasFlickedSubRingOutward({ anchor, touch: onNode, iconRadiusPx, iconAngleDeg }),
    false
  );

  // Flicking radially outward past threshold along node angle opens early
  const flickedOut = polarToCartesian(
    anchor,
    iconRadiusPx + VANE_SUBRING_FLICK_THRESHOLD_PX + 6,
    iconAngleDeg - 4
  );
  assert.equal(
    hasFlickedSubRingOutward({ anchor, touch: flickedOut, iconRadiusPx, iconAngleDeg }),
    true
  );

  // Sliding sideways to a neighbor Ring 1 slice does NOT trigger sub-ring flick
  const sideways = polarToCartesian(
    anchor,
    iconRadiusPx + VANE_SUBRING_FLICK_THRESHOLD_PX + 8,
    iconAngleDeg + 40
  );
  assert.equal(
    hasFlickedSubRingOutward({ anchor, touch: sideways, iconRadiusPx, iconAngleDeg }),
    false
  );
});

test('Velocity-Gated Arm & Push sensor blocks fast pass-through swipes and arms only after deliberate micro-pause', () => {
  // Fast swipe across Inner Ring toward outer Brightness/Volume sliders (~1.2 px/ms)
  const fastVel = computePointerVelocityPxPerMs({ x: 240, y: 420, t: 100 }, { x: 180, y: 420, t: 150 });
  assert.ok(fastVel >= 1.1);
  assert.equal(isFastPassThroughVelocity(fastVel), true);
  assert.equal(
    shouldArmQuickActionOnIcon({
      velocityPxPerMs: fastVel,
      elapsedSlowMs: 260,
      armDelayMs: VANE_DEFAULT_QUICK_ACTION_ARM_MS,
    }),
    false
  );

  // Slow pause on app icon (~0.06 px/ms)
  const slowVel = computePointerVelocityPxPerMs({ x: 230, y: 420, t: 100 }, { x: 227, y: 420, t: 150 });
  assert.equal(isFastPassThroughVelocity(slowVel), false);
  // Before micro-pause threshold (120ms < 220ms): not armed yet
  assert.equal(
    shouldArmQuickActionOnIcon({
      velocityPxPerMs: slowVel,
      elapsedSlowMs: 120,
      armDelayMs: VANE_DEFAULT_QUICK_ACTION_ARM_MS,
    }),
    false
  );
  // Once micro-pause completes (220ms >= 220ms): armed!
  assert.equal(
    shouldArmQuickActionOnIcon({
      velocityPxPerMs: slowVel,
      elapsedSlowMs: 220,
      armDelayMs: VANE_DEFAULT_QUICK_ACTION_ARM_MS,
    }),
    true
  );

  // Pushing past ~28px radial threshold when UNARMED (fast pass-through) MUST be ignored
  const anchor = { x: 328, y: 426 };
  const elig = evaluateVaneOverPullEligibility({
    anchor,
    edge: 'right',
    iconRadiusPx: 94,
    iconAngleDeg: 180,
    stageWidth: 328,
    stageHeight: 710,
  });
  const pushedPast = polarToCartesian(anchor, 94 + VANE_OVERPULL_THRESHOLD_PX + 10, 180);
  assert.equal(
    canTriggerArmedRadialOverPull({ armed: false, anchor, touch: pushedPast, eligibility: elig }),
    false
  );
  // Pushing past ~28px radial threshold once ARMED triggers Quick Actions immediately
  assert.equal(
    canTriggerArmedRadialOverPull({ armed: true, anchor, touch: pushedPast, eligibility: elig }),
    true
  );
});
