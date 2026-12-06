import type { DeviceRuntimeState, PieSlice, SliceIconType } from '../types/launcher';

export type ShizukuActionId =
  | 'shizuku-wifi'
  | 'shizuku-bluetooth'
  | 'shizuku-mobile-data'
  | 'shizuku-dark-theme'
  | 'shizuku-battery-saver'
  | 'shizuku-close-bg-app';

export type StandardOuterActionId =
  | 'outer-screenshot'
  | 'outer-flashlight'
  | 'outer-dnd'
  | 'outer-lock'
  | 'outer-rotate'
  | 'outer-settings';

export type OuterActionId = StandardOuterActionId | ShizukuActionId;

export type ContextSceneId = 'night' | 'commute' | 'focus';

export interface ShizukuActionMeta {
  id: ShizukuActionId;
  label: string;
  shortLabel: string;
  description: string;
  iconType: SliceIconType;
  isToggle: boolean;
}

export interface ContextSceneMeta {
  id: ContextSceneId;
  label: string;
  subtitle: string;
  defaultActions: ShizukuActionId[];
}

export const MAX_OUTER_RING_SLOTS = 6;

export const DEFAULT_OUTER_RING_ACTION_IDS: OuterActionId[] = [
  'outer-screenshot',
  'outer-flashlight',
  'outer-dnd',
  'outer-lock',
  'outer-rotate',
  'outer-settings',
];

export const SHIZUKU_SETUP_CHIPS: readonly string[] = [
  'Wi-Fi',
  'Bluetooth',
  'Mobile Data',
  'Dark Theme',
  'Close App',
  '+22 more',
];

export const SHIZUKU_POWER_ACTIONS: readonly ShizukuActionMeta[] = [
  {
    id: 'shizuku-wifi',
    label: 'Wi-Fi',
    shortLabel: 'Wi-Fi',
    description: 'Direct radio toggle without system panel popup',
    iconType: 'wifi',
    isToggle: true,
  },
  {
    id: 'shizuku-bluetooth',
    label: 'Bluetooth',
    shortLabel: 'Bluetooth',
    description: 'Instant radio toggle for earbuds & wearables',
    iconType: 'bluetooth',
    isToggle: true,
  },
  {
    id: 'shizuku-mobile-data',
    label: 'Mobile Data',
    shortLabel: 'Mobile Data',
    description: 'Privileged 5G / LTE cellular data switch',
    iconType: 'mobile-data',
    isToggle: true,
  },
  {
    id: 'shizuku-dark-theme',
    label: 'Dark Theme',
    shortLabel: 'Dark Theme',
    description: 'Switch system UI night mode instantly',
    iconType: 'dark-theme',
    isToggle: true,
  },
  {
    id: 'shizuku-battery-saver',
    label: 'Battery Saver',
    shortLabel: 'Battery Saver',
    description: 'Throttle background sync & animations',
    iconType: 'battery-saver',
    isToggle: true,
  },
  {
    id: 'shizuku-close-bg-app',
    label: 'Close Background App',
    shortLabel: 'Close App',
    description: 'Force-stop foreground or recent background process',
    iconType: 'close-bg-app',
    isToggle: false,
  },
];

export const CONTEXT_SCENES: readonly ContextSceneMeta[] = [
  {
    id: 'night',
    label: 'Night Wind-Down',
    subtitle: 'Dark UI + quiet radios',
    defaultActions: ['shizuku-dark-theme', 'shizuku-battery-saver'],
  },
  {
    id: 'commute',
    label: 'Commute',
    subtitle: 'Bluetooth + Mobile Data',
    defaultActions: ['shizuku-bluetooth', 'shizuku-mobile-data'],
  },
  {
    id: 'focus',
    label: 'Deep Focus',
    subtitle: 'Clear memory + save power',
    defaultActions: ['shizuku-close-bg-app', 'shizuku-dark-theme'],
  },
];

export const DEFAULT_SCENE_SHIZUKU_ACTIONS: Record<ContextSceneId, ShizukuActionId[]> = {
  night: ['shizuku-dark-theme', 'shizuku-battery-saver'],
  commute: ['shizuku-bluetooth', 'shizuku-mobile-data'],
  focus: ['shizuku-close-bg-app', 'shizuku-dark-theme'],
};

const VALID_SHIZUKU_IDS = new Set<string>(SHIZUKU_POWER_ACTIONS.map((a) => a.id));
const VALID_STANDARD_OUTER_IDS = new Set<string>(DEFAULT_OUTER_RING_ACTION_IDS);

export function isShizukuActionId(id: string): id is ShizukuActionId {
  return VALID_SHIZUKU_IDS.has(id);
}

export function isValidOuterActionId(id: string): id is OuterActionId {
  return VALID_STANDARD_OUTER_IDS.has(id) || VALID_SHIZUKU_IDS.has(id);
}

export function getShizukuActionMeta(actionId: ShizukuActionId): ShizukuActionMeta {
  return (
    SHIZUKU_POWER_ACTIONS.find((item) => item.id === actionId) ?? SHIZUKU_POWER_ACTIONS[0]
  );
}

export function buildStandardOuterSlice(id: StandardOuterActionId): PieSlice {
  switch (id) {
    case 'outer-screenshot':
      return {
        id: 'outer-screenshot',
        label: 'Screenshot',
        action: { type: 'take-screenshot' },
        iconType: 'screenshot',
      };
    case 'outer-flashlight':
      return {
        id: 'outer-flashlight',
        label: 'Flashlight',
        action: { type: 'toggle-flashlight' },
        iconType: 'flashlight',
      };
    case 'outer-dnd':
      return {
        id: 'outer-dnd',
        label: 'Do Not Disturb',
        action: { type: 'toggle-dnd' },
        iconType: 'dnd',
      };
    case 'outer-lock':
      return {
        id: 'outer-lock',
        label: 'Lock screen',
        action: { type: 'lock-screen' },
        iconType: 'lock',
      };
    case 'outer-rotate':
      return {
        id: 'outer-rotate',
        label: 'Auto-rotate',
        action: { type: 'toggle-autorotate' },
        iconType: 'rotate',
      };
    case 'outer-settings':
      return {
        id: 'outer-settings',
        label: 'Launcher Studio',
        action: { type: 'open-settings' },
        iconType: 'settings',
      };
  }
}

export function buildOuterSliceFromId(id: OuterActionId): PieSlice {
  if (isShizukuActionId(id)) {
    const meta = getShizukuActionMeta(id);
    return {
      id: meta.id,
      label: meta.label,
      action: { type: 'shizuku-action', actionId: meta.id },
      iconType: meta.iconType,
      privileged: true,
    };
  }
  return buildStandardOuterSlice(id);
}

export function sanitizeOuterRingActionIds(raw: unknown): OuterActionId[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_OUTER_RING_ACTION_IDS];
  }
  const unique: OuterActionId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && isValidOuterActionId(item) && !unique.includes(item)) {
      unique.push(item);
      if (unique.length >= MAX_OUTER_RING_SLOTS) break;
    }
  }
  return unique.length > 0 ? unique : [...DEFAULT_OUTER_RING_ACTION_IDS];
}

export function sanitizeSceneShizukuActions(
  raw: unknown
): Record<ContextSceneId, ShizukuActionId[]> {
  const result: Record<ContextSceneId, ShizukuActionId[]> = {
    night: [...DEFAULT_SCENE_SHIZUKU_ACTIONS.night],
    commute: [...DEFAULT_SCENE_SHIZUKU_ACTIONS.commute],
    focus: [...DEFAULT_SCENE_SHIZUKU_ACTIONS.focus],
  };
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Partial<Record<ContextSceneId, unknown>>;
  for (const scene of CONTEXT_SCENES) {
    const list = obj[scene.id];
    if (Array.isArray(list)) {
      const cleaned: ShizukuActionId[] = [];
      for (const item of list) {
        if (typeof item === 'string' && isShizukuActionId(item) && !cleaned.includes(item)) {
          cleaned.push(item);
        }
      }
      result[scene.id] = cleaned;
    }
  }
  return result;
}

/**
 * Toggles an action inside Vane's 6-slot Outer Quick-Actions Ring.
 * - If already present, removes it (restoring a standard slot if removing would empty the ring).
 * - If adding when 6 slots are full, cleanly replaces the last standard slot (or last slot)
 *   so assigning a Shizuku action works in a single tap without forcing manual deletion first.
 */
export function toggleOuterRingAction(
  currentIds: readonly OuterActionId[],
  actionId: OuterActionId,
  maxSlots = MAX_OUTER_RING_SLOTS
): OuterActionId[] {
  const list = [...currentIds];
  if (list.includes(actionId)) {
    const filtered = list.filter((id) => id !== actionId);
    if (filtered.length === 0) {
      return [DEFAULT_OUTER_RING_ACTION_IDS[0]];
    }
    return filtered;
  }

  if (list.length < maxSlots) {
    return [...list, actionId];
  }

  // Prefer replacing the rightmost non-Shizuku slot (keeping earlier assigned Shizuku slots intact)
  let replaceIdx = -1;
  for (let i = list.length - 1; i >= 0; i--) {
    if (!isShizukuActionId(list[i])) {
      replaceIdx = i;
      break;
    }
  }
  if (replaceIdx === -1) {
    replaceIdx = list.length - 1;
  }
  list[replaceIdx] = actionId;
  return list;
}

export function toggleShizukuActionInScene(
  scenes: Record<ContextSceneId, ShizukuActionId[]>,
  sceneId: ContextSceneId,
  actionId: ShizukuActionId
): Record<ContextSceneId, ShizukuActionId[]> {
  const current = scenes[sceneId] ?? [];
  const next = current.includes(actionId)
    ? current.filter((id) => id !== actionId)
    : [...current, actionId];
  return {
    ...scenes,
    [sceneId]: next,
  };
}

export function isShizukuToggleActive(
  runtime: DeviceRuntimeState,
  actionId: ShizukuActionId
): boolean {
  switch (actionId) {
    case 'shizuku-wifi':
      return runtime.wifiEnabled;
    case 'shizuku-bluetooth':
      return runtime.bluetoothEnabled;
    case 'shizuku-mobile-data':
      return runtime.mobileDataEnabled;
    case 'shizuku-dark-theme':
      return runtime.darkThemeEnabled;
    case 'shizuku-battery-saver':
      return runtime.batterySaverEnabled;
    case 'shizuku-close-bg-app':
      return false;
  }
}

export interface ShizukuExecutionResult {
  nextRuntime: DeviceRuntimeState;
  confirmationText: string;
  closedActiveApp: boolean;
}

/**
 * Pure execution engine for privileged Shizuku Power Actions.
 */
export function executeShizukuPowerAction(params: {
  runtime: DeviceRuntimeState;
  actionId: ShizukuActionId;
  activeAppId: string | null;
  activeAppLabel: string | null;
  resolveAppLabel?: (appId: string) => string;
}): ShizukuExecutionResult {
  const { runtime, actionId, activeAppId, activeAppLabel, resolveAppLabel } = params;

  switch (actionId) {
    case 'shizuku-wifi': {
      const next = !runtime.wifiEnabled;
      return {
        nextRuntime: { ...runtime, wifiEnabled: next },
        confirmationText: `Wi-Fi · ${next ? 'On' : 'Off'}`,
        closedActiveApp: false,
      };
    }
    case 'shizuku-bluetooth': {
      const next = !runtime.bluetoothEnabled;
      return {
        nextRuntime: { ...runtime, bluetoothEnabled: next },
        confirmationText: `Bluetooth · ${next ? 'On' : 'Off'}`,
        closedActiveApp: false,
      };
    }
    case 'shizuku-mobile-data': {
      const next = !runtime.mobileDataEnabled;
      return {
        nextRuntime: { ...runtime, mobileDataEnabled: next },
        confirmationText: `Mobile Data · ${next ? 'On' : 'Off'}`,
        closedActiveApp: false,
      };
    }
    case 'shizuku-dark-theme': {
      const next = !runtime.darkThemeEnabled;
      return {
        nextRuntime: { ...runtime, darkThemeEnabled: next },
        confirmationText: `Dark Theme · ${next ? 'On' : 'Off'}`,
        closedActiveApp: false,
      };
    }
    case 'shizuku-battery-saver': {
      const next = !runtime.batterySaverEnabled;
      return {
        nextRuntime: { ...runtime, batterySaverEnabled: next },
        confirmationText: `Battery Saver · ${next ? 'On' : 'Off'}`,
        closedActiveApp: false,
      };
    }
    case 'shizuku-close-bg-app': {
      if (activeAppId && activeAppLabel) {
        return {
          nextRuntime: {
            ...runtime,
            recentAppIds: runtime.recentAppIds.filter((id) => id !== activeAppId),
          },
          confirmationText: `Closed ${activeAppLabel}`,
          closedActiveApp: true,
        };
      }
      const victimId = runtime.recentAppIds[0] ?? null;
      if (!victimId) {
        return {
          nextRuntime: runtime,
          confirmationText: 'Background memory clear',
          closedActiveApp: false,
        };
      }
      const victimLabel = resolveAppLabel ? resolveAppLabel(victimId) : victimId;
      return {
        nextRuntime: {
          ...runtime,
          recentAppIds: runtime.recentAppIds.slice(1),
        },
        confirmationText: `Closed ${victimLabel} in background`,
        closedActiveApp: false,
      };
    }
  }
}

/**
 * Applies a Context Scene's assigned Shizuku Power Actions in a single privileged burst.
 */
export function executeContextSceneActions(params: {
  runtime: DeviceRuntimeState;
  sceneLabel: string;
  actions: readonly ShizukuActionId[];
  activeAppId: string | null;
  activeAppLabel: string | null;
  resolveAppLabel?: (appId: string) => string;
}): ShizukuExecutionResult {
  const { runtime, sceneLabel, actions, activeAppId, activeAppLabel, resolveAppLabel } = params;
  if (actions.length === 0) {
    return {
      nextRuntime: runtime,
      confirmationText: `${sceneLabel} · No actions assigned`,
      closedActiveApp: false,
    };
  }

  let nextRuntime = { ...runtime };
  let closedActiveApp = false;
  const appliedLabels: string[] = [];

  for (const actionId of actions) {
    switch (actionId) {
      case 'shizuku-wifi':
        nextRuntime = { ...nextRuntime, wifiEnabled: !nextRuntime.wifiEnabled };
        appliedLabels.push(`Wi-Fi ${nextRuntime.wifiEnabled ? 'On' : 'Off'}`);
        break;
      case 'shizuku-bluetooth':
        nextRuntime = { ...nextRuntime, bluetoothEnabled: true };
        appliedLabels.push('Bluetooth On');
        break;
      case 'shizuku-mobile-data':
        nextRuntime = { ...nextRuntime, mobileDataEnabled: true };
        appliedLabels.push('Data On');
        break;
      case 'shizuku-dark-theme':
        nextRuntime = { ...nextRuntime, darkThemeEnabled: true };
        appliedLabels.push('Dark Theme');
        break;
      case 'shizuku-battery-saver':
        nextRuntime = { ...nextRuntime, batterySaverEnabled: true };
        appliedLabels.push('Battery Saver');
        break;
      case 'shizuku-close-bg-app': {
        const res = executeShizukuPowerAction({
          runtime: nextRuntime,
          actionId,
          activeAppId: closedActiveApp ? null : activeAppId,
          activeAppLabel: closedActiveApp ? null : activeAppLabel,
          resolveAppLabel,
        });
        nextRuntime = res.nextRuntime;
        if (res.closedActiveApp) closedActiveApp = true;
        appliedLabels.push(res.confirmationText);
        break;
      }
    }
  }

  return {
    nextRuntime,
    confirmationText: `${sceneLabel} · ${appliedLabels.slice(0, 2).join(' + ')}`,
    closedActiveApp,
  };
}
