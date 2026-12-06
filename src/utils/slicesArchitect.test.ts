import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LAUNCHER_CONFIG, INSTALLED_APPS } from '../data/apps';
import { computePieMetrics, hitTestPie } from './pieGeometry';
import { sanitizeStoredConfig } from './launcherState';
import {
  DEFAULT_INNER_SLICE_SPECS,
  MAX_INNER_SLICES,
  addInnerSlice,
  moveInnerSlice,
  removeInnerSlice,
  reorderInnerSlices,
  resolveInnerSliceToPieSlice,
  sanitizeInnerSlices,
  updateInnerSlice,
} from './slicesArchitect';

test('DEFAULT_INNER_SLICE_SPECS provides 6 ordered slices including AURA Smart Slice and dual-action holds', () => {
  assert.equal(DEFAULT_INNER_SLICE_SPECS.length, 6);
  assert.equal(DEFAULT_INNER_SLICE_SPECS[0].id, 'all-apps');
  assert.equal(DEFAULT_INNER_SLICE_SPECS[0].secondaryAction, 'assistant');
  assert.equal(DEFAULT_INNER_SLICE_SPECS[1].kind, 'aura-smart');
  assert.equal(DEFAULT_INNER_SLICE_SPECS[1].secondaryAction, 'aura-brief');
});

test('addInnerSlice caps at 7 wedges, removeInnerSlice keeps at least 1, and move/reorder update top-to-bottom order', () => {
  const added = addInnerSlice(DEFAULT_INNER_SLICE_SPECS, {
    kind: 'system-nav',
    systemAction: 'home',
    secondaryAction: 'aura-brief',
  });
  assert.equal(added.nextSlices.length, MAX_INNER_SLICES);
  assert.ok(added.addedId);

  // Adding an 8th is ignored cleanly
  const overflow = addInnerSlice(added.nextSlices);
  assert.equal(overflow.nextSlices.length, MAX_INNER_SLICES);
  assert.equal(overflow.addedId, null);

  // Move last slice up by 1
  const moved = moveInnerSlice(added.nextSlices, 6, 'up');
  assert.equal(moved[5].id, added.addedId);

  // Reorder from index 5 to index 0
  const reordered = reorderInnerSlices(moved, 5, 0);
  assert.equal(reordered[0].id, added.addedId);

  // Remove down to 1
  let cur = reordered;
  while (cur.length > 1) {
    cur = removeInnerSlice(cur, cur[cur.length - 1].id);
  }
  assert.equal(cur.length, 1);
  // Cannot delete last remaining slice
  const stillOne = removeInnerSlice(cur, cur[0].id);
  assert.equal(stillOne.length, 1);
});

test('resolveInnerSliceToPieSlice supports all 4 slice types and dual-action Hold alternates', () => {
  const baseParams = {
    allApps: INSTALLED_APPS,
    ring1AppIds: DEFAULT_LAUNCHER_CONFIG.ring1AppIds,
    workRingAppIds: DEFAULT_LAUNCHER_CONFIG.workRingAppIds,
    mediaRingAppIds: DEFAULT_LAUNCHER_CONFIG.mediaRingAppIds,
    recentAppIds: ['music', 'notes', 'maps', 'calendar'],
  };

  // 1. App Sub-Ring with custom button count
  const appsRing = resolveInnerSliceToPieSlice({
    ...baseParams,
    spec: {
      id: 'custom-apps',
      kind: 'sub-ring',
      subRingId: 'apps',
      subRingCount: 7,
      secondaryAction: 'none',
    },
  });
  assert.equal(appsRing.action.type, 'open-sub-ring');
  if (appsRing.action.type === 'open-sub-ring') {
    assert.equal(appsRing.action.slices.length, 7);
  }

  // 2. System Navigation with Hold -> AURA Right-Now Brief
  const homeSlice = resolveInnerSliceToPieSlice({
    ...baseParams,
    spec: {
      id: 'sys-home',
      kind: 'system-nav',
      systemAction: 'home',
      secondaryAction: 'aura-brief',
    },
  });
  assert.equal(homeSlice.action.type, 'system-nav');
  assert.equal(homeSlice.holdAlternate?.action.type, 'open-aura-brief');
  assert.equal(homeSlice.holdAlternate?.label, 'AURA Right-Now Brief');

  // 3. Individual App / Shizuku Toggle
  const shizukuSlice = resolveInnerSliceToPieSlice({
    ...baseParams,
    spec: {
      id: 'priv-wifi',
      kind: 'app-or-shizuku',
      shizukuActionId: 'shizuku-wifi',
      secondaryAction: 'shizuku-dark-theme',
    },
  });
  assert.equal(shizukuSlice.action.type, 'shizuku-action');
  assert.equal(shizukuSlice.privileged, true);
  assert.equal(shizukuSlice.holdAlternate?.action.type, 'shizuku-action');

  // 4. AURA Smart Slice automatically binds #1 right-now item
  const auraSlice = resolveInnerSliceToPieSlice({
    ...baseParams,
    spec: {
      id: 'aura-smart',
      kind: 'aura-smart',
      secondaryAction: 'aura-brief',
    },
  });
  assert.equal(auraSlice.isAuraSmart, true);
  assert.equal(auraSlice.action.type, 'aura-smart');
  assert.match(auraSlice.label, /Design Sync/i);
});

test('updateInnerSlice cleanly switches slice types and sanitizeInnerSlices / brightness sliderMode validate safely', () => {
  const switched = updateInnerSlice(DEFAULT_INNER_SLICE_SPECS, 'fav-messages', {
    kind: 'sub-ring',
    subRingId: 'apps',
    subRingCount: 6,
    secondaryAction: 'home',
  });
  const target = switched.find((s) => s.id === 'fav-messages')!;
  assert.equal(target.kind, 'sub-ring');
  assert.equal(target.subRingCount, 6);
  assert.equal(target.appId, undefined);
  assert.equal(target.secondaryAction, 'home');

  const safeConfig = sanitizeStoredConfig({
    sliderMode: 'brightness',
    innerSlices: [
      { id: 'only-one', kind: 'aura-smart', secondaryAction: 'aura-brief' },
      { id: 'only-one', kind: 'system-nav', systemAction: 'home', secondaryAction: 'none' }, // duplicate id ignored
    ],
  });
  assert.equal(safeConfig.sliderMode, 'brightness');
  assert.equal(safeConfig.innerSlices.length, 1);
  assert.equal(safeConfig.innerSlices[0].kind, 'aura-smart');

  const safeFallback = sanitizeInnerSlices([]);
  assert.equal(safeFallback.length, DEFAULT_INNER_SLICE_SPECS.length);

  // Verify brightness-only slider hit-test across the full perimeter arc
  const metrics = computePieMetrics(1.0, 44, 376, true);
  const anchor = { x: 376, y: 400 };
  const sliderMid = (metrics.sliderInnerPx + metrics.sliderOuterPx) / 2;
  const hit = hitTestPie({
    anchor,
    touch: { x: anchor.x - sliderMid, y: anchor.y },
    edge: 'right',
    metrics,
    ring1Count: 6,
    activeSubRingCount: 0,
    outerRingCount: 6,
    sliderMode: 'brightness',
  });
  assert.equal(hit.kind, 'slider');
  if (hit.kind === 'slider') {
    assert.equal(hit.sliderType, 'brightness');
    assert.ok(hit.value > 0.4 && hit.value < 0.6);
  }
});
