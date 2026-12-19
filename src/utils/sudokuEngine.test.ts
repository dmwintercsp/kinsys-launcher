import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTY_META,
  PLAYABLE_DIFFICULTIES,
  applyAutoCandidates,
  applyClearCell,
  applyDigitEntry,
  applyNoteToggle,
  applyPromoteSingles,
  applyRedo,
  applyUndo,
  canRedo,
  canUndo,
  computeBoardHighlights,
  computeConflicts,
  computeDigitBoxPresence,
  computeErrors,
  countSolutions,
  formatSlotDifficultyLabel,
  generateSudokuPuzzle,
  getDailyChallengeDifficulty,
  hasNote,
  isBoardSolved,
  resolveCellTap,
  resolveDigitTap,
  solveSudoku,
} from './sudokuEngine';
import { DEFAULT_SUDOKU_SETTINGS, createSudokuSlot } from './sudokuStore';

test('generateSudokuPuzzle produces mathematically unique solutions across all 6 difficulty tiers and Daily Challenge', () => {
  for (const [idx, diff] of PLAYABLE_DIFFICULTIES.entries()) {
    const puzzle = generateSudokuPuzzle(diff, { seed: 1000 + idx * 77 });
    assert.equal(puzzle.givens.length, 81);
    assert.equal(puzzle.solution.length, 81);
    assert.equal(countSolutions(puzzle.givens, 2), 1, `Expected unique solution for ${diff}`);
    const solved = solveSudoku(puzzle.givens);
    assert.deepEqual(solved, puzzle.solution);
    assert.equal(computeConflicts(puzzle.solution).some(Boolean), false);
  }

  // Daily challenge is deterministic for a given date key
  const dailyA = generateSudokuPuzzle('daily', { dailyDate: '2026-11-30' });
  const dailyB = generateSudokuPuzzle('daily', { dailyDate: '2026-11-30' });
  assert.deepEqual(dailyA.givens, dailyB.givens);
  assert.equal(countSolutions(dailyA.givens, 2), 1);
});

test('computeBoardHighlights enforces independent toggles for Crosshair, Digits, Notes, Conflicts, and Errors', () => {
  const slot = createSudokuSlot('easy', { seed: 4242 });
  // Find first given cell and first empty cell
  const givenIdx = slot.givens.findIndex((v) => v !== 0);
  const givenDigit = slot.givens[givenIdx];
  const emptyIdx = slot.givens.findIndex((v) => v === 0);

  // Place an intentionally wrong digit that duplicates a peer in emptyIdx
  const rowStart = Math.floor(emptyIdx / 9) * 9;
  let duplicateDigit = 0;
  for (let c = 0; c < 9; c++) {
    const v = slot.values[rowStart + c];
    if (v !== 0 && v !== slot.solution[emptyIdx]) {
      duplicateDigit = v;
      break;
    }
  }
  assert.ok(duplicateDigit >= 1 && duplicateDigit <= 9);

  const values = slot.values.slice();
  values[emptyIdx] = duplicateDigit;

  const full = computeBoardHighlights({
    values,
    givens: slot.givens,
    solution: slot.solution,
    selectedCell: givenIdx,
    activeDigit: null,
    settings: { ...DEFAULT_SUDOKU_SETTINGS, highlightErrors: true },
  });

  // Cell-triggered digit highlight inverts all matching digits across the board
  for (let i = 0; i < 81; i++) {
    assert.equal(full[i].isDigitInverted, values[i] === givenDigit);
  }
  // Crosshair highlights same row and column as selectedCell
  const r = Math.floor(givenIdx / 9);
  const c = givenIdx % 9;
  assert.equal(full[r * 9 + ((c + 1) % 9)].isCrosshair, true);
  assert.equal(full[((r + 1) % 9) * 9 + c].isCrosshair, true);
  assert.equal(full[((r + 1) % 9) * 9 + ((c + 1) % 9)].isCrosshair, false);
  // Conflict and error flags both active on emptyIdx
  assert.equal(full[emptyIdx].isConflict, true);
  assert.equal(full[emptyIdx].isError, true);

  // Turning off toggles independently disables each layer
  const disabled = computeBoardHighlights({
    values,
    givens: slot.givens,
    solution: slot.solution,
    selectedCell: givenIdx,
    activeDigit: givenDigit,
    settings: {
      ...DEFAULT_SUDOKU_SETTINGS,
      highlightCrosshair: false,
      highlightDigits: false,
      highlightNotes: false,
      highlightConflicts: false,
      highlightErrors: false,
    },
  });
  assert.equal(disabled.some((h) => h.isCrosshair), false);
  assert.equal(disabled.some((h) => h.isDigitInverted), false);
  assert.equal(disabled.some((h) => h.highlightedNoteDigit !== null), false);
  assert.equal(disabled.some((h) => h.isConflict), false);
  assert.equal(disabled.some((h) => h.isError), false);
});

test('Auto-Clear Notes, Auto-Candidates, Promote Singles, and unlimited Undo/Redo work end-to-end', () => {
  let slot = createSudokuSlot('easy', { seed: 7777 });

  // Fill auto-candidates across all empty cells
  slot = applyAutoCandidates(slot);
  assert.equal(canUndo(slot), true);

  const emptyIdx = slot.givens.findIndex((v) => v === 0);
  const correctDigit = slot.solution[emptyIdx];
  assert.equal(hasNote(slot.notes[emptyIdx], correctDigit), true);

  // Find an empty peer in the same row that also had `correctDigit` as a note
  const r = Math.floor(emptyIdx / 9);
  let peerWithNote = -1;
  for (let c = 0; c < 9; c++) {
    const idx = r * 9 + c;
    if (idx !== emptyIdx && slot.values[idx] === 0 && hasNote(slot.notes[idx], correctDigit)) {
      peerWithNote = idx;
      break;
    }
  }

  // Enter the digit with autoClearNotes enabled
  slot = applyDigitEntry(slot, emptyIdx, correctDigit, {
    autoClearNotes: true,
    autoPromoteSingles: false,
  });
  assert.equal(slot.values[emptyIdx], correctDigit);
  assert.equal(slot.notes[emptyIdx], 0);
  if (peerWithNote !== -1) {
    assert.equal(hasNote(slot.notes[peerWithNote], correctDigit), false);
  }

  // Undo restores both the empty cell and the peer's cleared note
  slot = applyUndo(slot);
  assert.equal(slot.values[emptyIdx], 0);
  if (peerWithNote !== -1) {
    assert.equal(hasNote(slot.notes[peerWithNote], correctDigit), true);
  }
  assert.equal(canRedo(slot), true);

  // Redo re-applies the move cleanly
  slot = applyRedo(slot);
  assert.equal(slot.values[emptyIdx], correctDigit);

  // Clear cell and toggle manual note
  slot = applyClearCell(slot, emptyIdx);
  assert.equal(slot.values[emptyIdx], 0);
  slot = applyNoteToggle(slot, emptyIdx, correctDigit, {
    autoClearNotes: true,
    autoPromoteSingles: false,
  });
  assert.equal(hasNote(slot.notes[emptyIdx], correctDigit), true);

  // Promote singles converts the single remaining pencil mark into a solved digit
  const promoted = applyPromoteSingles(slot, { autoClearNotes: true });
  assert.ok(promoted.promotedCount >= 1);
  assert.equal(promoted.slot.values[emptyIdx], correctDigit);
});

test('computeDigitBoxPresence tracks all 9 boxes accurately and detects completion', () => {
  const slot = createSudokuSlot('medium', { seed: 314159 });
  const presence = computeDigitBoxPresence(slot.solution);
  for (let d = 1; d <= 9; d++) {
    assert.equal(presence[d].every(Boolean), true);
  }
  assert.equal(isBoardSolved(slot.solution, slot.solution), true);
  assert.equal(computeErrors(slot.solution, slot.givens, slot.solution).some(Boolean), false);
});

test('resolveCellTap deselects and unhighlights when tapping an already-selected cell', () => {
  const slot = createSudokuSlot('easy', { seed: 4242 });
  const givenIdx = slot.givens.findIndex((v) => v !== 0);
  const givenDigit = slot.givens[givenIdx];
  const emptyIdx = slot.givens.findIndex((v) => v === 0);

  // First tap on a filled cell selects it and highlights its digit
  const firstFilled = resolveCellTap({
    index: givenIdx,
    selectedCell: null,
    activeDigit: null,
    cellValue: givenDigit,
    isGiven: true,
    inputMode: 'cell-first',
    notesMode: false,
  });
  assert.equal(firstFilled.action, 'select');
  assert.equal(firstFilled.selectedCell, givenIdx);
  assert.equal(firstFilled.activeDigit, givenDigit);

  // Second tap on the same filled cell deselects and clears highlight
  const secondFilled = resolveCellTap({
    index: givenIdx,
    selectedCell: firstFilled.selectedCell,
    activeDigit: firstFilled.activeDigit,
    cellValue: givenDigit,
    isGiven: true,
    inputMode: 'cell-first',
    notesMode: false,
  });
  assert.equal(secondFilled.action, 'deselect');
  assert.equal(secondFilled.selectedCell, null);
  assert.equal(secondFilled.activeDigit, null);

  // Highlights after deselection have zero crosshair and zero inverted digits
  const clearedHighlights = computeBoardHighlights({
    values: slot.values,
    givens: slot.givens,
    solution: slot.solution,
    selectedCell: secondFilled.selectedCell,
    activeDigit: secondFilled.activeDigit,
    settings: DEFAULT_SUDOKU_SETTINGS,
  });
  assert.equal(clearedHighlights.some((h) => h.isSelected), false);
  assert.equal(clearedHighlights.some((h) => h.isCrosshair), false);
  assert.equal(clearedHighlights.some((h) => h.isDigitInverted), false);

  // Empty cell also deselects on second tap
  const secondEmpty = resolveCellTap({
    index: emptyIdx,
    selectedCell: emptyIdx,
    activeDigit: null,
    cellValue: 0,
    isGiven: false,
    inputMode: 'cell-first',
    notesMode: false,
  });
  assert.equal(secondEmpty.action, 'deselect');
  assert.equal(secondEmpty.selectedCell, null);
});

test('selected digit stays active (never self-deselects) when inputting into blank cells, and Daily Challenge notes its difficulty', () => {
  const slot = createSudokuSlot('daily', { dailyDate: '2026-12-02' });
  const expectedTier = getDailyChallengeDifficulty('2026-12-02');
  assert.equal(slot.dailyDifficulty, expectedTier);
  assert.equal(
    formatSlotDifficultyLabel(slot),
    `Daily · ${DIFFICULTY_META[expectedTier].label}`
  );

  const emptyCells = slot.givens
    .map((v, i) => (v === 0 ? i : -1))
    .filter((i) => i !== -1);
  const blankA = emptyCells[0];
  const blankB = emptyCells[1];

  // Selecting digit 5 on numpad (digitLocked = true) then tapping blankA enters 5 and keeps 5 selected
  const enterA = resolveCellTap({
    index: blankA,
    selectedCell: null,
    activeDigit: 5,
    digitLocked: true,
    cellValue: 0,
    isGiven: false,
    inputMode: 'cell-first',
    notesMode: false,
  });
  assert.equal(enterA.action, 'enter-digit');
  assert.equal(enterA.activeDigit, 5);
  assert.equal(enterA.digitLocked, true);

  // Tapping blankB immediately after still enters 5 and keeps 5 selected
  const enterB = resolveCellTap({
    index: blankB,
    selectedCell: enterA.selectedCell,
    activeDigit: enterA.activeDigit,
    digitLocked: enterA.digitLocked,
    cellValue: 0,
    isGiven: false,
    inputMode: 'cell-first',
    notesMode: false,
  });
  assert.equal(enterB.action, 'enter-digit');
  assert.equal(enterB.activeDigit, 5);
  assert.equal(enterB.digitLocked, true);

  // Even in cell-first mode without digitLocked, tapping another blank cell preserves activeDigit
  const selectBlank = resolveCellTap({
    index: blankB,
    selectedCell: blankA,
    activeDigit: 7,
    digitLocked: false,
    cellValue: 0,
    isGiven: false,
    inputMode: 'cell-first',
    notesMode: false,
  });
  assert.equal(selectBlank.action, 'select');
  assert.equal(selectBlank.selectedCell, blankB);
  assert.equal(selectBlank.activeDigit, 7);
});

test('one keypad tap releases a placed digit, its cell and all highlights in either input mode', () => {
  const slot = createSudokuSlot('easy', { seed: 4242 });
  const index = slot.givens.findIndex((g,i) => !g && slot.solution[i] === 5);
  assert.ok(index >= 0);
  const filled = applyDigitEntry(slot, index, 5, DEFAULT_SUDOKU_SETTINGS);
  for (const inputMode of ['digit-first', 'cell-first'] as const) {
    for (const digitLocked of [true, false]) {
      const decision = resolveDigitTap({
        inputMode, digitLocked, digit: 5, activeDigit: 5, selectedCell: index,
        cellValue: 5, isGiven: false, notesMode: false,
      });
      assert.deepEqual(decision, {
        selectedCell: null, activeDigit: null, digitLocked: false, action: 'deselect',
      });
      const highlights = computeBoardHighlights({
        ...filled, ...decision, settings: DEFAULT_SUDOKU_SETTINGS,
      });
      assert.ok(highlights.every(h => !h.isSelected && !h.isDigitInverted &&
        !h.isCrosshair && h.highlightedNoteDigit === null));
      const next = resolveDigitTap({
        ...decision, inputMode, digit: 6, cellValue: 0, isGiven: false, notesMode: false,
      });
      assert.equal(next.action, 'select');
      assert.equal(next.activeDigit, 6);
      assert.equal(next.selectedCell, null);
    }
  }
  assert.equal(applyDigitEntry(filled, index, 5, DEFAULT_SUDOKU_SETTINGS), filled);
  assert.equal(applyUndo(filled).values[index], 0);
});

test('tapping the matching filled tile releases the selection without entering or removing it', () => {
  for (const inputMode of ['digit-first', 'cell-first'] as const) {
    for (const isGiven of [true, false]) {
      const params = {
        selectedCell: 15, activeDigit: 6, digitLocked: true,
        cellValue: 6, isGiven, inputMode, notesMode: false,
      };
      for (const index of [15, 21]) {
        assert.equal(resolveCellTap({...params, index}).action, 'deselect');
      }
      assert.equal(resolveDigitTap({...params, activeDigit: null, digit: 6}).action, 'deselect');
    }
  }
});

test('an empty Cell First target still accepts a highlighted number and toggles notes', () => {
  const target = {
    inputMode: 'cell-first' as const, activeDigit: 7, digit: 7, selectedCell: 41,
    cellValue: 0, isGiven: false, digitLocked: false, notesMode: false,
  };
  assert.equal(resolveDigitTap(target).action, 'enter-digit');
  assert.equal(resolveDigitTap({...target, notesMode: true}).action, 'toggle-note');
  assert.equal(resolveDigitTap({...target, digitLocked: true}).action, 'deselect');
  assert.equal(resolveDigitTap({...target, cellValue: 7, digit: 3}).action, 'enter-digit');
  assert.equal(resolveDigitTap({...target, cellValue: 7, digitLocked: true, digit: 3}).action, 'select');
});
