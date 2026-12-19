import type {
  CellHighlightState,
  PlayableSudokuDifficulty,
  SudokuBoardSnapshot,
  SudokuDifficulty,
  SudokuGameSlot,
  SudokuSettings,
} from '../types/sudoku';

export const DIFFICULTY_META: Record<
  SudokuDifficulty,
  { label: string; shortLabel: string; targetClues: number; description: string }
> = {
  easy: {
    label: 'Easy',
    shortLabel: 'Easy',
    targetClues: 42,
    description: 'Relaxed warm-up with clean direct singles',
  },
  medium: {
    label: 'Medium',
    shortLabel: 'Medium',
    targetClues: 36,
    description: 'Balanced everyday flow and hidden singles',
  },
  difficult: {
    label: 'Difficult',
    shortLabel: 'Difficult',
    targetClues: 32,
    description: 'Requires pointing pairs and disciplined notes',
  },
  hard: {
    label: 'Hard',
    shortLabel: 'Hard',
    targetClues: 29,
    description: 'Tighter clue geometry with locked candidates',
  },
  evil: {
    label: 'Evil',
    shortLabel: 'Evil',
    targetClues: 26,
    description: 'Sparse board demanding naked pairs and triples',
  },
  diabolical: {
    label: 'Diabolical',
    shortLabel: 'Diabolical',
    targetClues: 23,
    description: 'Minimal clues for deep logical deduction',
  },
  daily: {
    label: 'Daily Challenge',
    shortLabel: 'Daily',
    targetClues: 32,
    description: 'Deterministic puzzle curated for today',
  },
};

export const PLAYABLE_DIFFICULTIES: PlayableSudokuDifficulty[] = [
  'easy',
  'medium',
  'difficult',
  'hard',
  'evil',
  'diabolical',
];

const ALL_DIGITS_MASK = 0x1ff; // 9 bits: 1..9

/** Precompute peer cell indices (same row, col, or 3x3 box) for every cell 0..80 */
export const PEERS: ReadonlyArray<ReadonlyArray<number>> = Array.from({ length: 81 }, (_, idx) => {
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  const set = new Set<number>();

  for (let i = 0; i < 9; i++) {
    set.add(r * 9 + i);
    set.add(i * 9 + c);
  }
  for (let dr = 0; dr < 3; dr++) {
    for (let dc = 0; dc < 3; dc++) {
      set.add((br + dr) * 9 + (bc + dc));
    }
  }
  set.delete(idx);
  return Array.from(set);
});

export function getBoxIndex(index: number): number {
  const r = Math.floor(index / 9);
  const c = index % 9;
  return Math.floor(r / 3) * 3 + Math.floor(c / 3);
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dateKeyToSeed(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Deterministically assigns a playable difficulty tier (Easy..Diabolical) for a given Daily Challenge date.
 */
export function getDailyChallengeDifficulty(
  dateKey: string = getTodayDateKey()
): PlayableSudokuDifficulty {
  const idx = dateKeyToSeed(`kinto-sudoku-daily-tier-${dateKey}`) % PLAYABLE_DIFFICULTIES.length;
  return PLAYABLE_DIFFICULTIES[idx];
}

/**
 * Formats a concise difficulty label for any board slot, including the underlying difficulty tier
 * whenever the board is a Daily Challenge (e.g. "Daily · Hard").
 */
export function formatSlotDifficultyLabel(
  slot: Pick<SudokuGameSlot, 'difficulty' | 'dailyDate' | 'dailyDifficulty'>
): string {
  if (slot.difficulty !== 'daily') {
    return DIFFICULTY_META[slot.difficulty].label;
  }
  const tier = slot.dailyDifficulty ?? getDailyChallengeDifficulty(slot.dailyDate);
  return `Daily · ${DIFFICULTY_META[tier].label}`;
}

export function hasNote(mask: number, digit: number): boolean {
  if (digit < 1 || digit > 9) return false;
  return (mask & (1 << (digit - 1))) !== 0;
}

export function toggleNoteBit(mask: number, digit: number): number {
  if (digit < 1 || digit > 9) return mask;
  return mask ^ (1 << (digit - 1));
}

export function clearNoteBit(mask: number, digit: number): number {
  if (digit < 1 || digit > 9) return mask;
  return mask & ~(1 << (digit - 1));
}

export function countBits(mask: number): number {
  let n = mask & ALL_DIGITS_MASK;
  let count = 0;
  while (n !== 0) {
    n &= n - 1;
    count++;
  }
  return count;
}

export function singleBitToDigit(mask: number): number | null {
  const m = mask & ALL_DIGITS_MASK;
  if (m === 0 || (m & (m - 1)) !== 0) return null;
  let bit = 1;
  for (let d = 1; d <= 9; d++) {
    if (m === bit) return d;
    bit <<= 1;
  }
  return null;
}

export function noteMaskToDigits(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) {
    if (hasNote(mask, d)) out.push(d);
  }
  return out;
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Counts valid Sudoku solutions up to `limit` using 9-bit bitmask constraint
 * propagation with Minimum Remaining Values (MRV) branching.
 */
export function countSolutions(board: ReadonlyArray<number>, limit = 2): number {
  const grid = board.slice();
  const rowMask = new Int32Array(9);
  const colMask = new Int32Array(9);
  const boxMask = new Int32Array(9);

  for (let i = 0; i < 81; i++) {
    const v = grid[i];
    if (v === 0) continue;
    if (v < 1 || v > 9) return 0;
    const bit = 1 << (v - 1);
    const r = Math.floor(i / 9);
    const c = i % 9;
    const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
    if ((rowMask[r] & bit) || (colMask[c] & bit) || (boxMask[b] & bit)) {
      return 0;
    }
    rowMask[r] |= bit;
    colMask[c] |= bit;
    boxMask[b] |= bit;
  }

  let solutions = 0;

  function search(): void {
    if (solutions >= limit) return;

    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (grid[i] !== 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      const candidates = ALL_DIGITS_MASK & ~(rowMask[r] | colMask[c] | boxMask[b]);
      if (candidates === 0) return;
      const cnt = countBits(candidates);
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = candidates;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) {
      solutions++;
      return;
    }

    const r = Math.floor(bestIdx / 9);
    const c = bestIdx % 9;
    const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);

    let m = bestMask;
    while (m !== 0 && solutions < limit) {
      const bit = m & -m;
      m ^= bit;
      const digit = Math.clz32(bit) ^ 31; // 0-based bit index
      grid[bestIdx] = digit + 1;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;

      search();

      grid[bestIdx] = 0;
      rowMask[r] ^= bit;
      colMask[c] ^= bit;
      boxMask[b] ^= bit;
    }
  }

  search();
  return solutions;
}

/**
 * Solves a Sudoku board using MRV bitmask backtracking, optionally randomized via `rng`.
 */
export function solveSudoku(board: ReadonlyArray<number>, rng?: () => number): number[] | null {
  const grid = board.slice();
  const rowMask = new Int32Array(9);
  const colMask = new Int32Array(9);
  const boxMask = new Int32Array(9);

  for (let i = 0; i < 81; i++) {
    const v = grid[i];
    if (v === 0) continue;
    const bit = 1 << (v - 1);
    const r = Math.floor(i / 9);
    const c = i % 9;
    const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
    if ((rowMask[r] & bit) || (colMask[c] & bit) || (boxMask[b] & bit)) {
      return null;
    }
    rowMask[r] |= bit;
    colMask[c] |= bit;
    boxMask[b] |= bit;
  }

  function backtrack(): boolean {
    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (grid[i] !== 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      const candidates = ALL_DIGITS_MASK & ~(rowMask[r] | colMask[c] | boxMask[b]);
      if (candidates === 0) return false;
      const cnt = countBits(candidates);
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = candidates;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) return true;

    const digits: number[] = [];
    for (let d = 1; d <= 9; d++) {
      if (bestMask & (1 << (d - 1))) digits.push(d);
    }
    if (rng && digits.length > 1) {
      shuffleInPlace(digits, rng);
    }

    const r = Math.floor(bestIdx / 9);
    const c = bestIdx % 9;
    const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);

    for (const d of digits) {
      const bit = 1 << (d - 1);
      grid[bestIdx] = d;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;

      if (backtrack()) return true;

      grid[bestIdx] = 0;
      rowMask[r] ^= bit;
      colMask[c] ^= bit;
      boxMask[b] ^= bit;
    }

    return false;
  }

  return backtrack() ? grid : null;
}

export interface GeneratedSudoku {
  givens: number[];
  solution: number[];
  difficulty: SudokuDifficulty;
  clueCount: number;
  dailyDate?: string;
  dailyDifficulty?: PlayableSudokuDifficulty;
}

/**
 * Generates a balanced Sudoku puzzle with a mathematically guaranteed unique solution
 * (`countSolutions(givens, 2) === 1`).
 */
export function generateSudokuPuzzle(
  difficulty: SudokuDifficulty,
  options?: { seed?: number; dailyDate?: string }
): GeneratedSudoku {
  const dailyDate = difficulty === 'daily' ? (options?.dailyDate ?? getTodayDateKey()) : undefined;
  const dailyDifficulty = dailyDate ? getDailyChallengeDifficulty(dailyDate) : undefined;
  const resolvedSeed =
    options?.seed ??
    (dailyDate
      ? dateKeyToSeed(`sensu-sudoku-daily-${dailyDate}`)
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0));

  const rng = createSeededRng(resolvedSeed);
  const empty = new Array<number>(81).fill(0);
  const solution = solveSudoku(empty, rng);
  if (!solution) {
    throw new Error('Failed to generate solved Sudoku grid');
  }

  const targetClues = DIFFICULTY_META[dailyDifficulty ?? difficulty].targetClues;
  const givens = solution.slice();
  let remainingClues = 81;

  // Use rotational symmetry pairs first for aesthetic balance, then single removals for deep difficulties
  const halfIndices = Array.from({ length: 41 }, (_, i) => i);
  shuffleInPlace(halfIndices, rng);

  for (const idx of halfIndices) {
    if (remainingClues <= targetClues) break;
    const mirror = 80 - idx;
    if (givens[idx] === 0) continue;

    if (idx === mirror) {
      const saved = givens[idx];
      givens[idx] = 0;
      if (countSolutions(givens, 2) === 1) {
        remainingClues--;
      } else {
        givens[idx] = saved;
      }
    } else if (remainingClues - 2 >= targetClues) {
      const savedA = givens[idx];
      const savedB = givens[mirror];
      givens[idx] = 0;
      givens[mirror] = 0;
      if (countSolutions(givens, 2) === 1) {
        remainingClues -= 2;
      } else {
        givens[idx] = savedA;
        givens[mirror] = savedB;
      }
    }
  }

  // Secondary asymmetric pass if harder tiers still have more clues than target
  if (remainingClues > targetClues) {
    const allIndices = Array.from({ length: 81 }, (_, i) => i);
    shuffleInPlace(allIndices, rng);
    for (const idx of allIndices) {
      if (remainingClues <= targetClues) break;
      if (givens[idx] === 0) continue;
      const saved = givens[idx];
      givens[idx] = 0;
      if (countSolutions(givens, 2) === 1) {
        remainingClues--;
      } else {
        givens[idx] = saved;
      }
    }
  }

  return {
    givens,
    solution,
    difficulty,
    clueCount: remainingClues,
    dailyDate,
    dailyDifficulty,
  };
}

/** Computes duplicate conflicts in the same row, column, or 3x3 box. */
export function computeConflicts(values: ReadonlyArray<number>): boolean[] {
  const conflicts = new Array<boolean>(81).fill(false);
  for (let i = 0; i < 81; i++) {
    const v = values[i];
    if (v === 0) continue;
    const peers = PEERS[i];
    for (let p = 0; p < peers.length; p++) {
      if (values[peers[p]] === v) {
        conflicts[i] = true;
        break;
      }
    }
  }
  return conflicts;
}

/** Computes user-entered cells whose value does not match the unique final solution. */
export function computeErrors(
  values: ReadonlyArray<number>,
  givens: ReadonlyArray<number>,
  solution: ReadonlyArray<number>
): boolean[] {
  const errors = new Array<boolean>(81).fill(false);
  for (let i = 0; i < 81; i++) {
    if (givens[i] === 0 && values[i] !== 0 && values[i] !== solution[i]) {
      errors[i] = true;
    }
  }
  return errors;
}

/** For each digit 1..9, returns a 9-boolean array indicating which 3x3 boxes contain that digit. */
export function computeDigitBoxPresence(values: ReadonlyArray<number>): Record<number, boolean[]> {
  const result: Record<number, boolean[]> = {};
  for (let d = 1; d <= 9; d++) {
    result[d] = new Array<boolean>(9).fill(false);
  }
  for (let i = 0; i < 81; i++) {
    const v = values[i];
    if (v >= 1 && v <= 9) {
      result[v][getBoxIndex(i)] = true;
    }
  }
  return result;
}

/** Counts how many times each digit 1..9 is placed on the board. */
export function computeDigitCounts(values: ReadonlyArray<number>): Record<number, number> {
  const counts: Record<number, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
    8: 0,
    9: 0,
  };
  for (let i = 0; i < 81; i++) {
    const v = values[i];
    if (v >= 1 && v <= 9) counts[v]++;
  }
  return counts;
}

/** Computes the bitmask of valid candidates (1..9 not present in peer row/col/box) for an empty cell. */
export function computeValidCandidatesMask(values: ReadonlyArray<number>, index: number): number {
  if (values[index] !== 0) return 0;
  let used = 0;
  const peers = PEERS[index];
  for (let p = 0; p < peers.length; p++) {
    const v = values[peers[p]];
    if (v >= 1 && v <= 9) {
      used |= 1 << (v - 1);
    }
  }
  return ALL_DIGITS_MASK & ~used;
}

export function isBoardSolved(
  values: ReadonlyArray<number>,
  solution: ReadonlyArray<number>
): boolean {
  for (let i = 0; i < 81; i++) {
    if (values[i] !== solution[i]) return false;
  }
  return true;
}

/**
 * Computes the complete "Sudoku '" multi-layered highlight state for every cell 0..80,
 * respecting all 5 independent toggles (Crosshair, Digits, Notes, Conflicts, Errors).
 */
export function computeBoardHighlights(params: {
  values: ReadonlyArray<number>;
  givens: ReadonlyArray<number>;
  solution: ReadonlyArray<number>;
  selectedCell: number | null;
  activeDigit: number | null;
  settings: SudokuSettings;
}): CellHighlightState[] {
  const { values, givens, solution, selectedCell, activeDigit, settings } = params;

  const conflicts = settings.highlightConflicts
    ? computeConflicts(values)
    : new Array<boolean>(81).fill(false);
  const errors = settings.highlightErrors
    ? computeErrors(values, givens, solution)
    : new Array<boolean>(81).fill(false);

  const selectedRow = selectedCell !== null ? Math.floor(selectedCell / 9) : -1;
  const selectedCol = selectedCell !== null ? selectedCell % 9 : -1;

  // Determine the effective active digit for digit + note highlighting
  const effectiveActiveDigit =
    activeDigit ?? (selectedCell !== null && values[selectedCell] !== 0 ? values[selectedCell] : null);

  return Array.from({ length: 81 }, (_, idx) => {
    const r = Math.floor(idx / 9);
    const c = idx % 9;
    const v = values[idx];
    const isSelected = selectedCell === idx;
    const isCrosshair =
      settings.highlightCrosshair &&
      selectedCell !== null &&
      (r === selectedRow || c === selectedCol);
    const isDigitInverted =
      settings.highlightDigits && effectiveActiveDigit !== null && v === effectiveActiveDigit;
    const highlightedNoteDigit =
      settings.highlightNotes && effectiveActiveDigit !== null && v === 0
        ? effectiveActiveDigit
        : null;

    return {
      isSelected,
      isCrosshair,
      isDigitInverted,
      isConflict: conflicts[idx],
      isError: errors[idx],
      highlightedNoteDigit,
    };
  });
}

function pushSnapshot(
  slot: SudokuGameSlot,
  nextValues: number[],
  nextNotes: number[]
): SudokuGameSlot {
  // Skip if identical to current state
  let changed = false;
  for (let i = 0; i < 81; i++) {
    if (nextValues[i] !== slot.values[i] || nextNotes[i] !== slot.notes[i]) {
      changed = true;
      break;
    }
  }
  if (!changed) return slot;

  const truncated = slot.history.slice(0, slot.historyIndex + 1);
  const snapshot: SudokuBoardSnapshot = {
    values: nextValues.slice(),
    notes: nextNotes.slice(),
  };
  truncated.push(snapshot);

  return {
    ...slot,
    values: nextValues,
    notes: nextNotes,
    history: truncated,
    historyIndex: truncated.length - 1,
    isCompleted: isBoardSolved(nextValues, slot.solution),
    updatedAt: Date.now(),
  };
}

function clearPeerNotesForDigit(notes: number[], cellIndex: number, digit: number): void {
  const peers = PEERS[cellIndex];
  for (let p = 0; p < peers.length; p++) {
    const peerIdx = peers[p];
    notes[peerIdx] = clearNoteBit(notes[peerIdx], digit);
  }
}

function cascadePromoteSingles(
  values: number[],
  notes: number[],
  givens: ReadonlyArray<number>,
  autoClearNotes: boolean
): number {
  let promotedTotal = 0;
  let safety = 0;
  while (safety < 81) {
    safety++;
    let promotedInPass = 0;
    for (let i = 0; i < 81; i++) {
      if (givens[i] !== 0 || values[i] !== 0) continue;
      const single = singleBitToDigit(notes[i]);
      if (single !== null) {
        values[i] = single;
        notes[i] = 0;
        if (autoClearNotes) {
          clearPeerNotesForDigit(notes, i, single);
        }
        promotedInPass++;
        promotedTotal++;
      }
    }
    if (promotedInPass === 0) break;
  }
  return promotedTotal;
}

/**
 * Enters a digit in a non-given cell. Repeating it leaves the board and history intact,
 * applying Auto-Clear Notes and optional Auto-Promote Singles as one undoable step.
 */
export function applyDigitEntry(
  slot: SudokuGameSlot,
  cellIndex: number,
  digit: number,
  settings: Pick<SudokuSettings, 'autoClearNotes' | 'autoPromoteSingles'>
): SudokuGameSlot {
  if (cellIndex < 0 || cellIndex > 80 || digit < 1 || digit > 9) return slot;
  if (slot.givens[cellIndex] !== 0) return slot;

  if (slot.values[cellIndex] === digit) return slot;
  const nextValues = slot.values.slice();
  const nextNotes = slot.notes.slice();

  nextValues[cellIndex] = digit;
  nextNotes[cellIndex] = 0;
  if (settings.autoClearNotes) {
    clearPeerNotesForDigit(nextNotes, cellIndex, digit);
  }
  if (settings.autoPromoteSingles) {
    cascadePromoteSingles(nextValues, nextNotes, slot.givens, settings.autoClearNotes);
  }

  return pushSnapshot(slot, nextValues, nextNotes);
}

/**
 * Toggles a pencil-mark candidate in a non-given empty cell.
 * If the cell currently holds a user-entered digit, clears it and adds the note.
 */
export function applyNoteToggle(
  slot: SudokuGameSlot,
  cellIndex: number,
  digit: number,
  settings: Pick<SudokuSettings, 'autoClearNotes' | 'autoPromoteSingles'>
): SudokuGameSlot {
  if (cellIndex < 0 || cellIndex > 80 || digit < 1 || digit > 9) return slot;
  if (slot.givens[cellIndex] !== 0) return slot;

  const nextValues = slot.values.slice();
  const nextNotes = slot.notes.slice();

  const wasRemoving = hasNote(nextNotes[cellIndex], digit);

  if (nextValues[cellIndex] !== 0) {
    nextValues[cellIndex] = 0;
    nextNotes[cellIndex] = 1 << (digit - 1);
  } else {
    nextNotes[cellIndex] = toggleNoteBit(nextNotes[cellIndex], digit);
  }

  // Only auto-promote when removing a candidate leaves a single remaining note (never while adding a user's first note!)
  if (wasRemoving && settings.autoPromoteSingles) {
    cascadePromoteSingles(nextValues, nextNotes, slot.givens, settings.autoClearNotes);
  }

  return pushSnapshot(slot, nextValues, nextNotes);
}

/** Clears a non-given cell's digit and notes. */
export function applyClearCell(slot: SudokuGameSlot, cellIndex: number): SudokuGameSlot {
  if (cellIndex < 0 || cellIndex > 80) return slot;
  if (slot.givens[cellIndex] !== 0) return slot;
  if (slot.values[cellIndex] === 0 && slot.notes[cellIndex] === 0) return slot;

  const nextValues = slot.values.slice();
  const nextNotes = slot.notes.slice();
  nextValues[cellIndex] = 0;
  nextNotes[cellIndex] = 0;
  return pushSnapshot(slot, nextValues, nextNotes);
}

/** Fills all valid candidates into every empty cell as one undoable operation. */
export function applyAutoCandidates(slot: SudokuGameSlot): SudokuGameSlot {
  const nextValues = slot.values.slice();
  const nextNotes = slot.notes.slice();
  for (let i = 0; i < 81; i++) {
    if (nextValues[i] === 0) {
      nextNotes[i] = computeValidCandidatesMask(nextValues, i);
    } else {
      nextNotes[i] = 0;
    }
  }
  return pushSnapshot(slot, nextValues, nextNotes);
}

/** Clears all pencil-mark notes across the entire board in one undoable step. */
export function applyClearAllNotes(slot: SudokuGameSlot): SudokuGameSlot {
  const nextValues = slot.values.slice();
  const nextNotes = new Array<number>(81).fill(0);
  return pushSnapshot(slot, nextValues, nextNotes);
}

/** Promotes every empty cell with exactly one remaining candidate note into a solved digit. */
export function applyPromoteSingles(
  slot: SudokuGameSlot,
  settings: Pick<SudokuSettings, 'autoClearNotes'>
): { slot: SudokuGameSlot; promotedCount: number } {
  const nextValues = slot.values.slice();
  const nextNotes = slot.notes.slice();
  const promotedCount = cascadePromoteSingles(
    nextValues,
    nextNotes,
    slot.givens,
    settings.autoClearNotes
  );
  if (promotedCount === 0) {
    return { slot, promotedCount: 0 };
  }
  return {
    slot: pushSnapshot(slot, nextValues, nextNotes),
    promotedCount,
  };
}

export function canUndo(slot: SudokuGameSlot): boolean {
  return slot.historyIndex > 0;
}

export function canRedo(slot: SudokuGameSlot): boolean {
  return slot.historyIndex < slot.history.length - 1;
}

export function applyUndo(slot: SudokuGameSlot): SudokuGameSlot {
  if (!canUndo(slot)) return slot;
  const nextIndex = slot.historyIndex - 1;
  const snap = slot.history[nextIndex];
  return {
    ...slot,
    values: snap.values.slice(),
    notes: snap.notes.slice(),
    historyIndex: nextIndex,
    isCompleted: isBoardSolved(snap.values, slot.solution),
    updatedAt: Date.now(),
  };
}

export function applyRedo(slot: SudokuGameSlot): SudokuGameSlot {
  if (!canRedo(slot)) return slot;
  const nextIndex = slot.historyIndex + 1;
  const snap = slot.history[nextIndex];
  return {
    ...slot,
    values: snap.values.slice(),
    notes: snap.notes.slice(),
    historyIndex: nextIndex,
    isCompleted: isBoardSolved(snap.values, slot.solution),
    updatedAt: Date.now(),
  };
}

export interface CellTapDecision {
  selectedCell: number | null;
  activeDigit: number | null;
  digitLocked: boolean;
  action: 'deselect' | 'select' | 'enter-digit' | 'toggle-note';
}

function deselect(): CellTapDecision {
  // A filled selection also drives highlighting, even when activeDigit is null.
  return { selectedCell: null, activeDigit: null, digitLocked: false, action: 'deselect' };
}

export function resolveDigitTap(params: {
  digit: number;
  selectedCell: number | null;
  activeDigit: number | null;
  digitLocked: boolean;
  cellValue: number;
  isGiven: boolean;
  inputMode: SudokuSettings['inputMode'];
  notesMode: boolean;
}): CellTapDecision {
  const { digit, selectedCell, activeDigit, digitLocked, cellValue, isGiven, inputMode, notesMode } = params;
  const lock = inputMode === 'digit-first' || digitLocked || selectedCell === null || isGiven;
  // With an empty cell selected in Cell First, a retained highlight must
  // still allow entry and repeated pencil marks must still toggle.
  if (digit === (activeDigit ?? cellValue) && (lock || cellValue !== 0)) return deselect();
  if (lock) {
    return { selectedCell: null, activeDigit: digit, digitLocked: true, action: 'select' };
  }
  return {
    selectedCell, activeDigit: digit, digitLocked: false,
    action: notesMode ? 'toggle-note' : 'enter-digit',
  };
}

/**
 * Resolves a board cell tap into selection, highlight, or entry state.
 * - Tapping an already-selected cell deselects it and clears highlights.
 * - When a digit is selected to input into a blank cell (via numpad lock or digit-first mode),
 *   it inputs cleanly and keeps the active digit selected instead of self-deselecting.
 * - Even in cell-first mode, tapping a blank cell preserves any active digit highlight so the
 *   selected digit never self-deselects unexpectedly.
 */
export function resolveCellTap(params: {
  index: number;
  selectedCell: number | null;
  activeDigit: number | null;
  digitLocked?: boolean;
  cellValue: number;
  isGiven: boolean;
  inputMode: SudokuSettings['inputMode'];
  notesMode: boolean;
}): CellTapDecision {
  const {
    index,
    selectedCell,
    activeDigit,
    digitLocked = false,
    cellValue,
    isGiven,
    inputMode,
    notesMode,
  } = params;

  const isDigitEntryActive = (inputMode === 'digit-first' || digitLocked) && activeDigit !== null;

  // A matching filled tile releases the digit, including one just placed.
  // Explicit erase gestures are handled separately before this decision.
  if (cellValue !== 0 && (selectedCell === index || cellValue === activeDigit)) {
    return deselect();
  }
  if (isDigitEntryActive) {
    if (isGiven || (!notesMode && cellValue !== 0)) {
      return {
        selectedCell: index,
        activeDigit: cellValue || activeDigit,
        digitLocked: inputMode === 'digit-first',
        action: 'select',
      };
    }
    return {
      selectedCell: index, activeDigit, digitLocked: true,
      action: notesMode ? 'toggle-note' : 'enter-digit',
    };
  }

  if (selectedCell === index) return deselect();

  return {
    selectedCell: index,
    // Keep any currently active digit selected when tapping a blank cell so it never self-deselects
    activeDigit: cellValue !== 0 ? cellValue : activeDigit,
    digitLocked: false,
    action: 'select',
  };
}
