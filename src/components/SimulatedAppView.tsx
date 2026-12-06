import { useState } from 'react';
import {
  Camera,
  ChevronLeft,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react';
import { MEDIA_TRACKS } from '../data/apps';
import type { DeviceRuntimeState, InstalledApp } from '../types/launcher';
import { AppIconGlyph } from './AppIconGlyph';
import { SudokuCleanApp } from './sudoku/SudokuCleanApp';

interface SimulatedAppViewProps {
  app: InstalledApp;
  runtime: DeviceRuntimeState;
  hapticsEnabled?: boolean;
  edgeSuppressedReason: string | null;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onChangeVolume: (vol: number) => void;
  onOpenSettingsStudio: () => void;
  onCloseHome: () => void;
  onSudokuThemeLightChange?: (isLight: boolean) => void;
}

export function SimulatedAppView({
  app,
  runtime,
  hapticsEnabled = true,
  edgeSuppressedReason,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onChangeVolume,
  onOpenSettingsStudio,
  onCloseHome,
  onSudokuThemeLightChange,
}: SimulatedAppViewProps) {
  const [noteText, setNoteText] = useState(
    'Kinto Launcher ergonomics checklist:\n- Keep Arc primary targets inside lower 45% thumb sweep\n- Return to center dock for instant cancellation\n- Optical vernier sliders increase upward on both edges'
  );
  const [calcDisplay, setCalcDisplay] = useState('0');
  const [shutterFlash, setShutterFlash] = useState(false);
  const [shotCount, setShotCount] = useState(14);
  const [driftLane, setDriftLane] = useState(1);
  const [driftBoost, setDriftBoost] = useState(84);

  if (app.id === 'sudoku') {
    return (
      <SudokuCleanApp
        hapticsEnabled={hapticsEnabled}
        onCloseHome={onCloseHome}
        onThemeLightChange={onSudokuThemeLightChange}
      />
    );
  }

  const track = MEDIA_TRACKS[runtime.trackIndex % MEDIA_TRACKS.length];

  const handleCalcKey = (key: string) => {
    if (key === 'C') {
      setCalcDisplay('0');
      return;
    }
    if (key === '=') {
      try {
        const sanitized = calcDisplay.replace(/[^0-9+\-*/.]/g, '');
        if (!sanitized) return;
        // Simple safe arithmetic evaluation for 2-operand or chained basic expressions
        const result = Function(`"use strict"; return (${sanitized})`)() as number;
        if (Number.isFinite(result)) {
          setCalcDisplay(String(Number(result.toFixed(4))));
        }
      } catch {
        setCalcDisplay('Err');
      }
      return;
    }
    setCalcDisplay((prev) => (prev === '0' || prev === 'Err' ? key : prev + key));
  };

  return (
    <div
      className="absolute inset-0 z-30 flex flex-col bg-[#0E1117] text-white"
      role="dialog"
      aria-label={`${app.label} app window`}
      data-testid="simulated-app"
      data-app-id={app.id}
    >
      {/* Top App Bar */}
      <div className="flex items-center justify-between px-4 pt-10 pb-3 border-b border-white/10">
        <button
          type="button"
          onClick={onCloseHome}
          aria-label="Return to Home Screen"
          className="flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white min-h-[40px] px-2 -ml-2 rounded-lg"
        >
          <ChevronLeft size={16} aria-hidden="true" />
          <span>Home</span>
        </button>
        <div className="flex items-center gap-2">
          <AppIconGlyph app={app} size={22} />
          <span className="text-sm font-semibold">{app.label}</span>
        </div>
        <div className="w-12" />
      </div>

      {/* Quiet Edge Exclusion Status Banner when Sensu is auto-paused for this app */}
      {edgeSuppressedReason && (
        <div
          className="px-4 py-1.5 bg-violet-500/18 border-b border-violet-400/25 flex items-center justify-between gap-2 text-[11px] text-violet-200"
          data-testid="edge-suppressed-banner"
        >
          <span className="truncate">{edgeSuppressedReason}</span>
          <button
            type="button"
            onClick={onOpenSettingsStudio}
            className="font-semibold text-white underline underline-offset-2 shrink-0"
          >
            Rules
          </button>
        </div>
      )}

      {/* App-Specific Interactive Content */}
      <div className="flex-1 overflow-y-auto sensu-scroll p-5 flex flex-col">
        {app.id === 'music' ? (
          <div className="flex-1 flex flex-col justify-between py-2">
            <div>
              <div
                className="w-full aspect-square rounded-2xl p-6 flex flex-col justify-end mb-5"
                style={{
                  background: `linear-gradient(145deg, ${track.accent} 0%, #111827 92%)`,
                }}
              >
                <p className="text-xs text-white/75">{track.album}</p>
                <h3 className="text-xl font-display font-bold mt-1">{track.title}</h3>
                <p className="text-sm text-white/80">{track.artist}</p>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums mb-2">
                <span>
                  {Math.floor(runtime.trackProgressSec / 60)}:
                  {String(runtime.trackProgressSec % 60).padStart(2, '0')}
                </span>
                <span>
                  {Math.floor(track.durationSec / 60)}:
                  {String(track.durationSec % 60).padStart(2, '0')}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, (runtime.trackProgressSec / track.durationSec) * 100)}%`,
                    backgroundColor: track.accent,
                  }}
                />
              </div>
            </div>

            <div className="space-y-5">
              <div className="flex items-center justify-center gap-6">
                <button
                  type="button"
                  onClick={onPrevTrack}
                  aria-label="Previous track"
                  className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
                >
                  <SkipBack size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={runtime.isPlaying ? 'Pause music' : 'Play music'}
                  className="w-14 h-14 rounded-full bg-white text-slate-950 hover:bg-slate-200 flex items-center justify-center"
                >
                  {runtime.isPlaying ? (
                    <Pause size={22} aria-hidden="true" />
                  ) : (
                    <Play size={22} aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNextTrack}
                  aria-label="Next track"
                  className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
                >
                  <SkipForward size={18} aria-hidden="true" />
                </button>
              </div>
              <div className="flex items-center gap-3">
                <Volume2 size={15} className="text-slate-400 shrink-0" aria-hidden="true" />
                <input
                  type="range"
                  aria-label="Media volume"
                  min={0}
                  max={100}
                  value={Math.round(runtime.volume * 100)}
                  onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                  className="flex-1 accent-white"
                />
                <span className="text-xs text-slate-300 tabular-nums w-9 text-right">
                  {Math.round(runtime.volume * 100)}%
                </span>
              </div>
            </div>
          </div>
        ) : app.id === 'notes' ? (
          <div className="flex-1 flex flex-col">
            <label htmlFor="sensu-note-editor" className="text-xs text-slate-400 mb-2">
              Quick Thumb Scratchpad
            </label>
            <textarea
              id="sensu-note-editor"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              className="flex-1 w-full rounded-2xl bg-white/6 border border-white/12 p-4 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-[#D94826] resize-none"
            />
          </div>
        ) : app.id === 'calculator' ? (
          <div className="flex-1 flex flex-col justify-end gap-4">
            <div className="text-right px-2 py-4 font-mono text-4xl font-semibold tabular-nums truncate">
              {calcDisplay}
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', 'C', '0', '=', '+'].map(
                (k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleCalcKey(k)}
                    className={`h-13 rounded-2xl text-lg font-semibold transition-colors ${
                      k === '='
                        ? 'bg-[#D94826] text-white'
                        : ['/', '*', '-', '+', 'C'].includes(k)
                          ? 'bg-white/15 text-orange-200 hover:bg-white/20'
                          : 'bg-white/8 text-white hover:bg-white/14'
                    }`}
                  >
                    {k}
                  </button>
                )
              )}
            </div>
          </div>
        ) : app.id === 'camera' ? (
          <div className="flex-1 flex flex-col justify-between">
            <div className="relative flex-1 rounded-2xl bg-gradient-to-b from-slate-800 via-slate-900 to-black border border-white/10 overflow-hidden flex items-center justify-center mb-5">
              {shutterFlash && <div className="absolute inset-0 bg-white/80 z-10" />}
              <div className="grid grid-cols-3 grid-rows-3 w-full h-full opacity-25 pointer-events-none">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="border border-white/25" />
                ))}
              </div>
              <div className="absolute bottom-3 left-3 text-xs text-slate-300 tabular-nums">
                24mm · f/1.8 · {shotCount} captures
              </div>
            </div>
            <div className="flex items-center justify-center pb-2">
              <button
                type="button"
                aria-label="Capture photo"
                onClick={() => {
                  setShutterFlash(true);
                  setShotCount((c) => c + 1);
                  window.setTimeout(() => setShutterFlash(false), 160);
                }}
                className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center bg-white/15 active:scale-95 transition-transform"
              >
                <Camera size={22} aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : app.id === 'game' ? (
          <div className="flex-1 flex flex-col justify-between gap-4">
            <div
              className="relative flex-1 rounded-2xl overflow-hidden border border-violet-400/25 flex flex-col justify-between p-4"
              style={{
                background:
                  'radial-gradient(circle at 50% 24%, rgba(124,58,237,0.42), rgba(10,12,24,0.98) 68%)',
              }}
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-violet-200/90 tabular-nums">
                <span>LAP 2 / 3</span>
                <span>BOOST {driftBoost}%</span>
              </div>

              {/* Stylized Perspective Track Lanes */}
              <div className="relative flex-1 my-3 flex items-end justify-center">
                <div className="grid grid-cols-3 gap-2 w-full max-w-[210px] h-full items-end pb-3">
                  {[0, 1, 2].map((lane) => (
                    <div
                      key={lane}
                      className={`h-full rounded-xl border flex items-end justify-center pb-3 transition-colors ${
                        driftLane === lane
                          ? 'bg-violet-500/20 border-cyan-300/60'
                          : 'bg-white/4 border-white/10'
                      }`}
                    >
                      {driftLane === lane && (
                        <div className="w-9 h-14 rounded-xl bg-gradient-to-b from-cyan-300 via-violet-400 to-fuchsia-500 shadow-[0_0_24px_rgba(34,211,238,0.65)]" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="text-center text-[11px] text-slate-300">
                {edgeSuppressedReason
                  ? 'Full-edge thumb control · Arc auto-hidden during gameplay'
                  : 'Arc edge active · enable Auto-Hide in Games to prevent accidental swipes'}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setDriftLane((l) => Math.max(0, l - 1))}
                className="min-h-[48px] rounded-xl bg-white/10 hover:bg-white/18 text-xs font-semibold"
              >
                Steer Left
              </button>
              <button
                type="button"
                onClick={() => setDriftBoost((b) => (b >= 100 ? 40 : Math.min(100, b + 16)))}
                className="min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white"
              >
                Nitro
              </button>
              <button
                type="button"
                onClick={() => setDriftLane((l) => Math.min(2, l + 1))}
                className="min-h-[48px] rounded-xl bg-white/10 hover:bg-white/18 text-xs font-semibold"
              >
                Steer Right
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col justify-between py-2">
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <AppIconGlyph app={app} size={48} />
                <div>
                  <h3 className="text-lg font-display font-bold">{app.label}</h3>
                  <p className="text-xs text-slate-400">{app.packageName}</p>
                </div>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">{app.summary}</p>
              <div className="border-t border-white/10 pt-4 space-y-2.5 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">Category</span>
                  <span>{app.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Launch source</span>
                  <span>Kinto Launcher</span>
                </div>
                <div className="flex justify-between tabular-nums">
                  <span className="text-slate-400">Screen brightness</span>
                  <span>{Math.round(runtime.brightness * 100)}%</span>
                </div>
              </div>
            </div>

            {app.id === 'settings' && (
              <button
                type="button"
                onClick={onOpenSettingsStudio}
                className="w-full py-3 rounded-xl bg-[#D94826] text-white text-sm font-medium hover:bg-[#C23E20] transition-colors"
              >
                Open Launcher Studio
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom Android Navigation Gesture Pill */}
      <div className="pb-3 pt-2 flex justify-center">
        <button
          type="button"
          onClick={onCloseHome}
          aria-label="Swipe up to return Home"
          className="px-10 py-2.5 flex items-center justify-center group"
        >
          <span className="w-28 h-1.5 rounded-full bg-white/45 group-hover:bg-white/80 transition-colors" />
        </button>
      </div>
    </div>
  );
}
