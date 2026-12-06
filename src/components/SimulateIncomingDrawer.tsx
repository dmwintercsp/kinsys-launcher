import React, { useState } from 'react';
import { Loader2, Send, Shield, Sparkles, X } from 'lucide-react';
import type { ShieldTier } from '../utils/auraOrbital';
import {
  SIMULATE_INCOMING_PRESETS,
  type KintoIncomingSource,
  type KintoParseFeedback,
  type SimulateIncomingPreset,
} from '../utils/kintoAIBridge';

interface SimulateIncomingDrawerProps {
  shieldTier: ShieldTier;
  onSetShieldTier: (tier: ShieldTier) => void;
  isParsing: boolean;
  lastFeedback: KintoParseFeedback | null;
  parseError: string | null;
  silencedCount: number;
  activeCount: number;
  onSimulateIncoming: (params: {
    text: string;
    source: KintoIncomingSource;
    sender?: string;
  }) => Promise<void> | void;
}

export function SimulateIncomingDrawer({
  shieldTier,
  onSetShieldTier,
  isParsing,
  lastFeedback,
  parseError,
  silencedCount,
  activeCount,
  onSimulateIncoming,
}: SimulateIncomingDrawerProps) {
  const [open, setOpen] = useState(false);
  const [customText, setCustomText] = useState('');

  const handlePresetClick = (preset: SimulateIncomingPreset) => {
    if (isParsing) return;
    void onSimulateIncoming({
      text: preset.text,
      source: preset.source,
      sender: preset.sender,
    });
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customText.trim();
    if (!trimmed || isParsing) return;
    setCustomText('');
    void onSimulateIncoming({
      text: trimmed,
      source: 'sms',
      sender: 'Custom Incoming',
    });
  };

  return (
    <div
      className="relative z-[42]"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Unobtrusive Top-Left '🧪' Pill Trigger */}
      <button
        type="button"
        data-testid="simulate-incoming-toggle"
        aria-expanded={open}
        aria-label="Simulate Incoming AI Context"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full backdrop-blur-xl border text-[11px] font-semibold transition-all shadow-[0_6px_18px_rgba(0,0,0,0.35)] ${
          open
            ? 'bg-[#0C1426]/92 border-cyan-300/55 text-cyan-100'
            : 'bg-black/42 hover:bg-black/58 border-white/16 text-white/90'
        }`}
      >
        <span aria-hidden="true" className="text-[12px] leading-none">
          🧪
        </span>
        {isParsing && (
          <Loader2 size={11} className="animate-spin text-cyan-300" aria-hidden="true" />
        )}
        {open && <span className="tracking-tight">Simulate Incoming</span>}
      </button>

      {/* Collapsible Dark Frosted-Glass Simulator Bar */}
      {open && (
        <div
          data-testid="simulate-incoming-drawer"
          className="absolute left-0 top-9 w-[292px] max-w-[calc(100vw-44px)] rounded-2xl bg-[#090F1D]/92 backdrop-blur-2xl border border-white/18 shadow-[0_24px_56px_rgba(0,0,0,0.72)] p-3 text-left text-white"
        >
          {/* Compact Header + Live Tier Switcher */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div className="flex items-center gap-1.5 min-w-0">
              <span aria-hidden="true" className="text-xs">
                🧪
              </span>
              <span className="text-[11px] font-semibold tracking-tight text-white truncate">
                Simulate Incoming
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div
                role="group"
                aria-label="Shield tier for simulation"
                className="inline-flex items-center p-0.5 rounded-full bg-black/55 border border-white/12"
              >
                <button
                  type="button"
                  data-testid="sim-tier-free"
                  aria-pressed={shieldTier === 'free'}
                  onClick={() => onSetShieldTier('free')}
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold transition-colors ${
                    shieldTier === 'free'
                      ? 'bg-white text-[#090F1D]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Free
                </button>
                <button
                  type="button"
                  data-testid="sim-tier-pro"
                  aria-pressed={shieldTier === 'pro'}
                  onClick={() => onSetShieldTier('pro')}
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-semibold transition-colors ${
                    shieldTier === 'pro'
                      ? 'bg-cyan-300 text-[#07131E]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Pro
                </button>
              </div>

              <button
                type="button"
                aria-label="Close simulator"
                onClick={() => setOpen(false)}
                className="w-6 h-6 rounded-full bg-white/8 hover:bg-white/16 flex items-center justify-center text-white/75 hover:text-white transition-colors"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 4 1-Tap Test Buttons */}
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            {SIMULATE_INCOMING_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={isParsing}
                data-testid={`sim-preset-${preset.id}`}
                onClick={() => handlePresetClick(preset)}
                className="px-2.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] active:bg-white/[0.2] disabled:opacity-50 border border-white/12 text-[10.5px] font-semibold text-white/95 text-left transition-colors leading-tight"
              >
                {preset.buttonLabel}
              </button>
            ))}
          </div>

          {/* Custom Message Input */}
          <form onSubmit={handleCustomSubmit} className="mt-2.5 flex items-center gap-1.5">
            <input
              type="text"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              disabled={isParsing}
              data-testid="sim-custom-input"
              placeholder="Type text, alert, or snippet..."
              className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-black/50 border border-white/14 text-[11px] text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-300/65"
            />
            <button
              type="submit"
              disabled={isParsing || !customText.trim()}
              data-testid="sim-custom-submit"
              aria-label="Parse custom message with Gemini"
              className="h-8 px-2.5 rounded-xl bg-cyan-300 hover:bg-cyan-200 disabled:opacity-45 text-[#07131E] text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 shrink-0 transition-colors"
            >
              {isParsing ? (
                <Loader2 size={12} className="animate-spin" aria-hidden="true" />
              ) : (
                <Send size={12} aria-hidden="true" />
              )}
              <span>Parse</span>
            </button>
          </form>

          {/* Live AI Result / Parsing Status / Real Error Notice */}
          {isParsing && (
            <div
              data-testid="sim-parsing-status"
              className="mt-2.5 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-cyan-400/12 border border-cyan-300/25 text-[10.5px] text-cyan-100"
            >
              <Loader2 size={12} className="animate-spin shrink-0 text-cyan-300" aria-hidden="true" />
              <span>Parsing with Gemini AI ({shieldTier.toUpperCase()} Shield)...</span>
            </div>
          )}

          {!isParsing && parseError && (
            <div
              role="alert"
              data-testid="sim-error-status"
              className="mt-2.5 px-2.5 py-1.5 rounded-xl bg-rose-500/16 border border-rose-400/35 text-[10.5px] text-rose-100 leading-snug"
            >
              {parseError}
            </div>
          )}

          {!isParsing && !parseError && lastFeedback && (
            <div
              data-testid="sim-last-feedback"
              data-outcome={lastFeedback.outcome}
              data-classification={lastFeedback.classification}
              className={`mt-2.5 px-2.5 py-2 rounded-xl border text-[10.5px] leading-snug ${
                lastFeedback.outcome === 'shielded'
                  ? 'bg-amber-400/12 border-amber-300/30 text-amber-100'
                  : 'bg-cyan-400/12 border-cyan-300/30 text-cyan-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-1 truncate">
                  {lastFeedback.outcome === 'shielded' ? (
                    <Shield size={11} className="text-amber-300 shrink-0" aria-hidden="true" />
                  ) : (
                    <Sparkles size={11} className="text-cyan-300 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">
                    {lastFeedback.outcome === 'shielded'
                      ? `SHIELDED · ${lastFeedback.shieldCategory}`
                      : `${lastFeedback.classification} · ${lastFeedback.actionLabel}`}
                  </span>
                </span>
                <span className="text-[9.5px] opacity-75 shrink-0 tabular-nums">
                  ✨ {activeCount} · 🛡️ {silencedCount}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-white/75 line-clamp-2">{lastFeedback.reason}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
