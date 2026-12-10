import { useState } from 'react';
import { Check, ExternalLink, ShieldCheck, Smartphone, X, Zap } from 'lucide-react';
import {
  SHIZUKU_SETUP_CHIPS,
  type ShizukuActionId,
  getShizukuActionMeta,
} from '../utils/shizukuBridge';

interface ShizukuSetupSheetProps {
  open: boolean;
  pendingActionId?: ShizukuActionId | null;
  onConfirmStarted: () => void;
  onClose: () => void;
  /** KinSys shell: the REAL Shizuku state from the phone. When present,
   *  the sheet stops pretending: steps reflect detection, buttons do
   *  the real thing, and the footer verifies instead of trusting. */
  nativeStatus?: {
    status: import('../utils/nativeBridge').NativeShizukuStatus;
    onOpenApp: () => void;
    onRequestPermission: () => void;
  } | null;
}

export function ShizukuSetupSheet({
  open,
  pendingActionId = null,
  onConfirmStarted,
  onClose,
  nativeStatus = null,
}: ShizukuSetupSheetProps) {
  const [stepHint, setStepHint] = useState<string | null>(null);
  const [step1Done, setStep1Done] = useState(false);
  const [step2Done, setStep2Done] = useState(false);

  if (!open) return null;

  const pendingMeta = pendingActionId ? getShizukuActionMeta(pendingActionId) : null;
  const ns = nativeStatus?.status ?? null;
  const s1Done = ns ? ns.installed : step1Done;
  const s2Done = ns ? ns.binderAlive : step2Done;
  const nativeStateText = !ns
    ? null
    : ns.ready
      ? 'Shizuku is connected — privileged toggles are live on this phone.'
      : !ns.installed
        ? 'Detected on this phone: Shizuku is NOT installed. The privileged toggles stay restricted until it is.'
        : !ns.binderAlive
          ? 'Detected on this phone: Shizuku is installed but not running. Open it and start the service.'
          : 'Detected on this phone: Shizuku is running, but Kinto has not been granted access yet.';

  return (
    <div
      className="absolute inset-0 z-[85] flex items-end bg-black/58 backdrop-blur-sm animate-[fadeIn_160ms_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-label="Shizuku Power Actions Setup"
      data-testid="shizuku-setup-sheet"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-h-[88%] flex flex-col rounded-t-[26px] bg-[#0B101C]/94 backdrop-blur-2xl text-white border-t border-white/15 shadow-[0_-18px_48px_rgba(0,0,0,0.62)] overflow-hidden">
        {/* Grab Handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-9 h-1 rounded-full bg-white/25" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-2 px-4 pt-1 pb-2.5 border-b border-white/10 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-amber-300">
              <Zap size={12} className="fill-amber-300 text-amber-300" aria-hidden="true" />
              <span>Shizuku Bridge · No Root or PC</span>
            </div>
            <h2 className="font-display text-[15px] font-bold tracking-tight text-white leading-snug">
              Unlock Privileged System Controls
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Shizuku setup"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto sensu-scroll px-4 py-3 space-y-3">
          <p className="text-[11.5px] leading-relaxed text-slate-300">
            {pendingMeta ? (
              <>
                <span className="font-semibold text-white">{pendingMeta.label}</span> and other
                privileged system toggles run through the free{' '}
                <span className="text-white font-medium">Shizuku</span> bridge—no root or PC
                required.
              </>
            ) : (
              <>
                Privileged Android system controls run through the free{' '}
                <span className="text-white font-medium">Shizuku</span> bridge—no root or PC
                required.
              </>
            )}
          </p>

          {nativeStateText && (
            <div
              className={`px-3 py-2 rounded-lg border text-[11px] leading-snug ${
                ns?.ready
                  ? 'bg-emerald-400/12 border-emerald-300/25 text-emerald-200'
                  : 'bg-amber-400/12 border-amber-300/25 text-amber-200'
              }`}
              role="status"
              data-testid="shizuku-native-status"
            >
              {nativeStateText}
            </div>
          )}

          {/* Action Capability Chips */}
          <div className="flex flex-wrap gap-1.5" data-testid="shizuku-setup-chips">
            {SHIZUKU_SETUP_CHIPS.map((chip) => {
              const isMore = chip.startsWith('+');
              return (
                <span
                  key={chip}
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-medium border ${
                    isMore
                      ? 'bg-amber-400/12 text-amber-200 border-amber-300/25'
                      : 'bg-white/8 text-slate-200 border-white/12'
                  }`}
                >
                  {chip}
                </span>
              );
            })}
          </div>

          {/* 3-Step Setup Guide */}
          <ol className="space-y-2 pt-0.5" data-testid="shizuku-setup-steps">
            {/* Step 1 */}
            <li className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${
                    s1Done
                      ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-300/40'
                      : 'bg-white/12 text-white'
                  }`}
                >
                  {s1Done ? <Check size={11} aria-hidden="true" /> : '1'}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white leading-tight">
                    Install Shizuku
                  </div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">
                    Free open-source helper on Play Store
                  </div>
                </div>
              </div>
              <button
                type="button"
                data-testid="shizuku-get-btn"
                onClick={() => {
                  if (nativeStatus) {
                    nativeStatus.onOpenApp();
                    return;
                  }
                  setStep1Done(true);
                  setStepHint('Shizuku Play Store package (moe.shizuku.privileged.api) ready.');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <span>Get Shizuku</span>
                <ExternalLink size={11} aria-hidden="true" />
              </button>
            </li>

            {/* Step 2 */}
            <li className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 ${
                    s2Done
                      ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-300/40'
                      : 'bg-white/12 text-white'
                  }`}
                >
                  {s2Done ? <Check size={11} aria-hidden="true" /> : '2'}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white leading-tight">
                    Start via Wireless Debugging
                  </div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">
                    Pair once in Developer Options
                  </div>
                </div>
              </div>
              <button
                type="button"
                data-testid="shizuku-open-btn"
                onClick={() => {
                  if (nativeStatus) {
                    nativeStatus.onOpenApp();
                    return;
                  }
                  setStep2Done(true);
                  setStepHint('Opened Shizuku Wireless Debugging service pairing prompt.');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Smartphone size={11} aria-hidden="true" />
                <span>Open Shizuku</span>
              </button>
            </li>

            {/* Step 3 */}
            <li className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5 bg-white/12 text-white">
                  3
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white leading-tight">
                    Grant Kin Permission
                  </div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">
                    Approve once when Kin requests Shizuku access
                  </div>
                </div>
              </div>
              {nativeStatus && ns?.binderAlive && !ns.permissionGranted ? (
                <button
                  type="button"
                  data-testid="shizuku-grant-btn"
                  onClick={() => nativeStatus.onRequestPermission()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldCheck size={11} aria-hidden="true" />
                  <span>Grant access</span>
                </button>
              ) : (
                <ShieldCheck size={15} className="text-sky-300/80 shrink-0 mr-1" aria-hidden="true" />
              )}
            </li>
          </ol>

          {stepHint && (
            <div
              className="px-3 py-1.5 rounded-lg bg-sky-400/12 border border-sky-300/25 text-[10.5px] text-sky-200 leading-snug"
              role="status"
            >
              {stepHint}
            </div>
          )}
        </div>

        {/* Primary Action Footer */}
        <div className="px-4 py-3 border-t border-white/10 bg-[#080C15]/80 shrink-0">
          <button
            type="button"
            data-testid="shizuku-confirm-started-btn"
            onClick={() => {
              setStepHint(null);
              if (nativeStatus && ns?.binderAlive && !ns.permissionGranted && !ns.ready) {
                nativeStatus.onRequestPermission();
                return;
              }
              onConfirmStarted();
            }}
            className="w-full h-10 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#818CF8] hover:brightness-110 text-[#07111F] text-xs font-bold tracking-wide transition-all flex items-center justify-center gap-1.5 shadow-[0_6px_20px_rgba(56,189,248,0.28)]"
          >
            <Zap size={13} className="fill-[#07111F]" aria-hidden="true" />
            <span>
              {nativeStatus
                ? ns?.ready
                  ? 'Use it now'
                  : ns?.binderAlive && !ns.permissionGranted
                    ? 'Grant access'
                    : 'Check again'
                : "I've started it"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
