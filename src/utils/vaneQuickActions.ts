import type { AnchorEdge, PieSlice } from '../types/launcher';
import { polarToCartesian, type Point2D } from './pieGeometry';

export interface VaneAppQuickAction {
  id: string;
  label: string;
  subtitle: string;
  iconName:
    | 'MessageSquare'
    | 'Send'
    | 'Mic'
    | 'Plus'
    | 'Link2'
    | 'Shield'
    | 'Camera'
    | 'ScanText'
    | 'Sparkles'
    | 'Mail'
    | 'Inbox'
    | 'Search'
    | 'Calendar'
    | 'Video'
    | 'Clock'
    | 'StickyNote'
    | 'Clipboard'
    | 'Navigation'
    | 'MapPin'
    | 'Music'
    | 'Play'
    | 'Grid3X3'
    | 'Zap';
}

export type QuickActionTriggerMode = 'over-pull' | 'edge-dwell';
export type QuickActionFanDirection = 'outward' | 'inward';

export interface VaneOverPullEligibility {
  eligible: boolean;
  /** True when the icon is too close to the far screen edge to comfortably over-pull outward */
  edgeConstrained: boolean;
  /** Exact center of the hovered icon in stage coordinates */
  iconCenter: Point2D;
  /** Distance from Vane pivot to icon center */
  iconRadiusPx: number;
  /** Angle in screen degrees from Vane pivot to icon center */
  iconAngleDeg: number;
  /** Radial distance threshold (~28px past icon center) for Radial Over-Pull */
  overPullThresholdRadiusPx: number;
  /** Preferred fan direction ('outward' for Over-Pull, 'inward' for Smart Edge Dwell near far edge) */
  recommendedDirection: QuickActionFanDirection;
}

export interface PositionedQuickActionPill {
  action: VaneAppQuickAction;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Faint radial threshold ~28px past the hovered icon center */
export const VANE_OVERPULL_THRESHOLD_PX = 28;
/** Smart Edge Dwell hold duration in ms */
export const VANE_EDGE_DWELL_MS = 300;
/** Max pointer drift (px) allowed while counting a steady 300ms dwell */
export const VANE_DWELL_STILL_RADIUS_PX = 9;
/** Angular corridor half-width forgiveness (deg) along the hovered icon's ray */
export const VANE_OVERPULL_ANGLE_TOLERANCE_DEG = 20;
/** Width/height estimate of a fanned Quick Action pill */
export const VANE_QUICK_ACTION_PILL_WIDTH = 136;
export const VANE_QUICK_ACTION_PILL_HEIGHT = 34;

const APP_QUICK_ACTIONS: Record<string, VaneAppQuickAction[]> = {
  messages: [
    { id: 'msg-new', label: 'New Text', subtitle: 'Start blank thread', iconName: 'MessageSquare' },
    { id: 'msg-krissy', label: 'Reply to Krissy', subtitle: 'Matcha before 4?', iconName: 'Send' },
    { id: 'msg-voice', label: 'Voice Note', subtitle: 'Quick audio clip', iconName: 'Mic' },
  ],
  chrome: [
    { id: 'web-tab', label: 'New Tab', subtitle: 'Open clean search', iconName: 'Plus' },
    { id: 'web-clip', label: 'Open Copied Link', subtitle: 'From clipboard', iconName: 'Link2' },
    { id: 'web-private', label: 'Private Tab', subtitle: 'No history saved', iconName: 'Shield' },
  ],
  camera: [
    { id: 'cam-photo', label: 'Take Photo', subtitle: 'Instant 1x shutter', iconName: 'Camera' },
    { id: 'cam-scan', label: 'Scan Document', subtitle: 'Auto-crop PDF', iconName: 'ScanText' },
    { id: 'cam-portrait', label: 'Portrait Shot', subtitle: 'Soft depth lens', iconName: 'Sparkles' },
  ],
  mail: [
    { id: 'mail-compose', label: 'Compose Mail', subtitle: 'New draft', iconName: 'Mail' },
    { id: 'mail-vip', label: 'VIP Unread', subtitle: '2 priority threads', iconName: 'Inbox' },
    { id: 'mail-track', label: 'Track Package', subtitle: 'Arriving 3:15 PM', iconName: 'Search' },
  ],
  calendar: [
    { id: 'cal-join', label: 'Join Design Sync', subtitle: 'Starts in 20m', iconName: 'Video' },
    { id: 'cal-new', label: 'New Event', subtitle: 'Quick schedule', iconName: 'Calendar' },
    { id: 'cal-today', label: 'Today Agenda', subtitle: '3 items left', iconName: 'Clock' },
  ],
  notes: [
    { id: 'note-new', label: 'Quick Note', subtitle: 'Blank canvas', iconName: 'StickyNote' },
    { id: 'note-paste', label: 'Save Clipboard', subtitle: 'Pin copied text', iconName: 'Clipboard' },
    { id: 'note-voice', label: 'Voice Memo', subtitle: 'Transcribe live', iconName: 'Mic' },
  ],
  maps: [
    { id: 'map-home', label: 'Route Home', subtitle: '18 min · light traffic', iconName: 'Navigation' },
    { id: 'map-eta', label: 'Share Live ETA', subtitle: 'Send to Krissy', iconName: 'MapPin' },
  ],
  music: [
    { id: 'mus-resume', label: 'Focus Mix', subtitle: 'Resume playlist', iconName: 'Play' },
    { id: 'mus-queue', label: 'Liked Songs', subtitle: 'Shuffle favorites', iconName: 'Music' },
  ],
  sudoku: [
    { id: 'sud-daily', label: 'Daily Challenge', subtitle: 'Medium · today', iconName: 'Grid3X3' },
    { id: 'sud-resume', label: 'Resume Board', subtitle: 'Continue game', iconName: 'Play' },
  ],
  slack: [
    { id: 'slk-unread', label: 'Catch Up DMs', subtitle: '3 unread threads', iconName: 'MessageSquare' },
    { id: 'slk-status', label: 'Set Focus Status', subtitle: 'Mute for 1 hour', iconName: 'Clock' },
  ],
  github: [
    { id: 'gh-prs', label: 'Review PRs', subtitle: '2 awaiting review', iconName: 'Search' },
    { id: 'gh-new', label: 'New Issue', subtitle: 'File quick task', iconName: 'Plus' },
  ],
};

/**
 * Returns 2–3 context-aware Quick Action pills for any installed app in Vane.
 */
export function getAppQuickActions(appId: string, appLabel?: string): VaneAppQuickAction[] {
  const curated = APP_QUICK_ACTIONS[appId];
  if (curated) return curated;
  const label = appLabel ?? 'App';
  return [
    { id: `${appId}-new`, label: `New in ${label}`, subtitle: 'Quick create', iconName: 'Plus' },
    { id: `${appId}-recent`, label: 'Jump to Recent', subtitle: 'Resume last view', iconName: 'Zap' },
  ];
}

/**
 * Shortest signed angular difference in degrees in range [-180, 180].
 */
export function signedAngleDiffDeg(aDeg: number, bDeg: number): number {
  let d = ((aDeg - bDeg + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

/**
 * Returns true if a Vane slice is an app icon eligible for Quick Actions (never fires on folders or toggles).
 */
export function isSliceQuickActionEligible(slice: PieSlice | undefined): boolean {
  return Boolean(slice && slice.action.type === 'launch-app' && slice.appId);
}

/**
 * Evaluates whether a hovered Vane app icon has enough outward room for a Radial Over-Pull
 * (~28px past the icon + fanned pills), or whether it is too close to the far screen edge and
 * should fall back to Smart Edge Dwell (300ms) fanning inward toward screen center.
 */
export function evaluateVaneOverPullEligibility(params: {
  anchor: Point2D;
  edge: AnchorEdge;
  iconRadiusPx: number;
  iconAngleDeg: number;
  stageWidth: number;
  stageHeight: number;
  overPullOffsetPx?: number;
}): VaneOverPullEligibility {
  const {
    anchor,
    edge,
    iconRadiusPx,
    iconAngleDeg,
    stageWidth,
    stageHeight,
    overPullOffsetPx = VANE_OVERPULL_THRESHOLD_PX,
  } = params;

  const iconCenter = polarToCartesian(anchor, iconRadiusPx, iconAngleDeg);
  const overPullThresholdRadiusPx = iconRadiusPx + overPullOffsetPx;

  // Probe where the outward-fanned Quick Action pills would land along the same radial ray
  const outwardFanProbe = polarToCartesian(anchor, overPullThresholdRadiusPx + 42, iconAngleDeg);
  const halfPillW = VANE_QUICK_ACTION_PILL_WIDTH * 0.5;
  const safeSidePad = 14;
  const safeTopPad = 68;
  const safeBotPad = 56;

  const hitsFarHorizontalEdge =
    edge === 'right'
      ? outwardFanProbe.x - halfPillW < safeSidePad
      : outwardFanProbe.x + halfPillW > stageWidth - safeSidePad;

  const hitsVerticalEdge =
    outwardFanProbe.y - 46 < safeTopPad || outwardFanProbe.y + 46 > stageHeight - safeBotPad;

  // Also detect thumb over-extension when icon is already in the outer ring / far half of screen
  const distFromAnchorTooFar = overPullThresholdRadiusPx + 58 > stageWidth * 0.66;

  const edgeConstrained = hitsFarHorizontalEdge || hitsVerticalEdge || distFromAnchorTooFar;

  return {
    eligible: true,
    edgeConstrained,
    iconCenter,
    iconRadiusPx,
    iconAngleDeg,
    overPullThresholdRadiusPx,
    recommendedDirection: edgeConstrained ? 'inward' : 'outward',
  };
}

/**
 * Determines whether the live thumb pointer has crossed the ~28px outer radial threshold
 * along the same angular corridor as the hovered app icon.
 * Individual app Quick Actions trigger strictly via Radial Over-Pull (zero dwell timer).
 */
export function hasCrossedRadialOverPullThreshold(params: {
  anchor: Point2D;
  touch: Point2D;
  eligibility: VaneOverPullEligibility;
  angleToleranceDeg?: number;
}): boolean {
  const {
    anchor,
    touch,
    eligibility,
    angleToleranceDeg = VANE_OVERPULL_ANGLE_TOLERANCE_DEG,
  } = params;

  if (!eligibility.eligible) {
    return false;
  }

  const dist = Math.hypot(touch.x - anchor.x, touch.y - anchor.y);
  if (dist < eligibility.overPullThresholdRadiusPx) {
    return false;
  }

  let touchDeg = (Math.atan2(touch.y - anchor.y, touch.x - anchor.x) * 180) / Math.PI;
  if (touchDeg < 0) touchDeg += 360;

  const angleDiff = Math.abs(signedAngleDiffDeg(touchDeg, eligibility.iconAngleDeg));
  return angleDiff <= angleToleranceDeg;
}

export const VANE_PASS_THROUGH_VELOCITY_PX_PER_MS = 0.42;
export const VANE_ARM_SLOW_VELOCITY_PX_PER_MS = 0.28;
export const VANE_DEFAULT_QUICK_ACTION_ARM_MS = 220;

export type QuickActionSensitivityPresetId = 'fast' | 'balanced' | 'deliberate';

export const QUICK_ACTION_SENSITIVITY_PRESETS: readonly {
  id: QuickActionSensitivityPresetId;
  label: string;
  ms: number;
}[] = [
  { id: 'fast', label: 'Fast', ms: 140 },
  { id: 'balanced', label: 'Balanced', ms: 220 },
  { id: 'deliberate', label: 'Deliberate', ms: 340 },
];

export interface PointerSample {
  x: number;
  y: number;
  t: number;
}

/**
 * Computes instantaneous pointer velocity in px/ms between two timestamped pointer samples.
 */
export function computePointerVelocityPxPerMs(
  prev: PointerSample | null,
  curr: PointerSample
): number {
  if (!prev) return 0;
  const dt = curr.t - prev.t;
  if (dt <= 0) return 0;
  return Math.hypot(curr.x - prev.x, curr.y - prev.y) / dt;
}

/**
 * Returns true when thumb velocity is high enough to indicate a fast pass-through swipe
 * toward the outer ring or Brightness/Volume sliders (must never trigger Quick Actions).
 */
export function isFastPassThroughVelocity(
  velocityPxPerMs: number,
  thresholdPxPerMs = VANE_PASS_THROUGH_VELOCITY_PX_PER_MS
): boolean {
  return velocityPxPerMs >= thresholdPxPerMs;
}

/**
 * Returns true when an individual app icon has satisfied the micro-pause 'Arm' condition
 * (pointer slowed down below arming velocity ceiling for at least armDelayMs).
 */
export function shouldArmQuickActionOnIcon(params: {
  velocityPxPerMs: number;
  elapsedSlowMs: number;
  armDelayMs: number;
  slowVelocityCeiling?: number;
}): boolean {
  const {
    velocityPxPerMs,
    elapsedSlowMs,
    armDelayMs,
    slowVelocityCeiling = VANE_ARM_SLOW_VELOCITY_PX_PER_MS,
  } = params;
  if (velocityPxPerMs > slowVelocityCeiling) return false;
  return elapsedSlowMs >= armDelayMs;
}

/**
 * Velocity-Gated 'Arm & Push' check: individual app Quick Actions can ONLY trigger via
 * Radial Over-Pull AFTER the icon has been armed by a deliberate micro-pause.
 * Fast pass-through swipes toward outer sliders are always blocked.
 */
export function canTriggerArmedRadialOverPull(params: {
  armed: boolean;
  anchor: Point2D;
  touch: Point2D;
  eligibility: VaneOverPullEligibility;
  angleToleranceDeg?: number;
}): boolean {
  if (!params.armed) return false;
  return hasCrossedRadialOverPullThreshold({
    anchor: params.anchor,
    touch: params.touch,
    eligibility: params.eligibility,
    angleToleranceDeg: params.angleToleranceDeg,
  });
}

export const VANE_SUBRING_FLICK_THRESHOLD_PX = 24;
export const VANE_SUBRING_FLICK_ANGLE_TOLERANCE_DEG = 24;

/**
 * Determines whether the user pushed/flicked radially outward past a nested sub-ring node
 * (Work Ring, Media Ring, Recents) to open it early without waiting for the Sub-Ring Dwell Delay.
 */
export function hasFlickedSubRingOutward(params: {
  anchor: Point2D;
  touch: Point2D;
  iconRadiusPx: number;
  iconAngleDeg: number;
  flickThresholdPx?: number;
  angleToleranceDeg?: number;
}): boolean {
  const {
    anchor,
    touch,
    iconRadiusPx,
    iconAngleDeg,
    flickThresholdPx = VANE_SUBRING_FLICK_THRESHOLD_PX,
    angleToleranceDeg = VANE_SUBRING_FLICK_ANGLE_TOLERANCE_DEG,
  } = params;

  const dist = Math.hypot(touch.x - anchor.x, touch.y - anchor.y);
  if (dist < iconRadiusPx + flickThresholdPx) {
    return false;
  }

  let touchDeg = (Math.atan2(touch.y - anchor.y, touch.x - anchor.x) * 180) / Math.PI;
  if (touchDeg < 0) touchDeg += 360;

  const angleDiff = Math.abs(signedAngleDiffDeg(touchDeg, iconAngleDeg));
  return angleDiff <= angleToleranceDeg;
}

/**
 * Computes ergonomic, non-overlapping screen positions for 2–3 fanned Quick Action pills.
 * - 'outward': fans smoothly outward past the ~28px threshold arc along the icon's radial direction.
 * - 'inward': fans smoothly inward toward the center of the screen so pills near a far edge stay
 *   completely inside the viewport and effortlessly reachable by one thumb.
 */
export function computeQuickActionFanLayout(params: {
  anchor: Point2D;
  edge: AnchorEdge;
  iconCenter: Point2D;
  iconRadiusPx: number;
  iconAngleDeg: number;
  direction: QuickActionFanDirection;
  actions: readonly VaneAppQuickAction[];
  stageWidth: number;
  stageHeight: number;
}): PositionedQuickActionPill[] {
  const {
    anchor,
    edge,
    iconCenter,
    iconRadiusPx,
    iconAngleDeg,
    direction,
    actions,
    stageWidth,
    stageHeight,
  } = params;

  if (actions.length === 0) return [];

  const pillW = VANE_QUICK_ACTION_PILL_WIDTH;
  const pillH = VANE_QUICK_ACTION_PILL_HEIGHT;
  const halfW = pillW / 2;
  const halfH = pillH / 2;
  const iconHalfSize = 21;
  const minGapPx = 10;
  const horizontalClearance = iconHalfSize + minGapPx + halfW;
  const padX = 12;
  const padTop = 58;
  const padBot = 36;
  const rowGap = 42;
  const totalHeight = (actions.length - 1) * rowGap;

  // Compute the base center of the pill cluster
  let baseX: number;
  let baseY: number;
  let placedVertically = false;

  if (direction === 'outward') {
    const outPt = polarToCartesian(anchor, iconRadiusPx + VANE_OVERPULL_THRESHOLD_PX + 48, iconAngleDeg);
    baseX = outPt.x;
    baseY = outPt.y;

    // Ensure outward pills clear the source icon cleanly when horizontal room exists
    if (Math.abs(baseY - iconCenter.y) < totalHeight / 2 + halfH + iconHalfSize) {
      if (edge === 'right' && iconCenter.x - baseX < horizontalClearance) {
        const pushedLeft = iconCenter.x - horizontalClearance;
        if (pushedLeft >= padX + halfW) baseX = pushedLeft;
      } else if (edge === 'left' && baseX - iconCenter.x < horizontalClearance) {
        const pushedRight = iconCenter.x + horizontalClearance;
        if (pushedRight <= stageWidth - padX - halfW) baseX = pushedRight;
      }
    }
  } else {
    // Smart Edge Dwell inward fan: pull cleanly toward the interior center of the screen
    // while guaranteeing zero overlap with the source app icon.
    const leftTargetX = iconCenter.x - horizontalClearance;
    const rightTargetX = iconCenter.x + horizontalClearance;
    const leftFits = leftTargetX >= padX + halfW;
    const rightFits = rightTargetX <= stageWidth - padX - halfW;
    const preferRight = iconCenter.x < stageWidth * 0.5;

    if (preferRight && rightFits) {
      baseX = rightTargetX;
      baseY = Math.min(stageHeight * 0.64, Math.max(stageHeight * 0.34, iconCenter.y));
    } else if (!preferRight && leftFits) {
      baseX = leftTargetX;
      baseY = Math.min(stageHeight * 0.64, Math.max(stageHeight * 0.34, iconCenter.y));
    } else if (rightFits) {
      baseX = rightTargetX;
      baseY = Math.min(stageHeight * 0.64, Math.max(stageHeight * 0.34, iconCenter.y));
    } else if (leftFits) {
      baseX = leftTargetX;
      baseY = Math.min(stageHeight * 0.64, Math.max(stageHeight * 0.34, iconCenter.y));
    } else {
      // Narrow mid-screen fallback: fan vertically above (or below) the icon toward screen center
      placedVertically = true;
      baseX = stageWidth * 0.5;
      const verticalClearance = iconHalfSize + 14 + totalHeight / 2 + halfH;
      const aboveY = iconCenter.y - verticalClearance;
      const belowY = iconCenter.y + verticalClearance;
      const aboveFits = aboveY - totalHeight / 2 - halfH >= padTop;
      baseY = aboveFits ? aboveY : belowY;
    }
  }

  // Clamp cluster vertically & horizontally so zero pills ever clip outside the phone stage
  const clampedBaseX = Math.max(padX + halfW, Math.min(stageWidth - padX - halfW, baseX));
  const clampedBaseY = Math.max(
    padTop + halfH + totalHeight / 2,
    Math.min(stageHeight - padBot - halfH - totalHeight / 2, baseY)
  );

  // Subtle ergonomic arc curve that bends gently around the icon without ever intruding into it
  const curveSign = placedVertically
    ? 0
    : clampedBaseX < iconCenter.x
      ? 1
      : -1;

  return actions.map((action, index) => {
    const centeredIdx = index - (actions.length - 1) / 2;
    const y = Math.round((clampedBaseY + centeredIdx * rowGap) * 10) / 10;
    const arcIndent = Math.abs(centeredIdx) * 8 * curveSign;
    const x =
      Math.round(
        Math.max(padX + halfW, Math.min(stageWidth - padX - halfW, clampedBaseX + arcIndent)) * 10
      ) / 10;

    return {
      action,
      index,
      x,
      y,
      width: pillW,
      height: pillH,
    };
  });
}

/**
 * Hit-tests a pointer coordinate against the fanned Quick Action pills with generous thumb forgiveness.
 */
export function hitTestQuickActionPills(
  touch: Point2D,
  pills: readonly PositionedQuickActionPill[],
  paddingPx = 10
): number | null {
  let bestIndex: number | null = null;
  let bestDist = Infinity;

  for (const pill of pills) {
    const halfW = pill.width / 2 + paddingPx;
    const halfH = pill.height / 2 + paddingPx;
    if (
      touch.x >= pill.x - halfW &&
      touch.x <= pill.x + halfW &&
      touch.y >= pill.y - halfH &&
      touch.y <= pill.y + halfH
    ) {
      const dist = Math.hypot(touch.x - pill.x, touch.y - pill.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = pill.index;
      }
    }
  }

  return bestIndex;
}
