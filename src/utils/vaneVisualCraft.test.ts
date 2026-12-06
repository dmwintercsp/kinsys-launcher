import test from 'node:test';
import assert from 'node:assert/strict';
import { WALLPAPERS } from '../data/apps';
import { VANE_STYLE_CATALOG, VANE_THEME_CATALOG, getVaneThemePalette } from './vaneThemes';
import {
  EDGE_SWIPE_OPEN_THRESHOLD_PX,
  evaluateEdgeInwardSwipe,
  getArchitectureSliderSpec,
  getSkinSurfaceSpec,
} from './vaneVisualCraft';

test('Both Arc Architectures (Kinetic Orbit & Curved Spine) produce distinct slider specifications', () => {
  const wp = WALLPAPERS[0];
  const palette = getVaneThemePalette('expressive', wp);

  const specs = VANE_STYLE_CATALOG.map((s) =>
    getArchitectureSliderSpec(s.id, 'expressive', palette)
  );
  assert.equal(specs.length, 2);
  assert.equal(new Set(specs.map((s) => s.variant)).size, 2);
  assert.equal(new Set(specs.map((s) => s.sliderDesignId)).size, 2);

  assert.equal(getArchitectureSliderSpec('orbit', 'expressive', palette).thumbShape, 'orb');
  assert.equal(getArchitectureSliderSpec('spine', 'expressive', palette).variant, 'vertical-capsule');
});

test('getSkinSurfaceSpec provides clean material finishes for all 17 themes', () => {
  const wp = WALLPAPERS[0];
  for (const t of VANE_THEME_CATALOG) {
    const spec = getSkinSurfaceSpec(t.id, getVaneThemePalette(t.id, wp));
    assert.equal(spec.theme, t.id);
    assert.ok(spec.sliceStrokeWidth >= 1 && spec.sliceStrokeWidth <= 2);
  }
  assert.equal(
    getSkinSurfaceSpec('visionos', getVaneThemePalette('visionos', wp)).useSpecularGlassRim,
    true
  );
  assert.equal(
    getSkinSurfaceSpec('te-field', getVaneThemePalette('te-field', wp)).useMatteBevel,
    true
  );
});

test('evaluateEdgeInwardSwipe opens only on intentional inward edge slide, ignoring touch-hold and vertical scroll', () => {
  const holdRight = evaluateEdgeInwardSwipe({
    edge: 'right',
    startX: 350,
    startY: 420,
    currentX: 350,
    currentY: 420,
  });
  assert.equal(holdRight.shouldOpen, false);
  assert.equal(holdRight.progress, 0);

  const tinyMove = evaluateEdgeInwardSwipe({
    edge: 'right',
    startX: 350,
    startY: 420,
    currentX: 342,
    currentY: 422,
  });
  assert.equal(tinyMove.shouldOpen, false);

  const verticalScroll = evaluateEdgeInwardSwipe({
    edge: 'right',
    startX: 350,
    startY: 420,
    currentX: 330,
    currentY: 500,
  });
  assert.equal(verticalScroll.shouldOpen, false);

  const rightInward = evaluateEdgeInwardSwipe({
    edge: 'right',
    startX: 350,
    startY: 420,
    currentX: 350 - EDGE_SWIPE_OPEN_THRESHOLD_PX - 6,
    currentY: 425,
  });
  assert.equal(rightInward.shouldOpen, true);
  assert.equal(rightInward.progress, 1);

  const leftInward = evaluateEdgeInwardSwipe({
    edge: 'left',
    startX: 8,
    startY: 420,
    currentX: 8 + EDGE_SWIPE_OPEN_THRESHOLD_PX + 6,
    currentY: 416,
  });
  assert.equal(leftInward.shouldOpen, true);
});
