import type {
  PlayableSudokuDifficulty,
  SudokuDifficulty,
  SudokuGameSlot,
  SudokuPersistedState,
  SudokuSettings,
  SudokuTimeRecord,
} from '../types/sudoku';
import {
  DIFFICULTY_META,
  PLAYABLE_DIFFICULTIES,
  formatSlotDifficultyLabel,
  generateSudokuPuzzle,
  getDailyChallengeDifficulty,
  getTodayDateKey,
  isBoardSolved,
} from './sudokuEngine';
import {
  DEFAULT_SUDOKU_THEME_ID,
  getSudokuTheme,
  isValidSudokuThemeId,
} from './sudokuThemes';

export const SUDOKU_STORAGE_KEY = 'sensu_sudoku_state_v1';
export const MAX_SUDOKU_SLOTS = 10;

export const DEFAULT_SUDOKU_SETTINGS: SudokuSettings = {
  themeId: DEFAULT_SUDOKU_THEME_ID,
  highlightCrosshair: true,
  highlightDigits: true,
  highlightNotes: true,
  highlightConflicts: true,
  highlightErrors: false,
  showRemainingCount: true,
  showTimer: true,
  circledLockedCells: false,
  doubleTapErase: false,
  holdToErase: false,
  autoClearNotes: true,
  autoPromoteSingles: false,
  inputMode: 'cell-first',
  boardWidthPct: 100,
  boardOffsetY: 0,
  boardOffsetX: 0,
};

export function createSudokuSlot(
  difficulty: SudokuDifficulty,
  options?: { seed?: number; dailyDate?: string; id?: string }
): SudokuGameSlot {
  const generated = generateSudokuPuzzle(difficulty, {
    seed: options?.seed,
    dailyDate: options?.dailyDate,
  });
  const now = Date.now();
  const initialValues = generated.givens.slice();
  const initialNotes = new Array<number>(81).fill(0);

  return {
    id: options?.id ?? `slot-${now}-${Math.floor(Math.random() * 100000)}`,
    difficulty: generated.difficulty,
    dailyDate: generated.dailyDate,
    dailyDifficulty: generated.dailyDifficulty,
    givens: generated.givens,
    solution: generated.solution,
    values: initialValues,
    notes: initialNotes,
    history: [
      {
        values: initialValues.slice(),
        notes: initialNotes.slice(),
      },
    ],
    historyIndex: 0,
    elapsedSeconds: 0,
    isCompleted: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function createInitialSudokuState(seed = 20261130): SudokuPersistedState {
  const firstSlot = createSudokuSlot('easy', { seed, id: 'slot-initial-easy' });
  return {
    activeSlotId: firstSlot.id,
    slots: [firstSlot],
    settings: { ...DEFAULT_SUDOKU_SETTINGS },
    completedDailyDates: [],
    times: [],
  };
}

export function getActiveSlot(state: SudokuPersistedState): SudokuGameSlot {
  return state.slots.find((s) => s.id === state.activeSlotId) ?? state.slots[0];
}

export function countFilledCells(values: ReadonlyArray<number>): number {
  let count = 0;
  for (let i = 0; i < 81; i++) {
    if (values[i] >= 1 && values[i] <= 9) count++;
  }
  return count;
}

export function formatSudokuTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function startNewBoardInSlots(
  state: SudokuPersistedState,
  difficulty: SudokuDifficulty,
  options?: { seed?: number; dailyDate?: string; replaceSlotId?: string }
): SudokuPersistedState {
  // If starting Daily Challenge and today's Daily slot already exists, focus it unless replacing
  if (difficulty === 'daily' && !options?.replaceSlotId) {
    const targetDate = options?.dailyDate ?? getTodayDateKey();
    const existingDaily = state.slots.find(
      (s) => s.difficulty === 'daily' && s.dailyDate === targetDate
    );
    if (existingDaily) {
      return {
        ...state,
        activeSlotId: existingDaily.id,
      };
    }
  }

  const newSlot = createSudokuSlot(difficulty, {
    seed: options?.seed,
    dailyDate: options?.dailyDate,
  });

  if (options?.replaceSlotId) {
    const nextSlots = state.slots.map((s) => (s.id === options.replaceSlotId ? newSlot : s));
    return {
      ...state,
      activeSlotId: newSlot.id,
      slots: nextSlots,
    };
  }

  if (state.slots.length < MAX_SUDOKU_SLOTS) {
    return {
      ...state,
      activeSlotId: newSlot.id,
      slots: [newSlot, ...state.slots],
    };
  }

  // At 10-slot cap: evict oldest completed slot first, otherwise oldest updated non-active slot
  const evictCandidates = state.slots.filter((s) => s.id !== state.activeSlotId);
  const completedOldest = evictCandidates
    .filter((s) => s.isCompleted)
    .sort((a, b) => a.updatedAt - b.updatedAt)[0];
  const oldestAny = evictCandidates.sort((a, b) => a.updatedAt - b.updatedAt)[0];
  const victimId = completedOldest?.id ?? oldestAny?.id ?? state.slots[state.slots.length - 1].id;

  return {
    ...state,
    activeSlotId: newSlot.id,
    slots: [newSlot, ...state.slots.filter((s) => s.id !== victimId)],
  };
}

export function switchActiveSlot(
  state: SudokuPersistedState,
  slotId: string
): SudokuPersistedState {
  if (!state.slots.some((s) => s.id === slotId)) return state;
  return {
    ...state,
    activeSlotId: slotId,
  };
}

export function deleteSlotById(
  state: SudokuPersistedState,
  slotId: string
): SudokuPersistedState {
  const remaining = state.slots.filter((s) => s.id !== slotId);
  if (remaining.length === 0) {
    const replacement = createSudokuSlot('medium');
    return {
      ...state,
      activeSlotId: replacement.id,
      slots: [replacement],
    };
  }
  const nextActiveId =
    state.activeSlotId === slotId ? remaining[0].id : state.activeSlotId;
  return {
    ...state,
    activeSlotId: nextActiveId,
    slots: remaining,
  };
}

export function countEnabledCoreAssists(settings: SudokuSettings): number {
  let count = 0;
  if (settings.highlightDigits) count++;
  if (settings.showRemainingCount) count++;
  if (settings.autoClearNotes) count++;
  return count;
}

export function deleteTimeRecord(
  state: SudokuPersistedState,
  recordId: string
): SudokuPersistedState {
  return {
    ...state,
    times: state.times.filter((t) => t.id !== recordId),
  };
}

export function updateActiveSlotInState(
  state: SudokuPersistedState,
  updater: (slot: SudokuGameSlot) => SudokuGameSlot
): SudokuPersistedState {
  let completedDailyDates = state.completedDailyDates;
  let times = state.times;
  const nextSlots = state.slots.map((slot) => {
    if (slot.id !== state.activeSlotId) return slot;
    const wasCompleted = slot.isCompleted;
    const updated = updater(slot);
    if (!wasCompleted && updated.isCompleted) {
      const record: SudokuTimeRecord = {
        id: `time-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        difficulty: updated.difficulty,
        elapsedSeconds: updated.elapsedSeconds,
        completedAt: Date.now(),
        assistsEnabledCount: countEnabledCoreAssists(state.settings),
        helpUsed: Boolean(updated.helpUsed),
      };
      times = [record, ...times].slice(0, 100);
    }
    if (
      updated.isCompleted &&
      updated.difficulty === 'daily' &&
      updated.dailyDate &&
      !completedDailyDates.includes(updated.dailyDate)
    ) {
      completedDailyDates = [...completedDailyDates, updated.dailyDate];
    }
    return updated;
  });

  return {
    ...state,
    slots: nextSlots,
    completedDailyDates,
    times,
  };
}

function isValidBoardArray(arr: unknown): arr is number[] {
  return Array.isArray(arr) && arr.length === 81 && arr.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function isValidDifficulty(val: unknown): val is SudokuDifficulty {
  return typeof val === 'string' && val in DIFFICULTY_META;
}

export function sanitizePersistedSudokuState(raw: unknown): SudokuPersistedState {
  if (!raw || typeof raw !== 'object') {
    return createInitialSudokuState();
  }

  const obj = raw as Partial<SudokuPersistedState>;
  const rawSettings = (obj.settings ?? {}) as Partial<SudokuSettings>;
  const settings: SudokuSettings = {
    themeId: isValidSudokuThemeId(rawSettings.themeId)
      ? rawSettings.themeId
      : DEFAULT_SUDOKU_SETTINGS.themeId,
    highlightCrosshair:
      typeof rawSettings.highlightCrosshair === 'boolean'
        ? rawSettings.highlightCrosshair
        : DEFAULT_SUDOKU_SETTINGS.highlightCrosshair,
    highlightDigits:
      typeof rawSettings.highlightDigits === 'boolean'
        ? rawSettings.highlightDigits
        : DEFAULT_SUDOKU_SETTINGS.highlightDigits,
    highlightNotes:
      typeof rawSettings.highlightNotes === 'boolean'
        ? rawSettings.highlightNotes
        : DEFAULT_SUDOKU_SETTINGS.highlightNotes,
    highlightConflicts:
      typeof rawSettings.highlightConflicts === 'boolean'
        ? rawSettings.highlightConflicts
        : DEFAULT_SUDOKU_SETTINGS.highlightConflicts,
    highlightErrors:
      typeof rawSettings.highlightErrors === 'boolean'
        ? rawSettings.highlightErrors
        : DEFAULT_SUDOKU_SETTINGS.highlightErrors,
    showRemainingCount:
      typeof rawSettings.showRemainingCount === 'boolean'
        ? rawSettings.showRemainingCount
        : DEFAULT_SUDOKU_SETTINGS.showRemainingCount,
    showTimer:
      typeof rawSettings.showTimer === 'boolean'
        ? rawSettings.showTimer
        : DEFAULT_SUDOKU_SETTINGS.showTimer,
    circledLockedCells:
      typeof rawSettings.circledLockedCells === 'boolean'
        ? rawSettings.circledLockedCells
        : DEFAULT_SUDOKU_SETTINGS.circledLockedCells,
    doubleTapErase:
      typeof rawSettings.doubleTapErase === 'boolean'
        ? rawSettings.doubleTapErase
        : DEFAULT_SUDOKU_SETTINGS.doubleTapErase,
    holdToErase:
      typeof rawSettings.holdToErase === 'boolean'
        ? rawSettings.holdToErase
        : DEFAULT_SUDOKU_SETTINGS.holdToErase,
    autoClearNotes:
      typeof rawSettings.autoClearNotes === 'boolean'
        ? rawSettings.autoClearNotes
        : DEFAULT_SUDOKU_SETTINGS.autoClearNotes,
    autoPromoteSingles:
      typeof rawSettings.autoPromoteSingles === 'boolean'
        ? rawSettings.autoPromoteSingles
        : DEFAULT_SUDOKU_SETTINGS.autoPromoteSingles,
    inputMode:
      rawSettings.inputMode === 'digit-first' || rawSettings.inputMode === 'cell-first'
        ? rawSettings.inputMode
        : DEFAULT_SUDOKU_SETTINGS.inputMode,
    boardWidthPct:
      typeof rawSettings.boardWidthPct === 'number' && Number.isFinite(rawSettings.boardWidthPct)
        ? Math.max(76, Math.min(100, Math.round(rawSettings.boardWidthPct)))
        : DEFAULT_SUDOKU_SETTINGS.boardWidthPct,
    boardOffsetY:
      typeof rawSettings.boardOffsetY === 'number' && Number.isFinite(rawSettings.boardOffsetY)
        ? Math.max(-24, Math.min(24, Math.round(rawSettings.boardOffsetY)))
        : DEFAULT_SUDOKU_SETTINGS.boardOffsetY,
    boardOffsetX:
      typeof rawSettings.boardOffsetX === 'number' && Number.isFinite(rawSettings.boardOffsetX)
        ? Math.max(-20, Math.min(20, Math.round(rawSettings.boardOffsetX)))
        : DEFAULT_SUDOKU_SETTINGS.boardOffsetX,
  };

  const validSlots: SudokuGameSlot[] = [];
  if (Array.isArray(obj.slots)) {
    for (const candidate of obj.slots.slice(0, MAX_SUDOKU_SLOTS)) {
      if (!candidate || typeof candidate !== 'object') continue;
      const s = candidate as Partial<SudokuGameSlot>;
      if (
        typeof s.id !== 'string' ||
        !isValidDifficulty(s.difficulty) ||
        !isValidBoardArray(s.givens) ||
        !isValidBoardArray(s.solution) ||
        !isValidBoardArray(s.values) ||
        !isValidBoardArray(s.notes)
      ) {
        continue;
      }

      const history =
        Array.isArray(s.history) && s.history.length > 0
          ? s.history.filter(
              (h) => h && isValidBoardArray(h.values) && isValidBoardArray(h.notes)
            )
          : [{ values: s.values.slice(), notes: s.notes.slice() }];

      const historyIndex = Math.max(
        0,
        Math.min(history.length - 1, typeof s.historyIndex === 'number' ? s.historyIndex : history.length - 1)
      );

      const resolvedDailyDate = typeof s.dailyDate === 'string' ? s.dailyDate : undefined;
      const isValidPlayable = (val: unknown): val is PlayableSudokuDifficulty =>
        typeof val === 'string' && PLAYABLE_DIFFICULTIES.includes(val as PlayableSudokuDifficulty);
      const resolvedDailyDifficulty =
        s.difficulty === 'daily'
          ? isValidPlayable(s.dailyDifficulty)
            ? s.dailyDifficulty
            : getDailyChallengeDifficulty(resolvedDailyDate ?? getTodayDateKey())
          : undefined;

      validSlots.push({
        id: s.id,
        difficulty: s.difficulty,
        dailyDate: resolvedDailyDate,
        dailyDifficulty: resolvedDailyDifficulty,
        givens: s.givens.slice(),
        solution: s.solution.slice(),
        values: s.values.slice(),
        notes: s.notes.slice(),
        history,
        historyIndex,
        elapsedSeconds:
          typeof s.elapsedSeconds === 'number' && Number.isFinite(s.elapsedSeconds)
            ? Math.max(0, Math.floor(s.elapsedSeconds))
            : 0,
        isCompleted: isBoardSolved(s.values, s.solution),
        createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
        updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
      });
    }
  }

  if (validSlots.length === 0) {
    const initial = createInitialSudokuState();
    return {
      ...initial,
      settings,
    };
  }

  const activeSlotId =
    typeof obj.activeSlotId === 'string' && validSlots.some((s) => s.id === obj.activeSlotId)
      ? obj.activeSlotId
      : validSlots[0].id;

  const completedDailyDates = Array.isArray(obj.completedDailyDates)
    ? obj.completedDailyDates.filter((d): d is string => typeof d === 'string')
    : [];

  const validTimes: SudokuTimeRecord[] = [];
  if (Array.isArray(obj.times)) {
    for (const item of obj.times.slice(0, 100)) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Partial<SudokuTimeRecord>;
      if (
        typeof r.id === 'string' &&
        isValidDifficulty(r.difficulty) &&
        typeof r.elapsedSeconds === 'number' &&
        Number.isFinite(r.elapsedSeconds) &&
        typeof r.completedAt === 'number'
      ) {
        validTimes.push({
          id: r.id,
          difficulty: r.difficulty,
          elapsedSeconds: Math.max(0, Math.floor(r.elapsedSeconds)),
          completedAt: r.completedAt,
          assistsEnabledCount:
            typeof r.assistsEnabledCount === 'number'
              ? Math.max(0, Math.min(3, Math.round(r.assistsEnabledCount)))
              : 3,
          helpUsed: Boolean(r.helpUsed),
        });
      }
    }
  }

  return {
    activeSlotId,
    slots: validSlots,
    settings,
    completedDailyDates,
    times: validTimes,
  };
}

export function loadSudokuState(): SudokuPersistedState {
  if (typeof window === 'undefined') return createInitialSudokuState();
  try {
    const raw = window.localStorage.getItem(SUDOKU_STORAGE_KEY);
    if (!raw) return createInitialSudokuState();
    return sanitizePersistedSudokuState(JSON.parse(raw));
  } catch {
    return createInitialSudokuState();
  }
}

export function saveSudokuState(state: SudokuPersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SUDOKU_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export interface SudokuHomeSummary {
  difficultyLabel: string;
  filledCount: number;
  slotCount: number;
  isLightTheme: boolean;
}

export function getSudokuHomeSummary(): SudokuHomeSummary {
  if (typeof window === 'undefined') {
    return { difficultyLabel: 'Easy', filledCount: 42, slotCount: 1, isLightTheme: false };
  }
  try {
    const raw = window.localStorage.getItem(SUDOKU_STORAGE_KEY);
    if (!raw) {
      return { difficultyLabel: 'Easy', filledCount: 42, slotCount: 1, isLightTheme: false };
    }
    const parsed = sanitizePersistedSudokuState(JSON.parse(raw));
    const slot = getActiveSlot(parsed);
    const difficultyLabel = formatSlotDifficultyLabel(slot);
    return {
      difficultyLabel,
      filledCount: countFilledCells(slot.values),
      slotCount: parsed.slots.length,
      isLightTheme: getSudokuTheme(parsed.settings.themeId).isLight,
    };
  } catch {
    return { difficultyLabel: 'Easy', filledCount: 42, slotCount: 1, isLightTheme: false };
  }
}
