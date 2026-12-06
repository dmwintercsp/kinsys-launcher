import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCognitiveStatePhysics,
  getMorphologyIndex,
  sampleArtifactColors,
  VIDEO_CHROMATIC_PHASES,
} from './artifactConfig';

test('sampleArtifactColors returns exact static phase colors and cycles smoothly in video-cycle mode', () => {
  const rose = sampleArtifactColors('rose-aurora', 0);
  assert.deepEqual(rose.primary, VIDEO_CHROMATIC_PHASES[0].primary);

  const emerald = sampleArtifactColors('emerald-veil', 12);
  assert.deepEqual(emerald.primary, VIDEO_CHROMATIC_PHASES[4].primary);

  const t0 = sampleArtifactColors('video-cycle', 0);
  const tMid = sampleArtifactColors('video-cycle', 13);
  assert.notEqual(
    t0.primary.r.toFixed(2),
    tMid.primary.r.toFixed(2),
    'Video cycle should transition chromatic spectrum over time'
  );
  for (const ch of ['r', 'g', 'b'] as const) {
    assert.ok(tMid.primary[ch] >= 0 && tMid.primary[ch] <= 1);
    assert.ok(tMid.highlight[ch] >= 0 && tMid.highlight[ch] <= 1);
  }
});

test('getCognitiveStatePhysics scales energy cleanly from idle to thinking', () => {
  const idle = getCognitiveStatePhysics('idle');
  const listening = getCognitiveStatePhysics('listening');
  const thinking = getCognitiveStatePhysics('thinking');

  assert.ok(idle.speed < listening.speed);
  assert.ok(listening.speed < thinking.speed);
  assert.ok(thinking.dispersion > idle.dispersion);
});

test('ARTIFACT_MORPHOLOGIES exposes Opalescent Orb as the sole physical form and Opal Pearl highlights are bright', () => {
  assert.equal(getMorphologyIndex('caustic-veil'), 0);

  const opal = sampleArtifactColors('opal-pearl', 4.5);
  assert.ok(opal.highlight.r > 0.9 && opal.highlight.g > 0.9 && opal.highlight.b > 0.9);
  assert.ok(opal.primary.b > 0.9);
});
