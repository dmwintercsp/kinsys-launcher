import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Delete,
  Eraser,
  Layers,
  Lightbulb,
  List,
  Pencil,
  RotateCcw,
  RotateCw,
  Settings,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  SudokuDifficulty,
  SudokuPersistedState,
  SudokuSettings,
} from '../../types/sudoku';
import {
  DIFFICULTY_META,
  PLAYABLE_DIFFICULTIES,
  applyAutoCandidates,
  applyClearAllNotes,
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
  computeDigitCounts,
  formatSlotDifficultyLabel,
  getDailyChallengeDifficulty,
  hasNote,
  resolveCellTap,
  resolveDigitTap,
} from '../../utils/sudokuEngine';
import {
  countFilledCells,
  deleteSlotById,
  deleteTimeRecord,
  getActiveSlot,
  loadSudokuState,
  saveSudokuState,
  startNewBoardInSlots,
  switchActiveSlot,
  updateActiveSlotInState,
} from '../../utils/sudokuStore';
import {
  formatCleanDuration,
  getSudokuTheme,
  type SudokuThemeId,
} from '../../utils/sudokuThemes';
import { triggerTactileFeedback } from '../../utils/haptics';
import { SudokuThemeTray, SudokuThemeTrigger } from './SudokuThemeBar';
import {
  SudokuBoardsScreen,
  SudokuLayoutDock,
  SudokuSettingsScreen,
  SudokuTimesScreen,
  type SettingsTab,
} from './SudokuSubScreens';

type SudokuView = 'home' | 'play' | 'settings' | 'layout' | 'times' | 'boards';

const HOME_DIFFICULTIES: SudokuDifficulty[] = [...PLAYABLE_DIFFICULTIES, 'daily'];

interface SudokuCleanAppProps {
  hapticsEnabled: boolean;
  onCloseHome: () => void;
  onThemeLightChange?: (isLight: boolean) => void;
}

export function SudokuCleanApp({
  hapticsEnabled,
  onCloseHome,
  onThemeLightChange,
}: SudokuCleanAppProps) {
  const [state, setState] = useState<SudokuPersistedState>(loadSudokuState);
  const [view, setView] = useState<SudokuView>('home');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('assists');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpersOpen, setHelpersOpen] = useState(false);
  const [notesMode, setNotesMode] = useState(false);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [activeDigit, setActiveDigit] = useState<number | null>(null);
  const [digitLocked, setDigitLocked] = useState(false);
  const [confirmNewGameOpen, setConfirmNewGameOpen] = useState(false);

  const activeSlot = useMemo(() => getActiveSlot(state), [state]);
  const todayDailyTier = useMemo(() => getDailyChallengeDifficulty(), []);
  const [selectedHomeDifficulty, setSelectedHomeDifficulty] = useState<SudokuDifficulty>(
    activeSlot.difficulty
  );

  // Draft values when tuning Board Reach live at bottom of Play view
  const [layoutDraft, setLayoutDraft] = useState({
    boardWidthPct: state.settings.boardWidthPct,
    boardOffsetY: state.settings.boardOffsetY,
    boardOffsetX: state.settings.boardOffsetX,
  });

  // Double-tap & hold-to-erase refs
  const lastTapRef = useRef<{ index: number; time: number } | null>(null);
  const holdEraseTimerRef = useRef<number | null>(null);
  const holdEraseTriggeredRef = useRef(false);

  const theme = useMemo(() => getSudokuTheme(state.settings.themeId), [state.settings.themeId]);

  useEffect(() => {
    saveSudokuState(state);
  }, [state]);

  useEffect(() => {
    onThemeLightChange?.(theme.isLight);
  }, [theme.isLight, onThemeLightChange]);

  // Quiet 1-second timer runs only while actively playing on the board
  useEffect(() => {
    if (view !== 'play' || activeSlot.isCompleted) return;
    const id = window.setInterval(() => {
      setState((prev) =>
        updateActiveSlotInState(prev, (slot) =>
          slot.isCompleted ? slot : { ...slot, elapsedSeconds: slot.elapsedSeconds + 1 }
        )
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [view, activeSlot.isCompleted, activeSlot.id]);

  useEffect(() => {
    return () => {
      if (holdEraseTimerRef.current !== null) {
        window.clearTimeout(holdEraseTimerRef.current);
      }
    };
  }, []);

  const highlights = useMemo(
    () =>
      computeBoardHighlights({
        values: activeSlot.values,
        givens: activeSlot.givens,
        solution: activeSlot.solution,
        selectedCell,
        activeDigit,
        settings: state.settings,
      }),
    [
      activeSlot.values,
      activeSlot.givens,
      activeSlot.solution,
      selectedCell,
      activeDigit,
      state.settings,
    ]
  );

  const rawConflicts = useMemo(() => computeConflicts(activeSlot.values), [activeSlot.values]);
  const digitCounts = useMemo(() => computeDigitCounts(activeSlot.values), [activeSlot.values]);
  const activeFilledCount = useMemo(() => countFilledCells(activeSlot.values), [activeSlot.values]);

  const effectiveActiveDigit =
    activeDigit ??
    (selectedCell !== null && activeSlot.values[selectedCell] !== 0
      ? activeSlot.values[selectedCell]
      : null);

  const isDigitCompleted = useCallback(
    (digit: number): boolean => {
      if (digitCounts[digit] < 9) return false;
      for (let i = 0; i < 81; i++) {
        if (activeSlot.values[i] === digit && rawConflicts[i]) return false;
      }
      return true;
    },
    [activeSlot.values, digitCounts, rawConflicts]
  );

  const handleUpdateSettings = useCallback((patch: Partial<SudokuSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleSelectTheme = useCallback(
    (themeId: SudokuThemeId) => {
      triggerTactileFeedback('tick', hapticsEnabled);
      handleUpdateSettings({ themeId });
    },
    [handleUpdateSettings, hapticsEnabled]
  );

  const handleClearCellAt = useCallback(
    (index: number) => {
      if (activeSlot.isCompleted) return;
      if (activeSlot.givens[index] !== 0) return;
      if (activeSlot.values[index] === 0 && activeSlot.notes[index] === 0) return;
      triggerTactileFeedback('tick', hapticsEnabled);
      setState((prev) => updateActiveSlotInState(prev, (slot) => applyClearCell(slot, index)));
      if (state.settings.inputMode === 'cell-first') {
        setActiveDigit(null);
        setDigitLocked(false);
      }
    },
    [
      activeSlot.givens,
      activeSlot.isCompleted,
      activeSlot.notes,
      activeSlot.values,
      hapticsEnabled,
      state.settings.inputMode,
    ]
  );

  const handleCellTap = useCallback(
    (index: number) => {
      if (activeSlot.isCompleted || view === 'layout') return;
      setHelpersOpen(false);
      if (holdEraseTriggeredRef.current) {
        holdEraseTriggeredRef.current = false;
        return;
      }

      const val = activeSlot.values[index];
      const isGiven = activeSlot.givens[index] !== 0;

      // Optional Double-Tap Erase for non-given filled cells
      const now = Date.now();
      if (
        state.settings.doubleTapErase &&
        !isGiven &&
        val !== 0 &&
        lastTapRef.current &&
        lastTapRef.current.index === index &&
        now - lastTapRef.current.time < 340
      ) {
        lastTapRef.current = null;
        handleClearCellAt(index);
        return;
      }
      lastTapRef.current = val !== 0 ? { index, time: now } : null;

      const decision = resolveCellTap({
        index,
        selectedCell,
        activeDigit,
        digitLocked,
        cellValue: val,
        isGiven,
        inputMode: state.settings.inputMode,
        notesMode,
      });

      setSelectedCell(decision.selectedCell);
      setActiveDigit(decision.activeDigit);
      setDigitLocked(decision.digitLocked);

      if (decision.action === 'toggle-note' && activeDigit !== null) {
        triggerTactileFeedback('tick', hapticsEnabled);
        setState((prev) =>
          updateActiveSlotInState(prev, (slot) =>
            applyNoteToggle(slot, index, activeDigit, prev.settings)
          )
        );
        return;
      }

      if (decision.action === 'enter-digit' && activeDigit !== null) {
        triggerTactileFeedback('confirm', hapticsEnabled);
        setState((prev) =>
          updateActiveSlotInState(prev, (slot) =>
            applyDigitEntry(slot, index, activeDigit, prev.settings)
          )
        );
        return;
      }

      triggerTactileFeedback('tick', hapticsEnabled);
    },
    [
      activeDigit,
      activeSlot.givens,
      activeSlot.isCompleted,
      activeSlot.values,
      digitLocked,
      handleClearCellAt,
      hapticsEnabled,
      notesMode,
      selectedCell,
      state.settings.doubleTapErase,
      state.settings.inputMode,
      view,
    ]
  );

  const handleCellPointerDown = useCallback(
    (index: number) => {
      if (!state.settings.holdToErase || activeSlot.isCompleted || view === 'layout') return;
      if (activeSlot.givens[index] !== 0) return;
      if (activeSlot.values[index] === 0 && activeSlot.notes[index] === 0) return;

      if (holdEraseTimerRef.current !== null) {
        window.clearTimeout(holdEraseTimerRef.current);
      }
      holdEraseTriggeredRef.current = false;
      holdEraseTimerRef.current = window.setTimeout(() => {
        holdEraseTriggeredRef.current = true;
        handleClearCellAt(index);
      }, 420);
    },
    [
      activeSlot.givens,
      activeSlot.isCompleted,
      activeSlot.notes,
      activeSlot.values,
      handleClearCellAt,
      state.settings.holdToErase,
      view,
    ]
  );

  const cancelHoldErase = useCallback(() => {
    if (holdEraseTimerRef.current !== null) {
      window.clearTimeout(holdEraseTimerRef.current);
      holdEraseTimerRef.current = null;
    }
  }, []);

  const handleDigitTap = useCallback(
    (digit: number) => {
      if (activeSlot.isCompleted) return;
      setHelpersOpen(false);

      lastTapRef.current = null;
      const decision = resolveDigitTap({
        digit, selectedCell, activeDigit, digitLocked, notesMode,
        inputMode: state.settings.inputMode,
        cellValue: selectedCell === null ? 0 : activeSlot.values[selectedCell],
        isGiven: selectedCell !== null && activeSlot.givens[selectedCell] !== 0,
      });
      setSelectedCell(decision.selectedCell);
      setActiveDigit(decision.activeDigit);
      setDigitLocked(decision.digitLocked);
      if (selectedCell === null || decision.action === 'select' || decision.action === 'deselect') {
        triggerTactileFeedback('tick', hapticsEnabled);
        return;
      }

      if (decision.action === 'toggle-note') {
        triggerTactileFeedback('tick', hapticsEnabled);
        setState((prev) =>
          updateActiveSlotInState(prev, (slot) =>
            applyNoteToggle(slot, selectedCell, digit, prev.settings)
          )
        );
      } else {
        triggerTactileFeedback('confirm', hapticsEnabled);
        setState((prev) =>
          updateActiveSlotInState(prev, (slot) =>
            applyDigitEntry(slot, selectedCell, digit, prev.settings)
          )
        );
      }
    },
    [
      activeDigit,
      activeSlot.givens,
      activeSlot.values,
      activeSlot.isCompleted,
      digitLocked,
      hapticsEnabled,
      notesMode,
      selectedCell,
      state.settings.inputMode,
    ]
  );

  const handleClearSelected = useCallback(() => {
    setHelpersOpen(false);
    if (selectedCell === null) return;
    handleClearCellAt(selectedCell);
  }, [handleClearCellAt, selectedCell]);

  const handleUndo = useCallback(() => {
    setHelpersOpen(false);
    if (!canUndo(activeSlot)) return;
    triggerTactileFeedback('tick', hapticsEnabled);
    setState((prev) => updateActiveSlotInState(prev, applyUndo));
  }, [activeSlot, hapticsEnabled]);

  const handleRedo = useCallback(() => {
    setHelpersOpen(false);
    if (!canRedo(activeSlot)) return;
    triggerTactileFeedback('tick', hapticsEnabled);
    setState((prev) => updateActiveSlotInState(prev, applyRedo));
  }, [activeSlot, hapticsEnabled]);

  const handleToggleNotes = useCallback(() => {
    setHelpersOpen(false);
    triggerTactileFeedback('tick', hapticsEnabled);
    setNotesMode((prev) => !prev);
  }, [hapticsEnabled]);

  const handleRevealHint = useCallback(() => {
    setHelpersOpen(false);
    if (activeSlot.isCompleted) return;
    let target =
      selectedCell !== null &&
      activeSlot.givens[selectedCell] === 0 &&
      activeSlot.values[selectedCell] !== activeSlot.solution[selectedCell]
        ? selectedCell
        : -1;
    if (target === -1) {
      target = activeSlot.values.findIndex((v, idx) => v !== activeSlot.solution[idx]);
    }
    if (target === -1) return;
    const digit = activeSlot.solution[target];
    setSelectedCell(target);
    setActiveDigit(digit);
    triggerTactileFeedback('confirm', hapticsEnabled);
    setState((prev) =>
      updateActiveSlotInState(prev, (slot) => ({
        ...applyDigitEntry(slot, target, digit, prev.settings),
        helpUsed: true,
      }))
    );
  }, [
    activeSlot.givens,
    activeSlot.isCompleted,
    activeSlot.solution,
    activeSlot.values,
    hapticsEnabled,
    selectedCell,
  ]);

  const startFreshBoard = useCallback((difficulty: SudokuDifficulty) => {
    setState((prev) => startNewBoardInSlots(prev, difficulty));
    setSelectedCell(null);
    setActiveDigit(null);
    setDigitLocked(false);
    setNotesMode(false);
    setHelpersOpen(false);
    setConfirmNewGameOpen(false);
    setView('play');
  }, []);

  const handleNewGameClick = useCallback(() => {
    triggerTactileFeedback('tick', hapticsEnabled);
    if (!activeSlot.isCompleted && activeSlot.historyIndex > 0) {
      setConfirmNewGameOpen(true);
      return;
    }
    startFreshBoard(selectedHomeDifficulty);
  }, [
    activeSlot.historyIndex,
    activeSlot.isCompleted,
    hapticsEnabled,
    selectedHomeDifficulty,
    startFreshBoard,
  ]);

  const handleOpenLayoutDock = useCallback(() => {
    triggerTactileFeedback('tick', hapticsEnabled);
    setLayoutDraft({
      boardWidthPct: state.settings.boardWidthPct,
      boardOffsetY: state.settings.boardOffsetY,
      boardOffsetX: state.settings.boardOffsetX,
    });
    setPaletteOpen(false);
    setView('layout');
  }, [
    hapticsEnabled,
    state.settings.boardOffsetX,
    state.settings.boardOffsetY,
    state.settings.boardWidthPct,
  ]);

  const handleBackNav = useCallback(() => {
    triggerTactileFeedback('tick', hapticsEnabled);
    setPaletteOpen(false);
    setHelpersOpen(false);
    if (view === 'home') {
      onCloseHome();
    } else if (view === 'layout') {
      setView('settings');
    } else {
      setView('home');
    }
  }, [hapticsEnabled, onCloseHome, view]);

  // Desktop keyboard support while on the play board
  useEffect(() => {
    if (view !== 'play') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        handleDigitTap(Number(e.key));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        handleClearSelected();
        return;
      }
      if (e.key.toLowerCase() === 'n' || e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handleToggleNotes();
        return;
      }
      if (e.key === 'Escape') {
        setSelectedCell(null);
        setActiveDigit(null);
        setDigitLocked(false);
        setHelpersOpen(false);
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        setSelectedCell((prev) => {
          const cur = prev ?? 40;
          const r = Math.floor(cur / 9);
          const c = cur % 9;
          const nr = e.key === 'ArrowUp' ? (r + 8) % 9 : e.key === 'ArrowDown' ? (r + 1) % 9 : r;
          const nc = e.key === 'ArrowLeft' ? (c + 8) % 9 : e.key === 'ArrowRight' ? (c + 1) % 9 : c;
          const nextIdx = nr * 9 + nc;
          const nextVal = activeSlot.values[nextIdx];
          if (state.settings.inputMode === 'cell-first' && nextVal !== 0) {
            setActiveDigit(nextVal);
          }
          return nextIdx;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeSlot.values,
    handleClearSelected,
    handleDigitTap,
    handleRedo,
    handleToggleNotes,
    handleUndo,
    state.settings.inputMode,
    view,
  ]);

  const effectiveWidthPct =
    view === 'layout' ? layoutDraft.boardWidthPct : state.settings.boardWidthPct;
  const effectiveOffsetY =
    view === 'layout' ? layoutDraft.boardOffsetY : state.settings.boardOffsetY;
  const effectiveOffsetX =
    view === 'layout' ? layoutDraft.boardOffsetX : state.settings.boardOffsetX;

  const undoAvailable = canUndo(activeSlot);
  const redoAvailable = canRedo(activeSlot);
  const clearAvailable =
    selectedCell !== null &&
    activeSlot.givens[selectedCell] === 0 &&
    (activeSlot.values[selectedCell] !== 0 || activeSlot.notes[selectedCell] !== 0);

  const activeTierLabel = formatSlotDifficultyLabel(activeSlot);

  return (
    <div
      className="home-page absolute inset-0 z-30 flex flex-col select-none transition-colors duration-200 overflow-hidden"
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
      }}
      role="application"
      aria-label="Sudoku"
      data-testid="sudoku-clean-app"
      data-view={view}
      data-theme={theme.id}
      data-input-mode={state.settings.inputMode}
      data-notes-mode={notesMode ? 'true' : 'false'}
      data-active-digit={effectiveActiveDigit ?? ''}
    >
      {/* Top Bar: Back Arrow · Unboxed Quiet Context · Duotone Swatch Trigger */}
      <header className="relative z-20 flex items-center justify-between gap-2 px-4 pt-9 pb-1 shrink-0 min-h-[72px]">
        <button
          type="button"
          onClick={handleBackNav}
          aria-label={view === 'home' ? 'Return to Kinto Launcher' : 'Go back'}
          data-testid="sudoku-back-btn"
          className="w-11 h-11 -ml-2 rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2"
          style={{
            color: theme.text,
            outlineColor: theme.accent,
          }}
        >
          <ArrowLeft size={20} strokeWidth={1.9} aria-hidden="true" />
        </button>

        <div className="flex-1 flex items-center justify-center min-w-0">
          {(view === 'play' || view === 'layout') && (
            <div
              className="flex items-center gap-2 text-[12px] font-medium tracking-wide"
              style={{ color: theme.textMuted }}
            >
              <span style={{ color: theme.text }}>{activeTierLabel}</span>
              {state.settings.showTimer && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className="font-mono tabular-nums"
                    data-testid="sudoku-timer"
                    aria-label={`Elapsed time ${formatCleanDuration(activeSlot.elapsedSeconds)}`}
                  >
                    {formatCleanDuration(activeSlot.elapsedSeconds)}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <SudokuThemeTrigger
          open={paletteOpen}
          activeTheme={theme}
          onToggleOpen={() => {
            triggerTactileFeedback('tick', hapticsEnabled);
            setPaletteOpen((prev) => !prev);
          }}
        />
      </header>

      {/* Expandable Floating Duotone Palette Tray */}
      <SudokuThemeTray
        open={paletteOpen}
        activeTheme={theme}
        onSelectTheme={handleSelectTheme}
      />

      {/* ==================================================================== */}
      {/* VIEW 1: KINTO ARCHITECTURAL HOME SCREEN                              */}
      {/* ==================================================================== */}
      {view === 'home' && (
        <div
          className="flex-1 flex flex-col justify-between px-6 pt-4 pb-3 min-h-0"
          data-testid="sudoku-home-screen"
        >
          {/* Editorial Top-Weighted Identity + Direct Difficulty Rail */}
          <div className="flex-1 flex flex-col justify-center space-y-7 max-w-[336px] w-full mx-auto">
            {/* Signature Kinto 3x3 Matrix Emblem (One Lit Accent Tile) + Poised Title */}
            <div className="space-y-4">
              <div
                aria-hidden="true"
                className="w-[52px] h-[52px] rounded-[14px] p-[8px] grid grid-cols-3 grid-rows-3 gap-[4px]"
                style={{
                  backgroundColor: theme.surface,
                  border: `1px solid ${theme.outline}`,
                }}
              >
                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((cell) => (
                  <span
                    key={cell}
                    className="rounded-[2.5px] transition-colors duration-200"
                    style={
                      cell === 4
                        ? { backgroundColor: theme.accent }
                        : {
                            backgroundColor: theme.text,
                            opacity: cell === 0 || cell === 2 || cell === 6 || cell === 8 ? 0.18 : 0.38,
                          }
                    }
                  />
                ))}
              </div>

              <div>
                <h1
                  className="font-display text-[32px] font-semibold tracking-[-0.03em] leading-none"
                  style={{ color: theme.text }}
                >
                  Sudoku
                </h1>
                <p
                  className="text-[12px] mt-2 tabular-nums"
                  style={{ color: theme.textMuted }}
                >
                  {activeTierLabel} · {activeFilledCount}/81 placed ·{' '}
                  {formatCleanDuration(activeSlot.elapsedSeconds)}
                </p>
              </div>
            </div>

            {/* Direct Difficulty Selector Rail */}
            <div className="space-y-2">
              <div
                role="radiogroup"
                aria-label="Select difficulty"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
              >
                {HOME_DIFFICULTIES.map((diff) => {
                  const selected = diff === selectedHomeDifficulty;
                  return (
                    <button
                      key={diff}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-testid={`sudoku-tier-${diff}`}
                      onClick={() => {
                        triggerTactileFeedback('tick', hapticsEnabled);
                        setSelectedHomeDifficulty(diff);
                      }}
                      className="px-3 py-2 rounded-[10px] text-[12px] font-medium shrink-0 whitespace-nowrap transition-colors"
                      style={
                        selected
                          ? {
                              backgroundColor: theme.surface,
                              color: theme.text,
                              border: `1px solid ${theme.accent}`,
                            }
                          : {
                              backgroundColor: 'transparent',
                              color: theme.textMuted,
                              border: `1px solid ${theme.cellLine}`,
                            }
                      }
                    >
                      {DIFFICULTY_META[diff].shortLabel}
                    </button>
                  );
                })}
              </div>
              <div
                className="text-[11px] pl-0.5"
                style={{ color: theme.textMuted }}
                data-testid="sudoku-tier-description"
              >
                {selectedHomeDifficulty === 'daily' ? (
                  <>
                    Today&apos;s Daily: {DIFFICULTY_META[todayDailyTier].label} · ~
                    {DIFFICULTY_META[todayDailyTier].targetClues} clues ·{' '}
                    {DIFFICULTY_META[todayDailyTier].description}
                  </>
                ) : (
                  <>
                    ~{DIFFICULTY_META[selectedHomeDifficulty].targetClues} clues ·{' '}
                    {DIFFICULTY_META[selectedHomeDifficulty].description}
                  </>
                )}
              </div>
            </div>

            {/* Asymmetric Action Hierarchy: 1 Dominant Accent CTA + 1 Quiet Tonal Secondary */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  triggerTactileFeedback('confirm', hapticsEnabled);
                  setView('play');
                }}
                data-testid="sudoku-resume-btn"
                className="w-full h-[52px] px-5 rounded-[16px] flex items-center justify-between text-[14px] font-semibold transition-transform active:scale-[0.98] focus-visible:outline-2"
                style={{
                  backgroundColor: theme.accent,
                  color: theme.onAccent,
                  outlineColor: theme.accent,
                }}
              >
                <span>Resume Board</span>
                <span className="text-[12px] font-mono tabular-nums opacity-80">
                  {activeFilledCount}/81
                </span>
              </button>

              <button
                type="button"
                onClick={handleNewGameClick}
                data-testid="sudoku-new-game-btn"
                className="w-full h-[48px] px-5 rounded-[16px] flex items-center justify-between text-[13px] font-medium transition-transform active:scale-[0.98] focus-visible:outline-2"
                style={{
                  backgroundColor: theme.surface,
                  color: theme.text,
                  border: `1px solid ${theme.cellLine}`,
                  outlineColor: theme.accent,
                }}
              >
                <span>
                  {selectedHomeDifficulty === 'daily'
                    ? `Daily Challenge · ${DIFFICULTY_META[todayDailyTier].label}`
                    : `New ${DIFFICULTY_META[selectedHomeDifficulty].label} Board`}
                </span>
                <span className="text-[11px]" style={{ color: theme.textMuted }}>
                  {selectedHomeDifficulty === 'daily' ? 'Today' : 'Fresh'}
                </span>
              </button>
            </div>
          </div>

          {/* Bottom Hairline Utility Navigation */}
          <div
            className="grid grid-cols-4 pt-3 pb-1 border-t max-w-[336px] w-full mx-auto"
            style={{ borderColor: theme.cellLine }}
          >
            <button
              type="button"
              onClick={() => {
                triggerTactileFeedback('tick', hapticsEnabled);
                setPaletteOpen(false);
                setView('settings');
              }}
              data-testid="sudoku-nav-settings"
              className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-opacity active:opacity-70"
              style={{ color: theme.text }}
            >
              <Settings size={17} strokeWidth={1.8} aria-hidden="true" />
              <span className="text-[10px] font-medium" style={{ color: theme.textMuted }}>
                Prefs
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerTactileFeedback('tick', hapticsEnabled);
                setPaletteOpen(false);
                setView('boards');
              }}
              data-testid="sudoku-nav-boards"
              className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-opacity active:opacity-70"
              style={{ color: theme.text }}
            >
              <Layers size={17} strokeWidth={1.8} aria-hidden="true" />
              <span className="text-[10px] font-medium" style={{ color: theme.textMuted }}>
                Boards
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerTactileFeedback('tick', hapticsEnabled);
                setPaletteOpen(false);
                setView('times');
              }}
              data-testid="sudoku-nav-times"
              className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-opacity active:opacity-70"
              style={{ color: theme.text }}
            >
              <List size={18} strokeWidth={1.8} aria-hidden="true" />
              <span className="text-[10px] font-medium" style={{ color: theme.textMuted }}>
                Times
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerTactileFeedback('confirm', hapticsEnabled);
                startFreshBoard('daily');
              }}
              data-testid="sudoku-nav-daily"
              className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-opacity active:opacity-70"
              style={{ color: theme.text }}
            >
              <Calendar size={17} strokeWidth={1.8} aria-hidden="true" />
              <span className="text-[10px] font-medium" style={{ color: theme.textMuted }}>
                Daily
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIEW 2: ACTIVE ARCHITECTURAL BOARD & SQUIRCLE NUMPAD                 */}
      {/* ==================================================================== */}
      {(view === 'play' || view === 'layout') && (
        <div className="flex-1 flex flex-col justify-between px-3.5 pb-1 pt-0.5 min-h-0 relative">
          {/* Precision Tiled 3x3 Recessed Architectural Grid */}
          <div className="flex-1 flex items-center justify-center min-h-0 py-1">
            <div
              role="grid"
              aria-label="9 by 9 Sudoku board"
              data-testid="sudoku-grid"
              className="aspect-square grid grid-cols-3 grid-rows-3 gap-[3px] transition-transform duration-150"
              style={{
                width: `${effectiveWidthPct}%`,
                maxWidth: '356px',
                transform: `translate(${effectiveOffsetX}px, ${effectiveOffsetY}px)`,
              }}
            >
              {Array.from({ length: 9 }, (_, boxIdx) => {
                const boxR = Math.floor(boxIdx / 3);
                const boxC = boxIdx % 3;
                const isAlternatingBlock = (boxR + boxC) % 2 === 1;

                return (
                  <div
                    key={boxIdx}
                    className="grid grid-cols-3 grid-rows-3 rounded-[8px] overflow-hidden"
                    style={{
                      backgroundColor: isAlternatingBlock ? theme.surface : 'transparent',
                      border: `1px solid ${theme.cellLine}`,
                    }}
                  >
                    {Array.from({ length: 9 }, (_, localIdx) => {
                      const localR = Math.floor(localIdx / 3);
                      const localC = localIdx % 3;
                      const r = boxR * 3 + localR;
                      const c = boxC * 3 + localC;
                      const idx = r * 9 + c;

                      const value = activeSlot.values[idx];
                      const isGiven = activeSlot.givens[idx] !== 0;
                      const noteMask = activeSlot.notes[idx];
                      const h = highlights[idx];
                      const isFlagged = h.isConflict || h.isError;

                      let cellBg = 'transparent';
                      let digitColor = isGiven ? theme.text : theme.accent;

                      if (h.isCrosshair) {
                        cellBg = theme.crosshairBg;
                      }
                      if (h.isSelected && value === 0) {
                        cellBg = theme.selectedEmptyBg;
                      }
                      if (isFlagged && !h.isDigitInverted) {
                        cellBg = theme.errorBg;
                        digitColor = theme.errorColor;
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          role="gridcell"
                          aria-label={`Row ${r + 1} Column ${c + 1}${
                            value !== 0
                              ? `, ${isGiven ? 'given' : 'entered'} ${value}`
                              : noteMask !== 0
                                ? ', has notes'
                                : ', empty'
                          }${isFlagged ? ', conflict' : ''}`}
                          aria-selected={h.isSelected}
                          data-cell-index={idx}
                          data-given={isGiven ? 'true' : 'false'}
                          data-inverted={h.isDigitInverted ? 'true' : 'false'}
                          data-crosshair={h.isCrosshair ? 'true' : 'false'}
                          data-conflict={h.isConflict ? 'true' : 'false'}
                          data-error={h.isError ? 'true' : 'false'}
                          onClick={() => handleCellTap(idx)}
                          onPointerDown={() => handleCellPointerDown(idx)}
                          onPointerUp={cancelHoldErase}
                          onPointerLeave={cancelHoldErase}
                          onPointerCancel={cancelHoldErase}
                          className="relative flex items-center justify-center p-0 transition-colors duration-100 focus-visible:z-10"
                          style={{
                            backgroundColor: cellBg,
                            borderRight: localC < 2 ? `1px solid ${theme.cellLine}` : undefined,
                            borderBottom: localR < 2 ? `1px solid ${theme.cellLine}` : undefined,
                          }}
                        >
                          {/* Floating Machined Accent Tile for Inverted Same-Digit Highlight */}
                          {h.isDigitInverted && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-[2px] rounded-[6px] transition-colors duration-100"
                              style={{
                                backgroundColor: isFlagged ? theme.errorColor : theme.accent,
                              }}
                            />
                          )}

                          {/* Precision Corner Frame on Selected Empty Cell */}
                          {h.isSelected && !h.isDigitInverted && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-[2px] rounded-[6px] pointer-events-none"
                              style={{
                                border: `1.5px solid ${theme.accent}`,
                              }}
                            />
                          )}

                          {/* Optional Subtle Index Pip on Locked Clues */}
                          {isGiven && state.settings.circledLockedCells && (
                            <span
                              aria-hidden="true"
                              className="absolute top-[3.5px] left-[3.5px] w-[3px] h-[3px] rounded-full z-10"
                              style={{
                                backgroundColor: h.isDigitInverted
                                  ? theme.onAccent
                                  : theme.textMuted,
                                opacity: h.isDigitInverted ? 0.65 : 0.6,
                              }}
                            />
                          )}

                          {value !== 0 ? (
                            <span
                              className={`relative z-10 font-display text-[clamp(17px,2.55vh,21px)] leading-none ${
                                isGiven ? 'font-medium' : 'font-semibold'
                              }`}
                              style={{
                                color: h.isDigitInverted
                                  ? isFlagged
                                    ? '#FFFFFF'
                                    : theme.onAccent
                                  : digitColor,
                              }}
                            >
                              {value}
                            </span>
                          ) : noteMask !== 0 ? (
                            <span className="relative z-10 grid grid-cols-3 grid-rows-3 w-full h-full p-[2px] place-items-center">
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
                                const present = hasNote(noteMask, d);
                                if (!present) {
                                  return <span key={d} className="w-full h-full" aria-hidden="true" />;
                                }
                                const isNoteLit = h.highlightedNoteDigit === d;
                                return (
                                  <span
                                    key={d}
                                    data-note-highlighted={isNoteLit ? 'true' : 'false'}
                                    className="w-full h-full flex items-center justify-center text-[8.5px] leading-none rounded-[2px] transition-colors duration-100"
                                    style={
                                      isNoteLit
                                        ? {
                                            backgroundColor: theme.accent,
                                            color: theme.onAccent,
                                            fontWeight: 700,
                                          }
                                        : {
                                            color: theme.textMuted,
                                            fontWeight: 500,
                                          }
                                    }
                                  >
                                    {d}
                                  </span>
                                );
                              })}
                            </span>
                          ) : null}

                          {isFlagged && (
                            <span
                              aria-hidden="true"
                              className="absolute top-[3px] right-[3px] w-[4px] h-[4px] rounded-full z-10"
                              style={{
                                backgroundColor: h.isDigitInverted ? '#FFFFFF' : theme.errorColor,
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Bottom-Docked Board Reach Tuner OR Tactile Squircle Numpad */}
          {view === 'layout' ? (
            <SudokuLayoutDock
              theme={theme}
              widthPct={layoutDraft.boardWidthPct}
              offsetY={layoutDraft.boardOffsetY}
              offsetX={layoutDraft.boardOffsetX}
              onChangeDraft={(patch) => setLayoutDraft((prev) => ({ ...prev, ...patch }))}
              onReset={() => setLayoutDraft({ boardWidthPct: 100, boardOffsetY: 0, boardOffsetX: 0 })}
              onCancel={() => {
                triggerTactileFeedback('tick', hapticsEnabled);
                setView('settings');
              }}
              onApply={() => {
                triggerTactileFeedback('confirm', hapticsEnabled);
                handleUpdateSettings({
                  boardWidthPct: layoutDraft.boardWidthPct,
                  boardOffsetY: layoutDraft.boardOffsetY,
                  boardOffsetX: layoutDraft.boardOffsetX,
                });
                setView('settings');
              }}
            />
          ) : (
            <div className="shrink-0 pt-2 pb-1 space-y-2.5 max-w-[356px] w-full mx-auto relative">
              {activeSlot.isCompleted ? (
                <div
                  className="py-5 px-5 rounded-[20px] text-center space-y-3.5"
                  style={{
                    backgroundColor: theme.surface,
                    border: `1px solid ${theme.outline}`,
                  }}
                  data-testid="sudoku-completed-banner"
                >
                  <div>
                    <div
                      className="font-display text-[17px] font-semibold"
                      style={{ color: theme.text }}
                    >
                      Board Complete
                    </div>
                    <div
                      className="text-[12px] mt-1 tabular-nums"
                      style={{ color: theme.textMuted }}
                    >
                      {activeTierLabel} · {formatCleanDuration(activeSlot.elapsedSeconds)}
                    </div>
                  </div>
                  <div className="flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => startFreshBoard(activeSlot.difficulty)}
                      className="px-5 h-10 rounded-xl text-[12px] font-semibold transition-transform active:scale-95"
                      style={{
                        backgroundColor: theme.accent,
                        color: theme.onAccent,
                      }}
                    >
                      New Board
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('times')}
                      className="px-4 h-10 rounded-xl text-[12px] font-medium transition-transform active:scale-95"
                      style={{
                        color: theme.text,
                        border: `1px solid ${theme.outline}`,
                      }}
                    >
                      Times
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Compact Floating Assist Menu */}
                  {helpersOpen && (
                    <div
                      role="menu"
                      aria-label="Board helpers"
                      data-testid="sudoku-helpers-popover"
                      className="absolute bottom-[56px] left-1/2 -translate-x-1/2 z-20 w-[236px] rounded-2xl p-1.5 shadow-xl backdrop-blur-md space-y-0.5"
                      style={{
                        backgroundColor: theme.surface,
                        border: `1px solid ${theme.outline}`,
                      }}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleRevealHint}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[12px] font-medium text-left"
                        style={{ color: theme.text }}
                      >
                        <Lightbulb size={14} style={{ color: theme.accent }} aria-hidden="true" />
                        <span>Reveal 1 cell</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setHelpersOpen(false);
                          triggerTactileFeedback('confirm', hapticsEnabled);
                          setState((prev) => updateActiveSlotInState(prev, applyAutoCandidates));
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[12px] font-medium text-left"
                        style={{ color: theme.text }}
                      >
                        <Wand2 size={14} style={{ color: theme.accent }} aria-hidden="true" />
                        <span>Fill auto-candidates</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setHelpersOpen(false);
                          triggerTactileFeedback('confirm', hapticsEnabled);
                          setState((prev) =>
                            updateActiveSlotInState(
                              prev,
                              (slot) => applyPromoteSingles(slot, prev.settings).slot
                            )
                          );
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[12px] font-medium text-left"
                        style={{ color: theme.text }}
                      >
                        <Sparkles size={14} style={{ color: theme.accent }} aria-hidden="true" />
                        <span>Promote single notes</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setHelpersOpen(false);
                          triggerTactileFeedback('tick', hapticsEnabled);
                          setState((prev) => updateActiveSlotInState(prev, applyClearAllNotes));
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[12px] font-medium text-left"
                        style={{ color: theme.textMuted }}
                      >
                        <Eraser size={14} aria-hidden="true" />
                        <span>Clear all notes</span>
                      </button>
                    </div>
                  )}

                  {/* 2-Row Tactile Squircle Keypad: 1-5 on Top Row, 6-9 + Erase on Bottom Row */}
                  <div
                    className="grid grid-cols-5 gap-2"
                    role="group"
                    aria-label="Sudoku number pad"
                    data-testid="sudoku-numpad"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => {
                      const completed = isDigitCompleted(digit);
                      const placed = digitCounts[digit];
                      const remaining = Math.max(0, 9 - placed);
                      const fillPct = Math.min(100, Math.round((placed / 9) * 100));
                      const isActiveKey =
                        (state.settings.highlightDigits || digitLocked) && effectiveActiveDigit === digit;

                      return (
                        <button
                          key={digit}
                          type="button"
                          onClick={() => handleDigitTap(digit)}
                          aria-label={`Digit ${digit}${
                            completed ? ', all 9 placed' : `, ${remaining} remaining`
                          }`}
                          aria-pressed={isActiveKey}
                          data-testid={`numpad-key-${digit}`}
                          data-completed={completed ? 'true' : 'false'}
                          className="relative h-[52px] rounded-[14px] flex items-center justify-center overflow-hidden transition-all duration-150 active:scale-95 focus-visible:outline-2"
                          style={{
                            backgroundColor: isActiveKey ? theme.accent : theme.surface,
                            color: isActiveKey ? theme.onAccent : theme.text,
                            border: `1px solid ${isActiveKey ? theme.accent : theme.cellLine}`,
                            opacity: completed && !isActiveKey ? 0.3 : 1,
                            outlineColor: theme.accent,
                          }}
                        >
                          {/* Quiet Top-Right Remaining Digit Index */}
                          {state.settings.showRemainingCount && (
                            <span
                              className="absolute top-[5px] right-[7px] font-mono text-[9px] leading-none tabular-nums"
                              style={{
                                color: isActiveKey ? theme.onAccent : theme.textMuted,
                                opacity: isActiveKey ? 0.78 : 0.8,
                              }}
                            >
                              {remaining}
                            </span>
                          )}

                          <span className="font-display text-[20px] leading-none font-medium">
                            {digit}
                          </span>

                          {/* Whisper-Thin Bottom Completion Hairline */}
                          {state.settings.showRemainingCount && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-x-2.5 bottom-[5px] h-[2px] rounded-full overflow-hidden"
                              style={{
                                backgroundColor: isActiveKey
                                  ? 'rgba(0,0,0,0.16)'
                                  : theme.cellLine,
                              }}
                            >
                              <span
                                className="block h-full rounded-full transition-all duration-200"
                                style={{
                                  width: `${fillPct}%`,
                                  backgroundColor: isActiveKey ? theme.onAccent : theme.accent,
                                  opacity: isActiveKey ? 0.8 : 0.75,
                                }}
                              />
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {/* Row 2, Col 5: Tactile Squircle Erase Key */}
                    <button
                      type="button"
                      onClick={handleClearSelected}
                      aria-label="Erase selected cell"
                      data-testid="sudoku-clear-btn"
                      className="h-[52px] rounded-[14px] flex items-center justify-center transition-all duration-150 active:scale-95 focus-visible:outline-2"
                      style={{
                        backgroundColor: theme.surface,
                        color: clearAvailable ? theme.text : theme.textMuted,
                        border: `1px solid ${theme.cellLine}`,
                        opacity: clearAvailable ? 1 : 0.6,
                        outlineColor: theme.accent,
                      }}
                    >
                      <Delete size={19} strokeWidth={1.9} aria-hidden="true" />
                    </button>
                  </div>

                  {/* Bottom Architectural 4-Action Rail */}
                  <div
                    className="grid grid-cols-4 pt-2 border-t"
                    style={{ borderColor: theme.cellLine }}
                  >
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={!undoAvailable}
                      aria-label="Undo"
                      data-testid="sudoku-undo-btn"
                      className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-opacity active:opacity-70 disabled:opacity-25"
                      style={{ color: theme.text }}
                    >
                      <RotateCcw size={17} strokeWidth={1.85} aria-hidden="true" />
                      <span className="text-[10px] font-medium" style={{ color: theme.textMuted }}>
                        Undo
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        triggerTactileFeedback('tick', hapticsEnabled);
                        setHelpersOpen((prev) => !prev);
                      }}
                      aria-label="Hints and board helpers"
                      aria-expanded={helpersOpen}
                      data-testid="sudoku-helpers-btn"
                      className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-colors active:opacity-70"
                      style={
                        helpersOpen
                          ? { backgroundColor: theme.accent, color: theme.onAccent }
                          : { color: theme.text }
                      }
                    >
                      <Lightbulb size={17} strokeWidth={1.85} aria-hidden="true" />
                      <span
                        className="text-[10px] font-medium"
                        style={{ color: helpersOpen ? theme.onAccent : theme.textMuted }}
                      >
                        Assist
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleNotes}
                      aria-label={notesMode ? 'Pencil notes mode on' : 'Toggle pencil notes mode'}
                      aria-pressed={notesMode}
                      data-testid="numpad-notes-toggle"
                      className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-colors active:opacity-70"
                      style={
                        notesMode
                          ? { backgroundColor: theme.accent, color: theme.onAccent }
                          : { color: theme.text }
                      }
                    >
                      <Pencil size={16} strokeWidth={1.9} aria-hidden="true" />
                      <span
                        className="text-[10px] font-medium"
                        style={{ color: notesMode ? theme.onAccent : theme.textMuted }}
                      >
                        {notesMode ? 'Notes On' : 'Notes'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRedo}
                      disabled={!redoAvailable}
                      aria-label="Redo"
                      data-testid="sudoku-redo-btn"
                      className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl transition-opacity active:opacity-70 disabled:opacity-25"
                      style={{ color: theme.text }}
                    >
                      <RotateCw size={17} strokeWidth={1.85} aria-hidden="true" />
                      <span className="text-[10px] font-medium" style={{ color: theme.textMuted }}>
                        Redo
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-SCREENS: PREFERENCES · TIMES · BOARDS                            */}
      {/* ==================================================================== */}
      {view === 'settings' && (
        <SudokuSettingsScreen
          theme={theme}
          settings={state.settings}
          activeTab={settingsTab}
          onChangeTab={(next) => {
            triggerTactileFeedback('tick', hapticsEnabled);
            setSettingsTab(next);
          }}
          onUpdateSettings={(patch) => {
            triggerTactileFeedback('tick', hapticsEnabled);
            handleUpdateSettings(patch);
          }}
          onOpenLayoutDock={handleOpenLayoutDock}
        />
      )}

      {view === 'times' && (
        <SudokuTimesScreen
          theme={theme}
          state={state}
          initialDifficulty={selectedHomeDifficulty}
          onDeleteRecord={(recordId) => {
            triggerTactileFeedback('tick', hapticsEnabled);
            setState((prev) => deleteTimeRecord(prev, recordId));
          }}
        />
      )}

      {view === 'boards' && (
        <SudokuBoardsScreen
          theme={theme}
          state={state}
          activeSlot={activeSlot}
          onSelectSlot={(slotId) => {
            triggerTactileFeedback('tick', hapticsEnabled);
            setState((prev) => switchActiveSlot(prev, slotId));
            setSelectedCell(null);
            setActiveDigit(null);
            setDigitLocked(false);
            setView('play');
          }}
          onDeleteSlot={(slotId) => {
            triggerTactileFeedback('tick', hapticsEnabled);
            setState((prev) => deleteSlotById(prev, slotId));
            setSelectedCell(null);
            setActiveDigit(null);
            setDigitLocked(false);
          }}
          onStartDaily={() => {
            triggerTactileFeedback('confirm', hapticsEnabled);
            startFreshBoard('daily');
          }}
        />
      )}

      {/* Clean New Board Confirmation Sheet */}
      {confirmNewGameOpen && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center px-6"
          style={{
            backgroundColor: theme.isLight ? 'rgba(246, 246, 248, 0.72)' : 'rgba(10, 11, 14, 0.72)',
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Start new board confirmation"
        >
          <div
            className="w-full max-w-[300px] rounded-[20px] p-5 space-y-4 backdrop-blur-md"
            style={{
              backgroundColor: theme.surface,
              border: `1px solid ${theme.outline}`,
              color: theme.text,
            }}
          >
            <div>
              <div className="text-[14px] font-semibold" style={{ color: theme.text }}>
                Start a fresh{' '}
                {selectedHomeDifficulty === 'daily'
                  ? `Daily (${DIFFICULTY_META[todayDailyTier].label})`
                  : DIFFICULTY_META[selectedHomeDifficulty].label}{' '}
                board?
              </div>
              <p className="text-[12px] mt-1 leading-relaxed" style={{ color: theme.textMuted }}>
                Your current game stays saved in Boards so you can return to it anytime.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmNewGameOpen(false)}
                className="h-10 rounded-xl text-[12px] font-medium transition-transform active:scale-95"
                style={{
                  color: theme.text,
                  border: `1px solid ${theme.outline}`,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => startFreshBoard(selectedHomeDifficulty)}
                className="h-10 rounded-xl text-[12px] font-semibold transition-transform active:scale-95"
                style={{
                  backgroundColor: theme.accent,
                  color: theme.onAccent,
                }}
              >
                Start Fresh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Android Home Gesture Pill */}
      <div className="pb-2.5 pt-0.5 flex justify-center shrink-0">
        <button
          type="button"
          onClick={onCloseHome}
          aria-label="Swipe up to return Home"
          className="px-10 py-1.5 flex items-center justify-center group"
        >
          <span
            className="w-24 h-1 rounded-full transition-opacity opacity-35 group-hover:opacity-75"
            style={{ backgroundColor: theme.text }}
          />
        </button>
      </div>
    </div>
  );
}
