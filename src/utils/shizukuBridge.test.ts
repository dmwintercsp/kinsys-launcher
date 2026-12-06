import test from 'node:test';
import assert from 'node:assert/strict';
import type { DeviceRuntimeState } from '../types/launcher';
import {
  DEFAULT_OUTER_RING_ACTION_IDS,
  DEFAULT_SCENE_SHIZUKU_ACTIONS,
  SHIZUKU_POWER_ACTIONS,
  SHIZUKU_SETUP_CHIPS,
  executeContextSceneActions,
  executeShizukuPowerAction,
  isShizukuToggleActive,
  sanitizeOuterRingActionIds,
  sanitizeSceneShizukuActions,
  toggleOuterRingAction,
  toggleShizukuActionInScene,
} from './shizukuBridge';

const BASE_RUNTIME: DeviceRuntimeState = {
  brightness: 0.88,
  volume: 0.64,
  flashlightOn: false,
  dndEnabled: true,
  autoRotateEnabled: true,
  wifiEnabled: true,
  bluetoothEnabled: true,
  mobileDataEnabled: true,
  darkThemeEnabled: true,
  batterySaverEnabled: false,
  screenLocked: false,
  assistantOpen: false,
  recentAppIds: ['music', 'notes', 'maps'],
  isPlaying: true,
  trackIndex: 0,
  trackProgressSec: 40,
};

test('SHIZUKU_POWER_ACTIONS exposes all 6 core privileged actions and setup chips', () => {
  const labels = SHIZUKU_POWER_ACTIONS.map((a) => a.label);
  assert.deepEqual(labels, [
    'Wi-Fi',
    'Bluetooth',
    'Mobile Data',
    'Dark Theme',
    'Battery Saver',
    'Close Background App',
  ]);
  assert.deepEqual(SHIZUKU_SETUP_CHIPS, [
    'Wi-Fi',
    'Bluetooth',
    'Mobile Data',
    'Dark Theme',
    'Close App',
    '+22 more',
  ]);
});

test('toggleOuterRingAction assigns Shizuku actions into Vane 6-slot Outer Ring without exceeding capacity', () => {
  const withDark = toggleOuterRingAction(DEFAULT_OUTER_RING_ACTION_IDS, 'shizuku-dark-theme');
  assert.equal(withDark.length, 6);
  assert.equal(withDark.includes('shizuku-dark-theme'), true);

  const withBoth = toggleOuterRingAction(withDark, 'shizuku-close-bg-app');
  assert.equal(withBoth.length, 6);
  assert.equal(withBoth.includes('shizuku-dark-theme'), true);
  assert.equal(withBoth.includes('shizuku-close-bg-app'), true);

  const removedDark = toggleOuterRingAction(withBoth, 'shizuku-dark-theme');
  assert.equal(removedDark.includes('shizuku-dark-theme'), false);
  assert.equal(removedDark.length, 5);
});

test('executeShizukuPowerAction toggles hardware controls and closes foreground or background apps cleanly', () => {
  const darkOff = executeShizukuPowerAction({
    runtime: BASE_RUNTIME,
    actionId: 'shizuku-dark-theme',
    activeAppId: null,
    activeAppLabel: null,
  });
  assert.equal(darkOff.nextRuntime.darkThemeEnabled, false);
  assert.equal(isShizukuToggleActive(darkOff.nextRuntime, 'shizuku-dark-theme'), false);
  assert.equal(darkOff.confirmationText, 'Dark Theme · Off');

  const wifiOff = executeShizukuPowerAction({
    runtime: BASE_RUNTIME,
    actionId: 'shizuku-wifi',
    activeAppId: null,
    activeAppLabel: null,
  });
  assert.equal(wifiOff.nextRuntime.wifiEnabled, false);
  assert.equal(wifiOff.confirmationText, 'Wi-Fi · Off');

  const closeBg = executeShizukuPowerAction({
    runtime: BASE_RUNTIME,
    actionId: 'shizuku-close-bg-app',
    activeAppId: null,
    activeAppLabel: null,
    resolveAppLabel: (id) => (id === 'music' ? 'Music' : id),
  });
  assert.equal(closeBg.closedActiveApp, false);
  assert.deepEqual(closeBg.nextRuntime.recentAppIds, ['notes', 'maps']);
  assert.equal(closeBg.confirmationText, 'Closed Music in background');

  const closeActive = executeShizukuPowerAction({
    runtime: BASE_RUNTIME,
    actionId: 'shizuku-close-bg-app',
    activeAppId: 'notes',
    activeAppLabel: 'Notes',
  });
  assert.equal(closeActive.closedActiveApp, true);
  assert.deepEqual(closeActive.nextRuntime.recentAppIds, ['music', 'maps']);
  assert.equal(closeActive.confirmationText, 'Closed Notes');
});

test('Context Scenes toggle actions and execute bundled Shizuku power actions', () => {
  const updatedScenes = toggleShizukuActionInScene(
    DEFAULT_SCENE_SHIZUKU_ACTIONS,
    'night',
    'shizuku-wifi'
  );
  assert.equal(updatedScenes.night.includes('shizuku-wifi'), true);

  const sceneRes = executeContextSceneActions({
    runtime: { ...BASE_RUNTIME, darkThemeEnabled: false, batterySaverEnabled: false },
    sceneLabel: 'Night Wind-Down',
    actions: ['shizuku-dark-theme', 'shizuku-battery-saver'],
    activeAppId: null,
    activeAppLabel: null,
  });
  assert.equal(sceneRes.nextRuntime.darkThemeEnabled, true);
  assert.equal(sceneRes.nextRuntime.batterySaverEnabled, true);
  assert.match(sceneRes.confirmationText, /Night Wind-Down/);
});

test('sanitizeOuterRingActionIds and sanitizeSceneShizukuActions reject invalid entries safely', () => {
  const outer = sanitizeOuterRingActionIds(['shizuku-wifi', 'invalid-id', 'shizuku-wifi', 'outer-dnd']);
  assert.deepEqual(outer, ['shizuku-wifi', 'outer-dnd']);

  const scenes = sanitizeSceneShizukuActions({
    night: ['shizuku-dark-theme', 'bogus'],
    commute: 'not-an-array',
  });
  assert.deepEqual(scenes.night, ['shizuku-dark-theme']);
  assert.deepEqual(scenes.commute, DEFAULT_SCENE_SHIZUKU_ACTIONS.commute);
});
