package com.kintolauncher.ui.home

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.GridOn
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
import kotlin.math.hypot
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
    onToggleProShield: (Boolean) -> Unit,
    onGrantNotificationAccess: () -> Unit,
    onOpenCustomize: () -> Unit,
    onOpenSudoku: () -> Unit,
    onOpenDrawer: () -> Unit
) {
    val haptic = LocalHapticFeedback.current
    var briefOpen by remember { mutableStateOf(false) }
    var isBloomed by remember { mutableStateOf(false) }

    val infinite = rememberInfiniteTransition(label = "auraOrb")
    val phase by infinite.animateFloat(
        initialValue = 0f,
        targetValue = (2.0 * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 8400, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "auraPhase"
    )
    val secondaryPhase by infinite.animateFloat(
        initialValue = 0f,
        targetValue = (2.0 * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 13200, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "auraPhase2"
    )
    val breathe by infinite.animateFloat(
        initialValue = 0.96f,
        targetValue = 1.04f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 3200, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "auraBreathe"
    )

    val litParticleCount = auraSnapshot.priorityItems.size.coerceIn(0, 3)

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            // Exact AI Studio measured 4-stop contrast scrim letting real phone wallpaper shine through
            .background(
                Brush.verticalGradient(
                    colorStops = arrayOf(
                        0.0f to Color(0x9E06080E),
                        0.36f to Color(0x2906080E),
                        0.72f to Color(0x1F06080E),
                        1.0f to Color(0xAD06080E)
                    )
                )
            )
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        // Automatic Foldable inner-screen detection (>= 600dp switches to hinge-safe dual-pane layout)
        val isUnfolded = maxWidth >= 600.dp

        // Outside-tap dismiss backdrop when floating RIGHT NOW brief popover is open
        if (briefOpen && !isBloomed) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0x28000000))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null
                    ) { briefOpen = false }
            )
        }

        // Subtle dimming vignette during Press & Hold orbital bloom
        val bloomScrimAlpha by animateFloatAsState(
            targetValue = if (isBloomed) 0.48f else 0f,
            animationSpec = tween(220),
            label = "bloomScrim"
        )
        if (bloomScrimAlpha > 0.01f) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xFF040710).copy(alpha = bloomScrimAlpha))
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
                // Left Pane: Clock, subtle telemetry, translucent Sudoku card, and toggleable RIGHT NOW Brief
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
                        postureSuffix = "Unfolded · ${skin.name}"
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    SudokuQuickCard(onOpenSudoku = onOpenSudoku)

                    AnimatedVisibility(
                        visible = briefOpen,
                        enter = fadeIn(tween(180)) + scaleIn(tween(180), initialScale = 0.96f),
                        exit = fadeOut(tween(150)) + scaleOut(tween(150), targetScale = 0.96f)
                    ) {
                        AuraFloatingBriefCard(
                            snapshot = auraSnapshot,
                            palette = palette,
                            showPointerCaret = false,
                            onOpenItem = {
                                briefOpen = false
                                onOpenAuraItem(it)
                            },
                            onDismissItem = onDismissAuraItem,
                            onToggleProShield = onToggleProShield,
                            onGrantNotificationAccess = onGrantNotificationAccess
                        )
                    }
                }

                // Right Pane: Centered Caustic-Veil AURA Orb + 4 Orbital Pinned Anchors (off center hinge)
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight(),
                    contentAlignment = Alignment.Center
                ) {
                    AuraOrbCluster(
                        phase = phase,
                        secondaryPhase = secondaryPhase,
                        breathe = breathe,
                        litParticleCount = litParticleCount,
                        needsNotificationPermission = !auraSnapshot.notificationAccessGranted,
                        palette = palette,
                        pinnedApps = pinnedApps,
                        briefOpen = briefOpen,
                        isBloomed = isBloomed,
                        onSetBloomed = { isBloomed = it },
                        onTapOrb = {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            briefOpen = !briefOpen
                        },
                        onLaunchApp = {
                            isBloomed = false
                            briefOpen = false
                            onLaunchApp(it)
                        }
                    )
                }
            }
        } else {
            // COVER / FOLDED ONE-HAND LAYOUT (1:1 AI Studio airiness & negative space)
            Column(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp, vertical = 22.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                ClockAndTelemetryHeader(
                    clockText = clockText,
                    dateText = dateText,
                    brightnessPct = brightnessPct,
                    volumePct = volumePct,
                    postureSuffix = null
                )
                Spacer(modifier = Modifier.height(10.dp))
                SudokuQuickCard(onOpenSudoku = onOpenSudoku)
            }

            // Bottom-Center AURA Orb + Floating RIGHT NOW Brief Popover anchored cleanly above Orb
            Column(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 86.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                AnimatedVisibility(
                    visible = briefOpen && !isBloomed,
                    enter = fadeIn(tween(180)) + scaleIn(tween(180), initialScale = 0.94f),
                    exit = fadeOut(tween(140)) + scaleOut(tween(140), targetScale = 0.94f)
                ) {
                    Box(
                        modifier = Modifier
                            .padding(horizontal = 20.dp)
                            .padding(bottom = 10.dp)
                    ) {
                        AuraFloatingBriefCard(
                            snapshot = auraSnapshot,
                            palette = palette,
                            showPointerCaret = true,
                            onOpenItem = {
                                briefOpen = false
                                onOpenAuraItem(it)
                            },
                            onDismissItem = onDismissAuraItem,
                            onToggleProShield = onToggleProShield,
                            onGrantNotificationAccess = onGrantNotificationAccess
                        )
                    }
                }

                AuraOrbCluster(
                    phase = phase,
                    secondaryPhase = secondaryPhase,
                    breathe = breathe,
                    litParticleCount = litParticleCount,
                    needsNotificationPermission = !auraSnapshot.notificationAccessGranted,
                    palette = palette,
                    pinnedApps = pinnedApps,
                    briefOpen = briefOpen,
                    isBloomed = isBloomed,
                    onSetBloomed = { isBloomed = it },
                    onTapOrb = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        briefOpen = !briefOpen
                    },
                    onLaunchApp = {
                        isBloomed = false
                        briefOpen = false
                        onLaunchApp(it)
                    }
                )
            }
        }

        // Bottom Natural Thumb Zone (Exact AI Studio minimal chevron All Apps + frosted circular Customize button)
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 14.dp),
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Spacer(modifier = Modifier.size(44.dp))

            Column(
                modifier = Modifier
                    .clip(RoundedCornerShape(14.dp))
                    .clickable(onClick = onOpenDrawer)
                    .padding(horizontal = 16.dp, vertical = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(
                    imageVector = Icons.Rounded.KeyboardArrowUp,
                    contentDescription = "Open All Apps",
                    tint = Color.White.copy(alpha = 0.78f),
                    modifier = Modifier.size(18.dp)
                )
                Text(
                    text = if (totalAppsCount > 0) "All Apps" else "Apps",
                    color = Color.White.copy(alpha = 0.78f),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                    letterSpacing = 0.4.sp
                )
            }

            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.16f))
                    .border(1.dp, Color.White.copy(alpha = 0.20f), CircleShape)
                    .clickable(onClick = onOpenCustomize),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.Tune,
                    contentDescription = "Customize Kinto",
                    tint = Color.White,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}

@Composable
private fun ClockAndTelemetryHeader(
    clockText: String,
    dateText: String,
    brightnessPct: Int,
    volumePct: Int,
    postureSuffix: String?
) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(
            text = clockText,
            color = Color.White,
            fontSize = 60.sp,
            fontWeight = FontWeight.ExtraLight,
            letterSpacing = (-2.0).sp
        )
        Text(
            text = dateText,
            color = Color.White.copy(alpha = 0.86f),
            fontSize = 14.sp,
            fontWeight = FontWeight.Medium
        )
        Text(
            text = buildString {
                append("Brightness $brightnessPct% · Volume $volumePct%")
                if (!postureSuffix.isNullOrBlank()) append(" · $postureSuffix")
            },
            color = Color.White.copy(alpha = 0.60f),
            fontSize = 12.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun SudokuQuickCard(onOpenSudoku: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Color(0x52000000))
            .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(16.dp))
            .clickable(onClick = onOpenSudoku)
            .padding(horizontal = 14.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(32.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color.White.copy(alpha = 0.12f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.GridOn,
                    contentDescription = "Sudoku",
                    tint = Color.White.copy(alpha = 0.90f),
                    modifier = Modifier.size(16.dp)
                )
            }
            Column {
                Text("Sudoku", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    "Built-in focus board",
                    color = Color.White.copy(alpha = 0.64f),
                    fontSize = 11.sp
                )
            }
        }
        Text(
            text = "Play",
            color = Color(0xFF5EEAD4),
            fontSize = 11.5.sp,
            fontWeight = FontWeight.SemiBold
        )
    }
}

@Composable
private fun AuraFloatingBriefCard(
    snapshot: AuraIndexSnapshot,
    palette: ArcPaletteSpec,
    showPointerCaret: Boolean,
    onOpenItem: (AuraIndexedItem) -> Unit,
    onDismissItem: (String) -> Unit,
    onToggleProShield: (Boolean) -> Unit,
    onGrantNotificationAccess: () -> Unit
) {
    val isPro = snapshot.aiConfig.proDeepShieldEnabled
    var digestOpen by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier.widthIn(max = 326.dp),
        contentAlignment = Alignment.BottomCenter
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = if (showPointerCaret) 5.dp else 0.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(Color(0xEB0B101C))
                .border(1.dp, Color.White.copy(alpha = 0.18f), RoundedCornerShape(18.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Sleek AI Studio Header: RIGHT NOW + Free / Pro Pill Toggle
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(
                        text = "RIGHT NOW",
                        color = Color.White.copy(alpha = 0.92f),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 1.6.sp
                    )
                    Text(
                        text = if (snapshot.aiCoreAvailable) "On-Device Gemini Nano" else "On-Device AI",
                        color = palette.auraPrimary.copy(alpha = 0.85f),
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Medium
                    )
                }

                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0x80000000))
                        .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(999.dp))
                        .padding(2.dp),
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(if (!isPro) Color.White else Color.Transparent)
                            .clickable {
                                digestOpen = false
                                onToggleProShield(false)
                            }
                            .padding(horizontal = 10.dp, vertical = 3.dp)
                    ) {
                        Text(
                            text = "Free",
                            color = if (!isPro) Color(0xFF0B101C) else Color(0xFFCBD5E1),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(if (isPro) Color(0xFF67E8F9) else Color.Transparent)
                            .clickable { onToggleProShield(true) }
                            .padding(horizontal = 10.dp, vertical = 3.dp)
                    ) {
                        Text(
                            text = "Pro",
                            color = if (isPro) Color(0xFF07131E) else Color(0xFFCBD5E1),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }

            // Solicitation Shield Bar (100% real shielded count)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (isPro) Color(0x1A22D3EE) else Color(0x0DFFFFFF))
                    .border(
                        1.dp,
                        if (isPro) Color(0x5267E8F9) else Color.White.copy(alpha = 0.10f),
                        RoundedCornerShape(12.dp)
                    )
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val shieldedCount = snapshot.silencedItems.size
                Text(
                    text = if (shieldedCount > 0) {
                        "🛡️ Solicitation Shield · $shieldedCount spam silenced"
                    } else {
                        "🛡️ Solicitation Shield Ready · Zero spam caught yet"
                    },
                    color = Color.White,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium
                )

                if (!isPro) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(Color(0x0AFFFFFF))
                            .border(1.dp, Color.White.copy(alpha = 0.10f), RoundedCornerShape(8.dp))
                            .clickable { onToggleProShield(true) }
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Lock,
                                contentDescription = null,
                                tint = Color(0xFF94A3B8),
                                modifier = Modifier.size(12.dp)
                            )
                            Text(
                                text = "Deep Shield + 1-Tap AI Digest",
                                color = Color(0xFF94A3B8),
                                fontSize = 10.5.sp
                            )
                        }
                        Text("Pro", color = Color(0xFF94A3B8), fontSize = 9.5.sp, fontWeight = FontWeight.SemiBold)
                    }
                } else if (shieldedCount > 0) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(Color(0x2E67E8F9))
                            .border(1.dp, Color(0x59A5F3FC), RoundedCornerShape(8.dp))
                            .clickable { digestOpen = !digestOpen }
                            .padding(horizontal = 10.dp, vertical = 6.dp),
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
                                tint = Color(0xFFA5F3FC),
                                modifier = Modifier.size(12.dp)
                            )
                            Text(
                                text = if (digestOpen) "Hide AI Digest" else "1-Tap AI Digest ($shieldedCount silenced)",
                                color = Color(0xFFCFFAFE),
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        Icon(
                            imageVector = if (digestOpen) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown,
                            contentDescription = null,
                            tint = Color(0xFFA5F3FC),
                            modifier = Modifier.size(14.dp)
                        )
                    }
                }
            }

            if (!snapshot.notificationAccessGranted) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(palette.auraPrimary.copy(alpha = 0.16f))
                        .border(1.dp, palette.auraPrimary.copy(alpha = 0.42f), RoundedCornerShape(10.dp))
                        .clickable(onClick = onGrantNotificationAccess)
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = "Enable Notification Access for live brief",
                        color = Color.White,
                        fontSize = 11.sp,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        text = "Enable",
                        color = palette.auraCore,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            if (isPro && digestOpen && snapshot.silencedItems.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0x73000000))
                        .border(1.dp, Color(0x3367E8F9), RoundedCornerShape(12.dp))
                        .padding(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    snapshot.silencedItems.take(5).forEach { silenced ->
                        Column {
                            Text(
                                text = silenced.headline,
                                color = Color.White.copy(alpha = 0.92f),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "${silenced.shieldCategory.label} · ${silenced.engineUsed.badge}",
                                color = Color(0xFF94A3B8),
                                fontSize = 9.5.sp
                            )
                        }
                    }
                }
            } else if (snapshot.priorityItems.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0x0AFFFFFF))
                        .border(1.dp, Color.White.copy(alpha = 0.08f), RoundedCornerShape(12.dp))
                        .padding(horizontal = 12.dp, vertical = 12.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "All clear right now — no urgent items waiting.",
                        color = Color(0xFFCBD5E1),
                        fontSize = 11.sp,
                        textAlign = TextAlign.Center
                    )
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    snapshot.priorityItems.take(3).forEach { item ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color(0x0DFFFFFF))
                                .border(1.dp, Color.White.copy(alpha = 0.08f), RoundedCornerShape(12.dp))
                                .clickable { onOpenItem(item) }
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(9.dp)
                        ) {
                            Text(item.emoji, fontSize = 15.sp)
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = item.headline,
                                    color = Color.White,
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${item.actionLabel} · ${item.engineUsed.badge} (${item.latencyMs}ms)",
                                    color = Color(0xFFA5F3FC).copy(alpha = 0.86f),
                                    fontSize = 10.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Dismiss",
                                tint = Color.White.copy(alpha = 0.45f),
                                modifier = Modifier
                                    .size(15.dp)
                                    .clickable { onDismissItem(item.id) }
                            )
                        }
                    }
                }
            }
        }

        if (showPointerCaret) {
            Box(
                modifier = Modifier
                    .size(10.dp)
                    .rotate(45f)
                    .background(Color(0xEB0B101C))
                    .border(1.dp, Color.White.copy(alpha = 0.18f))
            )
        }
    }
}

@Composable
private fun AuraOrbCluster(
    phase: Float,
    secondaryPhase: Float,
    breathe: Float,
    litParticleCount: Int,
    needsNotificationPermission: Boolean,
    palette: ArcPaletteSpec,
    pinnedApps: List<LaunchableApp>,
    briefOpen: Boolean,
    isBloomed: Boolean,
    onSetBloomed: (Boolean) -> Unit,
    onTapOrb: () -> Unit,
    onLaunchApp: (LaunchableApp) -> Unit
) {
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    var dragOffset by remember { mutableStateOf(Offset.Zero) }
    var snappedIndex by remember { mutableStateOf<Int?>(null) }
    var lastLongPressEndMs by remember { mutableStateOf(0L) }

    val anchorAnglesDeg = remember { listOf(-142f, -106f, -74f, -38f) }
    val anchorRadiusPx = with(density) { 104.dp.toPx() }
    val snapRadiusPx = with(density) { 52.dp.toPx() }

    val anchorOffsets = remember(pinnedApps, anchorRadiusPx) {
        pinnedApps.take(4).mapIndexed { idx, app ->
            val rad = anchorAnglesDeg[idx] * (PI / 180.0)
            Triple(
                idx,
                app,
                Offset((cos(rad) * anchorRadiusPx).toFloat(), (sin(rad) * anchorRadiusPx).toFloat())
            )
        }
    }

    val orbScale by animateFloatAsState(
        targetValue = when {
            isBloomed && snappedIndex != null -> 0.66f
            isBloomed -> 0.86f
            else -> 1f
        },
        animationSpec = tween(160),
        label = "orbScale"
    )

    val idleAnchorAlpha by animateFloatAsState(
        targetValue = when {
            briefOpen -> 0f
            isBloomed -> 1f
            else -> 0.24f // Exact AI Studio 20–24% subtle idle pinned anchors arcing above AURA
        },
        animationSpec = tween(220),
        label = "anchorAlpha"
    )

    Box(
        modifier = Modifier.size(250.dp),
        contentAlignment = Alignment.Center
    ) {
        // Magnetic Energy Tether Line while dragging AURA in bloomed state
        if (isBloomed && hypot(dragOffset.x, dragOffset.y) > 6f) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val start = center
                val end = Offset(center.x + dragOffset.x, center.y + dragOffset.y)
                val snapped = snappedIndex != null
                drawLine(
                    color = if (snapped) palette.auraPrimary.copy(alpha = 0.9f) else Color.White.copy(alpha = 0.30f),
                    start = start,
                    end = end,
                    strokeWidth = if (snapped) 4f else 2.2f,
                    cap = StrokeCap.Round,
                    pathEffect = if (snapped) null else PathEffect.dashPathEffect(floatArrayOf(10f, 10f), 0f)
                )
                drawCircle(
                    color = palette.auraCore.copy(alpha = 0.72f),
                    radius = 5f,
                    center = start
                )
            }
        }

        // 4 Subtle Idle Pinned Anchors (bloom to 100% on Press & Hold)
        if (idleAnchorAlpha > 0.02f) {
            anchorOffsets.forEach { (idx, app, pos) ->
                val isSnapped = isBloomed && snappedIndex == idx
                val slotScale by animateFloatAsState(
                    targetValue = when {
                        isSnapped -> 1.18f
                        isBloomed -> 1.0f
                        else -> 0.92f
                    },
                    animationSpec = tween(150),
                    label = "slotScale_$idx"
                )
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier
                        .offset { IntOffset(pos.x.roundToInt(), pos.y.roundToInt()) }
                        .scale(slotScale)
                        .alpha(idleAnchorAlpha)
                        .clickable(enabled = !isBloomed && !briefOpen) {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onLaunchApp(app)
                        }
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .background(
                                when {
                                    isSnapped -> palette.auraPrimary.copy(alpha = 0.30f)
                                    isBloomed -> Color(0xC80E1525)
                                    else -> Color.White.copy(alpha = 0.12f)
                                }
                            )
                            .border(
                                width = if (isSnapped) 1.8.dp else 1.dp,
                                color = when {
                                    isSnapped -> palette.auraCore
                                    isBloomed -> Color.White.copy(alpha = 0.28f)
                                    else -> Color.White.copy(alpha = 0.25f)
                                },
                                shape = CircleShape
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        if (app.icon != null) {
                            Image(
                                bitmap = app.icon,
                                contentDescription = app.label,
                                modifier = Modifier.size(24.dp)
                            )
                        } else {
                            Text(app.label.take(1), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        }
                    }
                    if (isBloomed) {
                        Text(
                            text = app.label,
                            color = Color.White.copy(alpha = 0.92f),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier
                                .widthIn(max = 68.dp)
                                .padding(top = 3.dp)
                        )
                    }
                }
            }
        }

        // Floating Frosted-Glass AI Action Pill Above Thumb During Magnetic Snap
        val snappedApp = snappedIndex?.let { anchorOffsets.getOrNull(it)?.second }
        if (isBloomed && snappedApp != null) {
            Row(
                modifier = Modifier
                    .offset {
                        IntOffset(
                            dragOffset.x.coerceIn(-160f, 160f).roundToInt(),
                            (dragOffset.y - with(density) { 64.dp.toPx() }).roundToInt()
                        )
                    }
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0xE00C1628))
                    .border(1.dp, palette.auraPrimary.copy(alpha = 0.72f), RoundedCornerShape(999.dp))
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.AutoAwesome,
                    contentDescription = null,
                    tint = palette.auraCore,
                    modifier = Modifier.size(12.dp)
                )
                Text(
                    text = "Open ${snappedApp.label}",
                    color = Color.White,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1
                )
            }
        }

        // 116dp Layered Caustic-Veil Opalescent Orb (AI Studio visual parity)
        Canvas(
            modifier = Modifier
                .offset { IntOffset(dragOffset.x.roundToInt(), dragOffset.y.roundToInt()) }
                .scale(orbScale)
                .size(116.dp)
                .pointerInput(isBloomed) {
                    detectTapGestures(onTap = {
                        if (!isBloomed && System.currentTimeMillis() - lastLongPressEndMs > 280L) {
                            onTapOrb()
                        }
                    })
                }
                .pointerInput(anchorOffsets) {
                    detectDragGesturesAfterLongPress(
                        onDragStart = {
                            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                            onSetBloomed(true)
                            dragOffset = Offset.Zero
                            snappedIndex = null
                        },
                        onDrag = { change, dragAmount ->
                            change.consume()
                            val raw = Offset(
                                (dragOffset.x + dragAmount.x).coerceIn(-160f, 160f),
                                (dragOffset.y + dragAmount.y).coerceIn(-210f, 44f)
                            )
                            var bestIdx: Int? = null
                            var bestDist = snapRadiusPx
                            var snappedPos = raw
                            anchorOffsets.forEach { (idx, _, anchorPos) ->
                                val d = hypot(raw.x - anchorPos.x, raw.y - anchorPos.y)
                                if (d < bestDist) {
                                    bestDist = d
                                    bestIdx = idx
                                    snappedPos = Offset(
                                        raw.x + (anchorPos.x - raw.x) * 0.55f,
                                        raw.y + (anchorPos.y - raw.y) * 0.55f
                                    )
                                }
                            }
                            if (bestIdx != snappedIndex && bestIdx != null) {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            }
                            snappedIndex = bestIdx
                            dragOffset = snappedPos
                        },
                        onDragEnd = {
                            val chosen = snappedIndex?.let { anchorOffsets.getOrNull(it)?.second }
                            lastLongPressEndMs = System.currentTimeMillis()
                            dragOffset = Offset.Zero
                            snappedIndex = null
                            onSetBloomed(false)
                            if (chosen != null) {
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                onLaunchApp(chosen)
                            }
                        },
                        onDragCancel = {
                            lastLongPressEndMs = System.currentTimeMillis()
                            dragOffset = Offset.Zero
                            snappedIndex = null
                            onSetBloomed(false)
                        }
                    )
                }
        ) {
            val c = center
            val r = (size.minDimension * 0.34f) * breathe

            // 1. Soft theme-tinted ambient halo
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        palette.auraPrimary.copy(alpha = 0.32f),
                        palette.auraSecondary.copy(alpha = 0.14f),
                        Color.Transparent
                    ),
                    center = c,
                    radius = size.minDimension * 0.52f
                ),
                radius = size.minDimension * 0.52f,
                center = c
            )

            // 2. Dark crystal pearl base sphere
            val coreOffset = Offset(
                c.x + cos(phase) * r * 0.18f,
                c.y + sin(phase) * r * 0.18f
            )
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        palette.auraCore.copy(alpha = 0.72f),
                        palette.auraPrimary.copy(alpha = 0.52f),
                        palette.auraSecondary.copy(alpha = 0.34f),
                        Color(0xD80A0E1B)
                    ),
                    center = coreOffset,
                    radius = r * 1.18f
                ),
                radius = r,
                center = c
            )

            // 3. Swirling layered caustic-veil opalescent silk ribbons inside sphere
            val veilColors = listOf(
                palette.auraCore.copy(alpha = 0.55f),
                palette.auraPrimary.copy(alpha = 0.50f),
                palette.auraSecondary.copy(alpha = 0.44f),
                Color.White.copy(alpha = 0.36f)
            )
            for (v in 0 until 5) {
                val rotDeg = Math.toDegrees((phase * (if (v % 2 == 0) 1f else -0.75f) + v * 1.15f).toDouble()).toFloat()
                val tilt = 0.42f + (v % 3) * 0.14f
                val rw = r * (0.86f - v * 0.05f)
                val rh = rw * tilt
                rotate(degrees = rotDeg, pivot = c) {
                    drawOval(
                        color = veilColors[v % veilColors.size],
                        topLeft = Offset(c.x - rw, c.y - rh),
                        size = Size(rw * 2f, rh * 2f),
                        style = Stroke(width = (3.4f - v * 0.45f).coerceAtLeast(1.2f)),
                        blendMode = BlendMode.Screen
                    )
                }
            }

            // 4. Inner swirling caustic wave ribbon
            val wavePath = Path().apply {
                for (s in 0..24) {
                    val t = s / 24f
                    val angle = t * (2.0 * PI).toFloat()
                    val rad = r * (0.52f + 0.24f * sin(angle * 3f + secondaryPhase * 2f))
                    val px = c.x + cos(angle + phase * 0.6f) * rad
                    val py = c.y + sin(angle + phase * 0.6f) * rad * 0.72f
                    if (s == 0) moveTo(px, py) else lineTo(px, py)
                }
                close()
            }
            drawPath(
                path = wavePath,
                brush = Brush.linearGradient(
                    colors = listOf(palette.auraCore.copy(alpha = 0.68f), palette.auraPrimary.copy(alpha = 0.25f), palette.auraSecondary.copy(alpha = 0.62f))
                ),
                style = Stroke(width = 2.4f),
                blendMode = BlendMode.Screen
            )

            // 5. Crisp refractive glass Fresnel rim & top-left pearlescent glint crescent
            drawCircle(
                brush = Brush.linearGradient(
                    colors = listOf(
                        Color.White.copy(alpha = 0.78f),
                        palette.auraPrimary.copy(alpha = 0.45f),
                        palette.auraSecondary.copy(alpha = 0.25f),
                        Color.White.copy(alpha = 0.55f)
                    ),
                    start = Offset(c.x - r, c.y - r),
                    end = Offset(c.x + r, c.y + r)
                ),
                radius = r,
                center = c,
                style = Stroke(width = 1.6f)
            )
            drawArc(
                color = Color.White.copy(alpha = 0.72f),
                startAngle = 205f,
                sweepAngle = 68f,
                useCenter = false,
                topLeft = Offset(c.x - r * 0.86f, c.y - r * 0.86f),
                size = Size(r * 1.72f, r * 1.72f),
                style = Stroke(width = 2.6f, cap = StrokeCap.Round)
            )

            // 6. Drifting 3D-projected star-dust cloud (38 ambient micro-specks + 0..3 bright live context beacons)
            val totalDust = 38
            for (i in 0 until totalDust) {
                val speed = 0.45f + (i % 5) * 0.14f
                val orbitAngle = phase * speed + i * (2.0 * PI / totalDust).toFloat() * 2.3f
                val orbitR = r * (1.08f + (i % 7) * 0.085f)
                val ySquash = 0.68f + (i % 4) * 0.11f
                val depth = 0.5f + 0.5f * sin(orbitAngle + i * 0.7f)
                val pt = Offset(
                    c.x + cos(orbitAngle) * orbitR,
                    c.y + sin(orbitAngle) * orbitR * ySquash
                )
                val isContextBeacon = i < litParticleCount
                if (isContextBeacon) {
                    drawCircle(
                        color = palette.auraPrimary.copy(alpha = 0.42f),
                        radius = 7.5f,
                        center = pt,
                        blendMode = BlendMode.Screen
                    )
                    drawCircle(
                        color = palette.auraCore,
                        radius = 3.2f,
                        center = pt
                    )
                } else {
                    val alpha = (0.18f + 0.52f * depth).coerceIn(0.15f, 0.75f)
                    drawCircle(
                        color = when (i % 3) {
                            0 -> Color.White.copy(alpha = alpha)
                            1 -> palette.auraCore.copy(alpha = alpha * 0.9f)
                            else -> palette.auraPrimary.copy(alpha = alpha * 0.85f)
                        },
                        radius = 1.0f + depth * 1.15f,
                        center = pt
                    )
                }
            }

            // Tiny unobtrusive setup dot on top rim if Notification Access isn't enabled yet
            if (needsNotificationPermission && litParticleCount == 0) {
                val dotPt = Offset(c.x + r * 0.76f, c.y - r * 0.76f)
                drawCircle(color = palette.auraPrimary.copy(alpha = 0.45f), radius = 6f, center = dotPt)
                drawCircle(color = palette.auraCore, radius = 2.6f, center = dotPt)
            }
        }
    }
}
