import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SUDOKU_THEME_ID,
  SUDOKU_THEMES,
  formatCleanDuration,
  getSudokuTheme,
  isValidSudokuThemeId,
} from './sudokuThemes';

test('SUDOKU_THEMES provides dark, light, and AMOLED palettes with valid lookups', () => {
  assert.ok(SUDOKU_THEMES.length >= 12);
  assert.ok(SUDOKU_THEMES.some((t) => t.isLight));
  assert.ok(SUDOKU_THEMES.some((t) => !t.isLight && t.bg === '#000000'));
  assert.equal(getSudokuTheme(DEFAULT_SUDOKU_THEME_ID).id, DEFAULT_SUDOKU_THEME_ID);
  assert.equal(isValidSudokuThemeId('ember-dark'), true);
  assert.equal(isValidSudokuThemeId('not-a-theme'), false);
  // Fallback returns default theme safely
  assert.equal(getSudokuTheme(undefined).id, DEFAULT_SUDOKU_THEME_ID);
});

test('formatCleanDuration formats seconds cleanly as 0S, 52S, 1M 27S, and 1H 04M', () => {
  assert.equal(formatCleanDuration(0), '0S');
  assert.equal(formatCleanDuration(52), '52S');
  assert.equal(formatCleanDuration(87), '1M 27S');
  assert.equal(formatCleanDuration(150), '2M 30S');
  assert.equal(formatCleanDuration(3840), '1H 04M');
});
