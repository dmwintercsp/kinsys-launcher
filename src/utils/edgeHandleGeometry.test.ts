import test from 'node:test';
import assert from 'node:assert/strict';
import type { HandleShape } from '../types/launcher';
import {
  computeEdgeHandleDimensions,
  MAX_HANDLE_THICKNESS_DP,
  MIN_HANDLE_THICKNESS_DP,
} from './edgeHandleGeometry';

const ALL_SHAPES: HandleShape[] = [
  'prism',
  'vernier',
  'meniscus',
  'pulse',
  'tab',
  'pill',
  'drop',
  'aurora',
  'thread',
  'glow',
  'beads',
  'moon',
];

test('every edge handle shape strictly thins from 14dp all the way down to 1dp without stalling at 5dp', () => {
  for (const shape of ALL_SHAPES) {
    let prevWidth = 0;
    for (let dp = MIN_HANDLE_THICKNESS_DP; dp <= MAX_HANDLE_THICKNESS_DP; dp++) {
      const dims = computeEdgeHandleDimensions(shape, dp);
      assert.ok(
        dims.widthPx > prevWidth,
        `Expected ${shape} width at ${dp}dp (${dims.widthPx}px) to be strictly greater than at ${dp - 1}dp (${prevWidth}px)`
      );
      prevWidth = dims.widthPx;
    }

    const at5 = computeEdgeHandleDimensions(shape, 5);
    const at2 = computeEdgeHandleDimensions(shape, 2);
    const at1 = computeEdgeHandleDimensions(shape, 1);

    assert.ok(
      at1.widthPx < at2.widthPx && at2.widthPx < at5.widthPx,
      `Expected ${shape} to continue thinning below 5dp: 1dp=${at1.widthPx}, 2dp=${at2.widthPx}, 5dp=${at5.widthPx}`
    );
  }
});

test('pill and tab shapes reach ultra-thin dimensions at 1dp and hide inner tab grip when narrow', () => {
  const pill1 = computeEdgeHandleDimensions('pill', 1);
  assert.equal(pill1.widthPx, 1);

  const tab1 = computeEdgeHandleDimensions('tab', 1);
  assert.ok(tab1.widthPx <= 2, `Expected 1dp tab to be <= 2px wide, got ${tab1.widthPx}px`);
  assert.equal(tab1.showGrip, false);

  const tab3 = computeEdgeHandleDimensions('tab', 3);
  assert.ok(tab3.widthPx < 5, `Expected 3dp tab to be < 5px wide, got ${tab3.widthPx}px`);
  assert.equal(tab3.showGrip, false);

  const tab6 = computeEdgeHandleDimensions('tab', 6);
  assert.equal(tab6.showGrip, true);
});
