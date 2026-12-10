package com.kintolauncher.model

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
    TelemetryStyle.TERMINAL_BRACKETS -> "[ ${raw.uppercase()} ]"
    TelemetryStyle.RUNE_DIAMONDS -> "◆ $raw ◆"
    TelemetryStyle.HUD_SLASH -> "// ${raw.uppercase()}"
    TelemetryStyle.CLEAN -> raw
}
