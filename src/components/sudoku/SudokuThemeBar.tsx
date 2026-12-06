import { Check, X } from 'lucide-react';
import { SUDOKU_THEMES, type SudokuTheme, type SudokuThemeId } from '../../utils/sudokuThemes';

interface SudokuThemeTriggerProps {
  open: boolean;
  activeTheme: SudokuTheme;
  onToggleOpen: () => void;
}

/**
 * Minimalist duotone swatch-mark trigger in the top bar (Kinto architectural style).
 */
export function SudokuThemeTrigger({
  open,
  activeTheme,
  onToggleOpen,
}: SudokuThemeTriggerProps) {
  return (
    <button
      type="button"
      onClick={onToggleOpen}
      aria-label={open ? 'Close theme tray' : 'Open theme tray'}
      aria-expanded={open}
      data-testid="sudoku-palette-btn"
      className="w-11 h-11 -mr-1.5 rounded-xl flex items-center justify-center transition-transform duration-150 active:scale-95 focus-visible:outline-2"
      style={{
        outlineColor: activeTheme.accent,
      }}
    >
      {open ? (
        <X size={19} strokeWidth={1.9} style={{ color: activeTheme.text }} aria-hidden="true" />
      ) : (
        <span
          aria-hidden="true"
          className="w-[22px] h-[22px] rounded-[7px] p-[3px] grid grid-cols-2 grid-rows-2 gap-[2px] transition-colors"
          style={{
            backgroundColor: activeTheme.surface,
            border: `1px solid ${activeTheme.outline}`,
          }}
        >
          <span className="rounded-[2px]" style={{ backgroundColor: activeTheme.accent }} />
          <span
            className="rounded-[2px]"
            style={{ backgroundColor: activeTheme.text, opacity: 0.4 }}
          />
          <span
            className="rounded-[2px]"
            style={{ backgroundColor: activeTheme.text, opacity: 0.25 }}
          />
          <span className="rounded-[2px]" style={{ backgroundColor: activeTheme.accent, opacity: 0.65 }} />
        </span>
      )}
    </button>
  );
}

interface SudokuThemeTrayProps {
  open: boolean;
  activeTheme: SudokuTheme;
  onSelectTheme: (themeId: SudokuThemeId) => void;
}

/**
 * Floating top architectural duotone chip tray showing split canvas/accent tiles
 * and the active palette title.
 */
export function SudokuThemeTray({
  open,
  activeTheme,
  onSelectTheme,
}: SudokuThemeTrayProps) {
  if (!open) return null;

  return (
    <div
      role="region"
      aria-label="Color theme swatches"
      data-testid="sudoku-palette-bar"
      className="mx-4 mb-2 px-3.5 py-3 rounded-2xl transition-colors duration-200 shrink-0"
      style={{
        backgroundColor: activeTheme.surface,
        border: `1px solid ${activeTheme.cellLine}`,
      }}
    >
      <div className="flex items-baseline justify-between mb-2.5 px-0.5">
        <span className="text-[11px] font-medium" style={{ color: activeTheme.textMuted }}>
          Surface Palette
        </span>
        <span className="text-[11px] font-semibold" style={{ color: activeTheme.text }}>
          {activeTheme.name}
        </span>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {SUDOKU_THEMES.map((item) => {
          const isActive = item.id === activeTheme.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTheme(item.id)}
              aria-label={`${item.name} theme`}
              aria-pressed={isActive}
              data-testid={`sudoku-theme-${item.id}`}
              className="relative shrink-0 w-9 h-9 rounded-[10px] overflow-hidden flex items-center justify-center transition-transform duration-150 active:scale-92 focus-visible:outline-2"
              style={{
                backgroundColor: item.bg,
                border: isActive
                  ? `2px solid ${item.accent}`
                  : `1px solid ${item.isLight ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.18)'}`,
                outlineColor: activeTheme.accent,
              }}
            >
              {/* Diagonal duotone accent corner */}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[11px]"
                style={{ backgroundColor: item.accent }}
              />
              {isActive && (
                <Check
                  size={13}
                  strokeWidth={2.6}
                  className="relative z-10 -mt-2"
                  style={{ color: item.text }}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
