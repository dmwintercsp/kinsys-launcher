import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFacetedBladeSvgPath,
  buildVernierArcTicks,
  computeSpineLayout,
  hitTestSpine,
} from './edgeControlGeometry';

test('buildVernierArcTicks produces graduated major/minor ticks with accurate fill ratio', () => {
  const ticks = buildVernierArcTicks({
    anchor: { x: 375, y: 420 },
    edge: 'right',
    innerRadius: 155,
    outerRadius: 175,
    topFrac: 0.04,
    botFrac: 0.46,
    value: 0.5,
    tickCount: 21,
  });

  assert.equal(ticks.length, 21);
  assert.ok(ticks.some((t) => t.major));
  assert.ok(ticks.some((t) => !t.major));
  const filledCount = ticks.filter((t) => t.filled).length;
  assert.ok(filledCount >= 10 && filledCount <= 12, `Expected ~half filled, got ${filledCount}`);
  assert.ok(ticks.some((t) => t.isHead));
});

test('buildFacetedBladeSvgPath emits a valid closed chamfered polygon path', () => {
  const d = buildFacetedBladeSvgPath({
    anchor: { x: 375, y: 420 },
    innerRadius: 50,
    outerRadius: 105,
    startDeg: 140,
    sweepDeg: 26,
  });
  assert.ok(d.startsWith('M '));
  assert.ok(d.endsWith(' Z'));
  const segments = d.split(' L ');
  assert.equal(segments.length, 8);
});

test('computeSpineLayout and hitTestSpine resolve primary, outer, sub-deck, sliders, and dead-zone', () => {
  const layout = computeSpineLayout({
    anchor: { x: 375, y: 420 },
    edge: 'right',
    stageWidth: 375,
    stageHeight: 667,
    ring1Count: 7,
    outerCount: 6,
    subRingCount: 0,
    sliderMode: 'dual',
  });

  assert.equal(layout.primaryNodes.length, 7);
  assert.equal(layout.outerNodes.length, 6);
  assert.ok(layout.brightnessSlider !== null);
  assert.ok(layout.volumeSlider !== null);

  // Hit primary node 2
  const n2 = layout.primaryNodes[2];
  const hitPrimary = hitTestSpine({ x: n2.x, y: n2.y }, layout);
  assert.deepEqual(hitPrimary, { kind: 'ring1', index: 2 });

  // Hit outer quick node 4
  const o4 = layout.outerNodes[4];
  const hitOuter = hitTestSpine({ x: o4.x, y: o4.y }, layout);
  assert.deepEqual(hitOuter, { kind: 'outer', index: 4 });

  // Hit brightness slider near top -> value near 1
  const bSlider = layout.brightnessSlider!;
  const hitBright = hitTestSpine({ x: bSlider.x, y: bSlider.topY + 2 }, layout);
  assert.equal(hitBright.kind, 'slider');
  if (hitBright.kind === 'slider') {
    assert.equal(hitBright.sliderType, 'brightness');
    assert.ok(hitBright.value > 0.9);
  }

  // Hit cancel zone flush against right bezel
  const hitDead = hitTestSpine({ x: 370, y: layout.deadZoneY }, layout);
  assert.deepEqual(hitDead, { kind: 'dead-zone' });

  // Sub-deck expansion layout
  const subLayout = computeSpineLayout({
    anchor: { x: 375, y: 420 },
    edge: 'right',
    stageWidth: 375,
    stageHeight: 667,
    ring1Count: 7,
    outerCount: 6,
    subRingCount: 5,
    sliderMode: 'dual',
  });
  assert.equal(subLayout.outerNodes.length, 0);
  assert.equal(subLayout.subNodes.length, 5);
  const subHit = hitTestSpine(
    { x: subLayout.subNodes[1].x, y: subLayout.subNodes[1].y },
    subLayout
  );
  assert.deepEqual(subHit, { kind: 'ring2', index: 1 });

  // Sticky sub-deck outward hysteresis (+26px further left on right edge) stays locked on sub-item
  const stickyOutHit = hitTestSpine(
    { x: subLayout.subNodes[2].x - subLayout.subNodes[2].size / 2 - 24, y: subLayout.subNodes[2].y },
    subLayout
  );
  assert.deepEqual(stickyOutHit, { kind: 'ring2', index: 2 });

  // Sticky sub-deck vertical corridor (+24px above top sub-item) clamps to top sub-item
  const stickyTopHit = hitTestSpine(
    { x: subLayout.subNodes[0].x, y: subLayout.subNodes[0].y - subLayout.subNodes[0].size / 2 - 20 },
    subLayout
  );
  assert.deepEqual(stickyTopHit, { kind: 'ring2', index: 0 });
});


test('Spine brightness reaches the system minimum with and without a volume slider', () => {
  for (const sliderMode of ['dual', 'brightness'] as const) {
    const layout = computeSpineLayout({
      anchor: { x: 390, y: 460 }, edge: 'right', stageWidth: 390, stageHeight: 910,
      ring1Count: 7, outerCount: 6, subRingCount: 0, sliderMode,
    });
    const {x, topY, bottomY} = layout.brightnessSlider!;
    for (const level of [0, 0.03, 0.08, 1]) {
      const hit = hitTestSpine({x, y: bottomY - level * (bottomY - topY)}, layout);
      assert.equal(hit.kind, 'slider');
      assert.equal(hit.sliderType, 'brightness');
      assert.ok(Math.abs(hit.value - level) < 1e-8);
    }
  }
});
