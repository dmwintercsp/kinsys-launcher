package com.kintolauncher.sudoku

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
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
                text = "Sudoku · ${difficulty.label}",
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
                .background(Color(0xFF1E242B))
                .padding(1.5.dp)
        ) {
            for (row in 0 until 9) {
                if (row > 0) {
                    Spacer(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(if (row % 3 == 0) 1.5.dp else 0.5.dp)
                            .background(if (row % 3 == 0) Color(0xFF1E242B) else Color(0xFFD7DEE8))
                    )
                }
                Row(modifier = Modifier.weight(1f)) {
                    for (col in 0 until 9) {
                        if (col > 0) {
                            Spacer(
                                modifier = Modifier
                                    .fillMaxHeight()
                                    .width(if (col % 3 == 0) 1.5.dp else 0.5.dp)
                                    .background(if (col % 3 == 0) Color(0xFF1E242B) else Color(0xFFD7DEE8))
                            )
                        }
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
                        Text("$d", fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF1E242B))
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
                        Text("$d", fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF1E242B))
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
