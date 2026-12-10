package com.kintolauncher.sudoku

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
