import assert from 'node:assert/strict';
import test from 'node:test';
import { WALLPAPERS } from '../data/apps';
import {
  APP_UNIVERSE_ARC_SKINS,
  ARC_SKINS,
  ARC_SKIN_LIST,
  CORE_ARC_SKINS,
  DEFAULT_ARC_SKIN,
  FROSTBITE_HUD_MOTION,
  GAME_UNIVERSE_ARC_SKINS,
  LOS_SANTOS_MOTION,
  MW2_TF141_MOTION,
  UNIVERSE_ARC_SKINS,
  buildTacticalOscilloscopePoints,
  computeDotMatrixDots,
  computeSegmentedBlocks,
  getArcSkinConfig,
  resolveArcSkinSurface,
  resolveEffectiveSkinAtmosphere,
  withAlpha,
} from './arcSkins';
import { sanitizeStoredConfig } from './launcherState';
import { VALID_VANE_THEMES, getVaneThemePalette } from './vaneThemes';

test('ARC_SKINS defines 7 Core structural skins, 7 Game Universe skins, and 2 App Universe skins with ZERO hardcoded hex colors', () => {
  assert.equal(DEFAULT_ARC_SKIN, 'graphite');
  assert.equal(CORE_ARC_SKINS.length, 7);
  assert.equal(GAME_UNIVERSE_ARC_SKINS.length, 7);
  assert.equal(APP_UNIVERSE_ARC_SKINS.length, 2);
  assert.equal(UNIVERSE_ARC_SKINS.length, 9);
  assert.equal(ARC_SKIN_LIST.length, 16);

  // Structural guarantee: ARC_SKINS config carries zero static color tokens
  const serialized = JSON.stringify(ARC_SKINS);
  assert.equal(/#[0-9a-f]{3,6}/i.test(serialized), false, 'ARC_SKINS must not hardcode hex colors');

  const graphite = resolveArcSkinSurface(ARC_SKINS.graphite, getVaneThemePalette('opalescent', WALLPAPERS[0]));
  assert.equal(graphite.skin.scrimBlurPx, 0);
  assert.equal(graphite.skin.sliderTrackStyle, 'dot-matrix');
  assert.notEqual(graphite.wedgeHoverFill, graphite.outerToggleOnFill);
  assert.equal(graphite.primaryColor, '#EE4139');
  // Core structural skins
  assert.equal(ARC_SKINS.glass.sliceTopology, 'segmented-wedges');
  assert.equal(ARC_SKINS.glass.sliderTrackStyle, 'pill-capsule');

  assert.equal(ARC_SKINS['star-dust'].sliceTopology, 'floating-nodes');
  assert.equal(ARC_SKINS['star-dust'].sliderTrackStyle, 'dot-matrix');
  assert.equal(ARC_SKINS['star-dust'].dotCount, 16);

  assert.equal(ARC_SKINS.monolith.sliceTopology, 'monolith-wheel');
  assert.equal(ARC_SKINS.monolith.sliderTrackStyle, 'hairline-gauge');
  assert.equal(ARC_SKINS.monolith.wedgeGapDeg, 0);

  assert.equal(ARC_SKINS['faceted-aperture'].sliceTopology, 'faceted-blades');
  assert.equal(ARC_SKINS['faceted-aperture'].sliderTrackStyle, 'aperture-ribbon');

  assert.equal(ARC_SKINS['tactical-wheel'].sliceTopology, 'tactical-sectors');
  assert.equal(ARC_SKINS['tactical-wheel'].sliderTrackStyle, 'segmented-blocks');

  assert.equal(ARC_SKINS['chrono-dial'].sliceTopology, 'chrono-bezel');
  assert.equal(ARC_SKINS['chrono-dial'].sliderTrackStyle, 'chrono-needle');
  assert.equal(ARC_SKINS['chrono-dial'].showRadialTicks, true);

  // Universe skins define valid default palettes & distinct hardware aesthetics
  for (const skin of UNIVERSE_ARC_SKINS) {
    assert.equal(skin.category, 'universe');
    assert.ok(skin.defaultPalette, `Universe skin ${skin.id} must specify defaultPalette`);
    assert.ok(
      VALID_VANE_THEMES.includes(skin.defaultPalette),
      `Universe skin ${skin.id} defaultPalette must exist in VANE_THEME_CATALOG`
    );
    assert.notEqual(skin.universeEffect, 'none');
  }

  assert.equal(ARC_SKINS.pipboy.sliderTrackStyle, 'nixie-tubes');
  assert.equal(ARC_SKINS.sheikah.sliderTrackStyle, 'rune-track');
  assert.equal(ARC_SKINS.cyberpunk.sliderTrackStyle, 'netrunner-bars');
  assert.equal(ARC_SKINS.omnitool.sliceTopology, 'holo-plates');
  assert.equal(ARC_SKINS.tf141.name, 'Tactical Uplink');
  assert.equal(ARC_SKINS.tf141.inspiration, 'CoD: MW2 (2009)');
  assert.equal(ARC_SKINS.tf141.sliceTopology, 'mil-spec-brackets');
  assert.equal(ARC_SKINS.tf141.surfaceMaterial, 'nvg-carbon');
  assert.equal(ARC_SKINS.tf141.sliderTrackStyle, 'ballistic-ticks');
  assert.equal(ARC_SKINS.tf141.subcategory, 'games');
  assert.equal(ARC_SKINS.tf141.wedgeCornerRadius, 1);
  assert.equal(ARC_SKINS.tf141.outerCornerRadius, 1);
  assert.equal(ARC_SKINS.tf141.monochromeIcons, true);
  assert.equal(ARC_SKINS.tf141.telemetryStyle, 'hud-slash');
  assert.equal(ARC_SKINS.tf141.blockCount, 16);
  assert.equal(ARC_SKINS.frostbite.sliceTopology, 'frostbite-angled');
  assert.equal(ARC_SKINS.frostbite.surfaceMaterial, 'frost-glass');
  assert.equal(ARC_SKINS.frostbite.sliderTrackStyle, 'dual-rail');
  assert.equal(ARC_SKINS.frostbite.outerButtonShape, 'diamond-frames');
  assert.equal(ARC_SKINS.frostbite.subcategory, 'games');
  assert.equal(ARC_SKINS['los-santos'].sliceTopology, 'weapon-wheel');
  assert.equal(ARC_SKINS['los-santos'].surfaceMaterial, 'asphalt-wheel');
  assert.equal(ARC_SKINS['los-santos'].sliderTrackStyle, 'gta-stat-bars');
  assert.equal(ARC_SKINS['los-santos'].outerButtonShape, 'flush-rim');
  assert.equal(ARC_SKINS['los-santos'].monochromeIcons, true);
  assert.equal(ARC_SKINS['los-santos'].wedgeStrokeWidth, 3.5);
  assert.equal(ARC_SKINS['los-santos'].subcategory, 'games');
  assert.equal(ARC_SKINS['spatial-glass'].sliceTopology, 'spatial-orbs');
  assert.equal(ARC_SKINS['spatial-glass'].subcategory, 'apps');
  assert.equal(ARC_SKINS['discord-blurple'].sliceTopology, 'squircle-cards');
  assert.equal(ARC_SKINS['discord-blurple'].subcategory, 'apps');
});

test('resolveArcSkinSurface & resolveEffectiveSkinAtmosphere decouple Skin geometry from Color Palette overrides', () => {
  const wp = WALLPAPERS[0];

  // Pip-Boy CRT skin with its default Pip-Boy palette -> phosphor green #39FF88 & amber #FBBF24
  const pipboyPal = getVaneThemePalette('pipboy', wp);
  const pipboySurface = resolveArcSkinSurface(ARC_SKINS.pipboy, pipboyPal);
  assert.equal(pipboySurface.primaryColor, '#39FF88');
  assert.equal(pipboySurface.secondaryColor, '#FBBF24');
  assert.equal(pipboySurface.wedgeActiveStroke, '#39FF88');
  assert.equal(JSON.stringify(pipboySurface).toLowerCase().includes('#38bdf8'), false);

  // Tactical Uplink (CoD: MW2 2009) + Frostbite + Los Santos resolve cleanly from their palettes
  const tfPal = getVaneThemePalette('tf141', wp);
  const tfSurface = resolveArcSkinSurface(ARC_SKINS.tf141, tfPal);
  assert.equal(tfSurface.primaryColor, '#A3E635');
  assert.equal(tfSurface.secondaryColor, '#76B900');
  assert.equal(tfSurface.wedgeFill, 'rgba(16, 20, 14, 0.88)');
  assert.equal(tfSurface.wedgeHoverFill, 'rgba(163, 230, 53, 0.2)');
  assert.equal(tfSurface.wedgeActiveStroke, '#A3E635');
  assert.equal(tfSurface.brightnessStart, '#A3E635');
  assert.equal(tfSurface.volumeEnd, '#A3E635');
  assert.equal(tfSurface.iconColor, '#E8E8DC');
  assert.equal(tfSurface.iconHoverColor, '#E4F5C8');
  assert.equal(MW2_TF141_MOTION.idleDriftDeg, 0);
  assert.equal(MW2_TF141_MOTION.idleDriftIntervalMs, 0);
  assert.equal(MW2_TF141_MOTION.oscilloscopeBurstMs, 50);
  assert.equal(MW2_TF141_MOTION.phosphorBloomShadow, '0 0 8px rgba(163, 230, 53, 0.45)');
  assert.equal(MW2_TF141_MOTION.collapseMs, 60);
  assert.equal(MW2_TF141_MOTION.compassSpinMs, 120);
  assert.equal(MW2_TF141_MOTION.hoverBorderSnapMs, 0);
  assert.equal(MW2_TF141_MOTION.hoverDetentMs, 45);
  assert.equal(MW2_TF141_MOTION.hoverGlowExitMs, 140);
  assert.equal(MW2_TF141_MOTION.toggleDoubleBlinkMs, 90);
  assert.equal(MW2_TF141_MOTION.bannerWipeMs, 90);
  assert.equal(MW2_TF141_MOTION.bannerTextFlashMs, 40);
  assert.equal(MW2_TF141_MOTION.cancelStrobeHz, 2);

  // Oscilloscope trace generator produces distinct idle sonar blip vs jagged radio-chatter bursts
  const oscIdle = buildTacticalOscilloscopePoints('idle', 0, 180, 12);
  const oscBurst1 = buildTacticalOscilloscopePoints('burst', 1, 180, 12);
  const oscBurst2 = buildTacticalOscilloscopePoints('burst', 2, 180, 12);
  assert.ok(oscIdle.split(' ').length >= 8);
  assert.ok(oscBurst1.split(' ').length > oscIdle.split(' ').length);
  assert.notEqual(oscBurst1, oscBurst2);

  const fbPal = getVaneThemePalette('frostbite', wp);
  const fbSurface = resolveArcSkinSurface(ARC_SKINS.frostbite, fbPal);
  assert.equal(fbSurface.primaryColor, '#38BDF8');
  assert.equal(fbSurface.secondaryColor, '#F97316');
  assert.equal(fbSurface.wedgeFill, 'rgba(8, 18, 28, 0.78)');
  assert.equal(fbSurface.wedgeHoverFill, 'rgba(56, 189, 248, 0.26)');
  assert.equal(fbSurface.wedgeActiveStroke, '#7DD3FC');
  assert.equal(fbSurface.outerToggleOnFill, 'rgba(249, 115, 22, 0.28)');
  assert.equal(FROSTBITE_HUD_MOTION.openMs, 110);
  assert.equal(FROSTBITE_HUD_MOTION.borderLeadMs, 20);
  assert.equal(FROSTBITE_HUD_MOTION.hoverSlideMs, 50);
  assert.equal(FROSTBITE_HUD_MOTION.hoverSlidePx, 3);
  assert.equal(FROSTBITE_HUD_MOTION.textScanWipeMs, 35);
  assert.equal(FROSTBITE_HUD_MOTION.slantDeg, 18);

  const lsPal = getVaneThemePalette('los-santos', wp);
  const lsSurface = resolveArcSkinSurface(ARC_SKINS['los-santos'], lsPal);
  assert.equal(lsSurface.primaryColor, '#22C55E');
  assert.equal(lsSurface.secondaryColor, '#3B82F6');
  assert.equal(lsSurface.wedgeFill, 'rgba(16, 18, 22, 0.88)');
  assert.equal(lsSurface.dividerStroke, '#0B0D10');
  assert.equal(lsSurface.iconColor, '#FFFFFF');
  assert.deepEqual(lsPal.atmosphere.auraParticlePalette, ['#3B82F6', '#22C55E', '#F97316']);
  assert.equal(LOS_SANTOS_MOTION.openPopMs, 75);
  assert.equal(LOS_SANTOS_MOTION.openPopScaleFrom, 0.92);
  assert.equal(LOS_SANTOS_MOTION.hoverPopMs, 40);
  assert.equal(LOS_SANTOS_MOTION.hoverPopScale, 1.04);
  assert.equal(LOS_SANTOS_MOTION.hoverRimSnapMs, 0);
  assert.equal(LOS_SANTOS_MOTION.spokeWidthPx, 3.5);
  assert.equal(LOS_SANTOS_MOTION.statSegments, 5);

  // Sheikah Slate Universe Skin overridden with Sakura Pulse Color Palette:
  // Keeps Sheikah filigree & rune-diamonds atmosphere while adopting Sakura colors!
  const sakuraPal = getVaneThemePalette('sakura-pulse', wp);
  const sheikahSakura = resolveArcSkinSurface(ARC_SKINS.sheikah, sakuraPal);
  const sheikahSakuraAtmo = resolveEffectiveSkinAtmosphere(ARC_SKINS.sheikah, sakuraPal);
  assert.equal(sheikahSakura.primaryColor, sakuraPal.primary);
  assert.equal(sheikahSakura.secondaryColor, sakuraPal.secondary);
  assert.equal(sheikahSakuraAtmo.overlayEffect, 'sheikah-filigree');
  assert.equal(sheikahSakuraAtmo.telemetryStyle, 'rune-diamonds');

  // Star-Dust + Night City Net -> transparent negative space + cyber yellow & hot magenta
  const cyberPal = getVaneThemePalette('cyberpunk', wp);
  const stardustCyber = resolveArcSkinSurface(ARC_SKINS['star-dust'], cyberPal);
  assert.equal(stardustCyber.wedgeFill, 'transparent');
  assert.equal(stardustCyber.wedgeStroke, 'transparent');
  assert.equal(stardustCyber.primaryColor, '#FCEE0A');
  assert.equal(stardustCyber.secondaryColor, '#FF2A6D');

  // Monolith + N7 Omni-Tool -> continuous 0deg gap wheel + omni orange primary & hairline seams
  const omniPal = getVaneThemePalette('omnitool', wp);
  const monolithOmni = resolveArcSkinSurface(ARC_SKINS.monolith, omniPal);
  assert.equal(monolithOmni.skin.wedgeGapDeg, 0);
  assert.equal(monolithOmni.primaryColor, omniPal.primary);
  assert.equal(monolithOmni.dividerStroke, withAlpha(omniPal.border, 0.36));
});

test('computeDotMatrixDots generates 16 graduated dots that scale up and illuminate with value', () => {
  const halfDots = computeDotMatrixDots(0.5, 16);
  assert.equal(halfDots.length, 16);
  const litHalf = halfDots.filter((d) => d.lit);
  const unlitHalf = halfDots.filter((d) => !d.lit);
  assert.ok(litHalf.length >= 8 && litHalf.length <= 9);
  assert.ok(unlitHalf.length >= 7);

  const frontier = halfDots.find((d) => d.isFrontier);
  assert.ok(frontier);
  assert.ok(frontier.radiusPx > unlitHalf[0].radiusPx);
  assert.equal(frontier.opacity, 1);

  const highDots = computeDotMatrixDots(0.9, 16);
  assert.ok(highDots.filter((d) => d.lit).length > litHalf.length);
});

test('computeSegmentedBlocks produces crisp discrete blocks matching segmented slider levels', () => {
  const blocks = computeSegmentedBlocks(0.7, 10);
  assert.equal(blocks.length, 10);
  assert.equal(blocks.filter((b) => b.lit).length, 7);
  for (let i = 0; i < blocks.length; i++) {
    assert.ok(blocks[i].startFrac < blocks[i].endFrac);
    if (i > 0) {
      assert.ok(blocks[i].startFrac > blocks[i - 1].endFrac);
    }
  }
});

test('getArcSkinConfig & sanitizeStoredConfig preserve valid skins and migrate retired skins & architectures', () => {
  assert.equal(getArcSkinConfig('tactical-wheel').id, 'tactical-wheel');
  assert.equal(getArcSkinConfig('pipboy').id, 'pipboy');
  assert.equal(getArcSkinConfig('blueprint').id, 'tactical-wheel');
  assert.equal(getArcSkinConfig('noir').id, 'monolith');
  assert.equal(getArcSkinConfig('invalid-skin').id, 'graphite');

  const valid = sanitizeStoredConfig({ arcSkin: 'chrono-dial' });
  assert.equal(valid.arcSkin, 'chrono-dial');

  // Retired architectures migrate cleanly to Kinetic Orbit + matching structural skin
  const migratedAperture = sanitizeStoredConfig({
    edgeControlStyle: 'aperture' as unknown as 'orbit',
  });
  assert.equal(migratedAperture.edgeControlStyle, 'orbit');
  assert.equal(migratedAperture.arcSkin, 'faceted-aperture');

  const migratedWheel = sanitizeStoredConfig({
    edgeControlStyle: 'wheel' as unknown as 'orbit',
  });
  assert.equal(migratedWheel.edgeControlStyle, 'orbit');
  assert.equal(migratedWheel.arcSkin, 'tactical-wheel');

  const migratedDial = sanitizeStoredConfig({
    edgeControlStyle: 'dial' as unknown as 'orbit',
  });
  assert.equal(migratedDial.edgeControlStyle, 'orbit');
  assert.equal(migratedDial.arcSkin, 'chrono-dial');

  const fallback = sanitizeStoredConfig({ arcSkin: 'not-a-skin' });
  assert.equal(fallback.arcSkin, 'graphite');
});
