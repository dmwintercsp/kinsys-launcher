package com.kintolauncher.ui.arc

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
