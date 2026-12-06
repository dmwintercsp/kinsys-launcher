import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Pencil,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import { WALLPAPERS } from '../data/apps';
import type {
  CurvedSliderMode,
  DeviceRuntimeState,
  InstalledApp,
  LauncherConfig,
  PieSlice,
  RingTarget,
} from '../types/launcher';
import {
  CONTEXT_SCENES,
  type ContextSceneId,
  DEFAULT_OUTER_RING_ACTION_IDS,
  MAX_OUTER_RING_SLOTS,
  type OuterActionId,
  SHIZUKU_POWER_ACTIONS,
  type ShizukuActionId,
  buildOuterSliceFromId,
  isShizukuActionId,
  isShizukuToggleActive,
} from '../utils/shizukuBridge';
import {
  type InnerSliceSpec,
  MAX_INNER_SLICES,
  describeInnerSliceKind,
  getSecondaryActionLabel,
} from '../utils/slicesArchitect';
import { AppIconGlyph, SliceSymbol } from './AppIconGlyph';
import { SliceRowEditor } from './SliceRowEditor';
import { SlicesArcPreview } from './SlicesArcPreview';

interface RingEditorPanelProps {
  config: LauncherConfig;
  runtime: DeviceRuntimeState;
  apps: InstalledApp[];
  ring1Slices: PieSlice[];
  outerSlices: PieSlice[];
  onUpdateConfig: (patch: Partial<LauncherConfig>) => void;
  onMoveInnerSlice: (index: number, dir: 'up' | 'down') => void;
  onReorderInnerSlices: (fromIndex: number, toIndex: number) => void;
  onAddInnerSlice: () => string | null;
  onUpdateInnerSlice: (sliceId: string, patch: Partial<InnerSliceSpec>) => void;
  onRemoveInnerSlice: (sliceId: string) => void;
  onToggleAppInRing: (appId: string, target: RingTarget) => void;
  onToggleShizukuConnected: () => void;
  onTapShizukuAction: (actionId: ShizukuActionId) => void;
  onRequireShizukuForSlice: (sliceId: string, actionId: ShizukuActionId) => void;
  onToggleOuterRingAction: (actionId: OuterActionId) => void;
  onToggleSceneShizukuAction: (sceneId: ContextSceneId, actionId: ShizukuActionId) => void;
  onRunContextScene: (sceneId: ContextSceneId) => void;
  onPreviewFan: () => void;
}

const SLIDER_CARD_OPTIONS: {
  id: CurvedSliderMode;
  label: string;
  desc: string;
}[] = [
  {
    id: 'dual',
    label: 'Dual',
    desc: 'Brightness upper arc + Media Volume lower arc',
  },
  {
    id: 'brightness',
    label: 'Brightness only',
    desc: 'Full-span curved screen brightness vernier',
  },
  {
    id: 'volume',
    label: 'Media Volume only',
    desc: 'Full-span curved media volume vernier',
  },
  {
    id: 'off',
    label: 'Off',
    desc: 'Hide perimeter curved sliders',
  },
];

export function RingEditorPanel({
  config,
  runtime,
  apps,
  ring1Slices,
  outerSlices,
  onUpdateConfig,
  onMoveInnerSlice,
  onReorderInnerSlices,
  onAddInnerSlice,
  onUpdateInnerSlice,
  onRemoveInnerSlice,
  onToggleAppInRing,
  onToggleShizukuConnected,
  onTapShizukuAction,
  onRequireShizukuForSlice,
  onToggleOuterRingAction,
  onToggleSceneShizukuAction,
  onRunContextScene,
  onPreviewFan,
}: RingEditorPanelProps) {
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(
    () => config.innerSlices[0]?.id ?? null
  );
  const [editingSliceId, setEditingSliceId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [selectedScene, setSelectedScene] = useState<ContextSceneId>('night');

  const appsById = useMemo(() => new Map(apps.map((a) => [a.id, a])), [apps]);
  const activeSelectedId = config.innerSlices.some((s) => s.id === selectedSliceId)
    ? selectedSliceId
    : config.innerSlices[0]?.id ?? null;

  const activeSceneMeta = CONTEXT_SCENES.find((s) => s.id === selectedScene) ?? CONTEXT_SCENES[0];
  const activeSceneActions = config.sceneShizukuActions[selectedScene] ?? [];

  const handleAddSliceClick = () => {
    const addedId = onAddInnerSlice();
    if (addedId) {
      setSelectedSliceId(addedId);
      setEditingSliceId(addedId);
    }
  };

  const handleMoveClick = (idx: number, dir: 'up' | 'down', sliceId: string) => {
    setSelectedSliceId(sliceId);
    onMoveInnerSlice(idx, dir);
  };

  const handleRemoveClick = (sliceId: string) => {
    if (editingSliceId === sliceId) setEditingSliceId(null);
    onRemoveInnerSlice(sliceId);
  };

  return (
    <div className="space-y-6" data-testid="slices-architect-panel">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
            Arc Slices Architect
          </h1>
          <p className="text-sm text-[#4B5563]">
            Arrange up to 7 right-edge pie wedges, switch Arc Skins live, pair dual hold actions,
            and configure the outer ring and curved sliders.
          </p>
        </div>
        <button
          type="button"
          onClick={onPreviewFan}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D94826] text-white hover:bg-[#C03D1E] transition-colors whitespace-nowrap shrink-0"
        >
          Preview Ring Live
        </button>
      </div>

      {/* 1. LIVE INTERACTIVE TOP PREVIEW */}
      <SlicesArcPreview
        ring1Slices={ring1Slices}
        outerSlices={outerSlices}
        outerRingEnabled={config.outerRingEnabled}
        sliderMode={config.sliderMode}
        edgeControlStyle={config.edgeControlStyle}
        motionStyle={config.motionStyle}
        arcSkin={config.arcSkin}
        theme={config.theme}
        wallpaper={WALLPAPERS.find((w) => w.id === config.wallpaperId) ?? WALLPAPERS[0]}
        appsById={appsById}
        selectedSliceId={activeSelectedId}
        onSelectSlice={(id) => setSelectedSliceId(id)}
        onEditSelectedSlice={(id) => {
          setSelectedSliceId(id);
          setEditingSliceId((cur) => (cur === id ? null : id));
        }}
      />

      {/* 2. REORDERABLE INNER PIE SLICES (UP TO 7, TOP-TO-BOTTOM) */}
      <section className="space-y-3" data-testid="inner-slices-section">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#111827]">
              Inner Pie Slices · Top to Bottom
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Tap a slice to highlight its wedge above, reorder via arrows or drag handle, or edit
              release &amp; hold actions.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span
              data-testid="inner-slices-count"
              className="text-xs font-mono text-[#4B5563] tabular-nums"
            >
              {config.innerSlices.length} / {MAX_INNER_SLICES} slices
            </span>
            <button
              type="button"
              data-testid="add-inner-slice-btn"
              disabled={config.innerSlices.length >= MAX_INNER_SLICES}
              onClick={handleAddSliceClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-[#1F2937] text-white text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Plus size={13} aria-hidden="true" />
              <span>Add Slice</span>
            </button>
          </div>
        </div>

        <div
          className="divide-y divide-[#ECEEF2] rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden"
          data-testid="inner-slices-list"
        >
          {config.innerSlices.map((spec, idx) => {
            const resolved = ring1Slices[idx];
            const isSelected = spec.id === activeSelectedId;
            const isEditing = spec.id === editingSliceId;
            const app = resolved?.appId ? appsById.get(resolved.appId) : undefined;
            const secondaryLabel = getSecondaryActionLabel(spec.secondaryAction);
            const isDragging = dragIndex === idx;
            const isDragTarget = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;

            return (
              <div
                key={spec.id}
                data-testid={`slice-row-${idx}`}
                data-slice-id={spec.id}
                data-selected={String(isSelected)}
                draggable
                onDragStart={() => {
                  setDragIndex(idx);
                  setSelectedSliceId(spec.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverIndex(idx);
                }}
                onDragLeave={() => {
                  if (dragOverIndex === idx) setDragOverIndex(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIndex !== null && dragIndex !== idx) {
                    onReorderInnerSlices(dragIndex, idx);
                    setSelectedSliceId(spec.id);
                  }
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={`transition-colors ${
                  isDragging
                    ? 'opacity-50'
                    : isDragTarget
                      ? 'bg-[#FFF5F2]'
                      : isSelected
                        ? 'bg-[#F8FAFC]'
                        : 'bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-2.5">
                  {/* Clickable Row Body (Highlights Wedge in Live Preview) */}
                  <button
                    type="button"
                    data-testid={`slice-row-select-${spec.id}`}
                    onClick={() => setSelectedSliceId(spec.id)}
                    aria-pressed={isSelected}
                    className="flex-1 min-w-0 flex items-center gap-2.5 sm:gap-3 text-left py-0.5 rounded-lg focus-visible:outline-2 focus-visible:outline-[#111827]"
                  >
                    <span
                      className="text-[#9CA3AF] cursor-grab active:cursor-grabbing shrink-0 hidden sm:inline-flex"
                      aria-hidden="true"
                    >
                      <GripVertical size={14} />
                    </span>

                    <span
                      className={`text-xs font-mono tabular-nums w-5 shrink-0 ${
                        isSelected ? 'text-[#D94826] font-semibold' : 'text-[#9CA3AF]'
                      }`}
                    >
                      0{idx + 1}
                    </span>

                    {/* Slice Icon */}
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                        resolved?.isAuraSmart
                          ? 'bg-[#0F172A] border-sky-300/60'
                          : resolved?.privileged
                            ? 'bg-[#0F172A] border-amber-300/50'
                            : isSelected
                              ? 'bg-[#FFF5F2] border-[#D94826]/40'
                              : 'bg-[#F3F4F6] border-[#E4E7EC]'
                      }`}
                    >
                      {app ? (
                        <AppIconGlyph app={app} size={22} />
                      ) : resolved ? (
                        <SliceSymbol
                          iconType={resolved.iconType}
                          size={15}
                          color={
                            resolved.isAuraSmart
                              ? '#BAE6FD'
                              : resolved.privileged
                                ? '#FCD34D'
                                : isSelected
                                  ? '#D94826'
                                  : '#1F2937'
                          }
                        />
                      ) : (
                        <Sparkles size={14} className="text-slate-400" aria-hidden="true" />
                      )}
                    </span>

                    {/* Slice Title & Clean Unboxed Dual-Action Metadata */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {resolved?.privileged && (
                          <Zap
                            size={11}
                            className="text-amber-500 fill-amber-400 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="text-sm font-semibold text-[#111827] truncate">
                          {resolved?.label ?? spec.id}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6B7280] truncate">
                        <span>{describeInnerSliceKind(spec)}</span>
                        {secondaryLabel && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-[#1D4ED8] font-medium">
                              Hold: {secondaryLabel}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Reorder + Edit + Delete Controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-testid={`slice-move-up-${spec.id}`}
                      disabled={idx === 0}
                      onClick={() => handleMoveClick(idx, 'up', spec.id)}
                      aria-label={`Move ${resolved?.label ?? 'slice'} up`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#4B5563] hover:bg-[#ECEEF2] disabled:opacity-30 transition-colors"
                    >
                      <ArrowUp size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      data-testid={`slice-move-down-${spec.id}`}
                      disabled={idx === config.innerSlices.length - 1}
                      onClick={() => handleMoveClick(idx, 'down', spec.id)}
                      aria-label={`Move ${resolved?.label ?? 'slice'} down`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#4B5563] hover:bg-[#ECEEF2] disabled:opacity-30 transition-colors"
                    >
                      <ArrowDown size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      data-testid={`edit-slice-btn-${spec.id}`}
                      aria-expanded={isEditing}
                      aria-label={`Edit ${resolved?.label ?? 'slice'}`}
                      onClick={() => {
                        setSelectedSliceId(spec.id);
                        setEditingSliceId((cur) => (cur === spec.id ? null : spec.id));
                      }}
                      className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-semibold transition-colors ${
                        isEditing
                          ? 'bg-[#111827] text-white'
                          : 'bg-[#F3F4F6] text-[#111827] hover:bg-[#E5E7EB]'
                      }`}
                    >
                      <Pencil size={12} aria-hidden="true" />
                      <span className="hidden sm:inline">Edit</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`delete-slice-btn-${spec.id}`}
                      disabled={config.innerSlices.length <= 1}
                      onClick={() => handleRemoveClick(spec.id)}
                      aria-label={`Remove ${resolved?.label ?? 'slice'}`}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-red-600 hover:bg-red-50 disabled:opacity-30 transition-colors"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Inline Dual-Action Slice Editor */}
                {isEditing && (
                  <SliceRowEditor
                    spec={spec}
                    apps={apps}
                    shizukuConnected={config.shizukuConnected}
                    workRingAppIds={config.workRingAppIds}
                    mediaRingAppIds={config.mediaRingAppIds}
                    onChangeSpec={(patch) => onUpdateInnerSlice(spec.id, patch)}
                    onToggleAppInSubRing={onToggleAppInRing}
                    onRequireShizukuSetup={(actionId) =>
                      onRequireShizukuForSlice(spec.id, actionId)
                    }
                    onClose={() => setEditingSliceId(null)}
                    liveAuraSubtitle={resolved?.isAuraSmart ? resolved.subtitle : undefined}
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>

      <hr className="border-[#E4E7EC]" />

      {/* 3. DEDICATED 'AROUND THE PIE' SUB-PANELS (OUTER RING + SLIDERS) */}
      <section className="space-y-4" data-testid="around-the-pie-section">
        <div>
          <h2 className="font-display text-sm font-semibold text-[#111827]">Around the Pie</h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Perimeter quick-action buttons, privileged Shizuku toggles, and curved thumb sliders.
          </p>
        </div>

        {/* Card A: Outer Ring (Up to 6 Perimeter Buttons + Shizuku Power Actions) */}
        <div
          data-testid="around-pie-outer-ring-card"
          className="rounded-2xl border border-[#E4E7EC] bg-[#FAFBFC] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-semibold text-[#111827]">Outer Ring</h3>
                <span className="text-xs font-mono text-[#6B7280] tabular-nums">
                  {config.outerRingActionIds.length} / {MAX_OUTER_RING_SLOTS} buttons
                </span>
              </div>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Configure up to 6 always-visible perimeter buttons around the inner pie.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              data-testid="outer-ring-enabled-switch"
              aria-checked={config.outerRingEnabled}
              aria-label="Toggle Outer Ring perimeter buttons"
              onClick={() => onUpdateConfig({ outerRingEnabled: !config.outerRingEnabled })}
              className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                config.outerRingEnabled
                  ? 'bg-[#D94826] justify-end'
                  : 'bg-[#D1D5DB] justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
            </button>
          </div>

          {/* Active Outer Perimeter Buttons Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {config.outerRingActionIds.map((actionId, idx) => {
              const slice = buildOuterSliceFromId(actionId);
              const isPriv = isShizukuActionId(actionId);
              return (
                <div
                  key={actionId}
                  data-testid={`outer-ring-slot-${actionId}`}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border ${
                    isPriv
                      ? 'bg-[#0F172A] text-white border-[#1E293B]'
                      : 'bg-white text-[#111827] border-[#E4E7EC]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isPriv ? 'text-slate-400' : 'text-[#9CA3AF]'
                      }`}
                    >
                      0{idx + 1}
                    </span>
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isPriv ? 'bg-amber-400/15' : 'bg-[#F3F4F6]'
                      }`}
                    >
                      <SliceSymbol
                        iconType={slice.iconType}
                        size={14}
                        color={isPriv ? '#FCD34D' : '#111827'}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate flex items-center gap-1">
                        {isPriv && (
                          <Zap
                            size={10}
                            className="text-amber-300 fill-amber-300 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span>{slice.label}</span>
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          isPriv ? 'text-slate-400' : 'text-[#6B7280]'
                        }`}
                      >
                        {isPriv ? 'Shizuku Power Action' : 'Standard Outer Button'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleOuterRingAction(actionId)}
                    aria-label={`Remove ${slice.label} from Outer Ring`}
                    className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors shrink-0 ${
                      isPriv
                        ? 'text-slate-400 hover:text-rose-300 hover:bg-white/10'
                        : 'text-[#6B7280] hover:text-red-600 hover:bg-red-50'
                    }`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Standard Outer Controls Picker Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#6B7280] mr-1">Standard buttons:</span>
            {DEFAULT_OUTER_RING_ACTION_IDS.map((stdId) => {
              const slice = buildOuterSliceFromId(stdId);
              const assigned = config.outerRingActionIds.includes(stdId);
              return (
                <button
                  key={stdId}
                  type="button"
                  onClick={() => onToggleOuterRingAction(stdId)}
                  aria-pressed={assigned}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                    assigned
                      ? 'bg-[#111827] text-white border-[#111827]'
                      : 'bg-white text-[#4B5563] border-[#D8DCE3] hover:border-[#111827]'
                  }`}
                >
                  <span>{slice.label}</span>
                </button>
              );
            })}
          </div>

          {/* Dedicated Shizuku Power Actions & Context Scenes */}
          <div
            className="rounded-xl border border-[#1E293B] bg-[#0D1320] text-white p-4 space-y-3.5"
            data-testid="shizuku-power-actions-section"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Zap size={13} className="text-amber-300 fill-amber-300" aria-hidden="true" />
                  <h4 className="font-display text-xs font-semibold text-white">
                    Shizuku Power Actions
                  </h4>
                </div>
                <p className="text-[11px] text-slate-400">
                  Privileged system toggles for Arc&apos;s Outer Ring &amp; Context Scenes—no root
                  or PC required.
                </p>
              </div>

              <button
                type="button"
                data-testid="shizuku-status-toggle"
                aria-pressed={config.shizukuConnected}
                onClick={onToggleShizukuConnected}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  config.shizukuConnected
                    ? 'bg-emerald-400/15 text-emerald-200 border-emerald-400/40 hover:bg-emerald-400/22'
                    : 'bg-amber-400/12 text-amber-200 border-amber-300/35 hover:bg-amber-400/20'
                }`}
              >
                <Zap
                  size={11}
                  className={
                    config.shizukuConnected
                      ? 'text-emerald-300 fill-emerald-300'
                      : 'text-amber-300 fill-amber-300'
                  }
                  aria-hidden="true"
                />
                <span>Shizuku · {config.shizukuConnected ? 'Connected' : 'Not Connected'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SHIZUKU_POWER_ACTIONS.map((item) => {
                const inOuter = config.outerRingActionIds.includes(item.id);
                const activeOn = isShizukuToggleActive(runtime, item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`shizuku-action-btn-${item.id}`}
                    aria-pressed={config.shizukuConnected ? inOuter : false}
                    onClick={() => onTapShizukuAction(item.id)}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border text-left transition-all ${
                      config.shizukuConnected && inOuter
                        ? 'bg-sky-400/14 border-sky-300/55 text-white'
                        : 'bg-white/5 border-white/10 hover:border-white/25 text-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          config.shizukuConnected && inOuter ? 'bg-sky-400/25' : 'bg-white/8'
                        }`}
                      >
                        <SliceSymbol
                          iconType={item.iconType}
                          size={14}
                          color={config.shizukuConnected && inOuter ? '#BAE6FD' : '#E2E8F0'}
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate flex items-center gap-1">
                          <Zap
                            size={10}
                            className="text-amber-300 fill-amber-300 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {config.shizukuConnected
                            ? item.isToggle
                              ? `${activeOn ? 'Currently On' : 'Currently Off'} · ${
                                  inOuter ? 'On Outer Ring' : 'Tap to assign'
                                }`
                              : inOuter
                                ? 'On Outer Ring · Tap to remove'
                                : 'Tap to assign to Outer Ring'
                            : 'Tap to connect Shizuku'}
                        </div>
                      </div>
                    </div>

                    {config.shizukuConnected ? (
                      inOuter ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-400/20 text-sky-200 text-[10px] font-semibold shrink-0">
                          <Check size={11} aria-hidden="true" />
                          <span>Outer</span>
                        </span>
                      ) : (
                        <Plus size={14} className="text-slate-400 shrink-0" aria-hidden="true" />
                      )
                    ) : (
                      <span className="text-[10px] font-semibold text-amber-200/85 shrink-0">
                        Setup
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Context Scenes */}
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-white">Context Scenes</div>
                  <div className="text-[11px] text-slate-400">
                    Bundle privileged Shizuku toggles and trigger them in one tap
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-white/8">
                  {CONTEXT_SCENES.map((scene) => {
                    const active = selectedScene === scene.id;
                    return (
                      <button
                        key={scene.id}
                        type="button"
                        data-testid={`shizuku-scene-tab-${scene.id}`}
                        onClick={() => setSelectedScene(scene.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                          active ? 'bg-white text-[#0F172A]' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {scene.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {SHIZUKU_POWER_ACTIONS.map((item) => {
                    const inScene = activeSceneActions.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`scene-${selectedScene}-action-${item.id}`}
                        aria-pressed={inScene}
                        onClick={() => onToggleSceneShizukuAction(selectedScene, item.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                          inScene
                            ? 'bg-amber-400/18 text-amber-100 border-amber-300/45'
                            : 'bg-white/5 text-slate-300 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <span>{item.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  data-testid={`run-context-scene-${selectedScene}`}
                  onClick={() => onRunContextScene(selectedScene)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#07111F] text-[11px] font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <Play size={11} className="fill-[#07111F]" aria-hidden="true" />
                  <span>Run {activeSceneMeta.label}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Card B: Sliders (Dual, Brightness only, Media Volume only, Off) */}
        <div
          data-testid="around-pie-sliders-card"
          className="rounded-2xl border border-[#E4E7EC] bg-[#FAFBFC] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={14} className="text-[#4B5563]" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-[#111827]">Sliders</h3>
              </div>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Curved perimeter vernier gauges hugging the outside of Arc&apos;s edge fan.
              </p>
            </div>
            <span
              data-testid="sliders-mode-readout"
              className="text-xs font-medium text-[#4B5563] whitespace-nowrap"
            >
              {SLIDER_CARD_OPTIONS.find((o) => o.id === config.sliderMode)?.label}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {SLIDER_CARD_OPTIONS.map((opt) => {
              const active = config.sliderMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`slider-mode-btn-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => onUpdateConfig({ sliderMode: opt.id })}
                  className={`flex flex-col justify-between gap-2 p-3 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-[#111827] text-white border-[#111827] shadow-xs'
                      : 'bg-white text-[#111827] border-[#E4E7EC] hover:border-[#9CA3AF]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-xs font-semibold">{opt.label}</span>
                    <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                      {(opt.id === 'dual' || opt.id === 'brightness') && (
                        <Sun
                          size={12}
                          className={active ? 'text-amber-300' : 'text-amber-500'}
                        />
                      )}
                      {(opt.id === 'dual' || opt.id === 'volume') && (
                        <Volume2
                          size={12}
                          className={active ? 'text-sky-300' : 'text-sky-600'}
                        />
                      )}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] leading-snug ${
                      active ? 'text-slate-300' : 'text-[#6B7280]'
                    }`}
                  >
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
