import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePinnedAnchors } from './auraOrbital';
import { KINTO_TOOLS } from './slicesArchitect';
import { DEFAULT_LAUNCHER_CONFIG, INSTALLED_APPS } from '../data/apps';
import {
  buildOuterQuickSlices,
  buildPrimaryPieSlices,
  evaluateEdgeHandleAvailability,
  extractScrubberLetters,
  filterAppsByQuery,
  MAX_RING1_APPS,
  moveAppInRing,
  pinAppToRing,
  recordRecentApp,
  sanitizeStoredConfig,
  toggleAppInRing,
} from './launcherState';

test('buildPrimaryPieSlices assembles All Apps, pinned favorites, hold alternates, and nested sub-rings', () => {
  const slices = buildPrimaryPieSlices(
    DEFAULT_LAUNCHER_CONFIG,
    INSTALLED_APPS,
    ['music', 'notes']
  );
  assert.equal(slices[0].id, 'all-apps');
  assert.equal(slices[0].holdAlternate?.label, 'Assistant');
  assert.ok(slices.some((s) => s.id === 'sub-work'));
  assert.ok(slices.some((s) => s.id === 'sub-media' && s.holdAlternate?.label === 'Play / Pause'));
  assert.ok(slices.some((s) => s.id === 'sub-recents' && s.holdAlternate?.label === 'Previous app'));

  const outer = buildOuterQuickSlices();
  assert.equal(outer.length, 6);
  assert.ok(outer.some((s) => s.action.type === 'toggle-dnd'));
});

test('pinAppToRing prepends without duplicates and enforces ring capacity', () => {
  const updated = pinAppToRing(DEFAULT_LAUNCHER_CONFIG, 'maps', 'primary');
  assert.equal(updated.ring1AppIds[0], 'maps');
  assert.equal(updated.ring1AppIds.length, MAX_RING1_APPS);

  const toggled = toggleAppInRing(updated, 'maps', 'primary');
  assert.ok(!toggled.ring1AppIds.includes('maps'));
});

test('moveAppInRing reorders items safely and ignores out-of-bounds moves', () => {
  const moved = moveAppInRing(DEFAULT_LAUNCHER_CONFIG, 'primary', 1, 'up');
  assert.equal(moved.ring1AppIds[0], DEFAULT_LAUNCHER_CONFIG.ring1AppIds[1]);
  assert.equal(moved.ring1AppIds[1], DEFAULT_LAUNCHER_CONFIG.ring1AppIds[0]);

  const noop = moveAppInRing(DEFAULT_LAUNCHER_CONFIG, 'primary', 0, 'up');
  assert.deepEqual(noop.ring1AppIds, DEFAULT_LAUNCHER_CONFIG.ring1AppIds);
});

test('recordRecentApp promotes launched app to front and caps length', () => {
  const next = recordRecentApp(['notes', 'mail', 'music'], 'music', 3);
  assert.deepEqual(next, ['music', 'notes', 'mail']);
});

test('filterAppsByQuery and extractScrubberLetters work accurately', () => {
  const cam = filterAppsByQuery(INSTALLED_APPS, 'cam');
  assert.equal(cam.length, 1);
  assert.equal(cam[0].id, 'camera');

  const letters = extractScrubberLetters(INSTALLED_APPS);
  assert.ok(letters.includes('C'));
  assert.ok(letters.includes('M'));
  assert.equal(letters.length, new Set(letters).size);
});

test('sanitizeStoredConfig clamps out-of-range values and validates new Sensu themes & handle shapes', () => {
  assert.equal(DEFAULT_LAUNCHER_CONFIG.subRingDwellMs, 750);
  assert.equal(DEFAULT_LAUNCHER_CONFIG.quickActionArmMs, 220);
  const safe = sanitizeStoredConfig({
    handedness: 'invalid',
    pieScale: 99,
    deadZonePx: -5,
    theme: 'retro',
    handleShape: 'aurora',
    edgeControlStyle: 'spine',
    holdDelayMs: 9999,
    subRingDwellMs: 5000,
    quickActionArmMs: 999,
    motionStyle: 'ripple',
    handleThicknessPx: 0,
  });
  assert.equal(safe.handedness, DEFAULT_LAUNCHER_CONFIG.handedness);
  assert.equal(safe.edgeControlStyle, 'spine');
  assert.equal(safe.pieScale, 1.55);
  assert.equal(safe.deadZonePx, 34);
  assert.equal(safe.theme, 'retro');
  assert.equal(safe.handleShape, 'aurora');
  assert.equal(safe.holdDelayMs, 800);
  assert.equal(safe.subRingDwellMs, 1500);
  assert.equal(safe.quickActionArmMs, 400);
  assert.equal(safe.motionStyle, 'ripple');
  assert.equal(safe.handleThicknessPx, 1);

  const lowDwell = sanitizeStoredConfig({ subRingDwellMs: 50, quickActionArmMs: 25 });
  assert.equal(lowDwell.subRingDwellMs, 300);
  assert.equal(lowDwell.quickActionArmMs, 120);
});

test('evaluateEdgeHandleAvailability stays active over apps & settings, but pauses in Games and excluded apps', () => {
  const notesApp = INSTALLED_APPS.find((a) => a.id === 'notes')!;
  const gameApp = INSTALLED_APPS.find((a) => a.id === 'game')!;

  // Active over normal apps
  const overNotes = evaluateEdgeHandleAvailability({
    config: DEFAULT_LAUNCHER_CONFIG,
    activeApp: notesApp,
    settingsOpen: false,
    screenLocked: false,
    pieOpen: false,
  });
  assert.equal(overNotes.available, true);

  // Active over Settings by default
  const overSettings = evaluateEdgeHandleAvailability({
    config: DEFAULT_LAUNCHER_CONFIG,
    activeApp: null,
    settingsOpen: true,
    screenLocked: false,
    pieOpen: false,
  });
  assert.equal(overSettings.available, true);

  // Auto-hidden in Games by default
  const inGame = evaluateEdgeHandleAvailability({
    config: DEFAULT_LAUNCHER_CONFIG,
    activeApp: gameApp,
    settingsOpen: false,
    screenLocked: false,
    pieOpen: false,
  });
  assert.equal(inGame.available, false);
  assert.match(inGame.suppressedReason ?? '', /Game Mode/);

  // Re-enabled in Games when hideEdgeInGames is false
  const gameAllowed = evaluateEdgeHandleAvailability({
    config: { ...DEFAULT_LAUNCHER_CONFIG, hideEdgeInGames: false },
    activeApp: gameApp,
    settingsOpen: false,
    screenLocked: false,
    pieOpen: false,
  });
  assert.equal(gameAllowed.available, true);

  // Respects explicit per-app exclusion
  const excludedNotes = evaluateEdgeHandleAvailability({
    config: { ...DEFAULT_LAUNCHER_CONFIG, excludedAppIds: ['notes'] },
    activeApp: notesApp,
    settingsOpen: false,
    screenLocked: false,
    pieOpen: false,
  });
  assert.equal(excludedNotes.available, false);
  assert.match(excludedNotes.suppressedReason ?? '', /Notes/);
});


test('the legacy Arc tap preference never opts users into the standalone panel', () => {
  const migrated = sanitizeStoredConfig({ edgePanel: true, edgePanelEnabled: true });
  assert.equal(migrated.panelEnabled, false);
  assert.equal(migrated.arcEnabled, true);
  const panelOnly = sanitizeStoredConfig({ arcEnabled: false, panelEnabled: true, excludedAppIds: ['game'] });
  assert.equal(panelOnly.arcEnabled, false);
  assert.equal(panelOnly.panelEnabled, true);
  assert.deepEqual(panelOnly.excludedAppIds, ['game']);
});

test('explicit AURA pins persist independently of Arc, including an empty set', () => {
  const config = sanitizeStoredConfig({ auraPins: ['notes', 'notes'], ring1AppIds: ['music'] });
  assert.deepEqual(resolvePinnedAnchors(config, INSTALLED_APPS).map(a => a.app.id), ['notes']);
  assert.deepEqual(resolvePinnedAnchors({ ...config, auraPins: [] }, INSTALLED_APPS), []);
  assert.equal(resolvePinnedAnchors({ ...config, auraPins: null }, INSTALLED_APPS)[0].app.id, 'music');
});

test('every drawer tool can be assigned to an Arc slice with the panel disabled', () => {
  for (const nav of KINTO_TOOLS) {
    const config = sanitizeStoredConfig({ ...DEFAULT_LAUNCHER_CONFIG,
      innerSlices: DEFAULT_LAUNCHER_CONFIG.innerSlices.map((slice, i) => i ? slice : { ...slice, systemAction: nav }) });
    const [first] = buildPrimaryPieSlices(config, INSTALLED_APPS, []);
    assert.deepEqual(first.action, { type: 'system-nav', nav });
  }
});
