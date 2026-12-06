import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AURA_MORPH_DURATION_MS,
  AURA_PILL_SIZE_PX,
  AURA_SPECK_SIZE_PX,
  CONTEXT_DUST_SPECS,
  evalBloomSpringProgress,
  evalCollapseReturnProgress,
  evalDustParticleLocalPosition,
  interpolateDustMorphFrame,
} from './auraDustMorph';

test('CONTEXT_DUST_SPECS selects 3 original cloud dust particles orbiting cleanly outside the 0.81 core', () => {
  assert.equal(CONTEXT_DUST_SPECS.length, 3);
  for (const spec of CONTEXT_DUST_SPECS) {
    assert.ok(spec.radius >= 1.15 && spec.radius <= 1.38, 'Radius fits natural swirling dust cloud');
    for (let t = 0; t < 20; t += 0.5) {
      const pos = evalDustParticleLocalPosition(spec, t, 1.0, 0.0, true);
      const dist = Math.hypot(pos.x, pos.y, pos.z);
      assert.ok(dist > 1.0, 'Dust speck stays outside the 0.98 liquid-glass membrane');
    }
  }
});

test('bloom spring and collapse return curves span 280ms smoothly with exact boundary values', () => {
  assert.equal(AURA_MORPH_DURATION_MS, 280);
  assert.equal(evalBloomSpringProgress(0), 0);
  assert.equal(evalBloomSpringProgress(280), 1);
  const midHigh = evalBloomSpringProgress(180);
  assert.ok(midHigh > 0.95 && midHigh < 1.12, `Expected organic spring settle, got ${midHigh}`);

  assert.equal(evalCollapseReturnProgress(0), 1);
  assert.equal(evalCollapseReturnProgress(280), 0);
  let prev = 1;
  for (let ms = 20; ms <= 280; ms += 20) {
    const val = evalCollapseReturnProgress(ms);
    assert.ok(val <= prev && val >= 0, `Collapse must be monotonically non-increasing: ${val} <= ${prev}`);
    prev = val;
  }
});

test('interpolateDustMorphFrame morphs continuously from exact 3px origin speck to 48px frosted-glass pill', () => {
  const origin = { x: -34.5, y: -22.2 };
  const target = { x: -102, y: -121 };

  const start = interpolateDustMorphFrame(origin, target, 0);
  assert.equal(start.x, origin.x);
  assert.equal(start.y, origin.y);
  assert.equal(start.sizePx, AURA_SPECK_SIZE_PX);
  assert.equal(start.iconOpacity, 0);
  assert.equal(start.glassOpacity, 0);
  assert.equal(start.coreGlowOpacity, 1);

  const mid = interpolateDustMorphFrame(origin, target, 0.5);
  assert.ok(mid.x < origin.x && mid.x > target.x);
  assert.ok(mid.y < origin.y && mid.y > target.y);
  assert.ok(mid.sizePx > 20 && mid.sizePx < 30);
  assert.ok(mid.glassOpacity > 0.5);

  const end = interpolateDustMorphFrame(origin, target, 1);
  assert.equal(end.x, target.x);
  assert.equal(end.y, target.y);
  assert.equal(end.sizePx, AURA_PILL_SIZE_PX);
  assert.equal(end.borderRadiusPx, 24);
  assert.equal(end.iconOpacity, 1);
  assert.equal(end.labelOpacity, 1);
  assert.equal(end.glassOpacity, 1);
  assert.equal(end.coreGlowOpacity, 0);
});
