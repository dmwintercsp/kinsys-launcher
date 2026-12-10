package com.kintolauncher.ui.arc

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
