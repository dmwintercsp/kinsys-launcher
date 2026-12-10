package com.kintolauncher.ui.arc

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
import androidx.compose.ui.draw.scale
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
    clockText: String,
    dateText: String,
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
    val activityKey = "$currentHit:${(brightness * 40).roundToInt()}:${(volume * 40).roundToInt()}"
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
    val isSpatial = skin.topology == SliceTopology.SPATIAL_ORBS
    val isSquircle = skin.topology == SliceTopology.SQUIRCLE_CARDS
    val isMonolith = skin.topology == SliceTopology.MONOLITH_WHEEL
    val isChrono = skin.topology == SliceTopology.CHRONO_BEZEL
    val isPipBoy = skin.topology == SliceTopology.TERMINAL_BEZEL
    val isSheikah = skin.topology == SliceTopology.SHEIKAH_SLATE
    val isCyber = skin.topology == SliceTopology.CYBER_CLIPPED
    val isHolo = skin.topology == SliceTopology.HOLO_PLATES
    val lsTriad = remember { listOf(Color(0xFF3B82F6), Color(0xFF22C55E), Color(0xFFF97316)) }

    val rawHudLabel = when (val hit = currentHit) {
        is PieHitResult.Ring1Slice -> ringItems.getOrNull(hit.index)?.label ?: skin.name
        is PieHitResult.OuterAction -> outerActions.getOrNull(hit.index)?.label ?: "Action"
        is PieHitResult.CurvedSlider -> when (hit.type) {
            CurvedSliderType.BRIGHTNESS -> "Brightness ${(hit.value * 100).roundToInt()}%"
            CurvedSliderType.VOLUME -> "Volume ${(hit.value * 100).roundToInt()}%"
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
            } else if (isPipBoy) {
                // Authentic CRT horizontal phosphor scanlines
                val step = 5.dp.toPx()
                var y = 0f
                while (y < size.height) {
                    drawLine(palette.primary.copy(alpha = 0.08f), Offset(0f, y), Offset(size.width, y), 1.2f)
                    y += step
                }
            } else if (isSheikah) {
                // Concentric Sheikah ancient filigree constellation arcs
                listOf(metrics.ring1InnerPx - 8f, metrics.ring1OuterPx + 6f, metrics.outerOuterPx + 10f).forEach { r ->
                    drawCircle(
                        color = palette.primary.copy(alpha = 0.18f),
                        radius = r,
                        center = anchor,
                        style = Stroke(width = 1.4f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f))
                    )
                }
            } else if (isChrono && layoutMode == ArcLayoutMode.KINETIC_ORBIT) {
                // Precision 60-tick watch bezel markings around outer dial
                val tickBaseR = metrics.ring1OuterPx + 6f
                for (t in 0 until 60) {
                    val deg = t * 6f
                    val major = t % 5 == 0
                    val p1 = ArcGeometry.pointOnArc(anchor, tickBaseR, deg)
                    val p2 = ArcGeometry.pointOnArc(anchor, tickBaseR + if (major) 9f else 4.5f, deg)
                    drawLine(
                        color = if (major) palette.primary.copy(alpha = 0.52f) else Color.White.copy(alpha = 0.20f),
                        start = p1,
                        end = p2,
                        strokeWidth = if (major) 2f else 1f
                    )
                }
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
                    val midR = (metrics.ring1InnerPx + metrics.ring1OuterPx) / 2f
                    val midDeg = arc.startDeg + arc.sweepDeg / 2f

                    if (isStarDust || isSpatial || isSquircle) {
                        val pt = ArcGeometry.pointOnArc(anchor, midR + if (hovered) 8f else 0f, midDeg)
                        if (isSquircle) {
                            val cardSz = if (hovered) 54.dp.toPx() else 48.dp.toPx()
                            val cr = CornerRadius(14.dp.toPx(), 14.dp.toPx())
                            drawRoundRect(
                                color = if (hovered) palette.primary.copy(alpha = 0.34f) else Color(0xD81E1F22),
                                topLeft = Offset(pt.x - cardSz / 2f, pt.y - cardSz / 2f),
                                size = Size(cardSz, cardSz),
                                cornerRadius = cr
                            )
                            drawRoundRect(
                                color = if (hovered) palette.primary else Color.White.copy(alpha = 0.16f),
                                topLeft = Offset(pt.x - cardSz / 2f, pt.y - cardSz / 2f),
                                size = Size(cardSz, cardSz),
                                cornerRadius = cr,
                                style = Stroke(width = if (hovered) 2.2f else 1.2f)
                            )
                        } else if (isSpatial) {
                            val orbR = if (hovered) 29.dp.toPx() else 25.dp.toPx()
                            drawCircle(
                                brush = Brush.radialGradient(
                                    colors = listOf(
                                        Color.White.copy(alpha = if (hovered) 0.34f else 0.18f),
                                        Color(0xA8141E30)
                                    ),
                                    center = Offset(pt.x - orbR * 0.3f, pt.y - orbR * 0.3f),
                                    radius = orbR * 1.4f
                                ),
                                radius = orbR,
                                center = pt
                            )
                            drawCircle(
                                color = if (hovered) palette.primary else Color.White.copy(alpha = 0.42f),
                                radius = orbR,
                                center = pt,
                                style = Stroke(width = if (hovered) 2.2f else 1.4f)
                            )
                        } else {
                            if (hovered) {
                                drawCircle(palette.primary.copy(alpha = 0.28f), radius = 34.dp.toPx(), center = pt)
                                drawCircle(palette.primary, radius = 25.dp.toPx(), center = pt, style = Stroke(2f))
                            } else {
                                drawCircle(palette.primary.copy(alpha = 0.10f), radius = 24.dp.toPx(), center = pt)
                            }
                        }
                    } else {
                        val gap = if (skin.wedgeGapDeg == 0f || isLosSantos || isMonolith) 0f else skin.wedgeGapDeg
                        val outR = metrics.ring1OuterPx + if (hovered && !isLosSantos && !isMonolith) 8f else 0f
                        val path = if (isFrostbite || isFaceted || isCyber) {
                            ArcGeometry.buildFacetedSectorPath(
                                anchor = anchor,
                                innerRadius = metrics.ring1InnerPx,
                                outerRadius = outR,
                                startDeg = arc.startDeg,
                                sweepDeg = arc.sweepDeg,
                                gapDeg = gap,
                                slantDeg = when {
                                    isFrostbite -> 18f
                                    isCyber -> 8f
                                    else -> 0f
                                }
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
                            isPipBoy -> if (hovered) palette.primary.copy(alpha = 0.30f) else Color(0xE606140B)
                            isHolo -> if (hovered) palette.primary.copy(alpha = 0.34f) else Color(0xCC1E1008)
                            isMonolith -> if (hovered) palette.primary.copy(alpha = 0.26f) else Color(0xEB0B0E14)
                            else -> if (hovered) palette.primary.copy(alpha = 0.28f) else palette.surface.copy(alpha = 0.78f)
                        }
                        val strokeColor = when {
                            isLosSantos -> Color(0xFF0B0D10)
                            hovered -> activeAccent
                            else -> Color.White.copy(alpha = if (isTactical) 0.18f else 0.22f)
                        }
                        val strokePx = if (isLosSantos) 3.5.dp.toPx() else (if (hovered) 2.2f else skin.strokeWidthDp.coerceAtLeast(1f)) * density.density

                        if (hovered && (isTactical || isFrostbite || isCyber || isHolo)) {
                            drawPath(path, activeAccent.copy(alpha = 0.30f), style = Stroke(width = strokePx + 6f))
                        }
                        drawPath(path, fill)
                        drawPath(path, strokeColor, style = Stroke(width = strokePx))

                        // Glass / Default specular outer highlight rim for AI Studio frosted crystal polish
                        if (!isLosSantos && !isTactical && !isPipBoy) {
                            drawArc(
                                color = if (hovered) palette.auraCore.copy(alpha = 0.72f) else Color.White.copy(alpha = 0.24f),
                                startAngle = arc.startDeg + gap / 2f,
                                sweepAngle = (arc.sweepDeg - gap).coerceAtLeast(1f),
                                useCenter = false,
                                topLeft = Offset(anchor.x - (outR - 1.5f), anchor.y - (outR - 1.5f)),
                                size = Size((outR - 1.5f) * 2f, (outR - 1.5f) * 2f),
                                style = Stroke(width = if (hovered) 2.4f else 1.3f)
                            )
                        }

                        // Cyber chromatic glitch double-offset stroke on hover
                        if (isCyber && hovered) {
                            drawPath(path, palette.secondary.copy(alpha = 0.72f), style = Stroke(width = 1.6f))
                        }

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
                        // Los Santos thick glowing outer protagonist rim on hover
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
                    text = "34°08'22\"N · 118°24'19\"W",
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
        // 5. RING 1 REAL APP ICONS (CRISP FROSTED BADGES + HOVER LIFT) & OUTER ACTIONS
        // =========================================================================
        val r1Mid = (metrics.ring1InnerPx + metrics.ring1OuterPx) / 2f
        val iconTint = if (skin.monochromeIcons) ColorFilter.tint(Color(0xFFE8E8DC)) else null
        ringItems.forEachIndexed { idx, item ->
            val hovered = (currentHit as? PieHitResult.Ring1Slice)?.index == idx
            val pt = if (layoutMode == ArcLayoutMode.KINETIC_ORBIT) {
                val arc = ArcGeometry.sliceArc(edge, idx, ringItems.size)
                ArcGeometry.pointOnArc(anchor, r1Mid + if (hovered) 4f else 0f, arc.startDeg + arc.sweepDeg / 2f)
            } else {
                spineLayout.innerNodes.getOrNull(idx)?.center ?: anchor
            }
            Box(
                modifier = Modifier
                    .offset { IntOffset((pt.x - 19.dp.toPx()).roundToInt(), (pt.y - 19.dp.toPx()).roundToInt()) }
                    .size(38.dp)
                    .scale(if (hovered) 1.14f else 1f)
                    .clip(CircleShape)
                    .background(if (hovered) palette.primary.copy(alpha = 0.22f) else Color(0x52090D16))
                    .border(
                        width = if (hovered) 1.4.dp else 0.8.dp,
                        color = if (hovered) palette.primary else Color.White.copy(alpha = 0.16f),
                        shape = CircleShape
                    ),
                contentAlignment = Alignment.Center
            ) {
                when (item) {
                    is ArcRingItem.AppItem -> {
                        if (item.app.icon != null) {
                            Image(
                                bitmap = item.app.icon,
                                contentDescription = item.app.label,
                                colorFilter = iconTint,
                                modifier = Modifier.size(24.dp)
                            )
                        } else {
                            Text(item.app.label.take(1), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }
                    }
                    is ArcRingItem.RecentsFolder -> {
                        Icon(
                            imageVector = Icons.Rounded.History,
                            contentDescription = "Recents",
                            tint = palette.primary,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }
            }
        }

        if (outerRingEnabled) {
            val outerMid = (metrics.outerInnerPx + metrics.outerOuterPx) / 2f
            outerActions.forEachIndexed { idx, action ->
                val hovered = (currentHit as? PieHitResult.OuterAction)?.index == idx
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
                        .size(28.dp)
                        .scale(if (hovered) 1.16f else 1f),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = action.label,
                        tint = if (action == OuterQuickAction.FLASHLIGHT && torchOn) palette.primary else Color(0xFFE8E8DC),
                        modifier = Modifier.size(19.dp)
                    )
                }
            }
        }

        // Slider Icons (Brightness / Volume) for BOTH Kinetic Orbit and Curved Spine
        if (slidersEnabled) {
            if (layoutMode == ArcLayoutMode.CURVED_SPINE) {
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
            } else {
                val sliderR = (metrics.sliderInnerPx + metrics.sliderOuterPx) / 2f
                val fanStart = ArcGeometry.fanStartDeg(edge)
                val brightIconDeg = if (edge == AnchorEdge.LEFT) {
                    fanStart + 0.02f * ArcGeometry.FAN_SWEEP_DEG - 6f
                } else {
                    fanStart + 0.98f * ArcGeometry.FAN_SWEEP_DEG + 6f
                }
                val volIconDeg = if (edge == AnchorEdge.LEFT) {
                    fanStart + 0.98f * ArcGeometry.FAN_SWEEP_DEG + 6f
                } else {
                    fanStart + 0.02f * ArcGeometry.FAN_SWEEP_DEG - 6f
                }
                val bPt = ArcGeometry.pointOnArc(anchor, sliderR, brightIconDeg)
                val vPt = ArcGeometry.pointOnArc(anchor, sliderR, volIconDeg)
                Box(
                    modifier = Modifier
                        .offset { IntOffset((bPt.x - 9.dp.toPx()).roundToInt(), (bPt.y - 9.dp.toPx()).roundToInt()) }
                        .size(18.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.BrightnessHigh,
                        contentDescription = "Brightness",
                        tint = palette.primary,
                        modifier = Modifier.size(14.dp)
                    )
                }
                Box(
                    modifier = Modifier
                        .offset { IntOffset((vPt.x - 9.dp.toPx()).roundToInt(), (vPt.y - 9.dp.toPx()).roundToInt()) }
                        .size(18.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.VolumeUp,
                        contentDescription = "Volume",
                        tint = palette.secondary,
                        modifier = Modifier.size(14.dp)
                    )
                }
            }
        }

        // Center Dead-Zone Hub: Live Clock + Short Date (Matches AI Studio's centerContent = 'clock')
        if (layoutMode == ArcLayoutMode.KINETIC_ORBIT) {
            val shortDate = remember(dateText) { dateText.substringAfter(", ", dateText).take(7) }
            Column(
                modifier = Modifier
                    .offset {
                        val inwardX = if (edge == AnchorEdge.RIGHT) anchor.x - 20.dp.toPx() else anchor.x + 20.dp.toPx()
                        IntOffset((inwardX - 24.dp.toPx()).roundToInt(), (anchor.y - 18.dp.toPx()).roundToInt())
                    }
                    .size(width = 48.dp, height = 36.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                if (currentHit == PieHitResult.DeadZone) {
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Cancel",
                        tint = palette.primary,
                        modifier = Modifier.size(18.dp)
                    )
                } else {
                    Text(
                        text = clockText,
                        color = Color.White,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1
                    )
                    Text(
                        text = shortDate,
                        color = palette.primary.copy(alpha = 0.85f),
                        fontSize = 8.5.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1
                    )
                }
            }
        }
    }
}
