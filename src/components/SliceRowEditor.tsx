import { Check, Sparkles, Zap } from 'lucide-react';
import type { InstalledApp, RingTarget } from '../types/launcher';
import {
  SHIZUKU_POWER_ACTIONS,
  type ShizukuActionId,
} from '../utils/shizukuBridge';
import {
  type InnerSliceKind,
  type InnerSliceSpec,
  MAX_SUBRING_COUNT,
  MIN_SUBRING_COUNT,
  SECONDARY_ACTION_OPTIONS,
  SUB_RING_OPTIONS,
  SYSTEM_NAV_OPTIONS,
  type SecondaryActionId,
  clampSubRingCount,
  getTopAuraRightNowAction,
} from '../utils/slicesArchitect';
import { AppIconGlyph, SliceSymbol } from './AppIconGlyph';

interface SliceRowEditorProps {
  spec: InnerSliceSpec;
  apps: InstalledApp[];
  shizukuConnected: boolean;
  workRingAppIds: string[];
  mediaRingAppIds: string[];
  onChangeSpec: (patch: Partial<InnerSliceSpec>) => void;
  onToggleAppInSubRing: (appId: string, target: RingTarget) => void;
  onRequireShizukuSetup: (actionId: ShizukuActionId) => void;
  onClose: () => void;
  liveAuraSubtitle?: string;
}

const SLICE_TYPE_TABS: { id: InnerSliceKind; label: string }[] = [
  { id: 'sub-ring', label: 'App Sub-Ring' },
  { id: 'system-nav', label: 'System Nav' },
  { id: 'app-or-shizuku', label: 'App / Shizuku' },
  { id: 'aura-smart', label: '✨ AURA Smart' },
];

export function SliceRowEditor({
  spec,
  apps,
  shizukuConnected,
  workRingAppIds,
  mediaRingAppIds,
  onChangeSpec,
  onToggleAppInSubRing,
  onRequireShizukuSetup,
  onClose,
  liveAuraSubtitle,
}: SliceRowEditorProps) {
  const topAuraItem = getTopAuraRightNowAction();
  const isShizukuSelected = Boolean(spec.shizukuActionId);

  const subRingCount = clampSubRingCount(spec.subRingCount, 5);
  const editableSubRingTarget: RingTarget | null =
    spec.kind === 'sub-ring' && spec.subRingId === 'work'
      ? 'work'
      : spec.kind === 'sub-ring' && spec.subRingId === 'media'
        ? 'media'
        : null;
  const subRingPinnedIds =
    editableSubRingTarget === 'work'
      ? workRingAppIds
      : editableSubRingTarget === 'media'
        ? mediaRingAppIds
        : [];

  return (
    <div
      data-testid={`slice-editor-${spec.id}`}
      className="px-4 py-4 bg-[#F8FAFC] border-t border-[#E4E7EC] space-y-4"
    >
      {/* 1. Slice Type Selector (4 Supported Slice Types) */}
      <div className="space-y-2">
        <div className="text-[11px] font-semibold text-[#4B5563]">Slice Type</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {SLICE_TYPE_TABS.map((tab) => {
            const active = spec.kind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`slice-type-tab-${tab.id}`}
                aria-pressed={active}
                onClick={() => onChangeSpec({ kind: tab.id })}
                className={`px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#111827] text-white border-[#111827]'
                    : 'bg-white text-[#374151] border-[#D8DCE3] hover:border-[#111827]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Primary Release Action Configuration per Slice Type */}
      {spec.kind === 'sub-ring' && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[#4B5563]">Sub-Ring Source</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {SUB_RING_OPTIONS.map((opt) => {
                const active = (spec.subRingId ?? 'apps') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`subring-source-${opt.id}`}
                    aria-pressed={active}
                    onClick={() =>
                      onChangeSpec({
                        subRingId: opt.id,
                        subRingCount: opt.defaultCount,
                      })
                    }
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[#FFF5F2] border-[#D94826] text-[#111827]'
                        : 'bg-white border-[#E4E7EC] text-[#374151] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <SliceSymbol
                      iconType={opt.iconType}
                      size={14}
                      color={active ? '#D94826' : '#4B5563'}
                    />
                    <span className="text-xs font-semibold truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Customizable Button Count */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white border border-[#E4E7EC]">
            <div>
              <div className="text-xs font-semibold text-[#111827]">Sub-Ring Button Count</div>
              <div className="text-[11px] text-[#6B7280]">
                How many radial buttons expand when dwelling on this slice
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Decrease sub-ring button count"
                disabled={subRingCount <= MIN_SUBRING_COUNT}
                onClick={() => onChangeSpec({ subRingCount: subRingCount - 1 })}
                className="w-8 h-8 rounded-lg border border-[#D8DCE3] bg-white text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-35"
              >
                −
              </button>
              <span
                data-testid="subring-count-value"
                className="w-16 text-center text-xs font-mono font-semibold text-[#111827] tabular-nums"
              >
                {subRingCount} btns
              </span>
              <button
                type="button"
                aria-label="Increase sub-ring button count"
                disabled={subRingCount >= MAX_SUBRING_COUNT}
                onClick={() => onChangeSpec({ subRingCount: subRingCount + 1 })}
                className="w-8 h-8 rounded-lg border border-[#D8DCE3] bg-white text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-35"
              >
                +
              </button>
            </div>
          </div>

          {/* Quick Pinning for Work / Media Sub-Ring Apps */}
          {editableSubRingTarget && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#4B5563]">
                Pinned Apps in {editableSubRingTarget === 'work' ? 'Work Ring' : 'Media Ring'} (
                {subRingPinnedIds.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {apps.slice(0, 14).map((app) => {
                  const pinned = subRingPinnedIds.includes(app.id);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      aria-pressed={pinned}
                      onClick={() => onToggleAppInSubRing(app.id, editableSubRingTarget)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                        pinned
                          ? 'bg-[#111827] text-white border-[#111827]'
                          : 'bg-white text-[#374151] border-[#D8DCE3] hover:border-[#111827]'
                      }`}
                    >
                      <AppIconGlyph app={app} size={15} />
                      <span>{app.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {spec.kind === 'system-nav' && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-[#4B5563]">
            Primary Release Action · System Navigation
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {SYSTEM_NAV_OPTIONS.map((opt) => {
              const active = (spec.systemAction ?? 'home') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`sysnav-option-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => onChangeSpec({ systemAction: opt.id })}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-[#FFF5F2] border-[#D94826] text-[#111827]'
                      : 'bg-white border-[#E4E7EC] text-[#374151] hover:border-[#9CA3AF]'
                  }`}
                >
                  <SliceSymbol
                    iconType={opt.iconType}
                    size={14}
                    color={active ? '#D94826' : '#4B5563'}
                  />
                  <span className="text-xs font-semibold truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {spec.kind === 'app-or-shizuku' && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#4B5563]">
                Individual App (keeps Velocity-Gated Arm &amp; Push)
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-[144px] overflow-y-auto sensu-scroll pr-1">
              {apps.map((app) => {
                const active = !isShizukuSelected && spec.appId === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    data-testid={`slice-app-option-${app.id}`}
                    aria-pressed={active}
                    onClick={() => onChangeSpec({ appId: app.id, shizukuActionId: undefined })}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[#FFF5F2] border-[#D94826] text-[#111827]'
                        : 'bg-white border-[#E4E7EC] text-[#374151] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <AppIconGlyph app={app} size={18} />
                    <span className="text-[11px] font-medium truncate">{app.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[#E4E7EC]">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#111827]">
              <Zap size={12} className="text-amber-500 fill-amber-400" aria-hidden="true" />
              <span>Or assign a Shizuku Power Toggle directly to this wedge</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {SHIZUKU_POWER_ACTIONS.map((item) => {
                const active = spec.shizukuActionId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`slice-shizuku-option-${item.id}`}
                    aria-pressed={active}
                    onClick={() => {
                      if (!shizukuConnected) {
                        onRequireShizukuSetup(item.id);
                        return;
                      }
                      onChangeSpec({ shizukuActionId: item.id, appId: undefined });
                    }}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[#0F172A] text-white border-[#38BDF8]'
                        : 'bg-[#0F172A]/95 text-slate-200 border-[#1E293B] hover:border-slate-500'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <SliceSymbol iconType={item.iconType} size={13} color="#FCD34D" />
                      <span className="text-[11px] font-semibold truncate">{item.shortLabel}</span>
                    </span>
                    {active && <Check size={12} className="text-sky-300 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {spec.kind === 'aura-smart' && (
        <div className="rounded-xl bg-[#0F172A] text-white border border-[#1E293B] p-3.5 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
            <Sparkles size={13} aria-hidden="true" />
            <span>Dynamic #1 AI-Parsed Right-Now Action</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Automatically surfaces your highest-signal contextual priority directly in Arc&apos;s
            Inner Ring—currently{' '}
            <span className="font-semibold text-white">
              {liveAuraSubtitle ? `✨ ${liveAuraSubtitle}` : `${topAuraItem.emoji} ${topAuraItem.title}`}
            </span>
            .
          </p>
        </div>
      )}

      {/* 3. Dual-Action Secondary Trigger (Hold / Over-Pull) */}
      <div className="pt-2 border-t border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <label
            htmlFor={`secondary-action-${spec.id}`}
            className="text-xs font-semibold text-[#111827] block"
          >
            Secondary Action (Hold / Over-Pull)
          </label>
          <span className="text-[11px] text-[#6B7280] block">
            Pair release with an alternate hold gesture (e.g., Home / AURA Right-Now Brief)
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <select
            id={`secondary-action-${spec.id}`}
            data-testid={`secondary-action-select-${spec.id}`}
            value={spec.secondaryAction}
            onChange={(e) =>
              onChangeSpec({ secondaryAction: e.target.value as SecondaryActionId })
            }
            className="h-9 px-3 rounded-lg bg-white border border-[#D8DCE3] text-xs font-medium text-[#111827] focus:outline-none focus:border-[#111827]"
          >
            {SECONDARY_ACTION_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            data-testid={`slice-editor-done-${spec.id}`}
            onClick={onClose}
            className="px-3.5 h-9 rounded-lg bg-[#111827] hover:bg-[#1F2937] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
