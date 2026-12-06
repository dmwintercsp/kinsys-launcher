import type { AndroidProjectFile } from '../androidProjectZip';

export function buildHomeAndSettingsFiles(): AndroidProjectFile[] {
  return [
    {
      id: 'apps-repo',
      filename: 'InstalledAppsRepository.kt',
      path: 'app/src/main/java/com/kintolauncher/data/InstalledAppsRepository.kt',
      summary: 'Loads real installed Android apps via PackageManager and controls real system Brightness, Media Volume, and Flashlight.',
      content: `package com.kintolauncher.data

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.provider.Settings
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

data class LaunchableApp(
    val packageName: String,
    val label: String,
    val icon: ImageBitmap?
)

object InstalledAppsRepository {
    suspend fun loadApps(context: Context): List<LaunchableApp> = withContext(Dispatchers.IO) {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_LAUNCHER)
        }
        val selfPkg = context.packageName
        pm.queryIntentActivities(intent, 0)
            .mapNotNull { info ->
                val pkg = info.activityInfo?.packageName ?: return@mapNotNull null
                if (pkg == selfPkg) return@mapNotNull null
                val label = info.loadLabel(pm)?.toString()?.trim().orEmpty().ifEmpty { pkg }
                val bmp = runCatching { info.loadIcon(pm).toSafeBitmap(96).asImageBitmap() }.getOrNull()
                LaunchableApp(packageName = pkg, label = label, icon = bmp)
            }
            .distinctBy { it.packageName }
            .sortedBy { it.label.lowercase() }
    }

    fun launchApp(context: Context, packageName: String) {
        val intent = context.packageManager.getLaunchIntentForPackage(packageName) ?: return
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
    }

    fun readVolumeFraction(context: Context): Float {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        return audio.getStreamVolume(AudioManager.STREAM_MUSIC).toFloat() / max.toFloat()
    }

    fun setVolumeFraction(context: Context, fraction: Float) {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val target = (fraction.coerceIn(0f, 1f) * max).toInt()
        audio.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0)
    }

    fun readBrightnessFraction(context: Context): Float {
        val raw = runCatching {
            Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS)
        }.getOrDefault(180)
        return (raw / 255f).coerceIn(0.05f, 1f)
    }

    fun setBrightnessFraction(context: Context, fraction: Float): Boolean {
        if (!Settings.System.canWrite(context)) {
            val intent = Intent(
                Settings.ACTION_MANAGE_WRITE_SETTINGS,
                Uri.parse("package:\${context.packageName}")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            return false
        }
        val level = (fraction.coerceIn(0.05f, 1f) * 255f).toInt().coerceIn(8, 255)
        Settings.System.putInt(
            context.contentResolver,
            Settings.System.SCREEN_BRIGHTNESS_MODE,
            Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
        )
        Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, level)
        return true
    }

    fun toggleTorch(context: Context, enable: Boolean): Boolean {
        return runCatching {
            val cam = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            val backId = cam.cameraIdList.firstOrNull { id ->
                val chars = cam.getCameraCharacteristics(id)
                chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true &&
                    chars.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK
            } ?: return false
            cam.setTorchMode(backId, enable)
            true
        }.getOrDefault(false)
    }

    private fun Drawable.toSafeBitmap(sizePx: Int): Bitmap {
        if (this is BitmapDrawable && bitmap != null && !bitmap.isRecycled) {
            return Bitmap.createScaledBitmap(bitmap, sizePx, sizePx, true)
        }
        val out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        setBounds(0, 0, canvas.width, canvas.height)
        draw(canvas)
        return out
    }
}
`,
    },
    {
      id: 'aura-home',
      filename: 'AuraOrbHome.kt',
      path: 'app/src/main/java/com/kintolauncher/ui/home/AuraOrbHome.kt',
      summary: 'Kinto Home Screen with animated theme-tinted AURA Opalescent Orb (tap brief + long-press orbital pinned apps), Sudoku card, ambient clock, and quick Customize trigger.',
      content: `package com.kintolauncher.ui.home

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
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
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
    pinnedApps: List<LaunchableApp>,
    totalAppsCount: Int,
    onLaunchApp: (LaunchableApp) -> Unit,
    onOpenCustomize: () -> Unit,
    onOpenSudoku: () -> Unit,
    onOpenDrawer: () -> Unit
) {
    val haptic = LocalHapticFeedback.current
    var showOrbitalAnchors by remember { mutableStateOf(false) }
    var showBriefCard by remember { mutableStateOf(false) }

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

    Box(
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

        // Top Ambient Clock, Status Telemetry & Frosted Sudoku Card
        Column(
            modifier = Modifier
                .align(Alignment.TopStart)
                .fillMaxWidth()
                .padding(horizontal = 24.dp, vertical = 22.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = clockText,
                    color = Color.White,
                    fontSize = 58.sp,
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
                    text = "Brightness \$brightnessPct% · Volume \$volumePct% · \${skin.name}",
                    color = palette.primary.copy(alpha = 0.88f),
                    fontSize = 12.sp
                )
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Frosted Sudoku Quick-Launch Widget Card
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(18.dp))
                    .background(Color(0x7811161C))
                    .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(18.dp))
                    .clickable(onClick = onOpenSudoku)
                    .padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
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
                            "Clean native board · Tap to play",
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

            // Optional Ambient Brief Card (toggled by tapping AURA Orb)
            AnimatedVisibility(visible = showBriefCard, enter = fadeIn(), exit = fadeOut()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(palette.surface.copy(alpha = 0.88f))
                        .border(1.dp, palette.primary.copy(alpha = 0.4f), RoundedCornerShape(18.dp))
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        tint = palette.primary,
                        modifier = Modifier.size(18.dp)
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Kinto Aura · \${layoutMode.label}",
                            color = Color.White,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "Swipe inward from the screen edge for Arc, or long-press the orb for orbital apps.",
                            color = Color.White.copy(alpha = 0.72f),
                            fontSize = 11.5.sp,
                            lineHeight = 15.sp
                        )
                    }
                }
            }
        }

        // Lower-Center Interactive AURA Opalescent Orb + Orbital Pinned Anchors
        Box(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 86.dp)
                .size(220.dp),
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
                            .clickable {
                                showOrbitalAnchors = false
                                onLaunchApp(app)
                            }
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

            // Animated Theme-Tinted Opalescent AURA Orb
            Canvas(
                modifier = Modifier
                    .size(92.dp)
                    .pointerInput(Unit) {
                        detectTapGestures(
                            onTap = { showBriefCard = !showBriefCard },
                            onLongPress = {
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                showOrbitalAnchors = !showOrbitalAnchors
                            }
                        )
                    }
            ) {
                val c = center
                val r = (size.minDimension * 0.36f) * breathe
                // Outer radial halo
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
                // Opalescent core sphere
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
                // Orbiting star-dust specks
                for (i in 0 until 10) {
                    val a = phase + i * (2.0 * PI / 10.0).toFloat()
                    val dist = r * (1.18f + (i % 3) * 0.14f)
                    val pt = Offset(c.x + cos(a) * dist, c.y + sin(a) * dist)
                    drawCircle(
                        color = if (i % 2 == 0) palette.auraCore.copy(alpha = 0.8f) else palette.auraPrimary.copy(alpha = 0.65f),
                        radius = if (i % 3 == 0) 2.5f else 1.6f,
                        center = pt
                    )
                }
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
                text = "All Apps (\$totalAppsCount)",
                color = Color.White,
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium
            )
        }
    }
}
`,
    },
    {
      id: 'settings-sheet',
      filename: 'KintoSettingsSheet.kt',
      path: 'app/src/main/java/com/kintolauncher/ui/settings/KintoSettingsSheet.kt',
      summary: 'In-app Kinto Settings overlay on your phone to switch Kinetic Orbit/Curved Spine, all 15 Arc Skins, all 17 Color Palettes, and edge triggers live.',
      content: `package com.kintolauncher.ui.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintolauncher.model.ArcCatalogs
import com.kintolauncher.model.ArcLayoutMode
import com.kintolauncher.model.Handedness
import com.kintolauncher.model.LauncherSettings
import com.kintolauncher.model.SkinCategory
import com.kintolauncher.model.ThemeCategory

@Composable
fun KintoSettingsSheet(
    settings: LauncherSettings,
    onUpdateSettings: (LauncherSettings) -> Unit,
    onClose: () -> Unit
) {
    var skinFilter by remember { mutableStateOf(SkinCategory.GAMES) }
    var themeFilter by remember { mutableStateOf(ThemeCategory.GAMES) }
    val activePalette = ArcCatalogs.paletteById(settings.themeId)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xF50B0E14))
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 20.dp, vertical = 14.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text("Customize Kinto", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                Text(
                    "Mix any Layout, Arc Skin, and Color Palette freely",
                    color = Color(0xFF94A3B8),
                    fontSize = 12.sp
                )
            }
            IconButton(onClick = onClose) {
                Icon(Icons.Rounded.Close, contentDescription = "Close Settings", tint = Color.White)
            }
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(top = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp)
        ) {
            // 1. Arc Architecture (Kinetic Orbit vs Curved Spine)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("ARC ARCHITECTURE", color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    ArcLayoutMode.entries.forEach { mode ->
                        val selected = settings.layoutMode == mode
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) activePalette.primary.copy(alpha = 0.16f) else Color(0xFF141923))
                                .border(
                                    1.2.dp,
                                    if (selected) activePalette.primary else Color.White.copy(alpha = 0.1f),
                                    RoundedCornerShape(14.dp)
                                )
                                .clickable { onUpdateSettings(settings.copy(layoutMode = mode)) }
                                .padding(12.dp)
                        ) {
                            Text(mode.label, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Text(mode.subtitle, color = Color(0xFF94A3B8), fontSize = 11.sp, lineHeight = 14.sp)
                        }
                    }
                }
            }

            // 2. Arc Skins (15 Core + Universe Skins)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("ARC SKIN (15)", color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        SkinCategory.entries.forEach { cat ->
                            val active = skinFilter == cat
                            Text(
                                text = cat.label,
                                color = if (active) Color(0xFF0B0E14) else Color(0xFFCBD5E1),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (active) activePalette.primary else Color(0xFF1A2230))
                                    .clickable { skinFilter = cat }
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                val visibleSkins = ArcCatalogs.skins.filter { it.category == skinFilter }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    visibleSkins.forEach { skin ->
                        val selected = settings.skinId == skin.id
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) activePalette.primary.copy(alpha = 0.16f) else Color(0xFF141923))
                                .border(
                                    1.2.dp,
                                    if (selected) activePalette.primary else Color.White.copy(alpha = 0.08f),
                                    RoundedCornerShape(14.dp)
                                )
                                .clickable {
                                    onUpdateSettings(
                                        settings.copy(
                                            skinId = skin.id,
                                            themeId = skin.defaultThemeId ?: settings.themeId
                                        )
                                    )
                                }
                                .padding(horizontal = 14.dp, vertical = 11.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text(skin.name, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                    Text(skin.inspiration, color = activePalette.primary, fontSize = 11.sp)
                                }
                                Text(skin.tagline, color = Color(0xFF94A3B8), fontSize = 11.5.sp)
                            }
                        }
                    }
                }
            }

            // 3. Decoupled Color Palettes (17 Themes)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("COLOR PALETTE (17)", color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        ThemeCategory.entries.forEach { cat ->
                            val active = themeFilter == cat
                            Text(
                                text = cat.label,
                                color = if (active) Color(0xFF0B0E14) else Color(0xFFCBD5E1),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (active) activePalette.primary else Color(0xFF1A2230))
                                    .clickable { themeFilter = cat }
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(ArcCatalogs.palettes.filter { it.category == themeFilter }, key = { it.id }) { pal ->
                        val selected = settings.themeId == pal.id
                        Column(
                            modifier = Modifier
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) pal.primary.copy(alpha = 0.18f) else Color(0xFF141923))
                                .border(
                                    1.2.dp,
                                    if (selected) pal.primary else Color.White.copy(alpha = 0.08f),
                                    RoundedCornerShape(14.dp)
                                )
                                .clickable { onUpdateSettings(settings.copy(themeId = pal.id)) }
                                .padding(horizontal = 12.dp, vertical = 10.dp)
                        ) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(12.dp).clip(CircleShape).background(pal.primary))
                                Box(Modifier.size(12.dp).clip(CircleShape).background(pal.secondary))
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(pal.label, color = Color.White, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
                            Text(pal.inspiration, color = Color(0xFF94A3B8), fontSize = 10.5.sp)
                        }
                    }
                }
            }

            // 4. Edge Handles & Hardware Controls
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("EDGE TRIGGERS & CONTROLS", color = Color(0xFF94A3B8), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Handedness.entries.forEach { hand ->
                        val selected = settings.handedness == hand
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (selected) activePalette.primary else Color(0xFF141923))
                                .clickable { onUpdateSettings(settings.copy(handedness = hand)) }
                                .padding(vertical = 9.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = hand.label,
                                color = if (selected) Color(0xFF0B0E14) else Color.White,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Outer Quick-Action Ring", color = Color.White, fontSize = 14.sp)
                    Switch(
                        checked = settings.outerRingEnabled,
                        onCheckedChange = { onUpdateSettings(settings.copy(outerRingEnabled = it)) }
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Brightness & Volume Sliders", color = Color.White, fontSize = 14.sp)
                    Switch(
                        checked = settings.curvedSlidersEnabled,
                        onCheckedChange = { onUpdateSettings(settings.copy(curvedSlidersEnabled = it)) }
                    )
                }
            }
        }
    }
}
`,
    },
    {
      id: 'app-drawer',
      filename: 'OneHandAppDrawer.kt',
      path: 'app/src/main/java/com/kintolauncher/ui/drawer/OneHandAppDrawer.kt',
      summary: 'Thumb-reachable searchable A-Z installed-apps drawer tinted to the active Kinto palette.',
      content: `package com.kintolauncher.ui.drawer

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintolauncher.data.LaunchableApp
import com.kintolauncher.model.ArcPaletteSpec

@Composable
fun OneHandAppDrawer(
    apps: List<LaunchableApp>,
    palette: ArcPaletteSpec,
    onLaunchApp: (LaunchableApp) -> Unit,
    onClose: () -> Unit
) {
    var query by remember { mutableStateOf("") }
    val filtered = remember(apps, query) {
        if (query.isBlank()) apps
        else apps.filter { it.label.contains(query.trim(), ignoreCase = true) }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xF20A0D10))
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 20.dp, vertical = 12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "All Apps (\${filtered.size})",
                color = Color.White,
                fontSize = 18.sp,
                fontWeight = FontWeight.SemiBold
            )
            TextButton(onClick = onClose) {
                Text("Close", color = palette.primary)
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            items(filtered, key = { it.packageName }) { app ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onLaunchApp(app) }
                        .padding(horizontal = 10.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (app.icon != null) {
                        Image(bitmap = app.icon, contentDescription = app.label, modifier = Modifier.size(34.dp))
                    }
                    Spacer(modifier = Modifier.width(14.dp))
                    Text(text = app.label, color = Color(0xFFE8E8DC), fontSize = 15.sp)
                }
            }
        }

        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            singleLine = true,
            placeholder = { Text("Search installed apps...") },
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp)
        )
    }
}
`,
    },
    {
      id: 'sudoku-engine',
      filename: 'SudokuEngine.kt',
      path: 'app/src/main/java/com/kintolauncher/sudoku/SudokuEngine.kt',
      summary: 'Native bitmask MRV backtracking solver and guaranteed unique-solution Sudoku puzzle generator.',
      content: `package com.kintolauncher.sudoku

import kotlin.random.Random

enum class SudokuDifficulty(val label: String, val targetClues: Int) {
    EASY("Easy", 42),
    MEDIUM("Medium", 36),
    HARD("Hard", 29)
}

object SudokuEngine {
    private const val ALL_MASK = 0x1FF

    val peers: Array<IntArray> = Array(81) { idx ->
        val r = idx / 9
        val c = idx % 9
        val br = (r / 3) * 3
        val bc = (c / 3) * 3
        val set = LinkedHashSet<Int>(20)
        for (i in 0 until 9) {
            set.add(r * 9 + i)
            set.add(i * 9 + c)
        }
        for (dr in 0 until 3) for (dc in 0 until 3) set.add((br + dr) * 9 + (bc + dc))
        set.remove(idx)
        set.toIntArray()
    }

    fun countSolutions(board: IntArray, limit: Int = 2): Int {
        val grid = board.copyOf()
        val rowM = IntArray(9)
        val colM = IntArray(9)
        val boxM = IntArray(9)
        for (i in 0 until 81) {
            val v = grid[i]
            if (v == 0) continue
            val bit = 1 shl (v - 1)
            val r = i / 9
            val c = i % 9
            val b = (r / 3) * 3 + (c / 3)
            if ((rowM[r] and bit) != 0 || (colM[c] and bit) != 0 || (boxM[b] and bit) != 0) return 0
            rowM[r] = rowM[r] or bit
            colM[c] = colM[c] or bit
            boxM[b] = boxM[b] or bit
        }
        var found = 0
        fun dfs() {
            if (found >= limit) return
            var bestIdx = -1
            var bestMask = 0
            var bestCnt = 10
            for (i in 0 until 81) {
                if (grid[i] != 0) continue
                val r = i / 9
                val c = i % 9
                val b = (r / 3) * 3 + (c / 3)
                val mask = ALL_MASK and (rowM[r] or colM[c] or boxM[b]).inv()
                if (mask == 0) return
                val cnt = Integer.bitCount(mask)
                if (cnt < bestCnt) {
                    bestCnt = cnt
                    bestIdx = i
                    bestMask = mask
                    if (cnt == 1) break
                }
            }
            if (bestIdx == -1) {
                found++
                return
            }
            val r = bestIdx / 9
            val c = bestIdx % 9
            val b = (r / 3) * 3 + (c / 3)
            var m = bestMask
            while (m != 0 && found < limit) {
                val bit = m and -m
                m = m xor bit
                val digit = Integer.numberOfTrailingZeros(bit) + 1
                grid[bestIdx] = digit
                rowM[r] = rowM[r] or bit
                colM[c] = colM[c] or bit
                boxM[b] = boxM[b] or bit
                dfs()
                grid[bestIdx] = 0
                rowM[r] = rowM[r] xor bit
                colM[c] = colM[c] xor bit
                boxM[b] = boxM[b] xor bit
            }
        }
        dfs()
        return found
    }

    fun generateUnique(difficulty: SudokuDifficulty, seed: Long): Pair<IntArray, IntArray> {
        val rng = Random(seed)
        val solution = solveRandom(IntArray(81), rng) ?: error("Solver failed")
        val givens = solution.copyOf()
        var clues = 81
        val order = (0 until 81).shuffled(rng)
        for (idx in order) {
            if (clues <= difficulty.targetClues) break
            val saved = givens[idx]
            givens[idx] = 0
            if (countSolutions(givens, 2) == 1) clues-- else givens[idx] = saved
        }
        return givens to solution
    }

    private fun solveRandom(board: IntArray, rng: Random): IntArray? {
        val grid = board.copyOf()
        val rowM = IntArray(9)
        val colM = IntArray(9)
        val boxM = IntArray(9)
        fun bt(): Boolean {
            var bestIdx = -1
            var bestMask = 0
            var bestCnt = 10
            for (i in 0 until 81) {
                if (grid[i] != 0) continue
                val r = i / 9
                val c = i % 9
                val b = (r / 3) * 3 + (c / 3)
                val mask = ALL_MASK and (rowM[r] or colM[c] or boxM[b]).inv()
                if (mask == 0) return false
                val cnt = Integer.bitCount(mask)
                if (cnt < bestCnt) {
                    bestCnt = cnt
                    bestIdx = i
                    bestMask = mask
                    if (cnt == 1) break
                }
            }
            if (bestIdx == -1) return true
            val digits = (1..9).filter { (bestMask and (1 shl (it - 1))) != 0 }.shuffled(rng)
            val r = bestIdx / 9
            val c = bestIdx % 9
            val b = (r / 3) * 3 + (c / 3)
            for (d in digits) {
                val bit = 1 shl (d - 1)
                grid[bestIdx] = d
                rowM[r] = rowM[r] or bit
                colM[c] = colM[c] or bit
                boxM[b] = boxM[b] or bit
                if (bt()) return true
                grid[bestIdx] = 0
                rowM[r] = rowM[r] xor bit
                colM[c] = colM[c] xor bit
                boxM[b] = boxM[b] xor bit
            }
            return false
        }
        return if (bt()) grid else null
    }
}
`,
    },
    {
      id: 'sudoku-ui',
      filename: 'SudokuCleanScreen.kt',
      path: 'app/src/main/java/com/kintolauncher/sudoku/SudokuCleanScreen.kt',
      summary: 'Full interactive playable borderless Sudoku screen with crosshair, inverted matching-digit highlights, conflict detection, and new-game controls.',
      content: `package com.kintolauncher.sudoku

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun SudokuCleanScreen(onClose: () -> Unit) {
    var seed by remember { mutableIntStateOf(1) }
    var difficulty by remember { mutableStateOf(SudokuDifficulty.EASY) }
    val puzzle = remember(difficulty, seed) {
        SudokuEngine.generateUnique(difficulty, System.currentTimeMillis() + seed * 997L)
    }
    var values by remember(puzzle) { mutableStateOf(puzzle.first.copyOf()) }
    var selectedCell by remember { mutableStateOf<Int?>(null) }

    val selectedDigit = selectedCell?.let { values[it].takeIf { d -> d != 0 } }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFFFAFAFC))
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            IconButton(onClick = onClose) {
                Icon(Icons.Rounded.Close, contentDescription = "Close Sudoku", tint = Color(0xFF1E242B))
            }
            Text(
                text = "Sudoku · \${difficulty.label}",
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color(0xFF1E242B)
            )
            IconButton(onClick = { seed += 1; selectedCell = null }) {
                Icon(Icons.Rounded.Refresh, contentDescription = "New Board", tint = Color(0xFF1E242B))
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(14.dp))
        ) {
            for (row in 0 until 9) {
                Row(modifier = Modifier.weight(1f)) {
                    for (col in 0 until 9) {
                        val idx = row * 9 + col
                        val v = values[idx]
                        val isSelected = selectedCell == idx
                        val isCrosshair = selectedCell != null &&
                            ((selectedCell!! / 9 == row) || (selectedCell!! % 9 == col))
                        val isDigitMatch = selectedDigit != null && v == selectedDigit
                        val isConflict = v != 0 && SudokuEngine.peers[idx].any { values[it] == v }
                        val shaded = ((row / 3) + (col / 3)) % 2 == 1
                        val bg = when {
                            isSelected || isDigitMatch -> if (isConflict) Color(0xFFB91C1C) else Color(0xFF1E242B)
                            isConflict -> Color(0xFFFEE2E2)
                            isCrosshair -> Color(0xFFE1F2FD)
                            shaded -> Color(0xFFEEF1F6)
                            else -> Color.White
                        }
                        val fg = when {
                            isSelected || isDigitMatch -> Color.White
                            isConflict -> Color(0xFFDC2626)
                            puzzle.first[idx] != 0 -> Color(0xFF1E242B)
                            else -> Color(0xFF0D9488)
                        }
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .background(bg)
                                .clickable { selectedCell = if (selectedCell == idx) null else idx },
                            contentAlignment = Alignment.Center
                        ) {
                            if (v != 0) {
                                Text(
                                    text = v.toString(),
                                    fontSize = 20.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = fg
                                )
                            }
                        }
                    }
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (1..5).forEach { d ->
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFFEEF1F6))
                            .clickable {
                                val cell = selectedCell ?: return@clickable
                                if (puzzle.first[cell] == 0) {
                                    val copy = values.copyOf()
                                    copy[cell] = if (copy[cell] == d) 0 else d
                                    values = copy
                                }
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Text("\$d", fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF1E242B))
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (6..9).forEach { d ->
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFFEEF1F6))
                            .clickable {
                                val cell = selectedCell ?: return@clickable
                                if (puzzle.first[cell] == 0) {
                                    val copy = values.copyOf()
                                    copy[cell] = if (copy[cell] == d) 0 else d
                                    values = copy
                                }
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Text("\$d", fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF1E242B))
                    }
                }
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(50.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xFF1E242B))
                        .clickable {
                            val cell = selectedCell ?: return@clickable
                            if (puzzle.first[cell] == 0) {
                                val copy = values.copyOf()
                                copy[cell] = 0
                                values = copy
                            }
                        },
                    contentAlignment = Alignment.Center
                ) {
                    Text("Clr", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Color.White)
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                SudokuDifficulty.entries.forEach { diff ->
                    TextButton(onClick = { difficulty = diff; seed += 1; selectedCell = null }) {
                        Text(
                            diff.label,
                            color = if (difficulty == diff) Color(0xFF0D9488) else Color(0xFF64748B),
                            fontWeight = if (difficulty == diff) FontWeight.Bold else FontWeight.Normal
                        )
                    }
                }
            }
        }
    }
}
`,
    },
    {
      id: 'activity',
      filename: 'MainActivity.kt',
      path: 'app/src/main/java/com/kintolauncher/MainActivity.kt',
      summary: 'Complete Kinto Home Launcher Activity integrating AuraOrbHome, multi-skin ArcEdgeOverlay, KintoSettingsSheet, OneHandAppDrawer, and native Sudoku.',
      content: `package com.kintolauncher

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.kintolauncher.data.InstalledAppsRepository
import com.kintolauncher.data.LaunchableApp
import com.kintolauncher.model.ArcCatalogs
import com.kintolauncher.model.Handedness
import com.kintolauncher.model.SettingsStore
import com.kintolauncher.sudoku.SudokuCleanScreen
import com.kintolauncher.ui.arc.AnchorEdge
import com.kintolauncher.ui.arc.ArcEdgeOverlay
import com.kintolauncher.ui.arc.OuterQuickAction
import com.kintolauncher.ui.drawer.OneHandAppDrawer
import com.kintolauncher.ui.home.AuraOrbHome
import com.kintolauncher.ui.settings.KintoSettingsSheet
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        setContent {
            val context = LocalContext.current
            val scheme = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                dynamicDarkColorScheme(context)
            } else {
                darkColorScheme()
            }

            MaterialTheme(colorScheme = scheme) {
                KintoLauncherRoot()
            }
        }
    }
}

@Composable
private fun KintoLauncherRoot() {
    val context = LocalContext.current

    var settings by remember { mutableStateOf(SettingsStore.load(context)) }
    val skin = remember(settings.skinId) { ArcCatalogs.skinById(settings.skinId) }
    val palette = remember(settings.themeId) { ArcCatalogs.paletteById(settings.themeId) }

    var apps by remember { mutableStateOf<List<LaunchableApp>>(emptyList()) }
    var recentApps by remember { mutableStateOf<List<LaunchableApp>>(emptyList()) }
    var stageSize by remember { mutableStateOf(IntSize.Zero) }
    var arcOpen by remember { mutableStateOf(false) }
    var arcEdge by remember { mutableStateOf(AnchorEdge.RIGHT) }
    var arcAnchor by remember { mutableStateOf(Offset.Zero) }
    var drawerOpen by remember { mutableStateOf(false) }
    var settingsOpen by remember { mutableStateOf(false) }
    var sudokuOpen by remember { mutableStateOf(false) }
    var torchOn by remember { mutableStateOf(false) }
    var brightness by remember { mutableFloatStateOf(InstalledAppsRepository.readBrightnessFraction(context)) }
    var volume by remember { mutableFloatStateOf(InstalledAppsRepository.readVolumeFraction(context)) }
    var clockText by remember { mutableStateOf("") }
    var dateText by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        apps = InstalledAppsRepository.loadApps(context)
    }

    LaunchedEffect(Unit) {
        val timeFmt = SimpleDateFormat("HH:mm", Locale.getDefault())
        val dateFmt = SimpleDateFormat("EEEE, MMM d", Locale.getDefault())
        while (true) {
            val now = Date()
            clockText = timeFmt.format(now)
            dateText = dateFmt.format(now)
            delay(15_000L)
        }
    }

    fun launchAndTrack(app: LaunchableApp) {
        recentApps = (listOf(app) + recentApps.filterNot { it.packageName == app.packageName }).take(6)
        InstalledAppsRepository.launchApp(context, app.packageName)
    }

    BackHandler(enabled = true) {
        when {
            arcOpen -> arcOpen = false
            settingsOpen -> settingsOpen = false
            drawerOpen -> drawerOpen = false
            sudokuOpen -> sudokuOpen = false
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onSizeChanged { stageSize = it }
    ) {
        // 1. Kinto AURA Orb Home Screen
        AuraOrbHome(
            clockText = clockText,
            dateText = dateText,
            brightnessPct = (brightness * 100).roundToInt(),
            volumePct = (volume * 100).roundToInt(),
            skin = skin,
            palette = palette,
            layoutMode = settings.layoutMode,
            pinnedApps = apps.take(4),
            totalAppsCount = apps.size,
            onLaunchApp = ::launchAndTrack,
            onOpenCustomize = { settingsOpen = true },
            onOpenSudoku = { sudokuOpen = true },
            onOpenDrawer = { drawerOpen = true }
        )

        // 2. Right Edge Handle Trigger
        if (settings.handedness == Handedness.RIGHT || settings.handedness == Handedness.BOTH) {
            Box(
                modifier = Modifier
                    .align(Alignment.CenterEnd)
                    .width(26.dp)
                    .fillMaxHeight(0.42f)
                    .pointerInput(stageSize) {
                        detectDragGestures(
                            onDragStart = {
                                arcEdge = AnchorEdge.RIGHT
                                arcAnchor = Offset(stageSize.width.toFloat() - 8f, stageSize.height * 0.54f)
                                arcOpen = true
                            },
                            onDrag = { _, _ -> }
                        )
                    }
                    .clickable {
                        arcEdge = AnchorEdge.RIGHT
                        arcAnchor = Offset(stageSize.width.toFloat() - 8f, stageSize.height * 0.54f)
                        arcOpen = true
                    },
                contentAlignment = Alignment.CenterEnd
            ) {
                Box(
                    modifier = Modifier
                        .padding(end = 3.dp)
                        .width(4.dp)
                        .fillMaxHeight(0.32f)
                        .background(palette.primary.copy(alpha = 0.85f), RoundedCornerShape(99.dp))
                )
            }
        }

        // 3. Left Edge Handle Trigger
        if (settings.handedness == Handedness.LEFT || settings.handedness == Handedness.BOTH) {
            Box(
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .width(26.dp)
                    .fillMaxHeight(0.42f)
                    .pointerInput(stageSize) {
                        detectDragGestures(
                            onDragStart = {
                                arcEdge = AnchorEdge.LEFT
                                arcAnchor = Offset(8f, stageSize.height * 0.54f)
                                arcOpen = true
                            },
                            onDrag = { _, _ -> }
                        )
                    }
                    .clickable {
                        arcEdge = AnchorEdge.LEFT
                        arcAnchor = Offset(8f, stageSize.height * 0.54f)
                        arcOpen = true
                    },
                contentAlignment = Alignment.CenterStart
            ) {
                Box(
                    modifier = Modifier
                        .padding(start = 3.dp)
                        .width(4.dp)
                        .fillMaxHeight(0.32f)
                        .background(palette.primary.copy(alpha = 0.85f), RoundedCornerShape(99.dp))
                )
            }
        }

        // 4. Full Multi-Skin Kinetic Orbit & Curved Spine Arc Edge Overlay
        ArcEdgeOverlay(
            isOpen = arcOpen,
            edge = arcEdge,
            anchor = arcAnchor,
            apps = apps,
            recentApps = recentApps,
            skin = skin,
            palette = palette,
            layoutMode = settings.layoutMode,
            outerRingEnabled = settings.outerRingEnabled,
            slidersEnabled = settings.curvedSlidersEnabled,
            brightness = brightness,
            volume = volume,
            torchOn = torchOn,
            onLaunchApp = ::launchAndTrack,
            onOuterAction = { action ->
                when (action) {
                    OuterQuickAction.FLASHLIGHT -> {
                        val next = !torchOn
                        if (InstalledAppsRepository.toggleTorch(context, next)) torchOn = next
                    }
                    OuterQuickAction.ALL_APPS -> drawerOpen = true
                    OuterQuickAction.CUSTOMIZE -> settingsOpen = true
                    OuterQuickAction.SETTINGS -> {
                        context.startActivity(
                            Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        )
                    }
                }
            },
            onScrubBrightness = { value ->
                brightness = value
                InstalledAppsRepository.setBrightnessFraction(context, value)
            },
            onScrubVolume = { value ->
                volume = value
                InstalledAppsRepository.setVolumeFraction(context, value)
            },
            onDismiss = { arcOpen = false }
        )

        // 5. In-App Look & Aura Settings Sheet
        if (settingsOpen) {
            KintoSettingsSheet(
                settings = settings,
                onUpdateSettings = { next ->
                    settings = next
                    SettingsStore.save(context, next)
                },
                onClose = { settingsOpen = false }
            )
        }

        // 6. Thumb-Reachable A-Z Installed Apps Drawer
        if (drawerOpen) {
            OneHandAppDrawer(
                apps = apps,
                palette = palette,
                onLaunchApp = { app ->
                    drawerOpen = false
                    launchAndTrack(app)
                },
                onClose = { drawerOpen = false }
            )
        }

        // 7. Built-in Playable Native Sudoku Screen
        if (sudokuOpen) {
            SudokuCleanScreen(onClose = { sudokuOpen = false })
        }
    }
}
`,
    },
  ];
}
