import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LAUNCHER_CONFIG, WALLPAPERS } from '../data/apps';
import { CORE_ARC_SKINS } from './arcSkins';
import {
  DEFAULT_ARC_THEME,
  THEME_ATMOSPHERES,
  VANE_STYLE_CATALOG,
  VANE_THEME_CATALOG,
  VALID_VANE_STYLES,
  VALID_VANE_THEMES,
  formatTelemetryLabel,
  getArcThemeCssVars,
  getThemesByCategory,
  getVaneStyleMeta,
  getVaneThemeMeta,
  getVaneThemePalette,
} from './vaneThemes';
import { sampleThemeAuraColors } from './artifactConfig';
import { sanitizeStoredConfig } from './launcherState';

test('VANE_STYLE_CATALOG restricts Arc Architecture strictly to 2 spatial geometries (Kinetic Orbit & Curved Spine)', () => {
  const ids = VANE_STYLE_CATALOG.map((s) => s.id);
  assert.deepEqual(ids, ['orbit', 'spine']);
  assert.equal(VALID_VANE_STYLES.length, 2);
  assert.equal(getVaneStyleMeta('orbit').label, 'Kinetic Orbit');
  assert.equal(getVaneStyleMeta('spine').label, 'Curved Spine');
});

test('VANE_THEME_CATALOG exposes 17 pure color-palette themes with zero duplicate Core Skin IDs', () => {
  assert.equal(DEFAULT_ARC_THEME, 'opalescent');
  assert.equal(VANE_THEME_CATALOG.length, 17);
  assert.equal(VALID_VANE_THEMES.length, 17);
  assert.equal(getThemesByCategory('all').length, 17);
  assert.equal(getThemesByCategory('games').length, 8);
  assert.equal(getThemesByCategory('apps').length, 3);
  assert.equal(getThemesByCategory('signature').length, 6);

  const gameIds = getThemesByCategory('games').map((t) => t.id);
  assert.deepEqual(gameIds, [
    'pipboy',
    'phantom',
    'sheikah',
    'cyberpunk',
    'omnitool',
    'tf141',
    'frostbite',
    'los-santos',
  ]);
  const appIds = getThemesByCategory('apps').map((t) => t.id);
  assert.deepEqual(appIds, ['te-field', 'visionos', 'blurple']);
  const signatureIds = getThemesByCategory('signature').map((t) => t.id);
  assert.deepEqual(signatureIds, [
    'opalescent',
    'solar-amber',
    'obsidian-ice',
    'sakura-pulse',
    'expressive',
    'retro',
  ]);

  // Ensure zero overlap between Color Palette IDs and Core Structural Skin IDs
  for (const coreSkin of CORE_ARC_SKINS) {
    assert.equal(
      (VALID_VANE_THEMES as string[]).includes(coreSkin.id),
      false,
      `Theme catalog must not duplicate Core Arc Skin '${coreSkin.id}'`
    );
  }
  assert.equal((VALID_VANE_THEMES as string[]).includes('dot'), false);
});

test('getVaneThemePalette returns canonical decoupled tokens and CSS variables for every theme', () => {
  const sampleWp = WALLPAPERS[0];
  const seenMotifs = new Set<string>();
  for (const theme of VANE_THEME_CATALOG) {
    const palette = getVaneThemePalette(theme.id, sampleWp);
    assert.ok(palette.primary.length > 0, `primary missing for ${theme.id}`);
    assert.ok(palette.secondary.length > 0, `secondary missing for ${theme.id}`);
    assert.ok(palette.surfaceTint.length > 0, `surfaceTint missing for ${theme.id}`);
    assert.ok(palette.border.length > 0, `border missing for ${theme.id}`);
    assert.ok(palette.glow.length > 0, `glow missing for ${theme.id}`);
    assert.ok(palette.sliceBg.length > 0, `sliceBg missing for ${theme.id}`);
    assert.ok(palette.sliceHoverBg.length > 0, `sliceHoverBg missing for ${theme.id}`);
    assert.ok(palette.hudText.length > 0, `hudText missing for ${theme.id}`);
    assert.ok(palette.motif.length > 0, `motif missing for ${theme.id}`);
    seenMotifs.add(palette.motif);

    const vars = getArcThemeCssVars(palette);
    assert.equal(vars['--arc-primary'], palette.primary);
    assert.equal(vars['--arc-secondary'], palette.secondary);
    assert.equal(vars['--arc-surface-tint'], palette.surfaceTint);
    assert.equal(vars['--arc-border'], palette.border);
    assert.equal(vars['--arc-glow'], palette.glow);
  }

  assert.equal(getVaneThemePalette('pipboy', sampleWp).motif, 'phosphor-crt');
  assert.equal(getVaneThemePalette('phantom', sampleWp).motif, 'velvet-slash');
  assert.equal(getVaneThemePalette('sheikah', sampleWp).motif, 'sheikah-rune');
  assert.equal(getVaneThemePalette('cyberpunk', sampleWp).motif, 'cyber-deck');
  assert.equal(getVaneThemePalette('omnitool', sampleWp).motif, 'holo-deck');
  assert.equal(getVaneThemePalette('tf141', sampleWp).motif, 'nvg-tac');
  assert.equal(getVaneThemePalette('frostbite', sampleWp).motif, 'frost-hud');
  assert.equal(getVaneThemePalette('los-santos', sampleWp).motif, 'ls-wheel');
  assert.equal(getVaneThemePalette('te-field', sampleWp).motif, 'studio-te');
  assert.equal(getVaneThemePalette('visionos', sampleWp).motif, 'vision-glass');
  assert.equal(getVaneThemePalette('blurple', sampleWp).motif, 'gaming-os');
  assert.equal(seenMotifs.size, 12);

  assert.equal(getVaneThemePalette('te-field', sampleWp).isLight, true);
  assert.equal(getVaneThemePalette('visionos', sampleWp).isLight, false);
  assert.equal(getVaneThemePalette('opalescent', sampleWp).isLight, false);
  assert.equal(getVaneThemePalette('pipboy', sampleWp).isLight, false);
  assert.equal(getVaneThemePalette('phantom', sampleWp).isLight, false);
});

test('sanitizeStoredConfig preserves valid architectures & themes, migrates legacy structural IDs, and rejects unknown values', () => {
  const base = DEFAULT_LAUNCHER_CONFIG;

  const spinePipboy = sanitizeStoredConfig({
    ...base,
    edgeControlStyle: 'spine',
    theme: 'pipboy',
  });
  assert.equal(spinePipboy.edgeControlStyle, 'spine');
  assert.equal(spinePipboy.theme, 'pipboy');

  // Legacy architecture IDs migrate cleanly to orbit + corresponding structural Arc Skin
  const migratedWheel = sanitizeStoredConfig({
    ...base,
    edgeControlStyle: 'wheel' as unknown as typeof base.edgeControlStyle,
    theme: 'pipboy',
  });
  assert.equal(migratedWheel.edgeControlStyle, 'orbit');
  assert.equal(migratedWheel.arcSkin, 'tactical-wheel');
  assert.equal(migratedWheel.theme, 'pipboy');

  const migratedDial = sanitizeStoredConfig({
    ...base,
    edgeControlStyle: 'dial' as unknown as typeof base.edgeControlStyle,
    theme: 'te-field',
  });
  assert.equal(migratedDial.edgeControlStyle, 'orbit');
  assert.equal(migratedDial.arcSkin, 'chrono-dial');
  assert.equal(migratedDial.theme, 'te-field');

  // Legacy structural theme IDs migrate cleanly to pure color-palette Signature themes
  assert.equal(
    sanitizeStoredConfig({ ...base, theme: 'glass' as unknown as typeof base.theme }).theme,
    'opalescent'
  );
  assert.equal(
    sanitizeStoredConfig({ ...base, theme: 'monolith' as unknown as typeof base.theme }).theme,
    'solar-amber'
  );
  assert.equal(
    sanitizeStoredConfig({ ...base, theme: 'noir' as unknown as typeof base.theme }).theme,
    'obsidian-ice'
  );
  assert.equal(
    sanitizeStoredConfig({ ...base, theme: 'dot' as unknown as typeof base.theme }).theme,
    'obsidian-ice'
  );

  const fallback = sanitizeStoredConfig({
    ...base,
    edgeControlStyle: 'unknown-style' as unknown as typeof base.edgeControlStyle,
    theme: 'unknown-theme' as unknown as typeof base.theme,
  });
  assert.equal(fallback.edgeControlStyle, base.edgeControlStyle);
  assert.equal(fallback.theme, base.theme);
  assert.equal(getVaneThemeMeta('sheikah').category, 'games');
});

test('Every theme defines universe atmosphere tokens, telemetry formatting, and AURA particle palette sync', () => {
  const sampleWp = WALLPAPERS[0];
  const hexRe = /^#[0-9a-fA-F]{6}$/;

  for (const meta of VANE_THEME_CATALOG) {
    const palette = getVaneThemePalette(meta.id, sampleWp);
    assert.deepEqual(palette.atmosphere, THEME_ATMOSPHERES[meta.id]);
    assert.deepEqual(meta.atmosphere, THEME_ATMOSPHERES[meta.id]);
    assert.equal(palette.atmosphere.auraParticlePalette.length, 3);
    for (const hex of palette.atmosphere.auraParticlePalette) {
      assert.match(hex, hexRe, `Invalid hex '${hex}' in auraParticlePalette for ${meta.id}`);
    }

    const vars = getArcThemeCssVars(palette);
    assert.equal(vars['--arc-aura-primary'], palette.atmosphere.auraParticlePalette[0]);
    assert.equal(vars['--arc-aura-secondary'], palette.atmosphere.auraParticlePalette[1]);
    assert.equal(vars['--arc-aura-core'], palette.atmosphere.auraParticlePalette[2]);
  }

  assert.equal(THEME_ATMOSPHERES.pipboy.overlayEffect, 'crt-scanlines');
  assert.equal(THEME_ATMOSPHERES.pipboy.telemetryStyle, 'terminal-brackets');
  assert.equal(THEME_ATMOSPHERES.pipboy.fontVariant, 'mono');

  assert.equal(THEME_ATMOSPHERES.sheikah.overlayEffect, 'sheikah-filigree');
  assert.equal(THEME_ATMOSPHERES.sheikah.telemetryStyle, 'rune-diamonds');

  assert.equal(THEME_ATMOSPHERES.cyberpunk.overlayEffect, 'cyber-glitch');
  assert.equal(THEME_ATMOSPHERES.cyberpunk.telemetryStyle, 'hud-slash');
  assert.equal(THEME_ATMOSPHERES.cyberpunk.fontVariant, 'mono');

  assert.equal(THEME_ATMOSPHERES.omnitool.overlayEffect, 'carbon-stripe');
  assert.equal(THEME_ATMOSPHERES.omnitool.telemetryStyle, 'terminal-brackets');

  assert.equal(getVaneThemeMeta('tf141').label, 'Tactical Uplink');
  assert.equal(getVaneThemeMeta('tf141').inspiration, 'CoD: MW2 (2009)');
  assert.equal(THEME_ATMOSPHERES.tf141.overlayEffect, 'nvg-carbon');
  assert.equal(THEME_ATMOSPHERES.tf141.telemetryStyle, 'hud-slash');
  assert.deepEqual(THEME_ATMOSPHERES.tf141.auraParticlePalette, ['#A3E635', '#76B900', '#E4F5C8']);
  const tf141Palette = getVaneThemePalette('tf141', sampleWp);
  assert.equal(tf141Palette.primary, '#A3E635');
  assert.equal(tf141Palette.secondary, '#76B900');
  assert.equal(tf141Palette.sliceBg, 'rgba(16, 20, 14, 0.88)');

  assert.equal(THEME_ATMOSPHERES.frostbite.overlayEffect, 'frost-grid');
  assert.equal(THEME_ATMOSPHERES.frostbite.telemetryStyle, 'hud-slash');
  assert.deepEqual(THEME_ATMOSPHERES.frostbite.auraParticlePalette, ['#38BDF8', '#F97316', '#7DD3FC']);
  const frostbitePalette = getVaneThemePalette('frostbite', sampleWp);
  assert.equal(frostbitePalette.primary, '#38BDF8');
  assert.equal(frostbitePalette.secondary, '#F97316');
  assert.equal(frostbitePalette.sliceBg, 'rgba(8, 18, 28, 0.78)');

  assert.equal(THEME_ATMOSPHERES['los-santos'].overlayEffect, 'asphalt-wheel');
  assert.equal(THEME_ATMOSPHERES['los-santos'].telemetryStyle, 'clean');
  assert.deepEqual(THEME_ATMOSPHERES['los-santos'].auraParticlePalette, ['#3B82F6', '#22C55E', '#F97316']);
  const lsPalette = getVaneThemePalette('los-santos', sampleWp);
  assert.equal(lsPalette.primary, '#22C55E');
  assert.equal(lsPalette.secondary, '#3B82F6');
  assert.equal(lsPalette.sliceBg, 'rgba(16, 18, 22, 0.88)');

  assert.equal(THEME_ATMOSPHERES.visionos.overlayEffect, 'spatial-specular');
  assert.equal(THEME_ATMOSPHERES.blurple.overlayEffect, 'discord-pill');

  assert.equal(formatTelemetryLabel('Work Ring', 'terminal-brackets'), '[ WORK RING ]');
  assert.equal(formatTelemetryLabel('Work Ring', 'rune-diamonds'), '◆ Work Ring ◆');
  assert.equal(formatTelemetryLabel('Work Ring', 'hud-slash'), '// WORK RING');
  assert.equal(formatTelemetryLabel('Work Ring', 'clean'), 'Work Ring');

  const pipboyAura = sampleThemeAuraColors(THEME_ATMOSPHERES.pipboy.auraParticlePalette, 0);
  assert.ok(pipboyAura.primary.g > pipboyAura.primary.r && pipboyAura.primary.g > pipboyAura.primary.b);
  const omnitoolAura = sampleThemeAuraColors(THEME_ATMOSPHERES.omnitool.auraParticlePalette, 0);
  assert.ok(omnitoolAura.primary.r > omnitoolAura.primary.b);
});
