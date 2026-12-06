import type { AndroidProjectFile } from '../androidProjectZip';

export function buildArcRendererFiles(): AndroidProjectFile[] {
  return [
    {
      id: 'geometry',
      filename: 'ArcGeometry.kt',
      path: 'app/src/main/java/com/kintolauncher/ui/arc/ArcGeometry.kt',
      summary: 'Polar Kinetic Orbit & vertical Curved Spine hit-test engines, faceted/slanted path builders, and 2009 MW2 oscilloscope trace generator.',
      content: `package com.kintolauncher.ui.arc

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Path
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

enum class AnchorEdge { LEFT, RIGHT }
enum class CurvedSliderType { BRIGHTNESS, VOLUME }

data class PieMetrics(
    val deadZoneRadiusPx: Float,
    val ring1InnerPx: Float,
    val ring1OuterPx: Float,
    val outerInnerPx: Float,
    val outerOuterPx: Float,
    val sliderInnerPx: Float,
    val sliderOuterPx: Float
)

data class SliceArc(val startDeg: Float, val sweepDeg: Float)

data class SpineNode(
    val index: Int,
    val center: Offset,
    val sizePx: Float
)

data class SpineSliderBox(
    val type: CurvedSliderType,
    val rect: Rect
)

data class SpineLayout(
    val edge: AnchorEdge,
    val anchor: Offset,
    val innerNodes: List<SpineNode>,
    val outerNodes: List<SpineNode>,
    val sliders: List<SpineSliderBox>
)

sealed interface PieHitResult {
    data object DeadZone : PieHitResult
    data object Outside : PieHitResult
    data class Ring1Slice(val index: Int) : PieHitResult
    data class OuterAction(val index: Int) : PieHitResult
    data class CurvedSlider(val type: CurvedSliderType, val value: Float) : PieHitResult
}

object ArcGeometry {
    const val FAN_SWEEP_DEG = 156f
    private const val EDGE_FORGIVENESS_DEG = 16f
    const val BRIGHTNESS_TOP_FRAC = 0.02f
    const val BRIGHTNESS_BOT_FRAC = 0.45f
    const val VOLUME_TOP_FRAC = 0.55f
    const val VOLUME_BOT_FRAC = 0.98f

    fun fanStartDeg(edge: AnchorEdge): Float = when (edge) {
        AnchorEdge.RIGHT -> 180f - FAN_SWEEP_DEG / 2f
        AnchorEdge.LEFT -> 360f - FAN_SWEEP_DEG / 2f
    }

    fun sliceArc(edge: AnchorEdge, index: Int, count: Int): SliceArc {
        val safeCount = count.coerceAtLeast(1)
        val sweep = FAN_SWEEP_DEG / safeCount
        val start = if (edge == AnchorEdge.LEFT) {
            (fanStartDeg(edge) + index * sweep) % 360f
        } else {
            (fanStartDeg(edge) + (safeCount - 1 - index) * sweep) % 360f
        }
        return SliceArc(start, sweep)
    }

    fun topToBottomFraction(anchor: Offset, touch: Offset, edge: AnchorEdge): Float? {
        var deg = Math.toDegrees(
            atan2((touch.y - anchor.y).toDouble(), (touch.x - anchor.x).toDouble())
        ).toFloat()
        if (deg < 0f) deg += 360f

        val rel = (deg - fanStartDeg(edge) + 360f) % 360f
        val clamped = when {
            rel in 0f..FAN_SWEEP_DEG -> rel
            rel > FAN_SWEEP_DEG && rel <= FAN_SWEEP_DEG + EDGE_FORGIVENESS_DEG -> FAN_SWEEP_DEG
            rel >= 360f - EDGE_FORGIVENESS_DEG -> 0f
            else -> return null
        }
        val norm = clamped / FAN_SWEEP_DEG
        return if (edge == AnchorEdge.LEFT) norm else 1f - norm
    }

    fun hitTestPie(
        anchor: Offset,
        touch: Offset,
        edge: AnchorEdge,
        metrics: PieMetrics,
        ring1Count: Int,
        outerCount: Int,
        outerEnabled: Boolean,
        slidersEnabled: Boolean
    ): PieHitResult {
        val dist = hypot(touch.x - anchor.x, touch.y - anchor.y)
        if (dist <= metrics.deadZoneRadiusPx) return PieHitResult.DeadZone

        val frac = topToBottomFraction(anchor, touch, edge) ?: return PieHitResult.Outside

        return when {
            dist in metrics.ring1InnerPx..metrics.ring1OuterPx && ring1Count > 0 -> {
                val idx = (frac * ring1Count).toInt().coerceIn(0, ring1Count - 1)
                PieHitResult.Ring1Slice(idx)
            }
            outerEnabled && dist in metrics.outerInnerPx..metrics.outerOuterPx && outerCount > 0 -> {
                val idx = (frac * outerCount).toInt().coerceIn(0, outerCount - 1)
                PieHitResult.OuterAction(idx)
            }
            slidersEnabled && dist in metrics.sliderInnerPx..metrics.sliderOuterPx -> {
                if (frac <= 0.5f) {
                    val level = 1f - ((frac - BRIGHTNESS_TOP_FRAC) / (BRIGHTNESS_BOT_FRAC - BRIGHTNESS_TOP_FRAC))
                    PieHitResult.CurvedSlider(CurvedSliderType.BRIGHTNESS, level.coerceIn(0f, 1f))
                } else {
                    val level = 1f - ((frac - VOLUME_TOP_FRAC) / (VOLUME_BOT_FRAC - VOLUME_TOP_FRAC))
                    PieHitResult.CurvedSlider(CurvedSliderType.VOLUME, level.coerceIn(0f, 1f))
                }
            }
            else -> PieHitResult.Outside
        }
    }

    fun computeSpineLayout(
        edge: AnchorEdge,
        anchor: Offset,
        stageWidth: Float,
        stageHeight: Float,
        ring1Count: Int,
        outerCount: Int,
        density: Float,
        outerEnabled: Boolean,
        slidersEnabled: Boolean
    ): SpineLayout {
        val dir = if (edge == AnchorEdge.RIGHT) -1f else 1f
        val nodeSize = 52f * density
        val outerSize = 42f * density
        val vGap = 62f * density
        val clampedY = anchor.y.coerceIn(stageHeight * 0.34f, stageHeight * 0.66f)

        val innerX = anchor.x + dir * (66f * density)
        val outerX = anchor.x + dir * (132f * density)
        val sliderX = anchor.x + dir * (if (outerEnabled) 186f * density else 134f * density)

        val innerNodes = (0 until ring1Count).map { i ->
            val offsetIdx = i - (ring1Count - 1) / 2f
            val curve = kotlin.math.abs(offsetIdx) * (5f * density)
            SpineNode(
                index = i,
                center = Offset(innerX - dir * curve, clampedY + offsetIdx * vGap),
                sizePx = nodeSize
            )
        }

        val outerNodes = if (outerEnabled) {
            (0 until outerCount).map { i ->
                val offsetIdx = i - (outerCount - 1) / 2f
                val curve = kotlin.math.abs(offsetIdx) * (4f * density)
                SpineNode(
                    index = i,
                    center = Offset(outerX - dir * curve, clampedY + offsetIdx * (54f * density)),
                    sizePx = outerSize
                )
            }
        } else emptyList()

        val sliders = if (slidersEnabled) {
            val sW = 24f * density
            val sH = 132f * density
            val gap = 14f * density
            val bRect = Rect(
                left = (sliderX - sW / 2f).coerceIn(16f, stageWidth - sW - 16f),
                top = clampedY - gap / 2f - sH,
                right = (sliderX + sW / 2f).coerceIn(16f + sW, stageWidth - 16f),
                bottom = clampedY - gap / 2f
            )
            val vRect = Rect(
                left = bRect.left,
                top = clampedY + gap / 2f,
                right = bRect.right,
                bottom = clampedY + gap / 2f + sH
            )
            listOf(
                SpineSliderBox(CurvedSliderType.BRIGHTNESS, bRect),
                SpineSliderBox(CurvedSliderType.VOLUME, vRect)
            )
        } else emptyList()

        return SpineLayout(edge, Offset(anchor.x, clampedY), innerNodes, outerNodes, sliders)
    }

    fun hitTestSpine(touch: Offset, layout: SpineLayout, deadZoneRadiusPx: Float): PieHitResult {
        if (hypot(touch.x - layout.anchor.x, touch.y - layout.anchor.y) <= deadZoneRadiusPx) {
            return PieHitResult.DeadZone
        }
        for (slider in layout.sliders) {
            val expanded = slider.rect.inflate(18f)
            if (expanded.contains(touch)) {
                val frac = 1f - ((touch.y - slider.rect.top) / slider.rect.height).coerceIn(0f, 1f)
                return PieHitResult.CurvedSlider(slider.type, frac)
            }
        }
        for (node in layout.innerNodes) {
            if (hypot(touch.x - node.center.x, touch.y - node.center.y) <= node.sizePx * 0.62f) {
                return PieHitResult.Ring1Slice(node.index)
            }
        }
        for (node in layout.outerNodes) {
            if (hypot(touch.x - node.center.x, touch.y - node.center.y) <= node.sizePx * 0.64f) {
                return PieHitResult.OuterAction(node.index)
            }
        }
        return PieHitResult.Outside
    }

    fun buildAnnularSectorPath(
        anchor: Offset,
        innerRadius: Float,
        outerRadius: Float,
        startDeg: Float,
        sweepDeg: Float,
        gapDeg: Float = 2.4f
    ): Path {
        val s = startDeg + gapDeg / 2f
        val sw = (sweepDeg - gapDeg).coerceAtLeast(1f)
        val outer = Rect(anchor.x - outerRadius, anchor.y - outerRadius, anchor.x + outerRadius, anchor.y + outerRadius)
        val inner = Rect(anchor.x - innerRadius, anchor.y - innerRadius, anchor.x + innerRadius, anchor.y + innerRadius)
        return Path().apply {
            arcTo(outer, s, sw, forceMoveTo = true)
            arcTo(inner, s + sw, -sw, forceMoveTo = false)
            close()
        }
    }

    /**
     * Straight-edged polygonal sector for Faceted Aperture & Frostbite 18-degree slanted HUD.
     */
    fun buildFacetedSectorPath(
        anchor: Offset,
        innerRadius: Float,
        outerRadius: Float,
        startDeg: Float,
        sweepDeg: Float,
        gapDeg: Float = 2.8f,
        slantDeg: Float = 0f
    ): Path {
        val s = startDeg + gapDeg / 2f
        val e = startDeg + sweepDeg - gapDeg / 2f
        val p1 = pointOnArc(anchor, outerRadius, s + slantDeg * 0.16f)
        val p2 = pointOnArc(anchor, outerRadius, e + slantDeg * 0.16f)
        val p3 = pointOnArc(anchor, innerRadius, e - slantDeg * 0.16f)
        val p4 = pointOnArc(anchor, innerRadius, s - slantDeg * 0.16f)
        return Path().apply {
            moveTo(p1.x, p1.y)
            lineTo(p2.x, p2.y)
            lineTo(p3.x, p3.y)
            lineTo(p4.x, p4.y)
            close()
        }
    }

    fun pointOnArc(anchor: Offset, radius: Float, angleDeg: Float): Offset {
        val rad = angleDeg * (PI / 180.0)
        return Offset(
            anchor.x + (cos(rad) * radius).toFloat(),
            anchor.y + (sin(rad) * radius).toFloat()
        )
    }

    /**
     * Generates normalized oscilloscope waveform coordinates for Tactical Uplink's callout banner.
     * Idle mode produces a flat baseline with a subtle sonar/heartbeat blip; burst mode produces
     * jagged vertical radio-chatter spikes driven by seed.
     */
    fun buildOscilloscopePoints(
        bursting: Boolean,
        seed: Int,
        width: Float,
        height: Float
    ): List<Offset> {
        val midY = height * 0.5f
        if (!bursting) {
            return listOf(
                Offset(0f, midY),
                Offset(width * 0.36f, midY),
                Offset(width * 0.41f, midY - height * 0.14f),
                Offset(width * 0.45f, midY + height * 0.12f),
                Offset(width * 0.49f, midY - height * 0.42f),
                Offset(width * 0.53f, midY + height * 0.36f),
                Offset(width * 0.57f, midY - height * 0.14f),
                Offset(width * 0.62f, midY),
                Offset(width, midY)
            )
        }
        val count = 26
        return (0..count).map { i ->
            val x = (i.toFloat() / count) * width
            if (i <= 1 || i >= count - 1) {
                Offset(x, midY)
            } else {
                val hash = sin((i * 19.7 + seed * 41.3)) * cos((i * 7.1 + seed * 13.9))
                val amp = (hash.toFloat() * height * 0.46f)
                Offset(x, (midY + amp).coerceIn(1f, height - 1f))
            }
        }
    }
}
`,
    },
    {
      id: 'arc-sliders',
      filename: 'ArcSliders.kt',
      path: 'app/src/main/java/com/kintolauncher/ui/arc/ArcSliders.kt',
      summary: 'All skin-specific curved and vertical slider tracks (Tactical Uplink static 1px degree rangefinder, Frostbite dual-rail, GTA 5-bar stat meter, Star-Dust 16-dot matrix, Nixie tubes, Rune track, Glass pills).',
      content: `package com.kintolauncher.ui.arc

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import com.kintolauncher.model.ArcPaletteSpec
import com.kintolauncher.model.ArcSkinSpec
import com.kintolauncher.model.SliderTrackStyle

/**
 * Renders curved outer Brightness & Volume tracks in Kinetic Orbit, respecting each skin's
 * structural track style while consuming the active decoupled Color Palette.
 */
fun DrawScope.drawCurvedArcSlider(
    edge: AnchorEdge,
    anchor: Offset,
    radius: Float,
    topFrac: Float,
    botFrac: Float,
    value: Float,
    isBrightness: Boolean,
    isActive: Boolean,
    skin: ArcSkinSpec,
    palette: ArcPaletteSpec
) {
    val fanStart = ArcGeometry.fanStartDeg(edge)
    val startFrac = if (edge == AnchorEdge.LEFT) topFrac else 1f - botFrac
    val sweepFrac = botFrac - topFrac
    val trackStart = fanStart + startFrac * ArcGeometry.FAN_SWEEP_DEG
    val trackSweep = sweepFrac * ArcGeometry.FAN_SWEEP_DEG
    val clamped = value.coerceIn(0f, 1f)
    val accent = if (isBrightness) palette.primary else palette.secondary
    val arcTopLeft = Offset(anchor.x - radius, anchor.y - radius)
    val arcSize = Size(radius * 2f, radius * 2f)

    fun degForLevel(level: Float): Float =
        if (edge == AnchorEdge.RIGHT) trackStart + level * trackSweep
        else trackStart + (1f - level) * trackSweep

    val fillSweep = trackSweep * clamped
    val fillStart = if (edge == AnchorEdge.LEFT) trackStart + (trackSweep - fillSweep) else trackStart
    val headPt = ArcGeometry.pointOnArc(anchor, radius, degForLevel(clamped))

    when (skin.sliderStyle) {
        // 1. Tactical Uplink (CoD: MW2 2009): Static calibrated rangefinder arc with 1px degree ticks + solid phosphor green fill
        SliderTrackStyle.BALLISTIC_TICKS -> {
            drawArc(
                color = Color(0xE010140E),
                startAngle = trackStart,
                sweepAngle = trackSweep,
                useCenter = false,
                topLeft = arcTopLeft,
                size = arcSize,
                style = Stroke(width = if (isActive) 18f else 15f, cap = StrokeCap.Butt)
            )
            // Outer & inner dusty tan guide rails
            listOf(-8f, 8f).forEach { dr ->
                val r = radius + dr
                drawArc(
                    color = palette.border.copy(alpha = if (isActive) 0.45f else 0.28f),
                    startAngle = trackStart,
                    sweepAngle = trackSweep,
                    useCenter = false,
                    topLeft = Offset(anchor.x - r, anchor.y - r),
                    size = Size(r * 2f, r * 2f),
                    style = Stroke(width = 1.6f, cap = StrokeCap.Butt)
                )
            }
            // Solid phosphor green progress fill + tight bright core
            if (clamped > 0.02f) {
                if (isActive) {
                    drawArc(
                        color = palette.primary.copy(alpha = 0.28f),
                        startAngle = fillStart,
                        sweepAngle = fillSweep,
                        useCenter = false,
                        topLeft = arcTopLeft,
                        size = arcSize,
                        style = Stroke(width = 16f, cap = StrokeCap.Butt)
                    )
                }
                drawArc(
                    color = palette.primary,
                    startAngle = fillStart,
                    sweepAngle = fillSweep,
                    useCenter = false,
                    topLeft = arcTopLeft,
                    size = arcSize,
                    style = Stroke(width = if (isActive) 9f else 7.5f, cap = StrokeCap.Butt)
                )
                drawArc(
                    color = Color(0xFFE4F5C8).copy(alpha = if (isActive) 0.72f else 0.42f),
                    startAngle = fillStart,
                    sweepAngle = fillSweep,
                    useCenter = false,
                    topLeft = arcTopLeft,
                    size = arcSize,
                    style = Stroke(width = 2f, cap = StrokeCap.Butt)
                )
            }
            // 21 sharp static 1px degree calibration ticks
            for (idx in 0..20) {
                val f = idx / 20f
                val major = idx % 5 == 0
                val deg = degForLevel(f)
                val lit = f <= clamped + 0.015f
                val p1 = ArcGeometry.pointOnArc(anchor, radius - if (major) 12f else 8.5f, deg)
                val p2 = ArcGeometry.pointOnArc(anchor, radius + if (major) 12f else 8.5f, deg)
                drawLine(
                    color = if (lit) {
                        if (major) Color(0xFFE4F5C8) else palette.primary
                    } else {
                        palette.border.copy(alpha = if (major) 0.48f else 0.28f)
                    },
                    start = p1,
                    end = p2,
                    strokeWidth = 2f
                )
            }
            // Sharp square reticle frontier marker
            val s = if (isActive) 11f else 9f
            drawRect(
                color = Color(0xFFE4F5C8),
                topLeft = Offset(headPt.x - s / 2f, headPt.y - s / 2f),
                size = Size(s, s)
            )
            drawRect(
                color = palette.primary,
                topLeft = Offset(headPt.x - s / 2f, headPt.y - s / 2f),
                size = Size(s, s),
                style = Stroke(width = 2f)
            )
        }

        // 2. Frostbite HUD (Battlefield): Thin outer cyan guide rail + 10% tick needles + cyan-to-amber boost
        SliderTrackStyle.DUAL_RAIL -> {
            val outerR = radius + 9f
            drawArc(
                color = palette.primary.copy(alpha = 0.72f),
                startAngle = trackStart,
                sweepAngle = trackSweep,
                useCenter = false,
                topLeft = Offset(anchor.x - outerR, anchor.y - outerR),
                size = Size(outerR * 2f, outerR * 2f),
                style = Stroke(width = 3.5f, cap = StrokeCap.Butt)
            )
            drawArc(
                color = Color(0xC808121C),
                startAngle = trackStart,
                sweepAngle = trackSweep,
                useCenter = false,
                topLeft = arcTopLeft,
                size = arcSize,
                style = Stroke(width = 16f, cap = StrokeCap.Butt)
            )
            for (idx in 0..10) {
                val deg = degForLevel(idx / 10f)
                val major = idx % 5 == 0
                val p1 = ArcGeometry.pointOnArc(anchor, radius - if (major) 8f else 5f, deg)
                val p2 = ArcGeometry.pointOnArc(anchor, radius + if (major) 7f else 5f, deg)
                drawLine(palette.primary.copy(alpha = if (major) 0.75f else 0.35f), p1, p2, 1.8f)
            }
            if (clamped > 0.02f) {
                drawArc(
                    color = if (clamped > 0.75f) palette.secondary else palette.primary,
                    startAngle = fillStart,
                    sweepAngle = fillSweep,
                    useCenter = false,
                    topLeft = arcTopLeft,
                    size = arcSize,
                    style = Stroke(width = 8f, cap = StrokeCap.Butt)
                )
            }
            val n1 = ArcGeometry.pointOnArc(anchor, radius - 11f, degForLevel(clamped))
            val n2 = ArcGeometry.pointOnArc(anchor, radius + 12f, degForLevel(clamped))
            drawLine(Color.White, n1, n2, 3f)
        }

        // 3. Los Santos Wheel (GTA V): 5 discrete 20% stat bars on #0B0D10 channel
        SliderTrackStyle.GTA_STAT_BARS -> {
            drawArc(
                color = Color(0xFF0B0D10),
                startAngle = trackStart,
                sweepAngle = trackSweep,
                useCenter = false,
                topLeft = arcTopLeft,
                size = arcSize,
                style = Stroke(width = 20f, cap = StrokeCap.Butt)
            )
            val segs = 5
            val gap = 2.2f
            val step = trackSweep / segs
            for (i in 0 until segs) {
                val level = (i + 0.5f) / segs
                val lit = level <= clamped + 0.05f
                val d0 = degForLevel(i.toFloat() / segs)
                val d1 = degForLevel((i + 1f) / segs)
                val segStart = minOf(d0, d1) + gap / 2f
                val segSweep = (kotlin.math.abs(d1 - d0) - gap).coerceAtLeast(1f)
                drawArc(
                    color = if (lit) (if (isActive) palette.primary else Color.White) else Color.White.copy(alpha = 0.18f),
                    startAngle = segStart,
                    sweepAngle = segSweep,
                    useCenter = false,
                    topLeft = arcTopLeft,
                    size = arcSize,
                    style = Stroke(width = 13f, cap = StrokeCap.Butt)
                )
            }
        }

        // 4. Star-Dust: 16 graduated dots that scale up & illuminate toward the active frontier
        SliderTrackStyle.DOT_MATRIX -> {
            val dotCount = 16
            for (i in 0 until dotCount) {
                val frac = i.toFloat() / (dotCount - 1)
                val lit = frac <= clamped + 0.02f
                val frontier = lit && ((i + 1).toFloat() / (dotCount - 1) > clamped + 0.02f)
                val pt = ArcGeometry.pointOnArc(anchor, radius, degForLevel(frac))
                val r = if (frontier) 8.5f else if (lit) 4.2f + frac * 3f else 3f
                if (frontier) {
                    drawCircle(accent.copy(alpha = 0.34f), radius = r + 7f, center = pt)
                }
                drawCircle(
                    color = if (frontier) Color.White else if (lit) accent else palette.border.copy(alpha = 0.34f),
                    radius = r,
                    center = pt
                )
            }
        }

        // 5. Segmented styles (Pip-Boy Nixie Tubes, Night City Netrunner Bars, Tactical Wheel Blocks)
        SliderTrackStyle.NIXIE_TUBES,
        SliderTrackStyle.NETRUNNER_BARS,
        SliderTrackStyle.SEGMENTED_BLOCKS -> {
            val segs = if (skin.sliderStyle == SliderTrackStyle.NIXIE_TUBES) 9 else 12
            val gap = 2f
            drawArc(
                color = palette.surface.copy(alpha = 0.88f),
                startAngle = trackStart,
                sweepAngle = trackSweep,
                useCenter = false,
                topLeft = arcTopLeft,
                size = arcSize,
                style = Stroke(width = 18f, cap = StrokeCap.Butt)
            )
            for (i in 0 until segs) {
                val lit = (i + 0.5f) / segs <= clamped + 0.04f
                val d0 = degForLevel(i.toFloat() / segs)
                val d1 = degForLevel((i + 1f) / segs)
                val segStart = minOf(d0, d1) + gap / 2f
                val segSweep = (kotlin.math.abs(d1 - d0) - gap).coerceAtLeast(1f)
                drawArc(
                    color = if (lit) accent else palette.border.copy(alpha = 0.25f),
                    startAngle = segStart,
                    sweepAngle = segSweep,
                    useCenter = false,
                    topLeft = arcTopLeft,
                    size = arcSize,
                    style = Stroke(width = 11f, cap = StrokeCap.Butt)
                )
            }
        }

        // 6. Hairline Gauge / Chrono Needle / Rune Track / Glass Pill Capsule
        else -> {
            val cap = if (skin.sliderStyle == SliderTrackStyle.APERTURE_RIBBON) StrokeCap.Butt else StrokeCap.Round
            drawArc(
                color = palette.surface.copy(alpha = 0.82f),
                startAngle = trackStart,
                sweepAngle = trackSweep,
                useCenter = false,
                topLeft = arcTopLeft,
                size = arcSize,
                style = Stroke(width = 18f, cap = cap)
            )
            drawArc(
                color = palette.border.copy(alpha = 0.35f),
                startAngle = trackStart,
                sweepAngle = trackSweep,
                useCenter = false,
                topLeft = arcTopLeft,
                size = arcSize,
                style = Stroke(width = 2f, cap = cap)
            )
            if (clamped > 0.02f) {
                drawArc(
                    color = accent,
                    startAngle = fillStart,
                    sweepAngle = fillSweep,
                    useCenter = false,
                    topLeft = arcTopLeft,
                    size = arcSize,
                    style = Stroke(width = if (isActive) 12f else 9.5f, cap = cap)
                )
            }
            drawCircle(Color.White, radius = if (isActive) 8f else 6.5f, center = headPt)
            drawCircle(accent, radius = if (isActive) 8f else 6.5f, center = headPt, style = Stroke(2.5f))
        }
    }
}

/**
 * Renders vertical calibrated sliders for Curved Spine architecture matching each skin's track style.
 */
fun DrawScope.drawVerticalSpineSlider(
    rect: Rect,
    value: Float,
    isBrightness: Boolean,
    isActive: Boolean,
    skin: ArcSkinSpec,
    palette: ArcPaletteSpec
) {
    val clamped = value.coerceIn(0f, 1f)
    val accent = if (skin.sliderStyle == SliderTrackStyle.BALLISTIC_TICKS) palette.primary
    else if (isBrightness) palette.primary else palette.secondary
    val isSharp = skin.sliderStyle != SliderTrackStyle.PILL_CAPSULE &&
        skin.sliderStyle != SliderTrackStyle.DOT_MATRIX &&
        skin.sliderStyle != SliderTrackStyle.CHUNKY_PILL
    val corner = if (isSharp) CornerRadius(3f, 3f) else CornerRadius(rect.width / 2f, rect.width / 2f)

    if (skin.sliderStyle == SliderTrackStyle.DOT_MATRIX) {
        val dots = 12
        for (i in 0 until dots) {
            val frac = i.toFloat() / (dots - 1)
            val y = rect.bottom - frac * rect.height
            val lit = frac <= clamped + 0.02f
            drawCircle(
                color = if (lit) accent else palette.border.copy(alpha = 0.32f),
                radius = if (lit) 4.2f + frac * 2.4f else 3f,
                center = Offset(rect.center.x, y)
            )
        }
        return
    }

    // Channel background & border
    drawRoundRect(
        color = if (skin.sliderStyle == SliderTrackStyle.GTA_STAT_BARS) Color(0xFF0B0D10) else palette.surface.copy(alpha = 0.88f),
        topLeft = rect.topLeft,
        size = rect.size,
        cornerRadius = corner
    )
    drawRoundRect(
        color = if (isActive) accent else palette.border.copy(alpha = 0.34f),
        topLeft = rect.topLeft,
        size = rect.size,
        cornerRadius = corner,
        style = Stroke(width = if (isActive) 2.5f else 1.5f)
    )

    if (skin.sliderStyle == SliderTrackStyle.GTA_STAT_BARS) {
        val segs = 5
        val pad = 4f
        val segH = (rect.height - pad * (segs + 1)) / segs
        for (i in 0 until segs) {
            val lit = (i + 0.5f) / segs <= clamped + 0.04f
            val top = rect.bottom - (i + 1) * (segH + pad)
            drawRect(
                color = if (lit) (if (isActive) palette.primary else Color.White) else Color.White.copy(alpha = 0.16f),
                topLeft = Offset(rect.left + 4f, top),
                size = Size(rect.width - 8f, segH)
            )
        }
        return
    }

    // Solid vertical progress fill
    val fillH = (rect.height - 6f) * clamped
    if (fillH > 2f) {
        drawRoundRect(
            brush = Brush.verticalGradient(listOf(accent, accent.copy(alpha = 0.85f))),
            topLeft = Offset(rect.left + 3f, rect.bottom - 3f - fillH),
            size = Size(rect.width - 6f, fillH),
            cornerRadius = corner
        )
    }

    // Crisp 1px horizontal degree calibration ticks for Tactical Uplink / Frostbite
    if (skin.sliderStyle == SliderTrackStyle.BALLISTIC_TICKS || skin.sliderStyle == SliderTrackStyle.DUAL_RAIL) {
        val ticks = 15
        for (i in 0..ticks) {
            val f = i.toFloat() / ticks
            val y = rect.bottom - f * rect.height
            val major = i % 5 == 0
            val lit = f <= clamped + 0.02f
            val inset = if (major) 0f else rect.width * 0.24f
            drawLine(
                color = if (lit) Color(0xFFE4F5C8) else palette.border.copy(alpha = if (major) 0.48f else 0.28f),
                start = Offset(rect.left + inset, y),
                end = Offset(rect.right - inset, y),
                strokeWidth = 1.6f
            )
        }
    }
}
`,
    },
    {
      id: 'arc-overlay',
      filename: 'ArcEdgeOverlay.kt',
      path: 'app/src/main/java/com/kintolauncher/ui/arc/ArcEdgeOverlay.kt',
      summary: 'Full multi-skin Kinetic Orbit & Curved Spine Jetpack Compose overlay with Tactical Uplink satellite grid + live oscilloscope waveform, Frostbite HUD, Los Santos Wheel, sub-rings, and real hardware controls.',
      content: `package com.kintolauncher.ui.arc

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.BrightnessHigh
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.FlashlightOff
import androidx.compose.material.icons.rounded.FlashlightOn
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintolauncher.data.LaunchableApp
import com.kintolauncher.model.ArcLayoutMode
import com.kintolauncher.model.ArcPaletteSpec
import com.kintolauncher.model.ArcSkinSpec
import com.kintolauncher.model.OuterButtonShape
import com.kintolauncher.model.SliceTopology
import com.kintolauncher.model.formatTelemetryText
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

enum class OuterQuickAction(val label: String) {
    FLASHLIGHT("Flashlight"),
    ALL_APPS("All Apps"),
    CUSTOMIZE("Look & Aura"),
    SETTINGS("Settings")
}

sealed interface ArcRingItem {
    val label: String
    data class AppItem(val app: LaunchableApp) : ArcRingItem {
        override val label: String get() = app.label
    }
    data class RecentsFolder(val recentApps: List<LaunchableApp>) : ArcRingItem {
        override val label: String get() = "Recents"
    }
}

@Composable
fun ArcEdgeOverlay(
    isOpen: Boolean,
    edge: AnchorEdge,
    anchor: Offset,
    apps: List<LaunchableApp>,
    recentApps: List<LaunchableApp>,
    skin: ArcSkinSpec,
    palette: ArcPaletteSpec,
    layoutMode: ArcLayoutMode,
    outerRingEnabled: Boolean,
    slidersEnabled: Boolean,
    brightness: Float,
    volume: Float,
    torchOn: Boolean,
    onLaunchApp: (LaunchableApp) -> Unit,
    onOuterAction: (OuterQuickAction) -> Unit,
    onScrubBrightness: (Float) -> Unit,
    onScrubVolume: (Float) -> Unit,
    onDismiss: () -> Unit
) {
    if (!isOpen) return

    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    var stageSize by remember { mutableStateOf(IntSize.Zero) }

    val metrics = remember(density) {
        with(density) {
            PieMetrics(
                deadZoneRadiusPx = 42.dp.toPx(),
                ring1InnerPx = 56.dp.toPx(),
                ring1OuterPx = 128.dp.toPx(),
                outerInnerPx = 136.dp.toPx(),
                outerOuterPx = 186.dp.toPx(),
                sliderInnerPx = 194.dp.toPx(),
                sliderOuterPx = 236.dp.toPx()
            )
        }
    }

    var showingRecentsSubRing by remember { mutableStateOf(false) }
    val ringItems = remember(apps, recentApps, showingRecentsSubRing) {
        if (showingRecentsSubRing && recentApps.isNotEmpty()) {
            recentApps.take(5).map { ArcRingItem.AppItem(it) }
        } else {
            val base = apps.take(5).map { ArcRingItem.AppItem(it) }.toMutableList<ArcRingItem>()
            if (recentApps.isNotEmpty()) {
                base.add(ArcRingItem.RecentsFolder(recentApps.take(5)))
            } else if (apps.size > 5) {
                base.add(ArcRingItem.AppItem(apps[5]))
            }
            base
        }
    }
    val outerActions = remember { OuterQuickAction.entries }
    var currentHit by remember { mutableStateOf<PieHitResult>(PieHitResult.DeadZone) }

    // 2009 MW2 Tactical Uplink 50ms oscilloscope radio-chatter burst state
    var oscBursting by remember { mutableStateOf(false) }
    var oscSeed by remember { mutableIntStateOf(1) }
    val activityKey = "\$currentHit:\${(brightness * 40).roundToInt()}:\${(volume * 40).roundToInt()}"
    LaunchedEffect(activityKey) {
        if (skin.topology == SliceTopology.MIL_SPEC_BRACKETS) {
            oscSeed += 1
            oscBursting = true
            delay(50L)
            oscBursting = false
        }
    }

    // Sub-ring dwell opener for Recents folder (350ms hold)
    LaunchedEffect(currentHit, showingRecentsSubRing) {
        val hit = currentHit as? PieHitResult.Ring1Slice ?: return@LaunchedEffect
        val item = ringItems.getOrNull(hit.index)
        if (item is ArcRingItem.RecentsFolder && !showingRecentsSubRing) {
            delay(350L)
            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
            showingRecentsSubRing = true
        }
    }

    val spineLayout = remember(edge, anchor, stageSize, ringItems.size, outerActions.size, outerRingEnabled, slidersEnabled) {
        ArcGeometry.computeSpineLayout(
            edge = edge,
            anchor = anchor,
            stageWidth = stageSize.width.toFloat().coerceAtLeast(360f),
            stageHeight = stageSize.height.toFloat().coerceAtLeast(640f),
            ring1Count = ringItems.size,
            outerCount = outerActions.size,
            density = density.density,
            outerEnabled = outerRingEnabled,
            slidersEnabled = slidersEnabled
        )
    }

    val isTactical = skin.topology == SliceTopology.MIL_SPEC_BRACKETS
    val isFrostbite = skin.topology == SliceTopology.FROSTBITE_ANGLED
    val isLosSantos = skin.topology == SliceTopology.WEAPON_WHEEL
    val isStarDust = skin.topology == SliceTopology.FLOATING_NODES
    val isFaceted = skin.topology == SliceTopology.FACETED_BLADES
    val lsTriad = remember { listOf(Color(0xFF3B82F6), Color(0xFF22C55E), Color(0xFFF97316)) }

    val rawHudLabel = when (val hit = currentHit) {
        is PieHitResult.Ring1Slice -> ringItems.getOrNull(hit.index)?.label ?: skin.name
        is PieHitResult.OuterAction -> outerActions.getOrNull(hit.index)?.label ?: "Action"
        is PieHitResult.CurvedSlider -> when (hit.type) {
            CurvedSliderType.BRIGHTNESS -> "Brightness \${(hit.value * 100).roundToInt()}%"
            CurvedSliderType.VOLUME -> "Volume \${(hit.value * 100).roundToInt()}%"
        }
        PieHitResult.DeadZone -> if (showingRecentsSubRing) "Recents Ring" else "Release to Cancel"
        PieHitResult.Outside -> skin.name
    }
    val hudTitle = formatTelemetryText(rawHudLabel, palette.telemetryStyle)

    fun evaluateHit(pos: Offset): PieHitResult = when (layoutMode) {
        ArcLayoutMode.KINETIC_ORBIT -> ArcGeometry.hitTestPie(
            anchor = anchor,
            touch = pos,
            edge = edge,
            metrics = metrics,
            ring1Count = ringItems.size,
            outerCount = outerActions.size,
            outerEnabled = outerRingEnabled,
            slidersEnabled = slidersEnabled
        )
        ArcLayoutMode.CURVED_SPINE -> ArcGeometry.hitTestSpine(
            touch = pos,
            layout = spineLayout,
            deadZoneRadiusPx = metrics.deadZoneRadiusPx
        )
    }

    fun commitHit(hit: PieHitResult) {
        when (hit) {
            is PieHitResult.Ring1Slice -> {
                when (val item = ringItems.getOrNull(hit.index)) {
                    is ArcRingItem.AppItem -> {
                        onLaunchApp(item.app)
                        onDismiss()
                    }
                    is ArcRingItem.RecentsFolder -> {
                        showingRecentsSubRing = true
                    }
                    null -> onDismiss()
                }
            }
            is PieHitResult.OuterAction -> {
                outerActions.getOrNull(hit.index)?.let(onOuterAction)
                onDismiss()
            }
            is PieHitResult.CurvedSlider -> Unit
            else -> onDismiss()
        }
    }

    val oscPulseTransition = rememberInfiniteTransition(label = "oscIdle")
    val oscIdleAlpha by oscPulseTransition.animateFloat(
        initialValue = 0.65f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(900, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "oscAlpha"
    )

    val backdropBrush = when {
        isTactical -> Brush.verticalGradient(
            listOf(Color(0xBD0C100A), Color(0xB810140E), Color(0xD60A0D09))
        )
        isFrostbite -> Brush.verticalGradient(
            listOf(Color(0xB5060E18), Color(0xC2040A12))
        )
        isLosSantos -> Brush.verticalGradient(
            listOf(Color(0xAA0B0D10), Color(0xC8080A0C))
        )
        else -> Brush.verticalGradient(
            listOf(palette.surface.copy(alpha = 0.66f), Color(0xCC04060C))
        )
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onSizeChanged { stageSize = it }
            .background(backdropBrush)
            .pointerInput(edge, anchor, ringItems, layoutMode, spineLayout) {
                detectTapGestures { pos ->
                    val hit = evaluateHit(pos)
                    if (hit is PieHitResult.CurvedSlider) {
                        when (hit.type) {
                            CurvedSliderType.BRIGHTNESS -> onScrubBrightness(hit.value)
                            CurvedSliderType.VOLUME -> onScrubVolume(hit.value)
                        }
                    } else {
                        commitHit(hit)
                    }
                }
            }
            .pointerInput(edge, anchor, ringItems, layoutMode, spineLayout) {
                detectDragGestures(
                    onDragStart = { pos -> currentHit = evaluateHit(pos) },
                    onDrag = { change, _ ->
                        change.consume()
                        val next = evaluateHit(change.position)
                        if (next != currentHit) {
                            if (next is PieHitResult.Ring1Slice || next is PieHitResult.OuterAction) {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            }
                            currentHit = next
                        }
                        if (next is PieHitResult.CurvedSlider) {
                            when (next.type) {
                                CurvedSliderType.BRIGHTNESS -> onScrubBrightness(next.value)
                                CurvedSliderType.VOLUME -> onScrubVolume(next.value)
                            }
                        }
                    },
                    onDragEnd = { commitHit(currentHit) },
                    onDragCancel = onDismiss
                )
            }
    ) {
        // =========================================================================
        // 1. BACKDROP ATMOSPHERE (Tactical Uplink Satellite Grid / Frostbite Horizon)
        // =========================================================================
        Canvas(modifier = Modifier.fillMaxSize()) {
            if (isTactical) {
                val step = 28.dp.toPx()
                var x = 0f
                while (x < size.width) {
                    drawLine(Color(0x1476B900), Offset(x, 0f), Offset(x, size.height), 1f)
                    x += step
                }
                var y = 0f
                while (y < size.height) {
                    drawLine(Color(0x1476B900), Offset(0f, y), Offset(size.width, y), 1f)
                    y += step
                }
                // Parabolic satellite trajectory arcs
                val arc1 = Path().apply {
                    moveTo(-40f, size.height * 0.76f)
                    quadraticTo(size.width * 0.34f, size.height * 0.16f, size.width + 40f, size.height * 0.32f)
                }
                val arc2 = Path().apply {
                    moveTo(-30f, size.height * 0.84f)
                    quadraticTo(size.width * 0.44f, size.height * 0.24f, size.width + 40f, size.height * 0.44f)
                }
                drawPath(arc1, Color(0x1A76B900), style = Stroke(width = 1.4f))
                drawPath(
                    arc2,
                    Color(0x1A76B900),
                    style = Stroke(
                        width = 1.2f,
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 12f), 0f)
                    )
                )
                drawCircle(
                    color = Color(0x3DA3E635),
                    radius = 5f,
                    center = Offset(size.width * 0.36f, size.height * 0.37f),
                    style = Stroke(1.5f)
                )
                drawCircle(
                    color = Color(0x38A3E635),
                    radius = 4f,
                    center = Offset(size.width * 0.68f, size.height * 0.31f)
                )
            } else if (isFrostbite) {
                val step = 28.dp.toPx()
                var y = 0f
                while (y < size.height) {
                    drawLine(Color(0x0D38BDF8), Offset(0f, y), Offset(size.width, y), 1f)
                    y += step
                }
                drawLine(
                    brush = Brush.horizontalGradient(
                        listOf(Color.Transparent, Color(0x557DD3FC), Color.Transparent)
                    ),
                    start = Offset(16f, anchor.y),
                    end = Offset(size.width - 16f, anchor.y),
                    strokeWidth = 2f
                )
            }

            // =========================================================================
            // 2. MAIN ARC GEOMETRY: KINETIC ORBIT OR CURVED SPINE
            // =========================================================================
            if (layoutMode == ArcLayoutMode.KINETIC_ORBIT) {
                // Inner Ring Slices
                ringItems.forEachIndexed { idx, _ ->
                    val arc = ArcGeometry.sliceArc(edge, idx, ringItems.size)
                    val hovered = (currentHit as? PieHitResult.Ring1Slice)?.index == idx
                    val activeAccent = if (isLosSantos) lsTriad[idx % lsTriad.size] else palette.primary

                    if (isStarDust) {
                        val midR = (metrics.ring1InnerPx + metrics.ring1OuterPx) / 2f
                        val pt = ArcGeometry.pointOnArc(anchor, midR + if (hovered) 8f else 0f, arc.startDeg + arc.sweepDeg / 2f)
                        if (hovered) {
                            drawCircle(palette.primary.copy(alpha = 0.28f), radius = 34.dp.toPx(), center = pt)
                            drawCircle(palette.primary, radius = 25.dp.toPx(), center = pt, style = Stroke(2f))
                        } else {
                            drawCircle(palette.primary.copy(alpha = 0.09f), radius = 24.dp.toPx(), center = pt)
                        }
                    } else {
                        val gap = if (skin.wedgeGapDeg == 0f || isLosSantos) 0f else skin.wedgeGapDeg
                        val outR = metrics.ring1OuterPx + if (hovered && !isLosSantos) 8f else 0f
                        val path = if (isFrostbite || isFaceted) {
                            ArcGeometry.buildFacetedSectorPath(
                                anchor = anchor,
                                innerRadius = metrics.ring1InnerPx,
                                outerRadius = outR,
                                startDeg = arc.startDeg,
                                sweepDeg = arc.sweepDeg,
                                gapDeg = gap,
                                slantDeg = if (isFrostbite) 18f else 0f
                            )
                        } else {
                            ArcGeometry.buildAnnularSectorPath(
                                anchor = anchor,
                                innerRadius = metrics.ring1InnerPx,
                                outerRadius = outR,
                                startDeg = arc.startDeg,
                                sweepDeg = arc.sweepDeg,
                                gapDeg = gap
                            )
                        }

                        val fill = when {
                            isLosSantos -> if (hovered) Color(0xE0262A30) else Color(0xE0101216)
                            isTactical -> if (hovered) palette.primary.copy(alpha = 0.22f) else Color(0xE010140E)
                            isFrostbite -> if (hovered) Color(0x4238BDF8) else Color(0xC708121C)
                            else -> if (hovered) palette.primary.copy(alpha = 0.26f) else palette.surface.copy(alpha = 0.84f)
                        }
                        val strokeColor = when {
                            isLosSantos -> Color(0xFF0B0D10)
                            hovered -> activeAccent
                            else -> palette.border.copy(alpha = if (isTactical) 0.28f else 0.36f)
                        }
                        val strokePx = if (isLosSantos) 3.5.dp.toPx() else (if (hovered) 2.2f else skin.strokeWidthDp.coerceAtLeast(1f)) * density.density

                        if (hovered && (isTactical || isFrostbite)) {
                            drawPath(path, activeAccent.copy(alpha = 0.30f), style = Stroke(width = strokePx + 6f))
                        }
                        drawPath(path, fill)
                        drawPath(path, strokeColor, style = Stroke(width = strokePx))

                        // Tactical Uplink tight inner phosphor core highlight on hover
                        if (isTactical && hovered) {
                            val innerHighlight = ArcGeometry.buildAnnularSectorPath(
                                anchor = anchor,
                                innerRadius = metrics.ring1InnerPx + 3.5f,
                                outerRadius = outR - 3.5f,
                                startDeg = arc.startDeg,
                                sweepDeg = arc.sweepDeg,
                                gapDeg = gap + 1.2f
                            )
                            drawPath(innerHighlight, Color(0x8CE4F5C8), style = Stroke(width = 1.4f))
                        }
                        // Los Santos thick 3px glowing outer protagonist rim on hover
                        if (isLosSantos && hovered) {
                            val rimR = outR - 2f
                            drawArc(
                                color = activeAccent,
                                startAngle = arc.startDeg,
                                sweepAngle = arc.sweepDeg,
                                useCenter = false,
                                topLeft = Offset(anchor.x - rimR, anchor.y - rimR),
                                size = Size(rimR * 2f, rimR * 2f),
                                style = Stroke(width = 4.dp.toPx())
                            )
                        }
                    }
                }

                // Outer Ring Quick Actions
                if (outerRingEnabled) {
                    val outerMid = (metrics.outerInnerPx + metrics.outerOuterPx) / 2f
                    outerActions.forEachIndexed { idx, action ->
                        val arc = ArcGeometry.sliceArc(edge, idx, outerActions.size)
                        val hovered = (currentHit as? PieHitResult.OuterAction)?.index == idx
                        val toggleOn = action == OuterQuickAction.FLASHLIGHT && torchOn
                        val pt = ArcGeometry.pointOnArc(anchor, outerMid, arc.startDeg + arc.sweepDeg / 2f)

                        if (skin.outerShape == OuterButtonShape.DIAMOND_FRAMES) {
                            val d = 34.dp.toPx()
                            rotate(degrees = 45f, pivot = pt) {
                                drawRect(
                                    color = if (hovered) palette.primary.copy(alpha = 0.32f)
                                    else if (toggleOn) palette.secondary.copy(alpha = 0.34f)
                                    else Color(0xCC08121C),
                                    topLeft = Offset(pt.x - d / 2f, pt.y - d / 2f),
                                    size = Size(d, d)
                                )
                                drawRect(
                                    color = if (hovered) palette.primary else if (toggleOn) palette.secondary else palette.primary.copy(alpha = 0.45f),
                                    topLeft = Offset(pt.x - d / 2f, pt.y - d / 2f),
                                    size = Size(d, d),
                                    style = Stroke(width = if (hovered) 2.5f else 1.5f)
                                )
                            }
                        } else if (skin.outerShape == OuterButtonShape.FLOATING_PEBBLES) {
                            drawCircle(
                                color = if (hovered) palette.primary.copy(alpha = 0.34f) else palette.surface.copy(alpha = 0.72f),
                                radius = 21.dp.toPx(),
                                center = pt
                            )
                            drawCircle(
                                color = if (hovered || toggleOn) palette.primary else palette.border.copy(alpha = 0.32f),
                                radius = 21.dp.toPx(),
                                center = pt,
                                style = Stroke(2f)
                            )
                        } else {
                            val path = ArcGeometry.buildAnnularSectorPath(
                                anchor = anchor,
                                innerRadius = metrics.outerInnerPx,
                                outerRadius = metrics.outerOuterPx,
                                startDeg = arc.startDeg,
                                sweepDeg = arc.sweepDeg,
                                gapDeg = if (isLosSantos) 0f else 4f
                            )
                            drawPath(
                                path = path,
                                color = if (hovered) palette.primary.copy(alpha = 0.26f)
                                else if (toggleOn) palette.secondary.copy(alpha = 0.34f)
                                else palette.surface.copy(alpha = 0.84f)
                            )
                            drawPath(
                                path = path,
                                color = if (isLosSantos) Color(0xFF0B0D10)
                                else if (hovered) palette.primary
                                else if (toggleOn) palette.secondary
                                else palette.border.copy(alpha = 0.32f),
                                style = Stroke(width = if (isLosSantos) 3.dp.toPx() else if (hovered) 2.4f else 1.5f)
                            )
                        }
                    }
                }

                // Curved Sliders (Brightness top half, Volume bottom half)
                if (slidersEnabled) {
                    val sliderR = (metrics.sliderInnerPx + metrics.sliderOuterPx) / 2f
                    val activeSlider = (currentHit as? PieHitResult.CurvedSlider)?.type
                    drawCurvedArcSlider(
                        edge = edge,
                        anchor = anchor,
                        radius = sliderR,
                        topFrac = ArcGeometry.BRIGHTNESS_TOP_FRAC,
                        botFrac = ArcGeometry.BRIGHTNESS_BOT_FRAC,
                        value = brightness,
                        isBrightness = true,
                        isActive = activeSlider == CurvedSliderType.BRIGHTNESS,
                        skin = skin,
                        palette = palette
                    )
                    drawCurvedArcSlider(
                        edge = edge,
                        anchor = anchor,
                        radius = sliderR,
                        topFrac = ArcGeometry.VOLUME_TOP_FRAC,
                        botFrac = ArcGeometry.VOLUME_BOT_FRAC,
                        value = volume,
                        isBrightness = false,
                        isActive = activeSlider == CurvedSliderType.VOLUME,
                        skin = skin,
                        palette = palette
                    )
                }

                // Center Dead-Zone Cancel Hub
                drawCircle(color = palette.surface.copy(alpha = 0.92f), radius = metrics.deadZoneRadiusPx, center = anchor)
                drawCircle(
                    color = if (currentHit == PieHitResult.DeadZone) palette.primary else palette.border.copy(alpha = 0.45f),
                    radius = metrics.deadZoneRadiusPx,
                    center = anchor,
                    style = Stroke(width = 2f)
                )
            } else {
                // CURVED SPINE ARCHITECTURE
                val corner = CornerRadius(skin.wedgeCornerDp * density.density, skin.wedgeCornerDp * density.density)
                spineLayout.innerNodes.forEachIndexed { idx, node ->
                    val hovered = (currentHit as? PieHitResult.Ring1Slice)?.index == idx
                    val half = node.sizePx / 2f
                    val topLeft = Offset(node.center.x - half, node.center.y - half)
                    val sz = Size(node.sizePx, node.sizePx)
                    if (!isStarDust || hovered) {
                        drawRoundRect(
                            color = if (hovered) palette.primary.copy(alpha = 0.26f) else palette.surface.copy(alpha = 0.88f),
                            topLeft = topLeft,
                            size = sz,
                            cornerRadius = corner
                        )
                        drawRoundRect(
                            color = if (hovered) palette.primary else palette.border.copy(alpha = 0.34f),
                            topLeft = topLeft,
                            size = sz,
                            cornerRadius = corner,
                            style = Stroke(width = if (hovered) 2.5f else 1.5f)
                        )
                    }
                }
                spineLayout.outerNodes.forEachIndexed { idx, node ->
                    val hovered = (currentHit as? PieHitResult.OuterAction)?.index == idx
                    val half = node.sizePx / 2f
                    drawRoundRect(
                        color = if (hovered) palette.primary.copy(alpha = 0.28f) else palette.surface.copy(alpha = 0.84f),
                        topLeft = Offset(node.center.x - half, node.center.y - half),
                        size = Size(node.sizePx, node.sizePx),
                        cornerRadius = if (skin.outerShape == OuterButtonShape.FLOATING_PEBBLES) CornerRadius(half, half) else corner
                    )
                    drawRoundRect(
                        color = if (hovered) palette.primary else palette.border.copy(alpha = 0.34f),
                        topLeft = Offset(node.center.x - half, node.center.y - half),
                        size = Size(node.sizePx, node.sizePx),
                        cornerRadius = if (skin.outerShape == OuterButtonShape.FLOATING_PEBBLES) CornerRadius(half, half) else corner,
                        style = Stroke(width = if (hovered) 2.2f else 1.4f)
                    )
                }
                val activeSlider = (currentHit as? PieHitResult.CurvedSlider)?.type
                spineLayout.sliders.forEach { box ->
                    val isB = box.type == CurvedSliderType.BRIGHTNESS
                    drawVerticalSpineSlider(
                        rect = box.rect,
                        value = if (isB) brightness else volume,
                        isBrightness = isB,
                        isActive = activeSlider == box.type,
                        skin = skin,
                        palette = palette
                    )
                }
            }
        }

        // =========================================================================
        // 3. TACTICAL UPLINK SATELLITE COORDINATE READOUTS
        // =========================================================================
        if (isTactical) {
            Column(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .statusBarsPadding()
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            ) {
                Text(
                    text = "SAT-UPLINK // KH-11",
                    color = Color(0x5CA3E635),
                    fontFamily = FontFamily.Monospace,
                    fontSize = 9.sp,
                    letterSpacing = 1.4.sp
                )
                Text(
                    text = "34°08'22\\"N · 118°24'19\\"W",
                    color = Color(0x47D2D2C3),
                    fontFamily = FontFamily.Monospace,
                    fontSize = 9.sp,
                    letterSpacing = 1.2.sp
                )
            }
            Text(
                text = "GRID 42S-PR · SIG 98.4%",
                color = Color(0x47D2D2C3),
                fontFamily = FontFamily.Monospace,
                fontSize = 9.sp,
                letterSpacing = 1.2.sp,
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .navigationBarsPadding()
                    .padding(horizontal = 16.dp, vertical = 14.dp)
            )
        }

        // =========================================================================
        // 4. TOP TELEMETRY CALLOUT BANNER (+ 1PX PHOSPHOR OSCILLOSCOPE TRACE)
        // =========================================================================
        Box(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .statusBarsPadding()
                .padding(top = 52.dp)
                .widthIn(min = 176.dp)
                .background(
                    color = if (isTactical) Color(0xEE10140E) else palette.surface.copy(alpha = 0.90f),
                    shape = RoundedCornerShape(if (isTactical || isFrostbite) 2.dp else 999.dp)
                )
                .border(
                    width = 1.dp,
                    color = if (isTactical) palette.border.copy(alpha = 0.34f) else palette.primary.copy(alpha = 0.45f),
                    shape = RoundedCornerShape(if (isTactical || isFrostbite) 2.dp else 999.dp)
                )
                .padding(horizontal = 18.dp, vertical = if (isTactical) 9.dp else 8.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(if (isTactical) RoundedCornerShape(0.dp) else CircleShape)
                            .background(palette.primary)
                    )
                    Text(
                        text = hudTitle,
                        color = Color(0xFFE8E8DC),
                        fontFamily = if (isTactical || isFrostbite) FontFamily.Monospace else FontFamily.SansSerif,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = if (isTactical) 1.5.sp else 0.4.sp
                    )
                }
                if (isTactical) {
                    Canvas(
                        modifier = Modifier
                            .padding(top = 4.dp)
                            .fillMaxWidth()
                            .height(10.dp)
                    ) {
                        val pts = ArcGeometry.buildOscilloscopePoints(
                            bursting = oscBursting,
                            seed = oscSeed,
                            width = size.width,
                            height = size.height
                        )
                        drawLine(
                            color = palette.secondary.copy(alpha = 0.35f),
                            start = Offset(0f, size.height / 2f),
                            end = Offset(size.width, size.height / 2f),
                            strokeWidth = 1f
                        )
                        val wave = Path().apply {
                            pts.forEachIndexed { idx, pt ->
                                if (idx == 0) moveTo(pt.x, pt.y) else lineTo(pt.x, pt.y)
                            }
                        }
                        drawPath(
                            path = wave,
                            color = palette.primary.copy(alpha = if (oscBursting) 1f else oscIdleAlpha),
                            style = Stroke(width = 1.6f)
                        )
                    }
                }
            }
        }

        // =========================================================================
        // 5. RING 1 REAL APP ICONS & OUTER ACTION ICONS
        // =========================================================================
        val r1Mid = (metrics.ring1InnerPx + metrics.ring1OuterPx) / 2f
        val iconTint = if (skin.monochromeIcons) ColorFilter.tint(Color(0xFFE8E8DC)) else null
        ringItems.forEachIndexed { idx, item ->
            val pt = if (layoutMode == ArcLayoutMode.KINETIC_ORBIT) {
                val arc = ArcGeometry.sliceArc(edge, idx, ringItems.size)
                ArcGeometry.pointOnArc(anchor, r1Mid, arc.startDeg + arc.sweepDeg / 2f)
            } else {
                spineLayout.innerNodes.getOrNull(idx)?.center ?: anchor
            }
            Box(
                modifier = Modifier
                    .offset { IntOffset((pt.x - 18.dp.toPx()).roundToInt(), (pt.y - 18.dp.toPx()).roundToInt()) }
                    .size(36.dp),
                contentAlignment = Alignment.Center
            ) {
                when (item) {
                    is ArcRingItem.AppItem -> {
                        if (item.app.icon != null) {
                            Image(
                                bitmap = item.app.icon,
                                contentDescription = item.app.label,
                                colorFilter = iconTint,
                                modifier = Modifier.size(30.dp)
                            )
                        } else {
                            Text(item.app.label.take(1), color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                    is ArcRingItem.RecentsFolder -> {
                        Icon(
                            imageVector = Icons.Rounded.History,
                            contentDescription = "Recents",
                            tint = palette.primary,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                }
            }
        }

        if (outerRingEnabled) {
            val outerMid = (metrics.outerInnerPx + metrics.outerOuterPx) / 2f
            outerActions.forEachIndexed { idx, action ->
                val pt = if (layoutMode == ArcLayoutMode.KINETIC_ORBIT) {
                    val arc = ArcGeometry.sliceArc(edge, idx, outerActions.size)
                    ArcGeometry.pointOnArc(anchor, outerMid, arc.startDeg + arc.sweepDeg / 2f)
                } else {
                    spineLayout.outerNodes.getOrNull(idx)?.center ?: anchor
                }
                val icon = when (action) {
                    OuterQuickAction.FLASHLIGHT -> if (torchOn) Icons.Rounded.FlashlightOn else Icons.Rounded.FlashlightOff
                    OuterQuickAction.ALL_APPS -> Icons.Rounded.Apps
                    OuterQuickAction.CUSTOMIZE -> Icons.Rounded.Tune
                    OuterQuickAction.SETTINGS -> Icons.Rounded.Settings
                }
                Box(
                    modifier = Modifier
                        .offset { IntOffset((pt.x - 14.dp.toPx()).roundToInt(), (pt.y - 14.dp.toPx()).roundToInt()) }
                        .size(28.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = action.label,
                        tint = if (action == OuterQuickAction.FLASHLIGHT && torchOn) palette.primary else Color(0xFFE8E8DC),
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }

        // Slider Icons (Brightness / Volume)
        if (slidersEnabled && layoutMode == ArcLayoutMode.CURVED_SPINE) {
            spineLayout.sliders.forEach { box ->
                val isB = box.type == CurvedSliderType.BRIGHTNESS
                Box(
                    modifier = Modifier
                        .offset {
                            IntOffset(
                                (box.rect.center.x - 8.dp.toPx()).roundToInt(),
                                (box.rect.bottom + 4.dp.toPx()).roundToInt()
                            )
                        }
                        .size(16.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = if (isB) Icons.Rounded.BrightnessHigh else Icons.Rounded.VolumeUp,
                        contentDescription = if (isB) "Brightness" else "Volume",
                        tint = palette.primary,
                        modifier = Modifier.size(13.dp)
                    )
                }
            }
        }

        // Center Hub Close Icon (Kinetic Orbit)
        if (layoutMode == ArcLayoutMode.KINETIC_ORBIT) {
            Box(
                modifier = Modifier
                    .offset { IntOffset((anchor.x - 14.dp.toPx()).roundToInt(), (anchor.y - 14.dp.toPx()).roundToInt()) }
                    .size(28.dp),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.Close,
                    contentDescription = "Cancel",
                    tint = palette.primary,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}
`,
    },
  ];
}
