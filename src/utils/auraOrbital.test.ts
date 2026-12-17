import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LAUNCHER_CONFIG, INSTALLED_APPS } from '../data/apps';
import {
  buildAuraDropTargets,
  findMagneticSnapTarget,
  getAuraBriefSummary,
  resolveContextSatellites,
  resolvePinnedAnchors,
  resolveThreeWordAiAction,
} from './auraOrbital';

test('resolvePinnedAnchors returns 4 ergonomic arc anchors sourced from Inner Ring apps without duplicates', () => {
  const anchors = resolvePinnedAnchors(DEFAULT_LAUNCHER_CONFIG, INSTALLED_APPS);
  assert.equal(anchors.length, 4);
  // First 3 come directly from ring1AppIds
  assert.equal(anchors[0].app.id, DEFAULT_LAUNCHER_CONFIG.ring1AppIds[0]);
  assert.equal(anchors[1].app.id, DEFAULT_LAUNCHER_CONFIG.ring1AppIds[1]);
  assert.equal(anchors[2].app.id, DEFAULT_LAUNCHER_CONFIG.ring1AppIds[2]);
  // All 4 app IDs are unique and arranged above AURA (y < 0)
  assert.equal(new Set(anchors.map((a) => a.app.id)).size, 4);
  for (const anchor of anchors) {
    assert.ok(anchor.y < 0, 'Pinned anchors should sit in an arc above AURA');
  }
});

test('resolveContextSatellites produces 3 live context satellites strictly deduplicated from Pinned Anchors', () => {
  // Default config has messages in ring1AppIds — Unread Message satellite must pick another comm app
  const defaultAnchors = resolvePinnedAnchors(DEFAULT_LAUNCHER_CONFIG, INSTALLED_APPS);
  const defaultAnchorIds = defaultAnchors.map((a) => a.app.id);
  const sats = resolveContextSatellites(defaultAnchorIds, INSTALLED_APPS);

  assert.equal(sats.length, 3);
  assert.deepEqual(
    sats.map((s) => s.contextLabel),
    ['Unread Message', 'Upcoming Event', 'Clipboard Note']
  );

  const combinedIds = [...defaultAnchorIds, ...sats.map((s) => s.app.id)];
  assert.equal(
    new Set(combinedIds).size,
    7,
    'Zero duplicate apps across 4 Pinned Anchors and 3 Context Satellites'
  );

  // Even when messages, calendar, and notes are all pinned in Inner Ring, deduplication still yields 7 distinct apps
  const overlapConfig = {
    ...DEFAULT_LAUNCHER_CONFIG,
    ring1AppIds: ['messages', 'calendar', 'notes'],
    workRingAppIds: ['slack', 'mail', 'github'],
  };
  const overlapAnchors = resolvePinnedAnchors(overlapConfig, INSTALLED_APPS);
  const overlapSats = resolveContextSatellites(
    overlapAnchors.map((a) => a.app.id),
    INSTALLED_APPS
  );
  const overlapCombined = [
    ...overlapAnchors.map((a) => a.app.id),
    ...overlapSats.map((s) => s.app.id),
  ];
  assert.equal(new Set(overlapCombined).size, 7);

  // Zero Context State returns 0 satellites; 2-item Active Context returns 2 centered symmetric pills
  assert.equal(resolveContextSatellites(defaultAnchorIds, INSTALLED_APPS, 0).length, 0);
  const twoSats = resolveContextSatellites(defaultAnchorIds, INSTALLED_APPS, 2);
  assert.equal(twoSats.length, 2);
  assert.ok(twoSats[0].x < 0 && twoSats[1].x > 0, '2 ready items center symmetrically above AURA');
});

test('every AI action pill across all installed apps and context satellites is strictly 3 words', () => {
  for (const app of INSTALLED_APPS) {
    const pill = resolveThreeWordAiAction(app.id);
    assert.equal(
      pill.trim().split(/\s+/).length,
      3,
      `Expected 3 words for ${app.id}, got "${pill}"`
    );
  }
  for (const ctx of ['unread-message', 'upcoming-event', 'clipboard-note'] as const) {
    const pill = resolveThreeWordAiAction('messages', ctx);
    assert.equal(pill.trim().split(/\s+/).length, 3);
  }
});

test('findMagneticSnapTarget snaps magnetically when dragging AURA near an anchor or satellite', () => {
  const anchors = resolvePinnedAnchors(DEFAULT_LAUNCHER_CONFIG, INSTALLED_APPS);
  const sats = resolveContextSatellites(
    anchors.map((a) => a.app.id),
    INSTALLED_APPS
  );
  const targets = buildAuraDropTargets(anchors, sats);

  // Idle center has no magnetic snap
  const center = findMagneticSnapTarget({ x: 0, y: 0 }, targets);
  assert.equal(center.target, null);
  assert.equal(center.actionPill, null);

  // Drag near Upcoming Event satellite
  const eventSat = sats.find((s) => s.contextType === 'upcoming-event')!;
  const nearEvent = findMagneticSnapTarget({ x: eventSat.x + 14, y: eventSat.y + 10 }, targets);
  assert.equal(nearEvent.target?.id, eventSat.id);
  assert.equal(nearEvent.actionPill, 'Add to Calendar');
  // Magnetic pull moves snappedOffset closer to target center than raw drag position
  const rawDist = Math.hypot(14, 10);
  const snappedDist = Math.hypot(
    nearEvent.snappedOffset.x - eventSat.x,
    nearEvent.snappedOffset.y - eventSat.y
  );
  assert.ok(snappedDist < rawDist);
});

test('getAuraBriefSummary returns Right-Now header, 5 silenced texts, Free/Pro digest state, and 3 priority items', () => {
  const freeBrief = getAuraBriefSummary('free');
  const proBrief = getAuraBriefSummary('pro');
  const cleanedBrief = getAuraBriefSummary('pro', true);

  assert.equal(freeBrief.headerLabel, 'RIGHT NOW');
  assert.equal(freeBrief.shieldBadgeText, '🛡️ 5 political & promo texts silenced today');
  assert.equal(proBrief.shieldBadgeText, '🛡️ 5 political & promo texts silenced today');
  assert.equal(freeBrief.deepShieldLabel, 'AI Deep Shield & Batch Cleanup');
  assert.equal(proBrief.silencedDigest.length, 5);
  assert.equal(cleanedBrief.silencedCount, 0);
  assert.equal(freeBrief.priorityItems.length, 3);
  assert.equal(freeBrief.priorityItems[0].title, 'Design Sync in 20m • Tap to join');
  assert.equal(freeBrief.priorityItems[1].title, 'Package arriving by 3:15 PM');
  assert.equal(freeBrief.priorityItems[2].title, 'Unread text from Krissy');
});

test('a source package wins over AI app guesses even when the app is pinned', () => {
  const app = INSTALLED_APPS.find(a => a.id === 'messages')!;
  const source = { ...getAuraBriefSummary('free',false).priorityItems[0],
    appId: 'calendar', sourcePackage: app.packageName, actionLabel: 'None' };
  const sats = resolveContextSatellites([app.id], INSTALLED_APPS, 2, [source,source]);
  assert.equal(sats.length, 1);
  assert.equal(sats[0].app, app);
  assert.equal(sats[0].actionPill, 'Open notification');
  assert.notEqual(sats[0].contextLabel, 'Urgent Reply');
});

test('automatic AURA keeps four installed apps with empty, duplicate or stale predictions', () => {
  const c = DEFAULT_LAUNCHER_CONFIG;
  const favorites = c.ring1AppIds;
  const automatic = resolvePinnedAnchors(c, INSTALLED_APPS, 4, []);
  assert.deepEqual(automatic.slice(0,3).map(a => a.app.id), favorites);
  assert.equal(new Set(automatic.map(a => a.app.id)).size,4);
  const fourth = automatic[3].app;
  const next = resolvePinnedAnchors(c,INSTALLED_APPS,4,[...favorites,'missing',fourth.id],[fourth.packageName]);
  assert.equal(next.length,4);
  assert.ok(next.every(a=>a.app.packageName !== fourth.packageName));
  const learned = resolvePinnedAnchors(c, INSTALLED_APPS,4,[favorites[0],next[3].app.id]);
  assert.equal(learned[3].app.id, next[3].app.id);
  const manual = resolvePinnedAnchors({...c,auraPins:[fourth.id]}, INSTALLED_APPS,4,[]);
  assert.deepEqual(manual.map(a => a.app.id),[fourth.id]);
});

test('automatic pins exhaust available launcher apps before the bundled game', () => {
  const apps = INSTALLED_APPS.filter(app=>app.id!=='sudoku').slice(0,4);
  const sudoku = INSTALLED_APPS.find(app=>app.id==='sudoku')!;
  const c = {...DEFAULT_LAUNCHER_CONFIG,ring1AppIds:[],workRingAppIds:[],mediaRingAppIds:[]};
  const pins = resolvePinnedAnchors(c,[sudoku,...apps],4,[]);
  assert.deepEqual(pins.map(a=>a.app.id),apps.map(a=>a.id));
  assert.equal(resolvePinnedAnchors(c,apps.slice(0,2),4,[]).length,2);
});
