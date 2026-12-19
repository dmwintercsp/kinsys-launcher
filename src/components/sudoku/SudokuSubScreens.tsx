import { useState } from 'react';
import { Calendar, Layers, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import type {
  SudokuDifficulty,
  SudokuGameSlot,
  SudokuPersistedState,
  SudokuSettings,
} from '../../types/sudoku';
import {
  DIFFICULTY_META,
  PLAYABLE_DIFFICULTIES,
  formatSlotDifficultyLabel,
  getDailyChallengeDifficulty,
  getTodayDateKey,
} from '../../utils/sudokuEngine';
import { MAX_SUDOKU_SLOTS, countFilledCells } from '../../utils/sudokuStore';
import {
  formatCleanDuration,
  formatRecordDate,
  type SudokuTheme,
} from '../../utils/sudokuThemes';

/* -------------------------------------------------------------------------- */
/* Kinto Machined Track Switch Row (Distinct from giant ON/OFF circles)       */
/* -------------------------------------------------------------------------- */

interface SettingSwitchRowProps {
  label: string;
  description?: string;
  checked: boolean;
  theme: SudokuTheme;
  onToggle: () => void;
  testId?: string;
}

function SettingSwitchRow({
  label,
  description,
  checked,
  theme,
  onToggle,
  testId,
}: SettingSwitchRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-testid={testId}
      onClick={onToggle}
      className="w-full flex items-center justify-between gap-4 py-3 text-left transition-opacity active:opacity-80 focus-visible:outline-2 rounded-lg"
      style={{ outlineColor: theme.accent }}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium leading-snug" style={{ color: theme.text }}>
          {label}
        </div>
        {description && (
          <div className="text-[11px] leading-snug mt-0.5" style={{ color: theme.textMuted }}>
            {description}
          </div>
        )}
      </div>

      {/* Precision rounded-square architectural switch */}
      <span
        aria-hidden="true"
        className="relative inline-flex items-center w-[42px] h-[24px] rounded-[8px] shrink-0 transition-colors duration-150"
        style={{
          backgroundColor: checked ? theme.accent : theme.surface,
          border: `1px solid ${checked ? theme.accent : theme.outline}`,
        }}
      >
        <span
          className="inline-block w-[16px] h-[16px] rounded-[5px] transition-transform duration-150"
          style={{
            backgroundColor: checked ? theme.onAccent : theme.textMuted,
            transform: checked ? 'translateX(21px)' : 'translateX(3px)',
          }}
        />
      </span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Unified Settings Screen (Segmented Assists · Gameplay + Live Layout Entry) */
/* -------------------------------------------------------------------------- */

export type SettingsTab = 'assists' | 'gameplay';

interface SudokuSettingsScreenProps {
  theme: SudokuTheme;
  settings: SudokuSettings;
  activeTab: SettingsTab;
  onChangeTab: (tab: SettingsTab) => void;
  onUpdateSettings: (patch: Partial<SudokuSettings>) => void;
  onOpenLayoutDock: () => void;
}

export function SudokuSettingsScreen({
  theme,
  settings,
  activeTab,
  onChangeTab,
  onUpdateSettings,
  onOpenLayoutDock,
}: SudokuSettingsScreenProps) {
  return (
    <div
      className="flex-1 flex flex-col px-5 pt-2 pb-6 min-h-0"
      data-testid="sudoku-settings-screen"
    >
      {/* Left-aligned Editorial Heading */}
      <div className="mb-4">
        <h1
          className="font-display text-[22px] font-semibold tracking-[-0.02em]"
          style={{ color: theme.text }}
        >
          Preferences
        </h1>
        <p className="text-[12px] mt-0.5" style={{ color: theme.textMuted }}>
          Highlighting, input ergonomics, and board reach
        </p>
      </div>

      {/* Segmented Control: Assists · Gameplay */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="grid grid-cols-2 gap-1 p-1 rounded-[12px] mb-4 shrink-0"
        style={{
          backgroundColor: theme.surface,
          border: `1px solid ${theme.cellLine}`,
        }}
      >
        {(
          [
            { id: 'assists', label: 'Assists' },
            { id: 'gameplay', label: 'Gameplay' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`sudoku-settings-${tab.id}`}
              onClick={() => onChangeTab(tab.id)}
              className="py-2 rounded-[9px] text-[12px] font-semibold transition-colors whitespace-nowrap"
              style={
                active
                  ? { backgroundColor: theme.accent, color: theme.onAccent }
                  : { color: theme.textMuted }
              }
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Settings Rows */}
      <div className="flex-1 overflow-y-auto sensu-scroll pr-0.5">
        {activeTab === 'assists' && (
          <div className="divide-y" style={{ borderColor: theme.cellLine }}>
            <div style={{ borderColor: theme.cellLine }}>
              <SettingSwitchRow
                label="Highlight same digits"
                description="Light up matching numerals across all 9 blocks"
                checked={settings.highlightDigits}
                theme={theme}
                testId="toggle-highlight-digits"
                onToggle={() => onUpdateSettings({ highlightDigits: !settings.highlightDigits })}
              />
            </div>
            <div style={{ borderColor: theme.cellLine }}>
              <SettingSwitchRow
                label="Row & column crosshair"
                description="Subtle tonal wash across intersecting axes"
                checked={settings.highlightCrosshair}
                theme={theme}
                testId="toggle-highlight-crosshair"
                onToggle={() =>
                  onUpdateSettings({ highlightCrosshair: !settings.highlightCrosshair })
                }
              />
            </div>
            <div style={{ borderColor: theme.cellLine }}>
              <SettingSwitchRow
                label="Highlight candidate notes"
                description="Accentuate the active numeral inside pencil marks"
                checked={settings.highlightNotes}
                theme={theme}
                testId="toggle-highlight-notes"
                onToggle={() => onUpdateSettings({ highlightNotes: !settings.highlightNotes })}
              />
            </div>
            <div style={{ borderColor: theme.cellLine }}>
              <SettingSwitchRow
                label="Remaining digit count"
                description="Show corner counter & progress bar on each key"
                checked={settings.showRemainingCount}
                theme={theme}
                testId="toggle-remaining-count"
                onToggle={() =>
                  onUpdateSettings({ showRemainingCount: !settings.showRemainingCount })
                }
              />
            </div>
            <div style={{ borderColor: theme.cellLine }}>
              <SettingSwitchRow
                label="Auto-clear peer notes"
                description="Remove candidate marks when a peer digit is placed"
                checked={settings.autoClearNotes}
                theme={theme}
                testId="toggle-auto-clear-notes"
                onToggle={() => onUpdateSettings({ autoClearNotes: !settings.autoClearNotes })}
              />
            </div>
            <div style={{ borderColor: theme.cellLine }}>
              <SettingSwitchRow
                label="Flag duplicate conflicts"
                description="Mark duplicate numbers in the same row, column, or box"
                checked={settings.highlightConflicts}
                theme={theme}
                testId="toggle-highlight-conflicts"
                onToggle={() =>
                  onUpdateSettings({ highlightConflicts: !settings.highlightConflicts })
                }
              />
            </div>
            <div style={{ borderColor: theme.cellLine }}>
              <SettingSwitchRow
                label="Check solution errors"
                description="Flag entries that diverge from the unique solution"
                checked={settings.highlightErrors}
                theme={theme}
                testId="toggle-highlight-errors"
                onToggle={() => onUpdateSettings({ highlightErrors: !settings.highlightErrors })}
              />
            </div>
            <div style={{ borderColor: theme.cellLine }}>
              <SettingSwitchRow
                label="Auto-promote singles"
                description="Fill cells automatically when only one note remains"
                checked={settings.autoPromoteSingles}
                theme={theme}
                testId="toggle-auto-promote-singles"
                onToggle={() =>
                  onUpdateSettings({ autoPromoteSingles: !settings.autoPromoteSingles })
                }
              />
            </div>
          </div>
        )}

        {activeTab === 'gameplay' && (
          <div className="space-y-4">
            {/* Input Mode Segmented Choice */}
            <div className="pt-1 pb-2">
              <div className="text-[12px] font-medium mb-2" style={{ color: theme.text }}>
                Input Flow
              </div>
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-[10px]"
                style={{ backgroundColor: theme.surface }}
              >
                {(
                  [
                    { id: 'cell-first', label: 'Cell First' },
                    { id: 'digit-first', label: 'Digit First' },
                  ] as const
                ).map((m) => {
                  const selected = settings.inputMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={selected}
                      data-testid={`input-mode-${m.id}`}
                      onClick={() => onUpdateSettings({ inputMode: m.id })}
                      className="py-1.5 rounded-[7px] text-[12px] font-medium transition-colors"
                      style={
                        selected
                          ? { backgroundColor: theme.accent, color: theme.onAccent }
                          : { color: theme.textMuted }
                      }
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] mt-1.5 leading-snug" style={{ color: theme.textMuted }}>
                {settings.inputMode === 'cell-first'
                  ? 'Select a tile, then tap a key. Tap the same key again to deselect without erasing.'
                  : 'Tap a key, then tap empty tiles to fill them. Tap the key again to deselect.'}
              </p>
            </div>

            <div className="divide-y border-t" style={{ borderColor: theme.cellLine }}>
              <div style={{ borderColor: theme.cellLine }}>
                <SettingSwitchRow
                  label="Show timer"
                  description="Hide for a quieter top bar; final time still records"
                  checked={settings.showTimer}
                  theme={theme}
                  testId="toggle-show-timer"
                  onToggle={() => onUpdateSettings({ showTimer: !settings.showTimer })}
                />
              </div>
              <div style={{ borderColor: theme.cellLine }}>
                <SettingSwitchRow
                  label="Mark locked clues"
                  description="Add a subtle corner index pip to pre-filled clues"
                  checked={settings.circledLockedCells}
                  theme={theme}
                  testId="toggle-circled-locked"
                  onToggle={() =>
                    onUpdateSettings({ circledLockedCells: !settings.circledLockedCells })
                  }
                />
              </div>
              <div style={{ borderColor: theme.cellLine }}>
                <SettingSwitchRow
                  label="Double-tap to erase"
                  description="Double-tap any user-entered tile to clear it"
                  checked={settings.doubleTapErase}
                  theme={theme}
                  testId="toggle-double-tap-erase"
                  onToggle={() => onUpdateSettings({ doubleTapErase: !settings.doubleTapErase })}
                />
              </div>
              <div style={{ borderColor: theme.cellLine }}>
                <SettingSwitchRow
                  label="Press & hold to erase"
                  description="Hold any user-entered tile briefly to clear it"
                  checked={settings.holdToErase}
                  theme={theme}
                  testId="toggle-hold-to-erase"
                  onToggle={() => onUpdateSettings({ holdToErase: !settings.holdToErase })}
                />
              </div>
            </div>

            {/* Live One-Handed Board Reach Entry */}
            <button
              type="button"
              onClick={onOpenLayoutDock}
              data-testid="sudoku-settings-layout"
              className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl text-left transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: theme.surface,
                border: `1px solid ${theme.outline}`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <SlidersHorizontal size={16} style={{ color: theme.accent }} aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-[13px] font-medium" style={{ color: theme.text }}>
                    Board Reach &amp; Scale
                  </div>
                  <div className="text-[11px] tabular-nums" style={{ color: theme.textMuted }}>
                    {settings.boardWidthPct}% width · X {settings.boardOffsetX}px · Y{' '}
                    {settings.boardOffsetY}px
                  </div>
                </div>
              </div>
              <span className="text-[12px] font-semibold shrink-0" style={{ color: theme.accent }}>
                Tune
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Non-Blocking Bottom-Docked Board Reach Tuner (Board stays 100% visible!)   */
/* -------------------------------------------------------------------------- */

interface LayoutDockProps {
  theme: SudokuTheme;
  widthPct: number;
  offsetY: number;
  offsetX: number;
  onChangeDraft: (patch: { boardWidthPct?: number; boardOffsetY?: number; boardOffsetX?: number }) => void;
  onReset: () => void;
  onCancel: () => void;
  onApply: () => void;
}

export function SudokuLayoutDock({
  theme,
  widthPct,
  offsetY,
  offsetX,
  onChangeDraft,
  onReset,
  onCancel,
  onApply,
}: LayoutDockProps) {
  return (
    <div
      role="dialog"
      aria-label="Board Reach and Scale"
      data-testid="sudoku-layout-overlay"
      className="shrink-0 rounded-t-[24px] px-5 pt-4 pb-3 space-y-3.5"
      style={{
        backgroundColor: theme.surface,
        borderTop: `1px solid ${theme.outline}`,
        color: theme.text,
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold" style={{ color: theme.text }}>
          Board Reach &amp; Scale
        </span>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 text-[11px] font-medium opacity-75 hover:opacity-100"
          style={{ color: theme.textMuted }}
        >
          <RotateCcw size={12} aria-hidden="true" />
          <span>Center</span>
        </button>
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span style={{ color: theme.textMuted }}>Grid Width</span>
            <span className="tabular-nums font-mono" style={{ color: theme.text }}>
              {widthPct}%
            </span>
          </div>
          <input
            type="range"
            min={76}
            max={100}
            value={widthPct}
            aria-label="Board width"
            onChange={(e) => onChangeDraft({ boardWidthPct: Number(e.target.value) })}
            className="w-full sudoku-clean-slider cursor-pointer"
            style={
              {
                '--slider-track': theme.outline,
                '--slider-thumb': theme.accent,
                '--slider-bg': theme.surface,
              } as React.CSSProperties
            }
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: theme.textMuted }}>Shift X</span>
              <span className="tabular-nums font-mono" style={{ color: theme.text }}>
                {offsetX}px
              </span>
            </div>
            <input
              type="range"
              min={-20}
              max={20}
              value={offsetX}
              aria-label="Board horizontal position"
              onChange={(e) => onChangeDraft({ boardOffsetX: Number(e.target.value) })}
              className="w-full sudoku-clean-slider cursor-pointer"
              style={
                {
                  '--slider-track': theme.outline,
                  '--slider-thumb': theme.accent,
                  '--slider-bg': theme.surface,
                } as React.CSSProperties
              }
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: theme.textMuted }}>Shift Y</span>
              <span className="tabular-nums font-mono" style={{ color: theme.text }}>
                {offsetY}px
              </span>
            </div>
            <input
              type="range"
              min={-24}
              max={24}
              value={offsetY}
              aria-label="Board vertical position"
              onChange={(e) => onChangeDraft({ boardOffsetY: Number(e.target.value) })}
              className="w-full sudoku-clean-slider cursor-pointer"
              style={
                {
                  '--slider-track': theme.outline,
                  '--slider-thumb': theme.accent,
                  '--slider-bg': theme.surface,
                } as React.CSSProperties
              }
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-xl text-[12px] font-medium transition-transform active:scale-[0.98]"
          style={{
            color: theme.text,
            border: `1px solid ${theme.outline}`,
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onApply}
          className="h-10 rounded-xl text-[12px] font-semibold transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: theme.accent,
            color: theme.onAccent,
          }}
        >
          Apply
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Editorial Times Log Screen (Direct Difficulty Rail + Quiet Summary)        */
/* -------------------------------------------------------------------------- */

const ALL_TIME_TIERS: SudokuDifficulty[] = [...PLAYABLE_DIFFICULTIES, 'daily'];

interface TimesScreenProps {
  theme: SudokuTheme;
  state: SudokuPersistedState;
  initialDifficulty: SudokuDifficulty;
  onDeleteRecord: (recordId: string) => void;
}

export function SudokuTimesScreen({
  theme,
  state,
  initialDifficulty,
  onDeleteRecord,
}: TimesScreenProps) {
  const [activeTier, setActiveTier] = useState<SudokuDifficulty>(initialDifficulty);

  const filteredTimes = state.times
    .filter((t) => t.difficulty === activeTier)
    .sort((a, b) => a.elapsedSeconds - b.elapsedSeconds);

  const bestTime = filteredTimes[0];

  return (
    <div
      className="flex-1 flex flex-col px-5 pt-2 pb-6 min-h-0"
      data-testid="sudoku-times-screen"
    >
      <div className="mb-4">
        <h1
          className="font-display text-[22px] font-semibold tracking-[-0.02em]"
          style={{ color: theme.text }}
        >
          Times
        </h1>
        <div className="text-[12px] mt-0.5 tabular-nums" style={{ color: theme.textMuted }}>
          {filteredTimes.length} solved
          {bestTime ? ` · Best ${formatCleanDuration(bestTime.elapsedSeconds)}` : ''}
        </div>
      </div>

      {/* Direct Horizontal Difficulty Filter Strip */}
      <div
        role="tablist"
        aria-label="Filter times by difficulty"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-3 mb-2 border-b shrink-0"
        style={{ borderColor: theme.cellLine }}
      >
        {ALL_TIME_TIERS.map((tier) => {
          const active = tier === activeTier;
          return (
            <button
              key={tier}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTier(tier)}
              className="px-3 py-1.5 rounded-[9px] text-[12px] font-medium shrink-0 whitespace-nowrap transition-colors"
              style={
                active
                  ? { backgroundColor: theme.accent, color: theme.onAccent, fontWeight: 600 }
                  : { backgroundColor: theme.surface, color: theme.textMuted }
              }
            >
              {DIFFICULTY_META[tier].shortLabel}
            </button>
          );
        })}
      </div>

      {/* Records Table */}
      <div className="flex-1 overflow-y-auto sensu-scroll divide-y" style={{ borderColor: theme.cellLine }}>
        {filteredTimes.length === 0 ? (
          <div className="text-[13px] pt-10 text-center" style={{ color: theme.textMuted }}>
            No completed {DIFFICULTY_META[activeTier].label.toLowerCase()} boards yet.
          </div>
        ) : (
          filteredTimes.map((record, idx) => (
            <div
              key={record.id}
              className="flex items-center justify-between py-3 text-[13px]"
              style={{ color: theme.text, borderColor: theme.cellLine }}
            >
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-mono text-[11px] tabular-nums" style={{ color: theme.textMuted }}>
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="truncate">{formatRecordDate(record.completedAt)}</span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <span className="font-mono text-[12px] font-medium tabular-nums" style={{ color: theme.accent }}>
                  {formatCleanDuration(record.elapsedSeconds)}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteRecord(record.id)}
                  aria-label={`Delete record ${idx + 1}`}
                  className="w-8 h-8 rounded-lg flex items-center justify-center opacity-55 hover:opacity-100"
                  style={{ color: theme.text }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Saved Boards Screen (10-Slot Archive + Daily Challenge)                    */
/* -------------------------------------------------------------------------- */

interface BoardsScreenProps {
  theme: SudokuTheme;
  state: SudokuPersistedState;
  activeSlot: SudokuGameSlot;
  onSelectSlot: (slotId: string) => void;
  onDeleteSlot: (slotId: string) => void;
  onStartDaily: () => void;
}

export function SudokuBoardsScreen({
  theme,
  state,
  activeSlot,
  onSelectSlot,
  onDeleteSlot,
  onStartDaily,
}: BoardsScreenProps) {
  const todayKey = getTodayDateKey();
  const todayDailyTier = getDailyChallengeDifficulty(todayKey);
  const isTodayCompleted = state.completedDailyDates.includes(todayKey);

  return (
    <div
      className="flex-1 flex flex-col px-5 pt-2 pb-6 min-h-0"
      data-testid="sudoku-boards-screen"
    >
      <div className="mb-4">
        <h1
          className="font-display text-[22px] font-semibold tracking-[-0.02em]"
          style={{ color: theme.text }}
        >
          Boards
        </h1>
        <div className="text-[12px] mt-0.5 tabular-nums" style={{ color: theme.textMuted }}>
          {state.slots.length} of {MAX_SUDOKU_SLOTS} active slots
        </div>
      </div>

      {/* Daily Challenge Card */}
      <button
        type="button"
        onClick={onStartDaily}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl mb-4 text-left transition-transform active:scale-[0.98]"
        style={{
          backgroundColor: theme.accent,
          color: theme.onAccent,
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Calendar size={17} strokeWidth={2} aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold">
              Daily Challenge · {DIFFICULTY_META[todayDailyTier].label}
            </div>
            <div className="text-[11px] opacity-80 truncate">
              {isTodayCompleted ? `Solved · ${todayKey}` : todayKey}
            </div>
          </div>
        </div>
        <span className="text-[12px] font-semibold shrink-0">Open</span>
      </button>

      {/* Saved Slots */}
      <div className="flex-1 overflow-y-auto sensu-scroll space-y-2.5" data-testid="sudoku-slots-list">
        {state.slots.map((slot, index) => {
          const isActive = slot.id === activeSlot.id;
          const filled = countFilledCells(slot.values);
          const pct = Math.round((filled / 81) * 100);
          const title =
            slot.difficulty === 'daily'
              ? `${formatSlotDifficultyLabel(slot)} · ${slot.dailyDate ?? todayKey}`
              : DIFFICULTY_META[slot.difficulty].label;

          return (
            <div
              key={slot.id}
              className="rounded-2xl px-4 py-3 flex items-center justify-between gap-3 transition-colors"
              style={{
                backgroundColor: theme.surface,
                border: `1px solid ${isActive ? theme.accent : theme.cellLine}`,
              }}
            >
              <button
                type="button"
                onClick={() => onSelectSlot(slot.id)}
                className="flex-1 text-left min-w-0"
              >
                <div className="flex items-center gap-2">
                  <Layers
                    size={13}
                    style={{ color: isActive ? theme.accent : theme.textMuted }}
                    aria-hidden="true"
                  />
                  <span className="text-[13px] font-medium truncate" style={{ color: theme.text }}>
                    {title}
                  </span>
                  {isActive && (
                    <span className="text-[10px] font-semibold" style={{ color: theme.accent }}>
                      Active
                    </span>
                  )}
                  {slot.isCompleted && (
                    <span className="text-[10px] font-semibold" style={{ color: theme.accent }}>
                      Solved
                    </span>
                  )}
                </div>
                <div className="text-[11px] mt-1 tabular-nums" style={{ color: theme.textMuted }}>
                  {filled}/81 · {formatCleanDuration(slot.elapsedSeconds)}
                </div>
                <div
                  className="mt-2 h-[2px] w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: theme.cellLine }}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: theme.accent,
                    }}
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onDeleteSlot(slot.id)}
                aria-label={`Delete board ${index + 1}`}
                className="w-9 h-9 rounded-xl flex items-center justify-center opacity-55 hover:opacity-100 shrink-0"
                style={{ color: theme.text }}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
