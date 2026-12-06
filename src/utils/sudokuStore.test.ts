import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SUDOKU_SLOTS,
  createInitialSudokuState,
  deleteSlotById,
  deleteTimeRecord,
  formatSudokuTimer,
  getActiveSlot,
  sanitizePersistedSudokuState,
  startNewBoardInSlots,
  switchActiveSlot,
  updateActiveSlotInState,
} from './sudokuStore';
import { applyDigitEntry } from './sudokuEngine';

test('multi-slot save system manages up to 10 concurrent boards and preserves progress across switches', () => {
  let state = createInitialSudokuState(101);
  assert.equal(state.slots.length, 1);

  const firstId = state.activeSlotId;
  const firstEmpty = getActiveSlot(state).givens.findIndex((v) => v === 0);
  const firstExpected = getActiveSlot(state).solution[firstEmpty];

  // Make a move in slot 1
  state = updateActiveSlotInState(state, (slot) =>
    applyDigitEntry(slot, firstEmpty, firstExpected, state.settings)
  );

  // Add 9 more boards to reach the 10-slot cap
  for (let i = 0; i < 9; i++) {
    state = startNewBoardInSlots(state, i % 2 === 0 ? 'hard' : 'evil', { seed: 500 + i });
  }
  assert.equal(state.slots.length, MAX_SUDOKU_SLOTS);

  // Adding an 11th board keeps the slot count capped at 10
  state = startNewBoardInSlots(state, 'diabolical', { seed: 999 });
  assert.equal(state.slots.length, MAX_SUDOKU_SLOTS);

  // Switch back to first slot and verify its move is intact
  if (state.slots.some((s) => s.id === firstId)) {
    state = switchActiveSlot(state, firstId);
    assert.equal(getActiveSlot(state).values[firstEmpty], firstExpected);
  }

  // Deleting the last remaining slot automatically spawns a fresh playable board
  let single = createInitialSudokuState(202);
  single = deleteSlotById(single, single.activeSlotId);
  assert.equal(single.slots.length, 1);
  assert.ok(getActiveSlot(single).id.length > 0);
});

test('Daily Challenge deduplicates same-day board and sanitizePersistedSudokuState recovers cleanly', () => {
  let state = createInitialSudokuState(303);
  state = startNewBoardInSlots(state, 'daily', { dailyDate: '2026-11-30' });
  const dailySlotId = state.activeSlotId;
  const countAfterFirst = state.slots.length;

  // Starting today's daily again switches to existing slot instead of creating a duplicate
  state = startNewBoardInSlots(state, 'daily', { dailyDate: '2026-11-30' });
  assert.equal(state.slots.length, countAfterFirst);
  assert.equal(state.activeSlotId, dailySlotId);

  // Sanitization preserves valid state and recovers from malformed input
  const roundTripped = sanitizePersistedSudokuState(JSON.parse(JSON.stringify(state)));
  assert.equal(roundTripped.slots.length, state.slots.length);
  assert.equal(roundTripped.activeSlotId, dailySlotId);

  const recovered = sanitizePersistedSudokuState({ slots: 'broken', settings: null });
  assert.equal(recovered.slots.length, 1);
  assert.equal(recovered.settings.highlightDigits, true);
  assert.equal(recovered.settings.highlightErrors, false);

  assert.equal(formatSudokuTimer(0), '00:00');
  assert.equal(formatSudokuTimer(125), '02:05');
  assert.equal(formatSudokuTimer(3661), '1:01:01');
});

test('completing a board records a time entry and sanitization clamps layout & theme settings', () => {
  let state = createInitialSudokuState(404);
  state = updateActiveSlotInState(state, (slot) => ({
    ...slot,
    elapsedSeconds: 87,
    values: slot.solution.slice(),
    isCompleted: true,
  }));
  assert.equal(state.times.length, 1);
  assert.equal(state.times[0].elapsedSeconds, 87);
  assert.equal(state.times[0].difficulty, 'easy');

  const recordId = state.times[0].id;
  state = deleteTimeRecord(state, recordId);
  assert.equal(state.times.length, 0);

  const clamped = sanitizePersistedSudokuState({
    ...state,
    settings: {
      ...state.settings,
      themeId: 'invalid-theme',
      boardWidthPct: 20,
      boardOffsetY: 999,
      boardOffsetX: -999,
    },
  });
  assert.equal(clamped.settings.themeId, 'periwinkle-dark');
  assert.equal(clamped.settings.boardWidthPct, 76);
  assert.equal(clamped.settings.boardOffsetY, 24);
  assert.equal(clamped.settings.boardOffsetX, -20);
});
