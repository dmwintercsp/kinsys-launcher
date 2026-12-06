import { WALLPAPERS } from '../../data/apps';
import type { LauncherConfig } from '../../types/launcher';
import { ARC_SKIN_LIST } from '../arcSkins';
import { VANE_THEME_CATALOG, getVaneThemePalette } from '../vaneThemes';
import type { AndroidProjectFile } from '../androidProjectZip';

function hexToArgbLiteral(hex: string, fallback = '0xFF38BDF8'): string {
  const clean = hex.trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `0xFF${clean.toUpperCase()}`;
  if (/^[0-9a-fA-F]{8}$/.test(clean)) return `0x${clean.toUpperCase()}`;
  return fallback;
}

function esc(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function toEnumKey(id: string): string {
  return id.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

export function buildModelsAndCatalogFiles(config: LauncherConfig): AndroidProjectFile[] {
  const sampleWp = WALLPAPERS.find((w) => w.id === config.wallpaperId) ?? WALLPAPERS[0];

  const skinEnumEntries = ARC_SKIN_LIST.map((s) => {
    const topo = toEnumKey(s.sliceTopology);
    const slider = toEnumKey(s.sliderTrackStyle);
    const outer = toEnumKey(s.outerButtonShape);
    const cat = s.category === 'core' ? 'CORE' : s.subcategory === 'apps' ? 'APPS' : 'GAMES';
    const defPal = s.defaultPalette ? `"${esc(s.defaultPalette)}"` : 'null';
    return `    ArcSkinSpec(
        id = "${esc(s.id)}",
        name = "${esc(s.name)}",
        inspiration = "${esc(s.inspiration ?? 'Core')}",
        tagline = "${esc(s.tagline)}",
        category = SkinCategory.${cat},
        topology = SliceTopology.${topo},
        sliderStyle = SliderTrackStyle.${slider},
        outerShape = OuterButtonShape.${outer},
        wedgeGapDeg = ${s.wedgeGapDeg}f,
        wedgeCornerDp = ${s.wedgeCornerRadius}f,
        strokeWidthDp = ${s.wedgeStrokeWidth}f,
        monochromeIcons = ${s.monochromeIcons ? 'true' : 'false'},
        defaultThemeId = ${defPal}
    )`;
  }).join(',\n');

  const themeEntries = VANE_THEME_CATALOG.map((meta) => {
    const pal = getVaneThemePalette(meta.id, sampleWp);
    const atmo = meta.atmosphere;
    const cat = meta.category.toUpperCase();
    const tele = toEnumKey(atmo.telemetryStyle);
    const aura0 = hexToArgbLiteral(atmo.auraParticlePalette[0], '0xFF38BDF8');
    const aura1 = hexToArgbLiteral(atmo.auraParticlePalette[1], '0xFF818CF8');
    const aura2 = hexToArgbLiteral(atmo.auraParticlePalette[2], '0xFFE0F2FE');
    return `    ArcPaletteSpec(
        id = "${esc(meta.id)}",
        label = "${esc(meta.label)}",
        inspiration = "${esc(meta.inspiration)}",
        category = ThemeCategory.${cat},
        primary = Color(${hexToArgbLiteral(pal.primary)}),
        secondary = Color(${hexToArgbLiteral(pal.secondary)}),
        surface = Color(${hexToArgbLiteral(meta.swatch, '0xFF10140E')}),
        border = Color(${hexToArgbLiteral(pal.border, '0xFFD2D2C3')}),
        auraPrimary = Color(${aura0}),
        auraSecondary = Color(${aura1}),
        auraCore = Color(${aura2}),
        telemetryStyle = TelemetryStyle.${tele},
        isLight = ${pal.isLight ? 'true' : 'false'}
    )`;
  }).join(',\n');

  const defaultLayout = config.edgeControlStyle === 'spine' ? 'CURVED_SPINE' : 'KINETIC_ORBIT';
  const defaultHand =
    config.handedness === 'left'
      ? 'LEFT'
      : config.handedness === 'both'
        ? 'BOTH'
        : 'RIGHT';

  return [
    {
      id: 'arc-models',
      filename: 'ArcModels.kt',
      path: 'app/src/main/java/com/kintolauncher/model/ArcModels.kt',
      summary: 'Decoupled Arc Skin, Layout Architecture, Color Palette, and persistent LauncherSettings data models.',
      content: `package com.kintolauncher.model

import android.content.Context
import androidx.compose.ui.graphics.Color

enum class ArcLayoutMode(val label: String, val subtitle: String) {
    KINETIC_ORBIT("Kinetic Orbit", "Radial semi-circular fan from screen edge"),
    CURVED_SPINE("Curved Spine", "Vertical bezel ribbon & parallel slider bars")
}

enum class Handedness(val label: String) {
    RIGHT("Right"),
    LEFT("Left"),
    BOTH("Both")
}

enum class SkinCategory(val label: String) { CORE("Core"), GAMES("Games"), APPS("Apps") }
enum class ThemeCategory(val label: String) { GAMES("Games"), APPS("Apps"), SIGNATURE("Signature") }

enum class SliceTopology {
    SEGMENTED_WEDGES,
    FLOATING_NODES,
    MONOLITH_WHEEL,
    FACETED_BLADES,
    TACTICAL_SECTORS,
    CHRONO_BEZEL,
    TERMINAL_BEZEL,
    SHEIKAH_SLATE,
    CYBER_CLIPPED,
    HOLO_PLATES,
    MIL_SPEC_BRACKETS,
    FROSTBITE_ANGLED,
    WEAPON_WHEEL,
    SPATIAL_ORBS,
    SQUIRCLE_CARDS
}

enum class SliderTrackStyle {
    PILL_CAPSULE,
    DOT_MATRIX,
    HAIRLINE_GAUGE,
    APERTURE_RIBBON,
    SEGMENTED_BLOCKS,
    CHRONO_NEEDLE,
    NIXIE_TUBES,
    RUNE_TRACK,
    NETRUNNER_BARS,
    BALLISTIC_TICKS,
    DUAL_RAIL,
    GTA_STAT_BARS,
    CHUNKY_PILL
}

enum class OuterButtonShape {
    ARC_PILLS,
    FLOATING_PEBBLES,
    FLUSH_RIM,
    CHAMFERED_BADGES,
    BEZEL_KEYS,
    RUNE_DIAMONDS,
    HOLO_CHIPS,
    SQUIRCLE_BADGES,
    DIAMOND_FRAMES
}

enum class TelemetryStyle {
    CLEAN,
    TERMINAL_BRACKETS,
    RUNE_DIAMONDS,
    HUD_SLASH
}

data class ArcSkinSpec(
    val id: String,
    val name: String,
    val inspiration: String,
    val tagline: String,
    val category: SkinCategory,
    val topology: SliceTopology,
    val sliderStyle: SliderTrackStyle,
    val outerShape: OuterButtonShape,
    val wedgeGapDeg: Float,
    val wedgeCornerDp: Float,
    val strokeWidthDp: Float,
    val monochromeIcons: Boolean,
    val defaultThemeId: String?
)

data class ArcPaletteSpec(
    val id: String,
    val label: String,
    val inspiration: String,
    val category: ThemeCategory,
    val primary: Color,
    val secondary: Color,
    val surface: Color,
    val border: Color,
    val auraPrimary: Color,
    val auraSecondary: Color,
    val auraCore: Color,
    val telemetryStyle: TelemetryStyle,
    val isLight: Boolean
)

data class LauncherSettings(
    val skinId: String,
    val themeId: String,
    val layoutMode: ArcLayoutMode,
    val handedness: Handedness,
    val outerRingEnabled: Boolean = true,
    val curvedSlidersEnabled: Boolean = true
)

object SettingsStore {
    private const val PREFS = "kinto_launcher_prefs"
    private const val KEY_SKIN = "skin_id"
    private const val KEY_THEME = "theme_id"
    private const val KEY_LAYOUT = "layout_mode"
    private const val KEY_HAND = "handedness"
    private const val KEY_OUTER = "outer_ring"
    private const val KEY_SLIDERS = "curved_sliders"

    fun load(context: Context): LauncherSettings {
        val sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val defaults = DefaultArcTheme.initialSettings
        return LauncherSettings(
            skinId = sp.getString(KEY_SKIN, defaults.skinId) ?: defaults.skinId,
            themeId = sp.getString(KEY_THEME, defaults.themeId) ?: defaults.themeId,
            layoutMode = runCatching {
                ArcLayoutMode.valueOf(sp.getString(KEY_LAYOUT, defaults.layoutMode.name) ?: defaults.layoutMode.name)
            }.getOrDefault(defaults.layoutMode),
            handedness = runCatching {
                Handedness.valueOf(sp.getString(KEY_HAND, defaults.handedness.name) ?: defaults.handedness.name)
            }.getOrDefault(defaults.handedness),
            outerRingEnabled = sp.getBoolean(KEY_OUTER, defaults.outerRingEnabled),
            curvedSlidersEnabled = sp.getBoolean(KEY_SLIDERS, defaults.curvedSlidersEnabled)
        )
    }

    fun save(context: Context, settings: LauncherSettings) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SKIN, settings.skinId)
            .putString(KEY_THEME, settings.themeId)
            .putString(KEY_LAYOUT, settings.layoutMode.name)
            .putString(KEY_HAND, settings.handedness.name)
            .putBoolean(KEY_OUTER, settings.outerRingEnabled)
            .putBoolean(KEY_SLIDERS, settings.curvedSlidersEnabled)
            .apply()
    }
}

fun formatTelemetryText(raw: String, style: TelemetryStyle): String = when (style) {
    TelemetryStyle.TERMINAL_BRACKETS -> "[ \${raw.uppercase()} ]"
    TelemetryStyle.RUNE_DIAMONDS -> "◆ \$raw ◆"
    TelemetryStyle.HUD_SLASH -> "// \${raw.uppercase()}"
    TelemetryStyle.CLEAN -> raw
}
`,
    },
    {
      id: 'arc-catalogs',
      filename: 'ArcThemeConfig.kt',
      path: 'app/src/main/java/com/kintolauncher/model/ArcThemeConfig.kt',
      summary: 'Complete catalog of all 15 Arc Skins & 17 Color Palettes, pre-seeded with your active Kinto Studio customization.',
      content: `package com.kintolauncher.model

import androidx.compose.ui.graphics.Color

object ArcCatalogs {
    val skins: List<ArcSkinSpec> = listOf(
${skinEnumEntries}
    )

    val palettes: List<ArcPaletteSpec> = listOf(
${themeEntries}
    )

    fun skinById(id: String): ArcSkinSpec = skins.firstOrNull { it.id == id } ?: skins.first()
    fun paletteById(id: String): ArcPaletteSpec = palettes.firstOrNull { it.id == id } ?: palettes.first()
}

/**
 * Initial defaults exported straight from your current Kinto Studio session.
 * All 15 skins and 17 palettes can also be switched anytime inside the phone's Settings sheet.
 */
object DefaultArcTheme {
    val initialSettings = LauncherSettings(
        skinId = "${esc(config.arcSkin)}",
        themeId = "${esc(config.theme)}",
        layoutMode = ArcLayoutMode.${defaultLayout},
        handedness = Handedness.${defaultHand},
        outerRingEnabled = ${config.outerRingEnabled ? 'true' : 'false'},
        curvedSlidersEnabled = ${config.sliderMode !== 'off' ? 'true' : 'false'}
    )
}
`,
    },
  ];
}
