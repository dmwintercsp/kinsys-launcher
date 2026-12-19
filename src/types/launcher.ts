import type { ArcSkinId } from '../utils/arcSkins';
import type { ArtifactMorphology, ArtifactPaletteMode } from '../utils/artifactConfig';
import type { ContextSceneId, OuterActionId, ShizukuActionId } from '../utils/shizukuBridge';
import type { InnerSliceSpec, SubRingSourceId, SystemNavActionId } from '../utils/slicesArchitect';

export type Handedness = 'right' | 'left' | 'both';
export type AnchorEdge = 'left' | 'right';
export type SensuTheme =
  | 'opalescent'
  | 'solar-amber'
  | 'obsidian-ice'
  | 'sakura-pulse'
  | 'expressive'
  | 'retro'
  | 'pipboy'
  | 'phantom'
  | 'sheikah'
  | 'cyberpunk'
  | 'omnitool'
  | 'tf141'
  | 'frostbite'
  | 'los-santos'
  | 'te-field'
  | 'visionos'
  | 'blurple';
export type CurvedSliderMode = 'dual' | 'brightness' | 'volume' | 'off';
export type RingTarget = 'primary' | 'work' | 'media';
export type StudioTab = 'home' | 'rings' | 'appearance' | 'kotlin';

export type EdgeControlStyle = 'orbit' | 'spine';

export type HandleShape =
  | 'prism'
  | 'vernier'
  | 'meniscus'
  | 'pulse'
  | 'tab'
  | 'pill'
  | 'drop'
  | 'aurora'
  | 'thread'
  | 'glow'
  | 'beads'
  | 'moon';

export type PieMotionStyle = 'fan' | 'ripple' | 'cascade' | 'sweep';
export type PieCenterContent = 'clock' | 'cancel' | 'empty';
export type ArtifactPlacement = 'docked' | 'top-ambient' | 'center' | 'edge-only';

export type AppIconName =
  | 'camera'
  | 'message'
  | 'phone'
  | 'compass'
  | 'map'
  | 'music'
  | 'calendar'
  | 'file-text'
  | 'mail'
  | 'clock'
  | 'calculator'
  | 'image'
  | 'cloud-sun'
  | 'folder'
  | 'settings'
  | 'radio'
  | 'code'
  | 'hash'
  | 'play'
  | 'wallet'
  | 'gamepad'
  | 'sparkles'
  | 'grid-3x3';

export interface InstalledApp {
  androidCategory?: string;
  id: string;
  packageName: string;
  label: string;
  category: 'Communication' | 'Media' | 'Productivity' | 'Utilities' | 'Games' | 'AI';
  iconName: AppIconName;
  accentBg: string;
  accentFg: string;
  summary: string;
}

export type SliceIconType =
  | 'group-social' | 'group-game' | 'group-chat' | 'group-maps' | 'group-music' | 'group-photos'
  | 'app'
  | 'sub-work'
  | 'sub-media'
  | 'sub-recents'
  | 'all-apps'
  | 'flashlight'
  | 'settings'
  | 'screenshot'
  | 'dnd'
  | 'lock'
  | 'rotate'
  | 'assistant'
  | 'previous-app'
  | 'play-pause'
  | 'wifi'
  | 'bluetooth'
  | 'mobile-data'
  | 'dark-theme'
  | 'battery-saver'
  | 'close-bg-app'
  | 'quick-settings'
  | 'notifications'
  | 'sys-back'
  | 'sys-home'
  | 'close-panel'
  | 'aura-smart' | 'smart-event' | 'smart-delivery' | 'smart-code'
  | 'clipboard' | 'people' | 'compass' | 'weather';

export type PieAction =
  | { type: 'launch-app'; appId: string; label: string }
  | { type: 'open-sub-ring'; ringId: SubRingSourceId; title: string; slices: PieSlice[] }
  | { type: 'open-drawer' }
  | { type: 'toggle-flashlight' }
  | { type: 'toggle-dnd' }
  | { type: 'toggle-autorotate' }
  | { type: 'take-screenshot' }
  | { type: 'lock-screen' }
  | { type: 'open-assistant' }
  | { type: 'open-aura-brief' }
  | { type: 'smart-slice' }
  | { type: 'aura-smart'; appId: string; title: string; actionToast: string }
  | { type: 'system-nav'; nav: SystemNavActionId }
  | { type: 'previous-app' }
  | { type: 'toggle-play' }
  | { type: 'open-settings' }
  | { type: 'shizuku-action'; actionId: ShizukuActionId };

export interface PieHoldAlternate {
  label: string;
  iconType: SliceIconType;
  action: PieAction;
}

export interface PieSlice {
  id: string;
  label: string;
  subtitle?: string;
  action: PieAction;
  iconType: SliceIconType;
  appId?: string;
  privileged?: boolean;
  isAuraSmart?: boolean;
  holdAlternate?: PieHoldAlternate;
}

export interface WallpaperOption {
  id: string;
  name: string;
  subtitle: string;
  imageUrl: string;
  fallbackGradient: string;
  materialAccent: string;
  materialContainer: string;
}

export interface LauncherConfig {
  panelSide: 'left' | 'right';
  auraPins: string[] | null;
  auraAlignment: 'left' | 'center' | 'right';
  arcEnabled: boolean;
  panelEnabled: boolean;
  showClock: boolean;
  showDate: boolean;
  showDeviceLevels: boolean;
  showSudoku: boolean;
  showMedia: boolean;
  showFavorites: boolean;
  showRecent: boolean;
  drawerRelease: boolean;
  showCategories: boolean;
  clock12: boolean;

  handedness: Handedness;
  arcSkin: ArcSkinId;
  edgeControlStyle: EdgeControlStyle;
  theme: SensuTheme;
  wallpaperId: string;
  pieScale: number; // 0.85 .. 1.55
  weatherEnabled: boolean;
  weatherStyle: 'ambient' | 'contained';
  weatherIntensity: number; // 0 .. 1
  deadZonePx: number; // 34 .. 62
  cornerRadiusPx: number; // 6 .. 20
  dimOpacityPct: number; // 10 .. 70
  outerRingEnabled: boolean;
  centerContent: PieCenterContent;
  motionStyle: PieMotionStyle;
  holdDelayMs: number; // 300 .. 800
  subRingDwellMs: number; // 300 .. 1500
  quickActionArmMs: number; // 120 .. 400
  flickToSelect: boolean;
  handleShape: HandleShape;
  handleLengthPx: number; // 36 .. 220
  handleThicknessPx: number; // 1 .. 14
  handleVerticalPct: number; // 18 .. 84
  handleOpacityPct: number; // 0 .. 100
  hideEdgeInGames: boolean;
  hideEdgeInFullscreenMedia: boolean;
  hideEdgeInSettings: boolean;
  excludedAppIds: string[];
  sliderMode: CurvedSliderMode;
  hapticsEnabled: boolean;
  artifactEnabled: boolean;
  artifactPlacement: ArtifactPlacement;
  artifactMorphology: ArtifactMorphology;
  artifactPalette: ArtifactPaletteMode;
  artifactFluidity: number; // 0.5 .. 1.5
  artifactStarDensity: number; // 0 .. 1.0
  ring1AppIds: string[];
  workRingAppIds: string[];
  mediaRingAppIds: string[];
  innerSlices: InnerSliceSpec[];
  shizukuConnected: boolean;
  outerRingActionIds: OuterActionId[];
  sceneShizukuActions: Record<ContextSceneId, ShizukuActionId[]>;
}

export interface MediaTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  accent: string;
}

export interface DeviceRuntimeState {
  brightnessKnown?: boolean;
  volumeKnown?: boolean;
  brightness: number; // 0 .. 1, from the system minimum to maximum
  volume: number; // 0.0 .. 1.0
  flashlightOn: boolean;
  dndEnabled: boolean;
  autoRotateEnabled: boolean;
  wifiEnabled: boolean;
  bluetoothEnabled: boolean;
  mobileDataEnabled: boolean;
  darkThemeEnabled: boolean;
  batterySaverEnabled: boolean;
  screenLocked: boolean;
  assistantOpen: boolean;
  recentAppIds: string[];
  isPlaying: boolean;
  trackIndex: number;
  trackProgressSec: number;
}
