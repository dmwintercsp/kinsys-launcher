/**
 * KinSys native bridge glue.
 *
 * Added for the Android WebView shell build (KinSys-Launcher). The shell's
 * MainActivity exposes a @JavascriptInterface named "KintoNative"; this module
 * is the only place the web layer talks to it. It contains no UI code — it
 * only feeds real device data into the existing React state and data modules.
 *
 * In a plain browser (AI Studio preview, desktop dev) window.KintoNative is
 * absent and every function here is a no-op, so the bundled simulation data
 * is used exactly as authored.
 */
import type {
  AppIconName,
  DeviceRuntimeState,
  InstalledApp,
} from '../types/launcher';

interface KintoNativeBridge {
  getUpdateState?(): string;
  updateAction?(action: string): void;
  getHomeInsets?(): string;
  readRoutine?(): string;
  writeRoutine?(json: string): void;
  checkModel?(): void;
  refreshNotifications?(): void;
  updateBrief?(id: string, revision: number, value: string): void;
  /** JSON array string: [{ packageName, label }] for every launcher app. */
  getInstalledApps(): string;
  showLauncherSettings?(): void;
  focusArcMenu?(): void;
  edgeCompass?(on: boolean): void;
  edgeRecentPackages?(): string;
  edgeReadText?(): string;
  edgeCopyText?(text: string): boolean;
  copySmartCode?(id: string, revision: number, code: string): boolean;
  openAlertLink?(id:string,revision:number,index:number):boolean;
  sendAlertReply?(id:string,revision:number,text:string):boolean;
  shadeHistory?():string;
  startShieldTest?():boolean;
  shieldTestStatus?():string;
  appShortcuts?(pkg:string):string;
  launchShortcut?(pkg:string,id:string):boolean;
  drawerSearchAction?(kind:string):boolean;
  openSmartNotification?(id: string, revision: number): boolean;
  edgePeople?(): string;
  edgePerson?(id: string, mode: 'remove' | 'dial' | 'message'): boolean;
  pickEdgePerson?(): void;
  showLauncher?(): void;
  screenshotHelp?(): void;
  /** Launches the app; returns false when the package cannot be launched. */
  launchApp(packageName: string): boolean;
  /** value: 0..1 fraction of system brightness range. */
  setBrightness(value: number): boolean;
  /** value: 0..1 fraction of music-stream volume range. */
  setVolume(value: number): boolean;
  /** JSON string: { available, playing, title, artist, album, durationSec, positionSec } */
  getMediaState(): string;
  /** JSON string snapshot of the real device state (brightness, volume, toggles, battery). */
  getSystemState(): string;
  /** JSON string: { status: available|downloadable|downloading|unavailable, downloading } */
  getAiStatus(): string;
  arcVoice?(start:boolean):void;
  getArcSetup?(): string;
  aiDownload(): void;
  /** Async: result arrives through window.__kintoAiResolve(requestId, payloadJson). */
  aiGenerate(requestId: string, prompt: string): void;
  isDefaultHome(): boolean;
  requestDefaultHome(): void;
  /** JSON string: { writeSettings, dndAccess, notificationAccess, usageAccess, arcLock, deviceAdmin, defaultHome } */
  getGrantStatus(): string;
  openGrant(kind: string): void;
  /** JSON string array of recent notifications captured by the listener. */
  getRecentNotifications(): string;
  /** Fires the retained PendingIntent of a captured notification, opening
   *  the exact conversation/event. False when the intent is gone. */
  openNotification(id: string): boolean;
  /** JSON string: { lat, lon } last-known coarse location, or {}. */
  getCoarseLocation(): string;
  /** JSON string: { installed, binderAlive, permissionGranted, ready }. */
  getShizukuStatus(): string;
  requestShizukuPermission(): void;
  /** Opens the Shizuku app; false when it is not installed. */
  openShizukuApp(): boolean;
  /** Silently sets a privileged toggle through Shizuku. False on failure. */
  shizukuSetToggle(actionId: string, on: boolean): boolean;
  /** Starts/stops the real audio-output capture feeding the visualizer. */
  setAudioCaptureEnabled(on: boolean): void;
  /** Shows the always-on-top Arc handle (needs the overlay grant). */
  startArcOverlay(): void;
  /** Collapses the expanded Arc overlay back to its handle. */
  closeArcOverlay(): void;
  /** Stores the user's real edge-tab settings for the native overlay. */
  setArcHandleConfig(json: string): void;
  setFlashlight(on: boolean): void;
  /** Returns false when the shell had to open the DND access grant instead. */
  setDnd(on: boolean): boolean;
  /** Returns false when the shell had to open the system-settings grant instead. */
  setAutoRotate(on: boolean): boolean;
  /** cmd: 'play' | 'pause' | 'play-pause' | 'next' | 'previous'. */
  mediaCommand(cmd: string): void;
  /** Returns true only when Android accepts a user-requested screen lock. */
  lockScreen(): boolean;
  /** kind: 'internet' | 'bluetooth' | 'dark-theme' | 'battery-saver' | 'settings'. */
  openPanel(kind: string): void;
  closeBackgroundApps(): boolean;
}

declare global {
  interface Window {
    KintoNative?: KintoNativeBridge;
  }
}

export function getKintoNative(): KintoNativeBridge | null {
  try {
    return typeof window !== 'undefined' && window.KintoNative
      ? window.KintoNative
      : null;
  } catch {
    return null;
  }
}

export function isNativeShell(): boolean {
  return getKintoNative() !== null;
}

export function nativeLaunch(packageName: string): boolean {
  const bridge = getKintoNative();
  if (!bridge || !packageName) return false;
  try {
    return bridge.launchApp(packageName);
  } catch {
    return false;
  }
}

export function nativeSetBrightness(value: number): boolean {
  try { return getKintoNative()?.setBrightness(value) !== false; }
  catch { return false; }
}

export function nativeSetVolume(value: number): boolean {
  try { return getKintoNative()?.setVolume(value) !== false; }
  catch { return false; }
}

export function nativeSetFlashlight(on: boolean): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.setFlashlight(on);
  } catch {
    // No flash unit or camera busy — on-screen state still updates.
  }
}

/** True when the change was applied (or there is no shell); false when a grant screen opened instead. */
export function nativeSetDnd(on: boolean): boolean {
  const bridge = getKintoNative();
  if (!bridge) return true;
  try {
    return bridge.setDnd(on);
  } catch {
    return true;
  }
}

/** True when the change was applied (or there is no shell); false when a grant screen opened instead. */
export function nativeSetAutoRotate(on: boolean): boolean {
  const bridge = getKintoNative();
  if (!bridge) return true;
  try {
    return bridge.setAutoRotate(on);
  } catch {
    return true;
  }
}

export function nativeMediaCommand(
  cmd: 'play' | 'pause' | 'play-pause' | 'next' | 'previous',
): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.mediaCommand(cmd);
  } catch {
    // No active media route — the on-screen state still updates.
  }
}

/** True when the phone actually locked; false when activation opened instead (or no shell). */
export function nativeLockScreen(): boolean {
  const bridge = getKintoNative();
  if (!bridge) return false;
  try {
    return bridge.lockScreen();
  } catch {
    return false;
  }
}

export function nativeOpenPanel(kind: string): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.openPanel(kind);
  } catch {
    // Panel unavailable on this device.
  }
}

export type NativeActionOutcome = 'panel' | 'done' | 'needs-shizuku' | null;

const SHIZUKU_TOGGLE_STATE_KEY: Record<string, string> = {
  'shizuku-wifi': 'wifiEnabled',
  'shizuku-bluetooth': 'bluetoothEnabled',
  'shizuku-mobile-data': 'mobileDataEnabled',
  'shizuku-dark-theme': 'darkThemeEnabled',
  'shizuku-battery-saver': 'batterySaverEnabled',
};

/**
 * Runs a power action for real. The privileged toggles go through
 * Shizuku when it is genuinely connected; without Shizuku they are
 * RESTRICTED (Michael's call, like Sensu) and the caller opens the
 * Shizuku setup sheet showing the true status. close-bg-app needs no
 * privilege and always runs.
 */
export function nativeRunDeviceAction(actionId: string): NativeActionOutcome {
  const bridge = getKintoNative();
  if (!bridge) return null;
  if (actionId === 'shizuku-close-bg-app') {
    try {
      bridge.closeBackgroundApps();
      return 'done';
    } catch {
      return null;
    }
  }
  const stateKey = SHIZUKU_TOGGLE_STATE_KEY[actionId];
  if (!stateKey) return null;
  const status = nativeGetShizukuStatus();
  if (!status || !status.ready) return 'needs-shizuku';
  try {
    const state = JSON.parse(bridge.getSystemState());
    const current = state?.[stateKey] === true;
    return bridge.shizukuSetToggle(actionId, !current) ? 'done' : 'needs-shizuku';
  } catch {
    return 'needs-shizuku';
  }
}

export function nativeOpenNotification(id: string): boolean {
  const bridge = getKintoNative();
  if (!bridge || !id) return false;
  try {
    return bridge.openNotification(id);
  } catch {
    return false;
  }
}

export interface NativeShizukuStatus {
  installed: boolean;
  binderAlive: boolean;
  permissionGranted: boolean;
  ready: boolean;
}

export function nativeGetShizukuStatus(): NativeShizukuStatus | null {
  const bridge = getKintoNative();
  if (!bridge) return null;
  try {
    const parsed = JSON.parse(bridge.getShizukuStatus());
    return {
      installed: parsed?.installed === true,
      binderAlive: parsed?.binderAlive === true,
      permissionGranted: parsed?.permissionGranted === true,
      ready: parsed?.ready === true,
    };
  } catch {
    return null;
  }
}

export function nativeRequestShizukuPermission(): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.requestShizukuPermission();
  } catch {
    // Shizuku not reachable.
  }
}

export function nativeOpenShizukuApp(): boolean {
  const bridge = getKintoNative();
  if (!bridge) return false;
  try {
    return bridge.openShizukuApp();
  } catch {
    return false;
  }
}

/** Subscribes to native Shizuku state changes (binder / permission). */
export function onNativeShizukuChanged(cb: () => void): () => void {
  const w = window as unknown as { __kintoShizukuChanged?: () => void };
  const prev = w.__kintoShizukuChanged;
  w.__kintoShizukuChanged = () => {
    prev?.();
    cb();
  };
  return () => {
    if (w.__kintoShizukuChanged) w.__kintoShizukuChanged = prev;
  };
}

export interface NativeLocation {
  lat: number;
  lon: number;
}

export function nativeGetCoarseLocation(): NativeLocation | null {
  const bridge = getKintoNative();
  if (!bridge) return null;
  try {
    const parsed = JSON.parse(bridge.getCoarseLocation());
    if (typeof parsed?.lat === 'number' && typeof parsed?.lon === 'number') {
      return { lat: parsed.lat, lon: parsed.lon };
    }
    return null;
  } catch {
    return null;
  }
}

export function nativeStartArcOverlay(): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.startArcOverlay();
  } catch {
    // Overlay unavailable.
  }
}

export function nativeCloseArcOverlay(): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.closeArcOverlay();
  } catch {
    // Overlay unavailable.
  }
}

/**
 * Hands the user's REAL edge-tab settings to the native overlay, so the
 * always-on-top tab is his tab — his palette colour, length, thickness,
 * vertical position and opacity — not a hard-coded placeholder.
 */
export function nativeSetArcHandleConfig(cfg: {
  arcEnabled: boolean;
  panelEnabled: boolean;
  panelSide: string;
  hideGames: boolean;
  hideMedia: boolean;
  gamePackages: string[];
  excludedPackages: string[];
  side: string;
  lengthPx: number;
  thicknessPx: number;
  verticalPct: number;
  opacityPct: number;
  accent: string;
}): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.setArcHandleConfig(JSON.stringify(cfg));
  } catch {
    // Overlay unavailable.
  }
}

export interface NativeAudioFrame {
  /** 48 normalized FFT magnitudes, 0..1. */
  bins: number[];
  /** Overall output level, 0..1. */
  level: number;
}

const audioFrameSubscribers = new Set<(frame: NativeAudioFrame) => void>();
let audioFrameHookInstalled = false;

function ensureAudioFrameHook(): void {
  if (audioFrameHookInstalled) return;
  audioFrameHookInstalled = true;
  (window as unknown as { __kintoAudioFrame?: unknown }).__kintoAudioFrame = (
    payloadJson: string,
  ) => {
    try {
      const parsed = JSON.parse(payloadJson) as NativeAudioFrame;
      if (!parsed || !Array.isArray(parsed.bins)) return;
      for (const cb of audioFrameSubscribers) cb(parsed);
    } catch {
      // Unreadable frame — skip it.
    }
  };
}

/**
 * Subscribes to real audio-output frames pushed by the shell's capture
 * (android.media.audiofx.Visualizer on the output mix). Also switches
 * the native capture on/off with the first/last subscriber.
 */
export function onNativeAudioFrame(cb: (frame: NativeAudioFrame) => void): () => void {
  ensureAudioFrameHook();
  const bridge = getKintoNative();
  audioFrameSubscribers.add(cb);
  if (audioFrameSubscribers.size === 1) {
    try {
      bridge?.setAudioCaptureEnabled(true);
    } catch {
      // Capture unavailable (permission or device) — visualizer idles.
    }
  }
  return () => {
    audioFrameSubscribers.delete(cb);
    if (audioFrameSubscribers.size === 0) {
      try {
        bridge?.setAudioCaptureEnabled(false);
      } catch {
        // Already stopped.
      }
    }
  };
}

export interface NativeMediaSession {
  available: boolean;
  playing: boolean;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  positionSec: number;
}

/**
 * Polls the shell for the presence of a REAL media session. The web
 * media slot keys its visibility off this: no session, no slot.
 */
export function startNativeMediaPresenceSync(
  apply: (session: NativeMediaSession | null) => void,
): () => void {
  const bridge = getKintoNative();
  if (!bridge) return () => {};
  let lastKey = '';
  const tick = () => {
    try {
      const raw = bridge.getMediaState();
      const state = raw ? JSON.parse(raw) : null;
      const session: NativeMediaSession | null =
        state && state.available && state.title
          ? {
              available: true,
              playing: state.playing === true,
              title: String(state.title),
              artist: String(state.artist ?? ''),
              album: String(state.album ?? ''),
              durationSec: Number(state.durationSec) || 0,
              positionSec: Number(state.positionSec) || 0,
            }
          : null;
      const key = JSON.stringify(session);
      if (key !== lastKey) {
        lastKey = key;
        apply(session);
      }
    } catch {
      lastKey = '';
      apply(null);
    }
  };
  tick();
  const timer = window.setInterval(tick, 2000);
  return () => window.clearInterval(timer);
}

/**
 * Keeps the web runtime state honest: polls the shell for the real device
 * state and applies device-owned fields (toggles, levels, battery, media
 * playing) over the simulated defaults. No-op outside the native shell.
 */
export function startNativeStateSync(
  apply: (patch: Partial<DeviceRuntimeState>) => void,
): () => void {
  const bridge = getKintoNative();
  if (!bridge) return () => {};
  const tick = () => {
    try {
      const s = JSON.parse(bridge.getSystemState());
      const patch: Partial<DeviceRuntimeState> = {
        brightnessKnown: Number.isFinite(s.brightness),
        volumeKnown: Number.isFinite(s.volume),
      };
      if (typeof s.brightness === 'number') patch.brightness = s.brightness;
      if (typeof s.volume === 'number') patch.volume = s.volume;
      if (typeof s.flashlightOn === 'boolean') patch.flashlightOn = s.flashlightOn;
      if (typeof s.dndEnabled === 'boolean') patch.dndEnabled = s.dndEnabled;
      if (typeof s.autoRotateEnabled === 'boolean')
        patch.autoRotateEnabled = s.autoRotateEnabled;
      if (typeof s.wifiEnabled === 'boolean') patch.wifiEnabled = s.wifiEnabled;
      if (typeof s.bluetoothEnabled === 'boolean')
        patch.bluetoothEnabled = s.bluetoothEnabled;
      if (typeof s.mobileDataEnabled === 'boolean')
        patch.mobileDataEnabled = s.mobileDataEnabled;
      if (typeof s.darkThemeEnabled === 'boolean')
        patch.darkThemeEnabled = s.darkThemeEnabled;
      if (typeof s.batterySaverEnabled === 'boolean')
        patch.batterySaverEnabled = s.batterySaverEnabled;
      if (Object.keys(patch).length > 0) apply(patch);
    } catch {
      apply({ brightnessKnown: false, volumeKnown: false });
    }
  };
  tick();
  const timer = window.setInterval(tick, 4000);
  // Let the existing Home frame paint before querying system services.
  let pending = 0;
  const onFocus = () => {
    window.clearTimeout(pending);
    pending = window.setTimeout(tick, 100);
  };
  window.addEventListener('focus', onFocus);
  return () => {
    window.clearInterval(timer);
    window.clearTimeout(pending);
    window.removeEventListener('focus', onFocus);
  };
}

const ACCENT_PALETTE: Array<{ bg: string; fg: string }> = [
  { bg: '#334155', fg: '#F8FAFC' },
  { bg: '#7C2D12', fg: '#FFF7ED' },
  { bg: '#14532D', fg: '#F0FDF4' },
  { bg: '#1E3A8A', fg: '#EFF6FF' },
  { bg: '#581C87', fg: '#FAF5FF' },
  { bg: '#7F1D1D', fg: '#FEF2F2' },
  { bg: '#134E4A', fg: '#F0FDFA' },
  { bg: '#713F12', fg: '#FEFCE8' },
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

type CategoryRule = {
  match: RegExp;
  category: InstalledApp['category'];
  iconName: AppIconName;
};

// Order matters: first match wins, so specific patterns come first.
const CATEGORY_RULES: CategoryRule[] = [
  // AI first: an AI app is an AI app even when Android files it under
  // Productivity — Michael asked for a real AI drawer category.
  {
    match:
      /chatgpt|openai|anthropic|claude|gemini|copilot|perplexity|deepseek|grok|xai|poe\b|character ?ai|notebooklm|ai studio|meta ai|midjourney|suno|\budio\b|leonardo|runway|\bbard\b|\bai chat|chatbot/i,
    category: 'AI',
    iconName: 'sparkles',
  },
  { match: /camera/i, category: 'Media', iconName: 'camera' },
  { match: /gallery|photos|photo editor/i, category: 'Media', iconName: 'image' },
  { match: /spotify|tidal|deezer|pandora|soundcloud|audiomack/i, category: 'Media', iconName: 'music' },
  { match: /youtube|netflix|hulu|disney|hbomax|max\.|plex|twitch|prime video|appletv/i, category: 'Media', iconName: 'play' },
  { match: /music|audio player|media player|vlc|poweramp/i, category: 'Media', iconName: 'music' },
  { match: /radio|tunein|iheart/i, category: 'Media', iconName: 'radio' },
  { match: /whatsapp|telegram|signal|discord|messenger|messages|messaging|sms|textra|groupme|slack|teams/i, category: 'Communication', iconName: 'message' },
  { match: /gmail|outlook|proton ?mail|yahoo mail|email|mail/i, category: 'Communication', iconName: 'mail' },
  { match: /dialer|phone|contacts|call/i, category: 'Communication', iconName: 'phone' },
  { match: /calendar/i, category: 'Productivity', iconName: 'calendar' },
  { match: /notes|notion|evernote|keep|docs|word|excel|powerpoint|sheets|slides|drive|dropbox|office|pdf|reader/i, category: 'Productivity', iconName: 'file-text' },
  { match: /todo|task|reminder|planner/i, category: 'Productivity', iconName: 'file-text' },
  { match: /game|minecraft|roblox|candy|clash|fortnite|pokemon/i, category: 'Games', iconName: 'gamepad' },
  { match: /maps|waze|navigation/i, category: 'Utilities', iconName: 'map' },
  { match: /clock|alarm|timer/i, category: 'Utilities', iconName: 'clock' },
  { match: /calculator/i, category: 'Utilities', iconName: 'calculator' },
  { match: /weather|forecast/i, category: 'Utilities', iconName: 'cloud-sun' },
  { match: /bank|wallet|pay|venmo|cash ?app|finance|credit|invest|robinhood|fidelity/i, category: 'Utilities', iconName: 'wallet' },
  { match: /settings/i, category: 'Utilities', iconName: 'settings' },
  { match: /files|file manager|folder/i, category: 'Utilities', iconName: 'folder' },
  { match: /chrome|firefox|browser|opera|brave|edge/i, category: 'Utilities', iconName: 'compass' },
  { match: /code|studio|terminal|developer/i, category: 'Utilities', iconName: 'code' },
];

export function nativeLaunchApp(app: InstalledApp): boolean {
  return nativeLaunch(app.packageName);
}

/** ApplicationInfo.category names the OS reports, mapped to drawer categories. */
const OS_CATEGORY_MAP: Record<string, InstalledApp['category']> = {
  game: 'Games',
  social: 'Communication',
  productivity: 'Productivity',
  music_and_audio: 'Media',
  video_and_streaming: 'Media',
  image: 'Media',
  news: 'Utilities',
  maps: 'Utilities',
  transportation: 'Utilities',
  weather: 'Utilities',
  accessibility: 'Utilities',
};

function deriveAppMeta(
  packageName: string,
  label: string,
): Pick<InstalledApp, 'category' | 'iconName' | 'accentBg' | 'accentFg'> {
  const haystack = `${label} ${packageName}`;
  for (const rule of CATEGORY_RULES) {
    if (rule.match.test(haystack)) {
      const accent = ACCENT_PALETTE[hashString(packageName) % ACCENT_PALETTE.length];
      return {
        category: rule.category,
        iconName: rule.iconName,
        accentBg: accent.bg,
        accentFg: accent.fg,
      };
    }
  }
  const accent = ACCENT_PALETTE[hashString(packageName) % ACCENT_PALETTE.length];
  return {
    category: 'Utilities',
    iconName: 'grid-3x3',
    accentBg: accent.bg,
    accentFg: accent.fg,
  };
}

/** Keep authored IDs for matching ring shortcuts, including OEM equivalents.
 * Only the bundled React Sudoku game exists without an Android package. */
export function deviceApps(catalog: InstalledApp[]): InstalledApp[] {
  const bridge = getKintoNative();
  if (!bridge) return catalog;
  const result = catalog.filter(app => app.id === 'sudoku');
  const seen = new Set<string>();
  const used = new Set(result.map(app => app.id));
  try {
    const entries: {packageName: string; label: string; category?: string}[] =
      JSON.parse(bridge.getInstalledApps());
    const packages = new Set(entries.map(entry => entry.packageName));
    for (const entry of entries) {
      const pkg = entry.packageName?.trim();
      if (!pkg || seen.has(pkg)) continue;
      seen.add(pkg);
      const label = entry.label?.trim() || pkg;
      const match = catalog.find(a => a.packageName === pkg) ??
        catalog.find(a => !packages.has(a.packageName) && a.label.toLowerCase() === label.toLowerCase());
      const authored = match && !used.has(match.id) ? match : undefined;
      const meta = authored ?? deriveAppMeta(pkg, label);
      const id = authored?.id ?? pkg;
      used.add(id);
      result.push({
        ...meta, id, label, packageName: pkg, summary: label, androidCategory:entry.category,
        category: meta.category === 'AI' ? 'AI' : OS_CATEGORY_MAP[entry.category ?? ''] ?? meta.category,
      });
    }
  } catch {
    // No fabricated launcher entries if the package manager is unavailable.
  }
  return result.sort((a, b) => a.label.localeCompare(b.label));
}

export interface NativeAiStatus {
  status: 'available' | 'downloadable' | 'downloading' | 'unavailable';
  downloading: boolean;
}

export function nativeGetAiStatus(): NativeAiStatus | null {
  const bridge = getKintoNative();
  if (!bridge) return null;
  try {
    const parsed = JSON.parse(bridge.getAiStatus());
    return {
      status: parsed?.status ?? 'unavailable',
      downloading: parsed?.downloading === true,
    };
  } catch {
    return null;
  }
}

export function nativeAiDownload(): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.aiDownload();
  } catch {
    // Download could not start.
  }
}

type AiPending = {
  resolve: (text: string) => void;
  reject: (err: Error) => void;
  timer: number;
};

const aiPending = new Map<string, AiPending>();
let aiSeq = 0;
let aiResolverInstalled = false;

function ensureAiResolver(): void {
  if (aiResolverInstalled) return;
  aiResolverInstalled = true;
  (window as unknown as { __kintoAiResolve?: unknown }).__kintoAiResolve = (
    requestId: string,
    payloadJson: string,
  ) => {
    const pending = aiPending.get(requestId);
    if (!pending) return;
    aiPending.delete(requestId);
    window.clearTimeout(pending.timer);
    try {
      const payload = JSON.parse(payloadJson) as {
        ok?: boolean;
        text?: string;
        error?: string;
      };
      if (payload.ok && typeof payload.text === 'string') {
        pending.resolve(payload.text);
      } else {
        pending.reject(new Error(payload.error || 'On-device AI failed.'));
      }
    } catch {
      pending.reject(new Error('On-device AI returned an unreadable result.'));
    }
  };
}

/**
 * Runs a prompt on the on-device model (Gemini Nano). Resolves with the
 * raw model text. Rejects when there is no shell, the model is not ready,
 * or generation fails — callers surface the message honestly.
 */
export function nativeAiGenerate(prompt: string): Promise<string> {
  const bridge = getKintoNative();
  if (!bridge) return Promise.reject(new Error('On-device AI is not connected.'));
  ensureAiResolver();
  const requestId = `ai-${Date.now()}-${++aiSeq}`;
  return new Promise<string>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      aiPending.delete(requestId);
      reject(new Error('On-device AI timed out.'));
    }, 90000);
    aiPending.set(requestId, { resolve, reject, timer });
    try {
      bridge.aiGenerate(requestId, prompt);
    } catch (err) {
      window.clearTimeout(timer);
      aiPending.delete(requestId);
      reject(err instanceof Error ? err : new Error('On-device AI failed.'));
    }
  });
}

export interface NativeGrantStatus {
  writeSettings: boolean;
  dndAccess: boolean;
  notificationAccess: boolean;
  listenerConnected?: boolean;
  usageAccess: boolean;
  arcLock: boolean;
  deviceAdmin: boolean;
  defaultHome: boolean;
  overlay: boolean;
  audioCapture: boolean;
  location: boolean;
}

export function nativeGetGrantStatus(): NativeGrantStatus | null {
  const bridge = getKintoNative();
  if (!bridge) return null;
  try {
    const parsed = JSON.parse(bridge.getGrantStatus());
    return {
      writeSettings: parsed?.writeSettings === true,
      dndAccess: parsed?.dndAccess === true,
      notificationAccess: parsed?.notificationAccess === true,
      listenerConnected: parsed?.listenerConnected === true,
      usageAccess: parsed?.usageAccess === true,
      arcLock: parsed?.arcLock === true,
      deviceAdmin: parsed?.deviceAdmin === true,
      defaultHome: parsed?.defaultHome === true,
      overlay: parsed?.overlay === true,
      audioCapture: parsed?.audioCapture === true,
      location: parsed?.location === true,
    };
  } catch {
    return null;
  }
}

export function nativeOpenGrant(
  kind:
    | 'write-settings'
    | 'dnd'
    | 'notifications'
    | 'usage'
    | 'arc-lock'
    | 'security'
    | 'home'
    | 'overlay'
    | 'overlay-list'
    | 'audio'
    | 'location',
): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.openGrant(kind);
  } catch {
    // Grant screen unavailable on this device.
  }
}

export function nativeRequestDefaultHome(): void {
  const bridge = getKintoNative();
  if (!bridge) return;
  try {
    bridge.requestDefaultHome();
  } catch {
    // Role request unavailable.
  }
}

export interface NativeNotification {
  links?: import('./alertActions').Link[];
  canReply?: boolean;
  category?: string;
  senderKey?: string;
  clearable?: boolean;
  canOpen?: boolean;
  firstSeen?: number;
  revision?: number;
  hidden?: boolean;
  analysis?: import('./kintoAIBridge').KintoParsedResult;
  id: string;
  packageName: string;
  appLabel: string;
  title: string;
  text: string;
  postedAt: number;
}

export function nativeGetRecentNotifications(): NativeNotification[] {
  const bridge = getKintoNative();
  if (!bridge) return [];
  try {
    const parsed = JSON.parse(bridge.getRecentNotifications());
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (n): n is NativeNotification =>
        n && typeof n.id === 'string' && typeof n.postedAt === 'number',
    );
  } catch {
    return [];
  }
}
