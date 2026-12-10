import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { INSTALLED_APPS } from '../data/apps';
import { resolveContextSatellites } from './auraOrbital';
import {
  SIMULATE_INCOMING_PRESETS,
  applyParsedIncomingItem,
  buildLiveAuraBriefSummary,
  createInitialInfomaticStore,
  dismissPriorityItem,
  getActiveStarDustCount,
  getTopPriorityItem,
  normalizeActionLabel,
  sanitizeParsedGeminiPayload,
} from './kintoAIBridge';
import { resolveInnerSliceToPieSlice } from './slicesArchitect';

describe('kintoAIBridge — AI Infomatic Parser & Dynamic Sync', () => {
  it('initializes EMPTY — real items only, no seeded demo content (1.4.0)', () => {
    const store = createInitialInfomaticStore();
    assert.equal(store.silencedDigest.length, 0);
    assert.equal(store.priorityItems.length, 0);
    assert.equal(getActiveStarDustCount(store), 0);
    const brief = buildLiveAuraBriefSummary(store, 'free');
    assert.match(brief.shieldBadgeText, /0 political & promo texts silenced today/);
  });

  it('classifies SHIELDED political/promo spam by incrementing silenced count without polluting priority items or star-dust', () => {
    const initial = createInitialInfomaticStore();
    const parsedSpam = sanitizeParsedGeminiPayload(
      {
        classification: 'SHIELDED',
        shieldCategory: 'Political',
        priorityScore: 4,
        actionLabel: 'Shield Political Blast',
        headline: 'PAC fundraising blast',
        summary: '500% match donation request with STOP keyword silenced automatically.',
        emoji: '🛡️',
        appId: 'messages',
        sender: '88412 · Victory PAC',
        timeLabel: 'Just now',
        reason: 'Political fundraising blast containing STOP opt-out.',
      },
      { text: 'Chip in $25. Reply STOP', source: 'sms', sender: '88412 · Victory PAC' }
    );

    const next = applyParsedIncomingItem(initial, parsedSpam, {
      source: 'sms',
      shieldTier: 'free',
    });

    assert.equal(next.silencedDigest.length, 1);
    assert.equal(next.silencedDigest[0].category, 'Political');
    assert.equal(next.priorityItems.length, 0, 'Shielded spam must NEVER enter priorityItems');
    assert.equal(getActiveStarDustCount(next), 0, 'Shielded spam must NEVER add star-dust specks');
    const brief = buildLiveAuraBriefSummary(next, 'free');
    assert.match(brief.shieldBadgeText, /1 political & promo text silenced today/);
  });

  it('surfaces legitimate urgent items, ranks highest priority #1, grows star-dust N, and syncs Vane Smart Slice', () => {
    const initial = createInitialInfomaticStore();
    const parsedUrgent = sanitizeParsedGeminiPayload(
      {
        classification: 'URGENT_REPLY',
        shieldCategory: 'None',
        priorityScore: 96,
        actionLabel: 'Reply to Krissy',
        headline: 'Krissy landed at Terminal 2',
        summary: 'Asking if you are picking her up at north curb in 10m',
        emoji: '💬',
        appId: 'messages',
        sender: 'Krissy',
        timeLabel: 'Now',
        reason: 'Time-sensitive pickup coordination from close contact.',
      },
      { text: 'Just landed at Terminal 2', source: 'sms', sender: 'Krissy' }
    );

    const next = applyParsedIncomingItem(initial, parsedUrgent, {
      source: 'sms',
      shieldTier: 'free',
    });

    assert.equal(next.priorityItems.length, 1);
    assert.equal(getActiveStarDustCount(next), 1);
    assert.equal(getTopPriorityItem(next)?.actionLabel, 'Reply to Krissy');

    // Sync check: Vane ✨ AURA Smart Slice reflects #1 highest-priority parsed action
    const smartSlice = resolveInnerSliceToPieSlice({
      spec: { id: 'aura-smart', kind: 'aura-smart', secondaryAction: 'aura-brief' },
      allApps: INSTALLED_APPS,
      ring1AppIds: ['camera', 'messages', 'chrome'],
      workRingAppIds: ['mail', 'calendar'],
      mediaRingAppIds: ['music'],
      recentAppIds: ['notes'],
      topAuraItem: getTopPriorityItem(next),
    });

    assert.equal(smartSlice.label, '✨ Reply to Krissy');
    assert.equal(smartSlice.action.type, 'aura-smart');
    if (smartSlice.action.type === 'aura-smart') {
      assert.equal(smartSlice.action.appId, 'messages');
    }
  });

  it('enforces concise <=3-word action labels and maps live priority items to AURA satellites without duplicating pinned anchors', () => {
    assert.equal(
      normalizeActionLabel('Join the Executive Product Review Meeting Now', 'UPCOMING_EVENT'),
      'Join the Executive'
    );
    assert.equal(normalizeActionLabel('Track Package', 'DELIVERY'), 'Track Package');

    const store = createInitialInfomaticStore();
    const parsedMeeting = sanitizeParsedGeminiPayload(
      {
        classification: 'UPCOMING_EVENT',
        shieldCategory: 'None',
        priorityScore: 98,
        actionLabel: 'Join Product Review',
        headline: 'Product Review in 15m',
        summary: 'Studio A · Prototype deck requested by Alex',
        emoji: '📅',
        appId: 'calendar',
        sender: 'Calendar Alert',
        timeLabel: 'In 15m',
        reason: 'Meeting starts in 15 minutes.',
      },
      { text: 'Product review in 15m', source: 'calendar' }
    );

    const next = applyParsedIncomingItem(store, parsedMeeting, {
      source: 'calendar',
      shieldTier: 'pro',
    });

    const pinned = ['camera', 'messages', 'chrome', 'music'];
    const sats = resolveContextSatellites(pinned, INSTALLED_APPS, getActiveStarDustCount(next), next.priorityItems);
    // An empty brief plus one incoming item yields exactly one satellite.
    assert.equal(store.priorityItems.length, 0);
    assert.equal(sats.length, 1);
    assert.equal(sats[0].actionPill, 'Join Product Review');
    for (const sat of sats) {
      assert.ok(!pinned.includes(sat.app.id), `Satellite ${sat.app.id} must not duplicate a pinned anchor`);
    }
  });

  it('supports dismissing priority items cleanly down to 0 ambient star-dust state', () => {
    let store = createInitialInfomaticStore();
    for (const item of [...store.priorityItems]) {
      store = dismissPriorityItem(store, item.id);
    }
    assert.equal(store.priorityItems.length, 0);
    assert.equal(getActiveStarDustCount(store), 0);
    assert.equal(getTopPriorityItem(store), null);
  });

  it('exposes the 4 required Simulate Incoming presets', () => {
    const labels = SIMULATE_INCOMING_PRESETS.map((p) => p.buttonLabel);
    assert.deepEqual(labels, [
      '+ Political Spam',
      '+ Cold Real-Estate Text',
      '+ Urgent Text',
      '+ Meeting in 15m',
    ]);
  });
});
