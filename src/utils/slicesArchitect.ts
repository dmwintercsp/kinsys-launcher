import type {
  InstalledApp,
  PieAction,
  PieHoldAlternate,
  PieSlice,
  SliceIconType,
} from '../types/launcher';
import { type AuraBriefPriorityItem, getAuraBriefSummary } from './auraOrbital';
import {
  type ShizukuActionId,
  getShizukuActionMeta,
  isShizukuActionId,
} from './shizukuBridge';

export const MAX_INNER_SLICES = 7;
export const MIN_SUBRING_COUNT = 2;
export const MAX_SUBRING_COUNT = 8;

export type InnerSliceKind = 'sub-ring' | 'system-nav' | 'app-or-shizuku' | 'aura-smart';

import {groupKeys,groups,isGroup,groupMembers,type Group,type GroupContext} from './arcGroups';
export type SubRingSourceId = Group | 'apps' | 'work' | 'media' | 'recents';

export type KintoTool = 'people' | 'clipboard' | 'compass' | 'weather';
export const KINTO_TOOLS = ['people', 'clipboard', 'compass', 'weather'] as const;
export type SystemNavActionId =
  | KintoTool
  | 'all-apps'
  | 'home'
  | 'back'
  | 'recents'
  | 'quick-settings'
  | 'notifications'
  | 'close-panel';

export type SecondaryActionId =
  | 'none'
  | 'aura-brief'
  | 'previous-app'
  | 'assistant'
  | 'play-pause'
  | 'home'
  | 'back'
  | 'quick-settings'
  | 'notifications'
  | 'all-apps'
  | 'screenshot'
  | 'flashlight'
  | 'dnd'
  | 'lock'
  | ShizukuActionId;

export interface InnerSliceSpec {
  id: string;
  kind: InnerSliceKind;
  /** Used when kind === 'sub-ring' */
  subRingId?: SubRingSourceId;
  groupPackages?: string[];
  groupMode?: 'designed'|'adaptive'|'contextual';
  /** Customizable button count (2..8) when kind === 'sub-ring' */
  subRingCount?: number;
  /** Used when kind === 'system-nav' */
  systemAction?: SystemNavActionId;
  /** Used when kind === 'app-or-shizuku' */
  appId?: string;
  /** Used when kind === 'app-or-shizuku' (takes precedence over appId if set) */
  shizukuActionId?: ShizukuActionId;
  /** Optional secondary action triggered on Hold / Over-Pull */
  secondaryAction: SecondaryActionId;
}

export interface SystemNavMeta {
  id: SystemNavActionId;
  label: string;
  shortLabel: string;
  iconType: SliceIconType;
  description: string;
}

export const SYSTEM_NAV_OPTIONS: SystemNavMeta[] = [
  {
    id: 'all-apps',
    label: 'All Apps',
    shortLabel: 'Apps',
    iconType: 'all-apps',
    description: 'Opens the A–Z app drawer',
  },
  {
    id: 'people', label: 'People', shortLabel: 'People', iconType: 'people',
    description: 'Call or message a saved contact',
  },
  {
    id: 'clipboard', label: 'Clipboard', shortLabel: 'Clipboard', iconType: 'clipboard',
    description: 'Read and copy text on demand',
  },
  {
    id: 'compass', label: 'Compass', shortLabel: 'Compass', iconType: 'compass',
    description: 'Check magnetic north',
  },
  {
    id: 'weather', label: 'Weather', shortLabel: 'Weather', iconType: 'weather',
    description: 'See local weather',
  },
  {
    id: 'quick-settings',
    label: 'Quick Settings',
    shortLabel: 'QS',
    iconType: 'quick-settings',
    description: 'Expands system hardware tiles & toggles',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    shortLabel: 'Alerts',
    iconType: 'notifications',
    description: 'Pulls down live notification shade',
  },
  {
    id: 'back',
    label: 'Back',
    shortLabel: 'Back',
    iconType: 'sys-back',
    description: 'Navigates back or closes active view',
  },
  {
    id: 'home',
    label: 'Home',
    shortLabel: 'Home',
    iconType: 'sys-home',
    description: 'Returns directly to Kinto home screen',
  },
  {
    id: 'recents',
    label: 'Recents',
    shortLabel: 'Recents',
    iconType: 'sub-recents',
    description: 'Opens recent apps switcher',
  },
  {
    id: 'close-panel',
    label: 'Close Panel',
    shortLabel: 'Close',
    iconType: 'close-panel',
    description: 'Dismisses Arc without triggering an action',
  },
];

export interface SubRingMeta {
  id: SubRingSourceId;
  label: string;
  shortLabel: string;
  iconType: SliceIconType;
  defaultCount: number;
  description: string;
}

export const SUB_RING_OPTIONS: SubRingMeta[] = [
  ...groupKeys.map(id=>({id,label:groups[id][0],shortLabel:groups[id][0],iconType:groups[id][1],
    defaultCount:6,description:'Installed apps · '+groups[id][0]})),
  {
    id: 'apps',
    label: 'Apps Ring',
    shortLabel: 'Apps',
    iconType: 'all-apps',
    defaultCount: 6,
    description: 'Curated multi-app sub-ring with custom button count',
  },
  {
    id: 'work',
    label: 'Work Ring',
    shortLabel: 'Work',
    iconType: 'sub-work',
    defaultCount: 5,
    description: 'Productivity & communication sub-ring',
  },
  {
    id: 'media',
    label: 'Media Ring',
    shortLabel: 'Media',
    iconType: 'sub-media',
    defaultCount: 4,
    description: 'Music, video, podcasts & gallery sub-ring',
  },
  {
    id: 'recents',
    label: 'Recents Ring',
    shortLabel: 'Recents',
    iconType: 'sub-recents',
    defaultCount: 4,
    description: 'Live recently launched apps sub-ring',
  },
];

export interface SecondaryActionMeta {
  id: SecondaryActionId;
  label: string;
  iconType: SliceIconType;
  privileged?: boolean;
}

export const SECONDARY_ACTION_OPTIONS: SecondaryActionMeta[] = [
  { id: 'none', label: 'None (Release only)', iconType: 'close-panel' },
  { id: 'aura-brief', label: 'AURA Right-Now Brief', iconType: 'aura-smart' },
  { id: 'previous-app', label: 'Previous app', iconType: 'previous-app' },
  { id: 'assistant', label: 'Assistant', iconType: 'assistant' },
  { id: 'play-pause', label: 'Play / Pause', iconType: 'play-pause' },
  { id: 'home', label: 'Home', iconType: 'sys-home' },
  { id: 'back', label: 'Back', iconType: 'sys-back' },
  { id: 'quick-settings', label: 'Quick Settings', iconType: 'quick-settings' },
  { id: 'notifications', label: 'Notifications', iconType: 'notifications' },
  { id: 'all-apps', label: 'All Apps', iconType: 'all-apps' },
  { id: 'screenshot', label: 'Screenshot', iconType: 'screenshot' },
  { id: 'flashlight', label: 'Flashlight', iconType: 'flashlight' },
  { id: 'dnd', label: 'Do Not Disturb', iconType: 'dnd' },
  { id: 'lock', label: 'Lock screen', iconType: 'lock' },
  { id: 'shizuku-wifi', label: '⚡ Wi-Fi', iconType: 'wifi', privileged: true },
  { id: 'shizuku-bluetooth', label: '⚡ Bluetooth', iconType: 'bluetooth', privileged: true },
  { id: 'shizuku-dark-theme', label: '⚡ Dark Theme', iconType: 'dark-theme', privileged: true },
  {
    id: 'shizuku-battery-saver',
    label: '⚡ Battery Saver',
    iconType: 'battery-saver',
    privileged: true,
  },
  {
    id: 'shizuku-close-bg-app',
    label: '⚡ Close Background App',
    iconType: 'close-bg-app',
    privileged: true,
  },
];

/**
 * 6 sensible default slices arranged top-to-bottom (leaving 1 slot ready for "+ Add Slice"
 * up to 7 active wedges), preserving All Apps, Messages, Work Ring, Media Ring, Recents,
 * and showcasing the dynamic AURA Smart Slice out of the box.
 */
export const DEFAULT_INNER_SLICE_SPECS: InnerSliceSpec[] = [
  {
    id: 'all-apps',
    kind: 'system-nav',
    systemAction: 'all-apps',
    secondaryAction: 'assistant',
  },
  {
    id: 'aura-smart',
    kind: 'aura-smart',
    secondaryAction: 'aura-brief',
  },
  {
    id: 'fav-messages',
    kind: 'app-or-shizuku',
    appId: 'messages',
    secondaryAction: 'none',
  },
  {
    id: 'sub-work',
    kind: 'sub-ring',
    subRingId: 'work',
    subRingCount: 5,
    secondaryAction: 'none',
  },
  {
    id: 'sub-media',
    kind: 'sub-ring',
    subRingId: 'media',
    subRingCount: 4,
    secondaryAction: 'play-pause',
  },
  {
    id: 'sub-recents',
    kind: 'sub-ring',
    subRingId: 'recents',
    subRingCount: 4,
    secondaryAction: 'previous-app',
  },
];

const VALID_KINDS: InnerSliceKind[] = [
  'sub-ring',
  'system-nav',
  'app-or-shizuku',
  'aura-smart',
];
const VALID_SUB_RINGS: SubRingSourceId[] = ['apps', 'work', 'media', 'recents', ...groupKeys];
const VALID_SYS_NAV: SystemNavActionId[] = SYSTEM_NAV_OPTIONS.map((o) => o.id);
const VALID_SECONDARY: SecondaryActionId[] = SECONDARY_ACTION_OPTIONS.map((o) => o.id);

export function clampSubRingCount(count: unknown, fallback = 5): number {
  if (typeof count !== 'number' || !Number.isFinite(count)) return fallback;
  return Math.max(MIN_SUBRING_COUNT, Math.min(MAX_SUBRING_COUNT, Math.round(count)));
}

export function getSecondaryActionLabel(id: SecondaryActionId): string | null {
  if (id === 'none') return null;
  const meta = SECONDARY_ACTION_OPTIONS.find((o) => o.id === id);
  return meta ? meta.label : null;
}

export function buildHoldAlternateFromSecondary(
  secondary: SecondaryActionId
): PieHoldAlternate | undefined {
  if (secondary === 'none') return undefined;
  if (isShizukuActionId(secondary)) {
    const meta = getShizukuActionMeta(secondary);
    return {
      label: `⚡ ${meta.label}`,
      iconType: meta.iconType,
      action: { type: 'shizuku-action', actionId: secondary },
    };
  }

  switch (secondary) {
    case 'aura-brief':
      return {
        label: 'AURA Right-Now Brief',
        iconType: 'aura-smart',
        action: { type: 'open-aura-brief' },
      };
    case 'previous-app':
      return {
        label: 'Previous app',
        iconType: 'previous-app',
        action: { type: 'previous-app' },
      };
    case 'assistant':
      return {
        label: 'Assistant',
        iconType: 'assistant',
        action: { type: 'open-assistant' },
      };
    case 'play-pause':
      return {
        label: 'Play / Pause',
        iconType: 'play-pause',
        action: { type: 'toggle-play' },
      };
    case 'home':
      return {
        label: 'Home',
        iconType: 'sys-home',
        action: { type: 'system-nav', nav: 'home' },
      };
    case 'back':
      return {
        label: 'Back',
        iconType: 'sys-back',
        action: { type: 'system-nav', nav: 'back' },
      };
    case 'quick-settings':
      return {
        label: 'Quick Settings',
        iconType: 'quick-settings',
        action: { type: 'system-nav', nav: 'quick-settings' },
      };
    case 'notifications':
      return {
        label: 'Notifications',
        iconType: 'notifications',
        action: { type: 'system-nav', nav: 'notifications' },
      };
    case 'all-apps':
      return {
        label: 'All Apps',
        iconType: 'all-apps',
        action: { type: 'open-drawer' },
      };
    case 'screenshot':
      return {
        label: 'Screenshot',
        iconType: 'screenshot',
        action: { type: 'take-screenshot' },
      };
    case 'flashlight':
      return {
        label: 'Flashlight',
        iconType: 'flashlight',
        action: { type: 'toggle-flashlight' },
      };
    case 'dnd':
      return {
        label: 'Do Not Disturb',
        iconType: 'dnd',
        action: { type: 'toggle-dnd' },
      };
    case 'lock':
      return {
        label: 'Lock screen',
        iconType: 'lock',
        action: { type: 'lock-screen' },
      };
    default:
      return undefined;
  }
}

export function getTopAuraRightNowAction(
  topAuraItem?: AuraBriefPriorityItem | null
): AuraBriefPriorityItem {
  if (topAuraItem) {
    return topAuraItem;
  }
  if (topAuraItem === null) {
    return {
      id: 'aura-ambient',
      appId: 'messages',
      emoji: '✨',
      category: 'AURA Smart',
      title: 'All clear · Tap for Right-Now Brief',
      summary: 'No urgent items waiting right now',
      timeLabel: 'Now',
      actionToast: 'Opening AURA Right-Now Brief',
      actionLabel: 'Open Aura Brief',
    };
  }
  const brief = getAuraBriefSummary('free', false);
  return (
    brief.priorityItems[0] ?? {
      id: 'priority-sync',
      appId: 'calendar',
      emoji: '📅',
      category: 'Upcoming Event',
      title: 'Design Sync in 20m • Tap to join',
      summary: 'Studio B · 4 attendees confirmed',
      timeLabel: 'In 20m',
      actionToast: 'Joining Design Sync · Calendar',
      actionLabel: 'Join Design Sync',
    }
  );
}

/**
 * Resolves a single InnerSliceSpec into a live PieSlice consumed by SensuPieFan & SlicesArcPreview.
 */
export function resolveInnerSliceToPieSlice(params: {
  spec: InnerSliceSpec;
  groupContext?: GroupContext;
  allApps: InstalledApp[];
  ring1AppIds: string[];
  workRingAppIds: string[];
  mediaRingAppIds: string[];
  recentAppIds: string[];
  topAuraItem?: AuraBriefPriorityItem | null;
}): PieSlice {
  const {
    spec,
    allApps,
    ring1AppIds,
    workRingAppIds,
    mediaRingAppIds,
    recentAppIds,
    topAuraItem,
  } = params;
  const byId = new Map(allApps.map((a) => [a.id, a]));
  const holdAlternate = buildHoldAlternateFromSecondary(spec.secondaryAction);

  if (spec.kind === 'aura-smart') {
    const topItem = getTopAuraRightNowAction(topAuraItem);
    const shortSmartLabel = topItem.actionLabel
      ? topItem.actionLabel
      : topItem.title.split('•')[0].trim();
    return {
      id: spec.id,
      label: `✨ ${shortSmartLabel}`,
      subtitle: topItem.title,
      action:
        topAuraItem === null
          ? { type: 'open-aura-brief' }
          : {
              type: 'aura-smart',
              appId: topItem.appId,
              title: topItem.title,
              actionToast: topItem.actionToast,
            },
      iconType: 'aura-smart',
      appId: topAuraItem === null ? undefined : topItem.appId,
      isAuraSmart: true,
      holdAlternate,
    };
  }

  if (spec.kind === 'sub-ring') {
    const source: SubRingSourceId = spec.subRingId ?? 'apps';
    const count = clampSubRingCount(
      spec.subRingCount,
      SUB_RING_OPTIONS.find((o) => o.id === source)?.defaultCount ?? 5
    );

    let candidateIds: string[] = [];
    if (isGroup(source)) {
      candidateIds=groupMembers(spec,allApps,params.groupContext).map(a=>a.id);
      if (!candidateIds.length) return {id:spec.id,label:groups[source][0]+' · All Apps',
        iconType:groups[source][1],subtitle:'No matching apps',action:{type:'open-drawer'}};
    } else if (source === 'work') {
      candidateIds = workRingAppIds;
    } else if (source === 'media') {
      candidateIds = mediaRingAppIds;
    } else if (source === 'recents') {
      candidateIds = recentAppIds;
    } else {
      // 'apps' curated sub-ring: ring1 favorites first, then remaining installed apps
      const ordered = [...ring1AppIds, ...allApps.map((a) => a.id)];
      candidateIds = Array.from(new Set(ordered));
    }

    const appSlices: PieSlice[] = candidateIds
      .filter((id) => byId.has(id))
      .slice(0, count)
      .map((id) => {
        const app = byId.get(id)!;
        return {
          id: `${source}-${app.id}`,
          label: app.label,
          action: { type: 'launch-app', appId: app.id, label: app.label },
          iconType: 'app',
          appId: app.id,
        };
      });

    // Preserve utility anchors on work/media if room allows and they aren't purely recents
    if (source === 'work' && appSlices.length < count) {
      appSlices.push({
        id: 'tool-settings',
        label: 'Kinto Settings',
        action: { type: 'open-settings' },
        iconType: 'settings',
      });
    } else if (source === 'media' && appSlices.length < count) {
      appSlices.push({
        id: 'tool-flashlight',
        label: 'Flashlight',
        action: { type: 'toggle-flashlight' },
        iconType: 'flashlight',
      });
    }

    const meta = SUB_RING_OPTIONS.find((o) => o.id === source) ?? SUB_RING_OPTIONS[0];
    return {
      id: spec.id,
      label: source === 'recents' ? 'Recents' : meta.label,
      subtitle: `${appSlices.length} buttons`,
      action: {
        type: 'open-sub-ring',
        ringId: source,
        title: source === 'apps' ? 'Apps' : meta.shortLabel,
        slices: appSlices,
      },
      iconType: meta.iconType,
      holdAlternate,
    };
  }

  if (spec.kind === 'app-or-shizuku') {
    if (spec.shizukuActionId && isShizukuActionId(spec.shizukuActionId)) {
      const meta = getShizukuActionMeta(spec.shizukuActionId);
      return {
        id: spec.id,
        label: meta.label,
        subtitle: 'Shizuku Power Action',
        action: { type: 'shizuku-action', actionId: spec.shizukuActionId },
        iconType: meta.iconType,
        privileged: true,
        holdAlternate,
      };
    }

    const app = byId.get(spec.appId ?? 'camera');
    if (!app) return {
      id: spec.id, label: 'All Apps', subtitle: 'App unavailable', iconType: 'all-apps',
      action: { type: 'open-drawer' },
    };
    return {
      id: spec.id,
      label: app.label,
      subtitle: app.category,
      action: { type: 'launch-app', appId: app.id, label: app.label },
      iconType: 'app',
      appId: app.id,
      holdAlternate,
    };
  }

  // System Navigation
  const sysId: SystemNavActionId = spec.systemAction ?? 'home';
  const sysMeta = SYSTEM_NAV_OPTIONS.find((o) => o.id === sysId) ?? SYSTEM_NAV_OPTIONS[0];

  let action: PieAction;
  if (sysId === 'all-apps') {
    action = { type: 'open-drawer' };
  } else if (sysId === 'recents') {
    const recSlices: PieSlice[] = recentAppIds
      .filter((id) => byId.has(id))
      .slice(0, 5)
      .map((id) => {
        const app = byId.get(id)!;
        return {
          id: `recent-${app.id}`,
          label: app.label,
          action: { type: 'launch-app', appId: app.id, label: app.label },
          iconType: 'app',
          appId: app.id,
        };
      });
    action =
      recSlices.length > 0
        ? { type: 'open-sub-ring', ringId: 'recents', title: 'Recents', slices: recSlices }
        : { type: 'system-nav', nav: 'recents' };
  } else {
    action = { type: 'system-nav', nav: sysId };
  }

  return {
    id: spec.id,
    label: sysMeta.label,
    subtitle: sysMeta.description,
    action,
    iconType: sysMeta.iconType,
    holdAlternate,
  };
}

/**
 * Pure list mutation helpers for the Reorderable Inner Pie Slices (up to 7, top-to-bottom).
 */
export function moveInnerSlice(
  slices: readonly InnerSliceSpec[],
  index: number,
  direction: 'up' | 'down'
): InnerSliceSpec[] {
  const swapWith = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= slices.length || swapWith < 0 || swapWith >= slices.length) {
    return [...slices];
  }
  const next = [...slices];
  const tmp = next[index];
  next[index] = next[swapWith];
  next[swapWith] = tmp;
  return next;
}

export function reorderInnerSlices(
  slices: readonly InnerSliceSpec[],
  fromIndex: number,
  toIndex: number
): InnerSliceSpec[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= slices.length ||
    toIndex >= slices.length
  ) {
    return [...slices];
  }
  const next = [...slices];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function addInnerSlice(
  slices: readonly InnerSliceSpec[],
  newSpec?: Partial<InnerSliceSpec>
): { nextSlices: InnerSliceSpec[]; addedId: string | null } {
  if (slices.length >= MAX_INNER_SLICES) {
    return { nextSlices: [...slices], addedId: null };
  }
  const existingIds = new Set(slices.map((s) => s.id));
  let counter = slices.length + 1;
  let id = newSpec?.id && !existingIds.has(newSpec.id) ? newSpec.id : `slice-${counter}`;
  while (existingIds.has(id)) {
    counter += 1;
    id = `slice-${counter}`;
  }

  const created: InnerSliceSpec = {
    id,
    kind: newSpec?.kind ?? 'system-nav',
    systemAction: newSpec?.systemAction ?? 'home',
    subRingId: newSpec?.subRingId,
    subRingCount: newSpec?.subRingCount,
    appId: newSpec?.appId,
    shizukuActionId: newSpec?.shizukuActionId,
    secondaryAction: newSpec?.secondaryAction ?? 'aura-brief',
  };

  return {
    nextSlices: [...slices, created],
    addedId: created.id,
  };
}

export function updateInnerSlice(
  slices: readonly InnerSliceSpec[],
  sliceId: string,
  patch: Partial<InnerSliceSpec>
): InnerSliceSpec[] {
  return slices.map((slice) => {
    if (slice.id !== sliceId) return slice;
    const nextKind = patch.kind ?? slice.kind;
    const merged: InnerSliceSpec = {
      ...slice,
      ...patch,
      id: slice.id,
      kind: nextKind,
    };

    if (nextKind!=='sub-ring' || slice.subRingId!==merged.subRingId) {
      delete merged.groupPackages;
      delete merged.groupMode;
    }
    // Ensure kind-specific fields stay clean & valid when switching types
    if (nextKind === 'sub-ring') {
      merged.subRingId = merged.subRingId ?? 'apps';
      merged.subRingCount = clampSubRingCount(merged.subRingCount, 5);
      delete merged.systemAction;
      delete merged.appId;
      delete merged.shizukuActionId;
    } else if (nextKind === 'system-nav') {
      merged.systemAction = merged.systemAction ?? 'home';
      delete merged.subRingId;
      delete merged.subRingCount;
      delete merged.appId;
      delete merged.shizukuActionId;
    } else if (nextKind === 'app-or-shizuku') {
      if (patch.shizukuActionId) {
        merged.shizukuActionId = patch.shizukuActionId;
        delete merged.appId;
      } else if (patch.appId) {
        merged.appId = patch.appId;
        delete merged.shizukuActionId;
      } else if (!merged.shizukuActionId && !merged.appId) {
        merged.appId = 'camera';
      }
      delete merged.subRingId;
      delete merged.subRingCount;
      delete merged.systemAction;
    } else if (nextKind === 'aura-smart') {
      delete merged.subRingId;
      delete merged.subRingCount;
      delete merged.systemAction;
      delete merged.appId;
      delete merged.shizukuActionId;
    }

    return merged;
  });
}

export function removeInnerSlice(
  slices: readonly InnerSliceSpec[],
  sliceId: string
): InnerSliceSpec[] {
  if (slices.length <= 1) return [...slices];
  const filtered = slices.filter((s) => s.id !== sliceId);
  return filtered.length > 0 ? filtered : [...slices];
}

export function describeInnerSliceKind(spec: InnerSliceSpec): string {
  switch (spec.kind) {
    case 'aura-smart':
      return 'AURA Smart Slice';
    case 'sub-ring': {
      const count = clampSubRingCount(spec.subRingCount, 5);
      return `App Sub-Ring · ${count} buttons`;
    }
    case 'system-nav':
      return 'System Navigation';
    case 'app-or-shizuku':
      return spec.shizukuActionId ? 'Shizuku Power Toggle' : 'Individual App';
  }
}

export function sanitizeInnerSlices(raw: unknown): InnerSliceSpec[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_INNER_SLICE_SPECS.map((s) => ({ ...s }));
  }

  const seen = new Set<string>();
  const valid: InnerSliceSpec[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<InnerSliceSpec>;
    if (typeof obj.id !== 'string' || !obj.id.trim() || seen.has(obj.id)) continue;
    const kind: InnerSliceKind =
      typeof obj.kind === 'string' && VALID_KINDS.includes(obj.kind as InnerSliceKind)
        ? (obj.kind as InnerSliceKind)
        : 'system-nav';

    const secondaryAction: SecondaryActionId =
      typeof obj.secondaryAction === 'string' &&
      VALID_SECONDARY.includes(obj.secondaryAction as SecondaryActionId)
        ? (obj.secondaryAction as SecondaryActionId)
        : 'none';

    const clean: InnerSliceSpec = {
      id: obj.id,
      kind,
      secondaryAction,
    };

    if (kind === 'sub-ring') {
      clean.subRingId =
        typeof obj.subRingId === 'string' &&
        VALID_SUB_RINGS.includes(obj.subRingId as SubRingSourceId)
          ? (obj.subRingId as SubRingSourceId)
          : 'apps';
      clean.subRingCount = clampSubRingCount(obj.subRingCount, 5);
      if (isGroup(clean.subRingId)) {
        clean.groupMode=obj.groupMode==='contextual'?'contextual':obj.groupMode==='designed'?'designed':'adaptive';
        if(clean.groupMode==='designed' && Array.isArray(obj.groupPackages)) {
          clean.groupPackages=[...new Set(obj.groupPackages.filter(p=>typeof p==='string' && /^[a-zA-Z0-9_.]{1,240}$/.test(p)))].slice(0,8);
        }
      }
    } else if (kind === 'system-nav') {
      clean.systemAction =
        typeof obj.systemAction === 'string' &&
        VALID_SYS_NAV.includes(obj.systemAction as SystemNavActionId)
          ? (obj.systemAction as SystemNavActionId)
          : 'home';
    } else if (kind === 'app-or-shizuku') {
      if (typeof obj.shizukuActionId === 'string' && isShizukuActionId(obj.shizukuActionId)) {
        clean.shizukuActionId = obj.shizukuActionId;
      } else {
        clean.appId = typeof obj.appId === 'string' && obj.appId ? obj.appId : 'camera';
      }
    }

    seen.add(clean.id);
    valid.push(clean);
    if (valid.length >= MAX_INNER_SLICES) break;
  }

  return valid.length > 0 ? valid : DEFAULT_INNER_SLICE_SPECS.map((s) => ({ ...s }));
}
