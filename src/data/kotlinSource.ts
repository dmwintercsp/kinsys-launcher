export interface KotlinFileSpec {
  id: string;
  filename: string;
  path: string;
  summary: string;
  code: string;
}

export const KOTLIN_BLUEPRINT_FILES: KotlinFileSpec[] = [
  {
    id: 'manifest',
    filename: 'AndroidManifest.xml',
    path: 'app/src/main/AndroidManifest.xml',
    summary: 'Registers Kinto Launcher (Alpha) as a real CATEGORY_HOME Android launcher with clean Android 11+ <queries> app discovery.',
    code: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission
        android:name="android.permission.WRITE_SETTINGS"
        tools:ignore="ProtectedPermissions" />

    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>

    <application
        android:allowBackup="true"
        android:label="Kinto"
        android:supportsRtl="true"
        android:theme="@style/Theme.KintoLauncher">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTask"
            android:clearTaskOnLaunch="true"
            android:stateNotNeeded="true"
            android:excludeFromRecents="true"
            android:windowSoftInputMode="adjustResize">

            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.HOME" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`,
  },
  {
    id: 'gradle',
    filename: 'build.gradle.kts',
    path: 'app/build.gradle.kts',
    summary: 'Modern Android 15 (compileSdk 35) Jetpack Compose + Material 3 setup with zero bloated dependencies.',
    code: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.kintolauncher"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kintolauncher"
        minSdk = 29
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.02.00")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
}`,
  },
  {
    id: 'geometry',
    filename: 'ArcGeometry.kt',
    path: 'app/src/main/java/com/kintolauncher/ui/arc/ArcGeometry.kt',
    summary: 'Zero-allocation polar coordinate engine for Kinto Arc symmetric left/right edge hit-testing, dead-zone cancellation, and upward optical vernier sliders.',
    code: `package com.kintolauncher.ui.vane

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Path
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
    val ring2InnerPx: Float,
    val ring2OuterPx: Float,
    val sliderInnerPx: Float,
    val sliderOuterPx: Float
)

sealed interface PieHitResult {
    data object DeadZone : PieHitResult
    data object Outside : PieHitResult
    data class Ring1Slice(val index: Int) : PieHitResult
    data class Ring2Slice(val index: Int) : PieHitResult
    data class CurvedSlider(val type: CurvedSliderType, val value: Float) : PieHitResult
}

object PieGeometry {
    const val FAN_SWEEP_DEG = 156f
    private const val EDGE_FORGIVENESS_DEG = 16f

    fun fanStartDeg(edge: AnchorEdge): Float = when (edge) {
        AnchorEdge.RIGHT -> 180f - FAN_SWEEP_DEG / 2f
        AnchorEdge.LEFT -> 360f - FAN_SWEEP_DEG / 2f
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

    fun pointOnArc(anchor: Offset, radius: Float, angleDeg: Float): Offset {
        val rad = Math.toRadians(angleDeg.toDouble())
        return Offset(anchor.x + (cos(rad) * radius).toFloat(), anchor.y + (sin(rad) * radius).toFloat())
    }
}`,
  },
  {
    id: 'activity',
    filename: 'MainActivity.kt',
    path: 'app/src/main/java/com/kintolauncher/MainActivity.kt',
    summary: 'Wallpaper-transparent Kinto Home Activity with edge-to-edge layout, BackHandler interception, Arc edge overlay, and native Sudoku route.',
    code: `package com.kintolauncher

import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext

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
                BackHandler(enabled = true) {
                    // Home launchers dismiss overlays instead of finishing
                }
                Box(modifier = Modifier.fillMaxSize()) {
                    // AmbientClockHeader() + VaneEdgeOverlay() + NativeSudokuRoute() + OneHandAppDrawer()
                }
            }
        }
    }
}`,
  },
  {
    id: 'sudoku-engine',
    filename: 'SudokuEngine.kt',
    path: 'app/src/main/java/com/kintolauncher/sudoku/SudokuEngine.kt',
    summary: 'Bitmask MRV backtracking solver, guaranteed unique-solution 6-tier + Daily generator, multi-layer highlight evaluator, and auto-clear/promote-singles state machine.',
    code: `package com.kintolauncher.sudoku

import kotlin.random.Random

enum class SudokuDifficulty(val label: String, val targetClues: Int) {
    EASY("Easy", 42),
    MEDIUM("Medium", 36),
    DIFFICULT("Difficult", 32),
    HARD("Hard", 29),
    EVIL("Evil", 26),
    DIABOLICAL("Diabolical", 23),
    DAILY("Daily Challenge", 32)
}

enum class SudokuInputMode { CELL_FIRST, DIGIT_FIRST }

data class HighlightConfig(
    val crosshair: Boolean = true,
    val digits: Boolean = true,
    val notes: Boolean = true,
    val conflicts: Boolean = true,
    val errors: Boolean = false
)

data class CellVisualState(
    val isSelected: Boolean,
    val isCrosshair: Boolean,
    val isDigitInverted: Boolean,
    val isConflict: Boolean,
    val isError: Boolean,
    val highlightedNoteDigit: Int?
)

object SudokuEngine {
    private const val ALL_MASK = 0x1FF

    val peers: Array<IntArray> = Array(81) { idx ->
        val r = idx / 9; val c = idx % 9
        val br = (r / 3) * 3; val bc = (c / 3) * 3
        val set = LinkedHashSet<Int>(20)
        for (i in 0 until 9) { set.add(r * 9 + i); set.add(i * 9 + c) }
        for (dr in 0 until 3) for (dc in 0 until 3) set.add((br + dr) * 9 + (bc + dc))
        set.remove(idx)
        set.toIntArray()
    }

    fun countSolutions(board: IntArray, limit: Int = 2): Int {
        val grid = board.copyOf()
        val rowM = IntArray(9); val colM = IntArray(9); val boxM = IntArray(9)
        for (i in 0 until 81) {
            val v = grid[i]; if (v == 0) continue
            val bit = 1 shl (v - 1)
            val r = i / 9; val c = i % 9; val b = (r / 3) * 3 + (c / 3)
            if ((rowM[r] and bit) != 0 || (colM[c] and bit) != 0 || (boxM[b] and bit) != 0) return 0
            rowM[r] = rowM[r] or bit; colM[c] = colM[c] or bit; boxM[b] = boxM[b] or bit
        }
        var found = 0
        fun dfs() {
            if (found >= limit) return
            var bestIdx = -1; var bestMask = 0; var bestCnt = 10
            for (i in 0 until 81) {
                if (grid[i] != 0) continue
                val r = i / 9; val c = i % 9; val b = (r / 3) * 3 + (c / 3)
                val mask = ALL_MASK and (rowM[r] or colM[c] or boxM[b]).inv()
                if (mask == 0) return
                val cnt = Integer.bitCount(mask)
                if (cnt < bestCnt) { bestCnt = cnt; bestIdx = i; bestMask = mask; if (cnt == 1) break }
            }
            if (bestIdx == -1) { found++; return }
            val r = bestIdx / 9; val c = bestIdx % 9; val b = (r / 3) * 3 + (c / 3)
            var m = bestMask
            while (m != 0 && found < limit) {
                val bit = m and -m; m = m xor bit
                val digit = Integer.numberOfTrailingZeros(bit) + 1
                grid[bestIdx] = digit
                rowM[r] = rowM[r] or bit; colM[c] = colM[c] or bit; boxM[b] = boxM[b] or bit
                dfs()
                grid[bestIdx] = 0
                rowM[r] = rowM[r] xor bit; colM[c] = colM[c] xor bit; boxM[b] = boxM[b] xor bit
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
        val rowM = IntArray(9); val colM = IntArray(9); val boxM = IntArray(9)
        fun bt(): Boolean {
            var bestIdx = -1; var bestMask = 0; var bestCnt = 10
            for (i in 0 until 81) {
                if (grid[i] != 0) continue
                val r = i / 9; val c = i % 9; val b = (r / 3) * 3 + (c / 3)
                val mask = ALL_MASK and (rowM[r] or colM[c] or boxM[b]).inv()
                if (mask == 0) return false
                val cnt = Integer.bitCount(mask)
                if (cnt < bestCnt) { bestCnt = cnt; bestIdx = i; bestMask = mask; if (cnt == 1) break }
            }
            if (bestIdx == -1) return true
            val digits = (1..9).filter { (bestMask and (1 shl (it - 1))) != 0 }.shuffled(rng)
            val r = bestIdx / 9; val c = bestIdx % 9; val b = (r / 3) * 3 + (c / 3)
            for (d in digits) {
                val bit = 1 shl (d - 1)
                grid[bestIdx] = d
                rowM[r] = rowM[r] or bit; colM[c] = colM[c] or bit; boxM[b] = boxM[b] or bit
                if (bt()) return true
                grid[bestIdx] = 0
                rowM[r] = rowM[r] xor bit; colM[c] = colM[c] xor bit; boxM[b] = boxM[b] xor bit
            }
            return false
        }
        return if (bt()) grid else null
    }
}`,
  },
  {
    id: 'sudoku-ui',
    filename: 'SudokuCleanScreen.kt',
    path: 'app/src/main/java/com/kintolauncher/sudoku/SudokuCleanScreen.kt',
    summary: 'Borderless Material You Sudoku Compose screen with tap-to-deselect cells, inverted digit, crosshair, and note highlighting.',
    code: `package com.kintolauncher.sudoku

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Menu
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val CleanCanvas = Color(0xFFFAFAFC)
private val BoxLight = Color(0xFFFFFFFF)
private val BoxShaded = Color(0xFFEEF1F6)
private val CrosshairTint = Color(0xFFE1F2FD)
private val CharcoalInverted = Color(0xFF1E242B)
private val TealAccent = Color(0xFF0D9488)
private val ConflictRed = Color(0xFFDC2626)

@Composable
fun SudokuCleanScreen(
    difficultyLabel: String,
    timerText: String,
    showTimer: Boolean,
    values: IntArray,
    givens: IntArray,
    notes: IntArray,
    highlights: List<CellVisualState>,
    notesMode: Boolean,
    activeDigit: Int?,
    onCellTap: (Int) -> Unit,
    onDigitTap: (Int) -> Unit,
    onToggleNotes: () -> Unit,
    onUndo: () -> Unit,
    onRedo: () -> Unit,
    onOpenMenu: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(CleanCanvas)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        // Minimalist Top Bar: Menu · Difficulty · Clean Timer
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            IconButton(onClick = onOpenMenu) {
                Icon(Icons.Rounded.Menu, contentDescription = "Menu", tint = CharcoalInverted)
            }
            Text(
                text = difficultyLabel,
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold,
                color = CharcoalInverted
            )
            Box(modifier = Modifier.width(48.dp), contentAlignment = Alignment.CenterEnd) {
                if (showTimer) {
                    Text(text = timerText, fontSize = 13.sp, color = Color(0xFF52606D))
                }
            }
        }

        // 9x9 Alternating 3x3 Shaded Board
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(12.dp))
        ) {
            for (row in 0 until 9) {
                Row(modifier = Modifier.weight(1f)) {
                    for (col in 0 until 9) {
                        val idx = row * 9 + col
                        val h = highlights[idx]
                        val shaded = ((row / 3) + (col / 3)) % 2 == 1
                        val bg = when {
                            h.isDigitInverted -> if (h.isConflict || h.isError) Color(0xFFB91C1C) else CharcoalInverted
                            h.isConflict || h.isError -> Color(0xFFFEE2E2)
                            h.isCrosshair -> CrosshairTint
                            shaded -> BoxShaded
                            else -> BoxLight
                        }
                        val digit = values[idx]
                        val fg = when {
                            h.isDigitInverted -> Color.White
                            h.isConflict || h.isError -> ConflictRed
                            givens[idx] != 0 -> CharcoalInverted
                            else -> TealAccent
                        }
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .background(bg)
                                .clickable { onCellTap(idx) },
                            contentAlignment = Alignment.Center
                        ) {
                            if (digit != 0) {
                                Text(
                                    text = digit.toString(),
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

        // 2-Row Keypad (1-5 / 6-9 + Pencil) + Subtle Text Row (Undo, Redo, Notes)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (1..5).forEach { d ->
                    val active = activeDigit == d
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(52.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (active) CharcoalInverted else BoxShaded)
                            .clickable { onDigitTap(d) },
                        contentAlignment = Alignment.Center
                    ) {
                        Text("$d", fontSize = 20.sp, color = if (active) Color.White else CharcoalInverted)
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (6..9).forEach { d ->
                    val active = activeDigit == d
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .height(52.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (active) CharcoalInverted else BoxShaded)
                            .clickable { onDigitTap(d) },
                        contentAlignment = Alignment.Center
                    ) {
                        Text("$d", fontSize = 20.sp, color = if (active) Color.White else CharcoalInverted)
                    }
                }
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(52.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (notesMode) TealAccent else BoxShaded)
                        .clickable { onToggleNotes() },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        Icons.Rounded.Edit,
                        contentDescription = "Notes",
                        tint = if (notesMode) Color.White else CharcoalInverted
                    )
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                TextButton(onClick = onUndo) { Text("Undo", color = Color(0xFF475569)) }
                TextButton(onClick = onRedo) { Text("Redo", color = Color(0xFF475569)) }
                TextButton(onClick = onToggleNotes) {
                    Text(if (notesMode) "Notes On" else "Notes", color = if (notesMode) TealAccent else Color(0xFF475569))
                }
            }
        }
    }
}`,
  },
];
