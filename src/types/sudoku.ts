import type { SudokuThemeId } from '../utils/sudokuThemes';

export type PlayableSudokuDifficulty =
  | 'easy'
  | 'medium'
  | 'difficult'
  | 'hard'
  | 'evil'
  | 'diabolical';

export type SudokuDifficulty = PlayableSudokuDifficulty | 'daily';

export type SudokuInputMode = 'cell-first' | 'digit-first';

export interface SudokuSettings {
  themeId: SudokuThemeId;
  highlightCrosshair: boolean;
  highlightDigits: boolean;
  highlightNotes: boolean;
  highlightConflicts: boolean;
  highlightErrors: boolean;
  showRemainingCount: boolean;
  showTimer: boolean;
  circledLockedCells: boolean;
  doubleTapErase: boolean;
  holdToErase: boolean;
  autoClearNotes: boolean;
  autoPromoteSingles: boolean;
  inputMode: SudokuInputMode;
  /** Board width percentage (76..100) for one-handed reach */
  boardWidthPct: number;
  /** Vertical board offset (-24..24 px) */
  boardOffsetY: number;
  /** Horizontal board offset (-20..20 px) */
  boardOffsetX: number;
}

export interface SudokuBoardSnapshot {
  /** 81 cells: 0 for empty, 1..9 for placed digit */
  values: number[];
  /** 81 cells: 9-bit bitmask where bit (d - 1) represents candidate digit d (1..9) */
  notes: number[];
}

export interface SudokuGameSlot {
  id: string;
  difficulty: SudokuDifficulty;
  dailyDate?: string;
  dailyDifficulty?: PlayableSudokuDifficulty;
  givens: number[];
  solution: number[];
  values: number[];
  notes: number[];
  history: SudokuBoardSnapshot[];
  historyIndex: number;
  elapsedSeconds: number;
  isCompleted: boolean;
  helpUsed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SudokuTimeRecord {
  id: string;
  difficulty: SudokuDifficulty;
  elapsedSeconds: number;
  completedAt: number;
  assistsEnabledCount: number;
  helpUsed: boolean;
}

export interface SudokuPersistedState {
  activeSlotId: string;
  slots: SudokuGameSlot[];
  settings: SudokuSettings;
  completedDailyDates: string[];
  times: SudokuTimeRecord[];
}

export interface CellHighlightState {
  isSelected: boolean;
  isCrosshair: boolean;
  isDigitInverted: boolean;
  isConflict: boolean;
  isError: boolean;
  highlightedNoteDigit: number | null;
}
