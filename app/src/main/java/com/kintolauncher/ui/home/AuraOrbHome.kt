package com.kintolauncher.ui.home

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.GridOn
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintolauncher.aura.AuraIndexSnapshot
import com.kintolauncher.aura.AuraIndexedItem
import com.kintolauncher.data.LaunchableApp
import com.kintolauncher.model.ArcLayoutMode
import com.kintolauncher.model.ArcPaletteSpec
import com.kintolauncher.model.ArcSkinSpec
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

@Composable
fun AuraOrbHome(
    clockText: String,
    dateText: String,
    brightnessPct: Int,
    volumePct: Int,
    skin: ArcSkinSpec,
    palette: ArcPaletteSpec,
    layoutMode: ArcLayoutMode,
    auraSnapshot: AuraIndexSnapshot,
    pinnedApps: List<LaunchableApp>,
    totalAppsCount: Int,
    onLaunchApp: (LaunchableApp) -> Unit,
    onOpenAuraItem: (AuraIndexedItem) -> Unit,
    onDismissAuraItem: (String) -> Unit,
    onGrantNotificationAccess: () -> Unit,
    onOpenCustomize: () -> Unit,
    onOpenSudoku: () -> Unit,
    onOpenDrawer: () -> Unit
) {
    val haptic = LocalHapticFeedback.current
    var showOrbitalAnchors by remember { mutableStateOf(false) }
    var showBriefCard by remember { mutableStateOf(true) }

    val infinite = rememberInfiniteTransition(label = "auraOrb")
    val phase by infinite.animateFloat(
        initialValue = 0f,
        targetValue = (2.0 * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 7000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "auraPhase"
    )
    val breathe by infinite.animateFloat(
        initialValue = 0.94f,
        targetValue = 1.06f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 2800, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "auraBreathe"
    )

    val litParticleCount = auraSnapshot.priorityItems.size.coerceIn(0, 3)

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(
                        Color(0x5506080B),
                        Color(0x2806080B),
                        Color(0x9905070A)
                    )
                )
            )
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        // Automatic Foldable inner-screen detection (>= 600dp switches to hinge-safe dual-pane layout)
        val isUnfolded = maxWidth >= 600.dp

        // Top-Right Quick Customize Button
        IconButton(
            onClick = onOpenCustomize,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(top = 12.dp, end = 16.dp)
                .clip(CircleShape)
                .background(Color(0x66101418))
                .border(1.dp, palette.border.copy(alpha = 0.28f), CircleShape)
        ) {
            Icon(
                imageVector = Icons.Rounded.Tune,
                contentDescription = "Customize Kinto",
                tint = palette.primary
            )
        }

        if (isUnfolded) {
            // UNFOLDED FOLDABLE DUAL-PANE LAYOUT (with 44dp center hinge gutter)
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(start = 32.dp, end = 32.dp, top = 26.dp, bottom = 78.dp),
                horizontalArrangement = Arrangement.spacedBy(44.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Left Pane: Clock, Sudoku, Live AURA Right-Now Brief
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    ClockAndTelemetryHeader(
                        clockText = clockText,
                        dateText = dateText,
                        brightnessPct = brightnessPct,
                        volumePct = volumePct,
                        skinName = skin.name,
                        postureLabel = "Unfolded · ${layoutMode.label}",
                        accent = palette.primary
                    )
                    SudokuQuickCard(palette = palette, onOpenSudoku = onOpenSudoku)
                    AuraRealBriefPanel(
                        snapshot = auraSnapshot,
                        palette = palette,
                        onOpenItem = onOpenAuraItem,
                        onDismissItem = onDismissAuraItem,
                        onGrantNotificationAccess = onGrantNotificationAccess
                    )
                }

                // Right Pane: Centered AURA Orb + Orbital Pinned Apps (off the center hinge)
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight(),
                    contentAlignment = Alignment.Center
                ) {
                    AuraOrbCluster(
                        phase = phase,
                        breathe = breathe,
                        litParticleCount = litParticleCount,
                        palette = palette,
                        pinnedApps = pinnedApps,
                        showOrbitalAnchors = showOrbitalAnchors,
                        onTapOrb = { showBriefCard = !showBriefCard },
                        onLongPressOrb = {
                            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                            showOrbitalAnchors = !showOrbitalAnchors
                        },
                        onLaunchApp = {
                            showOrbitalAnchors = false
                            onLaunchApp(it)
                        }
                    )
                }
            }
        } else {
            // COVER / FOLDED ONE-HAND VERTICAL LAYOUT
            Column(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp, vertical = 22.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                ClockAndTelemetryHeader(
                    clockText = clockText,
                    dateText = dateText,
                    brightnessPct = brightnessPct,
                    volumePct = volumePct,
                    skinName = skin.name,
                    postureLabel = layoutMode.label,
                    accent = palette.primary
                )

                Spacer(modifier = Modifier.height(4.dp))
                SudokuQuickCard(palette = palette, onOpenSudoku = onOpenSudoku)

                AnimatedVisibility(visible = showBriefCard, enter = fadeIn(), exit = fadeOut()) {
                    AuraRealBriefPanel(
                        snapshot = auraSnapshot,
                        palette = palette,
                        onOpenItem = onOpenAuraItem,
                        onDismissItem = onDismissAuraItem,
                        onGrantNotificationAccess = onGrantNotificationAccess
                    )
                }
            }

            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 86.dp),
                contentAlignment = Alignment.Center
            ) {
                AuraOrbCluster(
                    phase = phase,
                    breathe = breathe,
                    litParticleCount = litParticleCount,
                    palette = palette,
                    pinnedApps = pinnedApps,
                    showOrbitalAnchors = showOrbitalAnchors,
                    onTapOrb = { showBriefCard = !showBriefCard },
                    onLongPressOrb = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        showOrbitalAnchors = !showOrbitalAnchors
                    },
                    onLaunchApp = {
                        showOrbitalAnchors = false
                        onLaunchApp(it)
                    }
                )
            }
        }

        // Bottom All Apps Pill
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 22.dp)
                .clip(RoundedCornerShape(999.dp))
                .background(Color(0x78101418))
                .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(999.dp))
                .clickable(onClick = onOpenDrawer)
                .padding(horizontal = 20.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = "All Apps ($totalAppsCount)",
                color = Color.White,
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium
            )
        }
    }
}

@Composable
private fun ClockAndTelemetryHeader(
    clockText: String,
    dateText: String,
    brightnessPct: Int,
    volumePct: Int,
    skinName: String,
    postureLabel: String,
    accent: Color
) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            text = clockText,
            color = Color.White,
            fontSize = 56.sp,
            fontWeight = FontWeight.Light,
            letterSpacing = (-1.5).sp
        )
        Text(
            text = dateText,
            color = Color.White.copy(alpha = 0.84f),
            fontSize = 15.sp,
            fontWeight = FontWeight.Medium
        )
        Text(
            text = "Brightness $brightnessPct% · Volume $volumePct% · $skinName · $postureLabel",
            color = accent.copy(alpha = 0.88f),
            fontSize = 11.5.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun SudokuQuickCard(palette: ArcPaletteSpec, onOpenSudoku: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(Color(0x7811161C))
            .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(18.dp))
            .clickable(onClick = onOpenSudoku)
            .padding(horizontal = 16.dp, vertical = 13.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(palette.primary.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.GridOn,
                    contentDescription = "Sudoku",
                    tint = palette.primary,
                    modifier = Modifier.size(18.dp)
                )
            }
            Column {
                Text("Sudoku", color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    "Native board · Tap to play",
                    color = Color.White.copy(alpha = 0.65f),
                    fontSize = 12.sp
                )
            }
        }
        Text(
            text = "Play",
            color = palette.primary,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold
        )
    }
}

@Composable
private fun AuraRealBriefPanel(
    snapshot: AuraIndexSnapshot,
    palette: ArcPaletteSpec,
    onOpenItem: (AuraIndexedItem) -> Unit,
    onDismissItem: (String) -> Unit,
    onGrantNotificationAccess: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(palette.surface.copy(alpha = 0.88f))
            .border(1.dp, palette.primary.copy(alpha = 0.35f), RoundedCornerShape(18.dp))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.AutoAwesome,
                    contentDescription = null,
                    tint = palette.primary,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    text = if (snapshot.aiCoreAvailable) "AURA · NANO ON-DEVICE" else "AURA · ON-DEVICE AI",
                    color = Color.White,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.8.sp
                )
            }
            if (snapshot.silencedItems.isNotEmpty()) {
                Text(
                    text = "🛡️ ${snapshot.silencedItems.size} shielded",
                    color = palette.primary,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium
                )
            }
        }

        if (!snapshot.notificationAccessGranted) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(palette.primary.copy(alpha = 0.15f))
                    .border(1.dp, palette.primary.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                    .clickable(onClick = onGrantNotificationAccess)
                    .padding(horizontal = 12.dp, vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "Grant Notification Access for live indexing",
                    color = Color.White,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = "Enable",
                    color = palette.primary,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }

        if (snapshot.priorityItems.isEmpty()) {
            Text(
                text = "All clear · Waiting for real notifications, calendar events, or clipboard actions.",
                color = Color.White.copy(alpha = 0.7f),
                fontSize = 11.5.sp,
                lineHeight = 15.sp
            )
        } else {
            snapshot.priorityItems.take(3).forEach { item ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0x55080B10))
                        .clickable { onOpenItem(item) }
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(item.emoji, fontSize = 16.sp)
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = item.headline,
                            color = Color.White,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "${item.actionLabel} · ${item.engineUsed.badge} (${item.latencyMs}ms)",
                            color = palette.primary.copy(alpha = 0.9f),
                            fontSize = 10.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Dismiss",
                        tint = Color.White.copy(alpha = 0.45f),
                        modifier = Modifier
                            .size(16.dp)
                            .clickable { onDismissItem(item.id) }
                    )
                }
            }
        }
    }
}

@Composable
private fun AuraOrbCluster(
    phase: Float,
    breathe: Float,
    litParticleCount: Int,
    palette: ArcPaletteSpec,
    pinnedApps: List<LaunchableApp>,
    showOrbitalAnchors: Boolean,
    onTapOrb: () -> Unit,
    onLongPressOrb: () -> Unit,
    onLaunchApp: (LaunchableApp) -> Unit
) {
    Box(
        modifier = Modifier.size(220.dp),
        contentAlignment = Alignment.Center
    ) {
        if (showOrbitalAnchors) {
            val anglesDeg = listOf(-145f, -108f, -72f, -35f)
            pinnedApps.take(4).forEachIndexed { idx, app ->
                val rad = anglesDeg[idx] * (PI / 180.0)
                val radiusPx = 84f
                val dx = (cos(rad) * radiusPx).roundToInt()
                val dy = (sin(rad) * radiusPx).roundToInt()
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .offset { IntOffset((dx * 2.5f).roundToInt(), (dy * 2.5f).roundToInt()) }
                        .clickable { onLaunchApp(app) }
                ) {
                    Box(
                        modifier = Modifier
                            .size(46.dp)
                            .clip(CircleShape)
                            .background(palette.surface.copy(alpha = 0.88f))
                            .border(1.dp, palette.primary.copy(alpha = 0.55f), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        if (app.icon != null) {
                            Image(bitmap = app.icon, contentDescription = app.label, modifier = Modifier.size(28.dp))
                        } else {
                            Text(app.label.take(1), color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                    Text(
                        text = app.label,
                        color = Color.White.copy(alpha = 0.86f),
                        fontSize = 10.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 3.dp)
                    )
                }
            }
        }

        Canvas(
            modifier = Modifier
                .size(92.dp)
                .pointerInput(Unit) {
                    detectTapGestures(
                        onTap = { onTapOrb() },
                        onLongPress = { onLongPressOrb() }
                    )
                }
        ) {
            val c = center
            val r = (size.minDimension * 0.36f) * breathe
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        palette.auraPrimary.copy(alpha = 0.42f),
                        palette.auraSecondary.copy(alpha = 0.16f),
                        Color.Transparent
                    ),
                    center = c,
                    radius = size.minDimension * 0.54f
                ),
                radius = size.minDimension * 0.54f,
                center = c
            )
            val highlightCenter = Offset(
                c.x + cos(phase) * r * 0.22f,
                c.y + sin(phase) * r * 0.22f
            )
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        palette.auraCore,
                        palette.auraPrimary,
                        palette.auraSecondary.copy(alpha = 0.85f),
                        Color(0xFF0A0F14)
                    ),
                    center = highlightCenter,
                    radius = r * 1.25f
                ),
                radius = r,
                center = c
            )
            drawCircle(
                color = palette.auraCore.copy(alpha = 0.55f),
                radius = r,
                center = c,
                style = Stroke(width = 1.6f)
            )
            // Orbiting star-dust specks (highlights 0..3 bright priority beacons matching live AURA index)
            for (i in 0 until 10) {
                val a = phase + i * (2.0 * PI / 10.0).toFloat()
                val dist = r * (1.18f + (i % 3) * 0.14f)
                val pt = Offset(c.x + cos(a) * dist, c.y + sin(a) * dist)
                val isPriorityBeacon = i < litParticleCount
                drawCircle(
                    color = when {
                        isPriorityBeacon -> palette.primary
                        i % 2 == 0 -> palette.auraCore.copy(alpha = 0.65f)
                        else -> palette.auraPrimary.copy(alpha = 0.45f)
                    },
                    radius = if (isPriorityBeacon) 4.2f else 1.8f,
                    center = pt
                )
            }
        }
    }
}
