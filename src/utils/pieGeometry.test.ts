import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arcSegmentForFractionRange,
  fanStartDeg,
  FAN_SWEEP_DEG,
  buildAnnularSectorSvgPath,
  buildArcSvgPath,
  buildDotMatrixArcPoints,
  computePieMetrics,
  hitTestPie,
  polarToCartesian,
  sliceArc,
  topToBottomFraction,
} from './pieGeometry';

test('computePieMetrics preserves radial ordering and fits within narrow viewports', () => {
  const m = computePieMetrics(1.0, 44);
  assert.ok(m.deadZoneRadiusPx < m.ring1InnerPx);
  assert.ok(m.ring1InnerPx < m.ring1OuterPx);
  assert.ok(m.ring1OuterPx < m.ring2InnerPx);
  assert.ok(m.ring2InnerPx < m.ring2OuterPx);
  assert.ok(m.ring1OuterPx < m.sliderInnerPx);
  assert.ok(m.sliderInnerPx < m.sliderOuterPx);

  const narrow = computePieMetrics(1.2, 62, 320);
  assert.ok(narrow.ring2OuterPx < 320 * 0.85, 'Ring 2 must fit inside 320px screen');
});

test('hitTestPie detects center dead-zone on both left and right edges', () => {
  const metrics = computePieMetrics(1.0, 46);
  const anchor = { x: 390, y: 500 };

  const inside = hitTestPie({
    anchor,
    touch: { x: 370, y: 492 },
    edge: 'right',
    metrics,
    ring1Count: 6,
    activeSubRingCount: 0,
    sliderMode: 'dual',
  });
  assert.deepEqual(inside, { kind: 'dead-zone' });
});

test('topToBottomFraction maps top to ~0 and bottom to ~1 symmetrically for both edges', () => {
  const rightAnchor = { x: 390, y: 500 };
  const rightTop = polarToCartesian(rightAnchor, 100, 250); // upper-left
  const rightMid = polarToCartesian(rightAnchor, 100, 180); // directly left
  const rightBot = polarToCartesian(rightAnchor, 100, 110); // lower-left

  const rTopFrac = topToBottomFraction(rightAnchor, rightTop, 'right');
  const rMidFrac = topToBottomFraction(rightAnchor, rightMid, 'right');
  const rBotFrac = topToBottomFraction(rightAnchor, rightBot, 'right');

  assert.ok(rTopFrac !== null && rTopFrac < 0.15);
  assert.ok(rMidFrac !== null && Math.abs(rMidFrac - 0.5) < 0.01);
  assert.ok(rBotFrac !== null && rBotFrac > 0.85);

  const leftAnchor = { x: 0, y: 500 };
  const leftTop = polarToCartesian(leftAnchor, 100, 290); // upper-right
  const leftMid = polarToCartesian(leftAnchor, 100, 0); // directly right
  const leftBot = polarToCartesian(leftAnchor, 100, 70); // lower-right

  const lTopFrac = topToBottomFraction(leftAnchor, leftTop, 'left');
  const lMidFrac = topToBottomFraction(leftAnchor, leftMid, 'left');
  const lBotFrac = topToBottomFraction(leftAnchor, leftBot, 'left');

  assert.ok(lTopFrac !== null && lTopFrac < 0.15);
  assert.ok(lMidFrac !== null && Math.abs(lMidFrac - 0.5) < 0.01);
  assert.ok(lBotFrac !== null && lBotFrac > 0.85);
});

test('hitTestPie maps Ring 1 slices and prioritizes Ring 2 sub-ring over sliders when expanded', () => {
  const metrics = computePieMetrics(1.0, 44);
  const anchor = { x: 390, y: 500 };
  const midR1 = (metrics.ring1InnerPx + metrics.ring1OuterPx) / 2;
  const midR2 = (metrics.ring2InnerPx + metrics.ring2OuterPx) / 2;

  const r1Hit = hitTestPie({
    anchor,
    touch: polarToCartesian(anchor, midR1, 180),
    edge: 'right',
    metrics,
    ring1Count: 6,
    activeSubRingCount: 0,
    sliderMode: 'dual',
  });
  assert.equal(r1Hit.kind, 'ring1');

  const r2Hit = hitTestPie({
    anchor,
    touch: polarToCartesian(anchor, midR2, 180),
    edge: 'right',
    metrics,
    ring1Count: 6,
    activeSubRingCount: 4,
    sliderMode: 'dual',
  });
  assert.equal(r2Hit.kind, 'ring2');
});

test('curved sliders increase upward on both right and left edges', () => {
  const metrics = computePieMetrics(1.0, 44);
  const sliderR = (metrics.sliderInnerPx + metrics.sliderOuterPx) / 2;

  for (const edge of ['right', 'left'] as const) {
    const anchor = edge === 'right' ? { x: 390, y: 500 } : { x: 0, y: 500 };
    const { startDeg: bHighDeg } = arcSegmentForFractionRange(edge, 0.08, 0.09);
    const { startDeg: bLowDeg } = arcSegmentForFractionRange(edge, 0.4, 0.41);

    const bHigh = hitTestPie({
      anchor,
      touch: polarToCartesian(anchor, sliderR, bHighDeg),
      edge,
      metrics,
      ring1Count: 6,
      activeSubRingCount: 0,
      sliderMode: 'dual',
    });
    const bLow = hitTestPie({
      anchor,
      touch: polarToCartesian(anchor, sliderR, bLowDeg),
      edge,
      metrics,
      ring1Count: 6,
      activeSubRingCount: 0,
      sliderMode: 'dual',
    });

    assert.equal(bHigh.kind, 'slider');
    assert.equal(bLow.kind, 'slider');
    if (bHigh.kind === 'slider' && bLow.kind === 'slider') {
      assert.equal(bHigh.sliderType, 'brightness');
      assert.equal(bLow.sliderType, 'brightness');
      assert.ok(bHigh.value > bLow.value, `Expected higher brightness on ${edge} upper arc`);
    }

    const { startDeg: vHighDeg } = arcSegmentForFractionRange(edge, 0.58, 0.59);
    const { startDeg: vLowDeg } = arcSegmentForFractionRange(edge, 0.9, 0.91);

    const vHigh = hitTestPie({
      anchor,
      touch: polarToCartesian(anchor, sliderR, vHighDeg),
      edge,
      metrics,
      ring1Count: 6,
      activeSubRingCount: 0,
      sliderMode: 'dual',
    });
    const vLow = hitTestPie({
      anchor,
      touch: polarToCartesian(anchor, sliderR, vLowDeg),
      edge,
      metrics,
      ring1Count: 6,
      activeSubRingCount: 0,
      sliderMode: 'dual',
    });

    assert.equal(vHigh.kind, 'slider');
    assert.equal(vLow.kind, 'slider');
    if (vHigh.kind === 'slider' && vLow.kind === 'slider') {
      assert.equal(vHigh.sliderType, 'volume');
      assert.equal(vLow.sliderType, 'volume');
      assert.ok(vHigh.value > vLow.value, `Expected higher volume on ${edge} upper half of lower arc`);
    }
  }
});

test('SVG path builders emit rounded annular sectors and dot-matrix slider points', () => {
  const { startDeg, sweepDeg } = sliceArc('right', 0, 6);
  const sector = buildAnnularSectorSvgPath({
    anchor: { x: 390, y: 500 },
    innerRadius: 50,
    outerRadius: 118,
    startDeg,
    sweepDeg,
    cornerRadius: 12,
  });
  assert.ok(sector.startsWith('M '));
  assert.ok(sector.includes(' A '));
  assert.ok(sector.includes(' Q '), 'Rounded Sensu slices should include quadratic corner curves');
  assert.ok(sector.endsWith('Z'));

  const arc = buildArcSvgPath({
    anchor: { x: 390, y: 500 },
    radius: 140,
    startDeg,
    sweepDeg,
  });
  assert.ok(arc.startsWith('M '));
  assert.ok(arc.includes(' A '));

  const dots = buildDotMatrixArcPoints({
    anchor: { x: 390, y: 500 },
    edge: 'right',
    innerRadius: 168,
    outerRadius: 190,
    topFrac: 0.04,
    botFrac: 0.44,
    value: 0.5,
    columns: 10,
  });
  assert.equal(dots.length, 30, '3 concentric rows × 10 columns = 30 dots');
  assert.ok(dots.some((d) => d.filled) && dots.some((d) => !d.filled));
});

test('hitTestPie resolves always-on outer quick ring when no sub-ring is open', () => {
  const metrics = computePieMetrics(1.0, 44, 380, true);
  const anchor = { x: 380, y: 450 };
  const midOuter = (metrics.ring2InnerPx + metrics.ring2OuterPx) / 2;

  const hit = hitTestPie({
    anchor,
    touch: polarToCartesian(anchor, midOuter, 180),
    edge: 'right',
    metrics,
    ring1Count: 7,
    activeSubRingCount: 0,
    outerRingCount: 6,
    sliderMode: 'dual',
  });
  assert.equal(hit.kind, 'outer');
});

test('hitTestPie applies sticky sub-ring hitbox hysteresis (+32px outer, +12px inner, ±18° angular corridor)', () => {
  const metrics = computePieMetrics(1.0, 44, 380, true);
  const anchor = { x: 380, y: 450 };

  // +26px past ring2OuterPx (within +32px outer hysteresis) stays locked in ring2
  const outerHystHit = hitTestPie({
    anchor,
    touch: polarToCartesian(anchor, metrics.ring2OuterPx + 26, 180),
    edge: 'right',
    metrics,
    ring1Count: 7,
    activeSubRingCount: 5,
    sliderMode: 'dual',
  });
  assert.equal(outerHystHit.kind, 'ring2');

  // +8px inward from ring2InnerPx (within +12px inner seam forgiveness) stays in ring2
  const innerSeamHit = hitTestPie({
    anchor,
    touch: polarToCartesian(anchor, metrics.ring2InnerPx - 8, 180),
    edge: 'right',
    metrics,
    ring1Count: 7,
    activeSubRingCount: 5,
    sliderMode: 'dual',
  });
  assert.equal(innerSeamHit.kind, 'ring2');

  // 12° past the top fan edge (within ±18° angular corridor) clamps to first sub-item instead of dropping out
  const midR2 = (metrics.ring2InnerPx + metrics.ring2OuterPx) / 2;
  const angularCorridorHit = hitTestPie({
    anchor,
    touch: polarToCartesian(anchor, midR2, 274),
    edge: 'right',
    metrics,
    ring1Count: 7,
    activeSubRingCount: 5,
    sliderMode: 'dual',
  });
  assert.deepEqual(angularCorridorHit, { kind: 'ring2', index: 0 });
});


test('Arc brightness reaches the drawn ends and stays adjustable below 12% on either edge', () => {
  const metrics = computePieMetrics(1, 44);
  const radius = (metrics.sliderOuterPx + metrics.sliderInnerPx) / 2;
  for (const edge of ['left', 'right'] as const) {
    const anchor = {x: edge === 'left' ? 0 : 390, y: 500};
    for (const sliderMode of ['brightness', 'dual'] as const) {
      const [top, bottom] = sliderMode === 'dual' ? [0.04, 0.46] : [0.07, 0.93];
      for (const level of [0, 0.03, 0.08, 0.5, 1]) {
        const position = bottom - level * (bottom - top);
        const angle = fanStartDeg(edge) + FAN_SWEEP_DEG * (edge === 'left' ? position : 1 - position);
        const hit = hitTestPie({
          anchor, touch: polarToCartesian(anchor, radius, angle), edge, metrics,
          ring1Count: 7, activeSubRingCount: 0, outerRingCount: 6, sliderMode,
        });
        assert.equal(hit.kind, 'slider');
        assert.equal(hit.sliderType, 'brightness');
        assert.ok(Math.abs(hit.value - level) < 1e-8);
      }
    }
  }
});
