package com.kintolauncher

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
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
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.kintolauncher.aura.AuraContextIndexer
import com.kintolauncher.aura.AuraIndexedItem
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
        AuraContextIndexer.init(applicationContext)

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
    val lifecycleOwner = LocalLifecycleOwner.current
    val config = LocalConfiguration.current
    val isUnfolded = config.screenWidthDp >= 600

    var settings by remember { mutableStateOf(SettingsStore.load(context)) }
    val skin = remember(settings.skinId) { ArcCatalogs.skinById(settings.skinId) }
    val palette = remember(settings.themeId) { ArcCatalogs.paletteById(settings.themeId) }
    val auraSnapshot by AuraContextIndexer.snapshot.collectAsState()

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

    val calendarPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) {
        AuraContextIndexer.refreshPermissionsAndSensors(context)
    }

    // Smooth foldable transition: close floating Arc if screen folds/unfolds mid-gesture
    LaunchedEffect(isUnfolded) {
        arcOpen = false
    }

    // Refresh real notifications permission, Calendar events & Clipboard on every return to Home
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                AuraContextIndexer.refreshPermissionsAndSensors(context)
                brightness = InstalledAppsRepository.readBrightnessFraction(context)
                volume = InstalledAppsRepository.readVolumeFraction(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(Unit) {
        apps = InstalledAppsRepository.loadApps(context)
        AuraContextIndexer.refreshPermissionsAndSensors(context)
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

    fun openAuraItem(item: AuraIndexedItem) {
        val launchedPending = runCatching {
            item.pendingIntent?.send()
            item.pendingIntent != null
        }.getOrDefault(false)
        if (!launchedPending && !item.packageName.isNullOrBlank()) {
            InstalledAppsRepository.launchApp(context, item.packageName)
        }
    }

    BackHandler(enabled = true) {
        when {
            arcOpen -> arcOpen = false
            settingsOpen -> settingsOpen = false
            drawerOpen -> drawerOpen = false
            sudokuOpen -> sudokuOpen = false
        }
    }

    val showRightEdge = isUnfolded || settings.handedness == Handedness.RIGHT || settings.handedness == Handedness.BOTH
    val showLeftEdge = isUnfolded || settings.handedness == Handedness.LEFT || settings.handedness == Handedness.BOTH

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onSizeChanged { stageSize = it }
    ) {
        // 1. Foldable-Aware Kinto AURA Orb Home Screen (100% real data, AI Studio visual parity)
        AuraOrbHome(
            clockText = clockText,
            dateText = dateText,
            brightnessPct = (brightness * 100).roundToInt(),
            volumePct = (volume * 100).roundToInt(),
            skin = skin,
            palette = palette,
            layoutMode = settings.layoutMode,
            auraSnapshot = auraSnapshot,
            pinnedApps = apps.take(4),
            totalAppsCount = apps.size,
            onLaunchApp = ::launchAndTrack,
            onOpenAuraItem = ::openAuraItem,
            onDismissAuraItem = { AuraContextIndexer.dismissPriorityItem(it) },
            onToggleProShield = { pro ->
                AuraContextIndexer.updateAiConfig(
                    context,
                    auraSnapshot.aiConfig.copy(proDeepShieldEnabled = pro)
                )
            },
            onGrantNotificationAccess = { AuraContextIndexer.openNotificationAccessSettings(context) },
            onOpenCustomize = { settingsOpen = true },
            onOpenSudoku = { sudokuOpen = true },
            onOpenDrawer = { drawerOpen = true }
        )

        // 2. Right Edge Handle Trigger (Sleek AI Studio frosted translucent pill handle)
        if (showRightEdge) {
            Box(
                modifier = Modifier
                    .align(Alignment.CenterEnd)
                    .width(28.dp)
                    .fillMaxHeight(0.46f)
                    .pointerInput(stageSize) {
                        detectDragGestures(
                            onDragStart = { startOffset ->
                                val touchY = (stageSize.height * 0.27f + startOffset.y)
                                    .coerceIn(stageSize.height * 0.30f, stageSize.height * 0.72f)
                                arcEdge = AnchorEdge.RIGHT
                                arcAnchor = Offset(stageSize.width.toFloat() - 6f, touchY)
                                arcOpen = true
                            },
                            onDrag = { _, _ -> }
                        )
                    }
                    .clickable {
                        arcEdge = AnchorEdge.RIGHT
                        arcAnchor = Offset(stageSize.width.toFloat() - 6f, stageSize.height * 0.56f)
                        arcOpen = true
                    },
                contentAlignment = Alignment.CenterEnd
            ) {
                Box(
                    modifier = Modifier
                        .padding(end = 3.dp)
                        .width(4.dp)
                        .height(86.dp)
                        .background(
                            brush = Brush.verticalGradient(
                                listOf(
                                    Color.White.copy(alpha = 0.28f),
                                    palette.primary.copy(alpha = 0.78f),
                                    Color.White.copy(alpha = 0.28f)
                                )
                            ),
                            shape = RoundedCornerShape(99.dp)
                        )
                        .border(0.6.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(99.dp))
                )
            }
        }

        // 3. Left Edge Handle Trigger (Sleek AI Studio frosted translucent pill handle)
        if (showLeftEdge) {
            Box(
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .width(28.dp)
                    .fillMaxHeight(0.46f)
                    .pointerInput(stageSize) {
                        detectDragGestures(
                            onDragStart = { startOffset ->
                                val touchY = (stageSize.height * 0.27f + startOffset.y)
                                    .coerceIn(stageSize.height * 0.30f, stageSize.height * 0.72f)
                                arcEdge = AnchorEdge.LEFT
                                arcAnchor = Offset(6f, touchY)
                                arcOpen = true
                            },
                            onDrag = { _, _ -> }
                        )
                    }
                    .clickable {
                        arcEdge = AnchorEdge.LEFT
                        arcAnchor = Offset(6f, stageSize.height * 0.56f)
                        arcOpen = true
                    },
                contentAlignment = Alignment.CenterStart
            ) {
                Box(
                    modifier = Modifier
                        .padding(start = 3.dp)
                        .width(4.dp)
                        .height(86.dp)
                        .background(
                            brush = Brush.verticalGradient(
                                listOf(
                                    Color.White.copy(alpha = 0.28f),
                                    palette.primary.copy(alpha = 0.78f),
                                    Color.White.copy(alpha = 0.28f)
                                )
                            ),
                            shape = RoundedCornerShape(99.dp)
                        )
                        .border(0.6.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(99.dp))
                )
            }
        }

        // 4. Full Multi-Skin Kinetic Orbit & Curved Spine Arc Edge Overlay
        ArcEdgeOverlay(
            isOpen = arcOpen,
            edge = arcEdge,
            anchor = arcAnchor,
            clockText = clockText,
            dateText = dateText,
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

        // 5. In-App Look & AURA AI Settings Sheet
        if (settingsOpen) {
            KintoSettingsSheet(
                settings = settings,
                auraSnapshot = auraSnapshot,
                onUpdateSettings = { next ->
                    settings = next
                    SettingsStore.save(context, next)
                },
                onUpdateAuraAiConfig = { nextAi ->
                    AuraContextIndexer.updateAiConfig(context, nextAi)
                },
                onGrantNotificationAccess = {
                    AuraContextIndexer.openNotificationAccessSettings(context)
                },
                onRequestCalendarAccess = {
                    calendarPermissionLauncher.launch(Manifest.permission.READ_CALENDAR)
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
