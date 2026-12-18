import type { InstalledApp, LauncherConfig } from '../types/launcher.ts';

export type ContextSatelliteType = 'unread-message' | 'upcoming-event' | 'clipboard-note';
export type ShieldTier = 'free' | 'pro';

export interface AuraPinnedAnchor {
  slotIndex: number;
  app: InstalledApp;
  x: number;
  y: number;
  angleDeg: number;
  actionPill: string;
}

export interface AuraContextSatellite {
  id: string;
  contextType: ContextSatelliteType;
  contextLabel: string;
  detailLine: string;
  app: InstalledApp;
  /** Expanded position relative to Orb center */
  x: number;
  y: number;
  /** Idle particle orbit angle in degrees */
  orbitPhaseDeg: number;
  /** Idle particle orbit radius in px */
  orbitRadiusPx: number;
  actionPill: string;
  /** When this satellite mirrors a live classified notification, the
   *  retained-notification link so a drop can open the exact item. */
  notificationId?: string;
  notificationRevision?: number;
  linkIndex?: number;
  sourcePackage?: string;
}

export interface AuraDropTarget {
  id: string;
  kind: 'anchor' | 'satellite';
  label: string;
  subtitle: string;
  app: InstalledApp;
  x: number;
  y: number;
  actionPill: string;
  /** Live-notification link for satellite targets (see satellite). */
  notificationId?: string;
  notificationRevision?: number;
  linkIndex?: number;
  sourcePackage?: string;
}

export interface MagneticSnapResult {
  target: AuraDropTarget | null;
  snappedOffset: { x: number; y: number };
  actionPill: string | null;
  distancePx: number | null;
}

export interface AuraSilencedTextItem {
  id: string;
  sender: string;
  category: 'Political' | 'Promo' | 'Cold Outreach';
  summary: string;
  timeLabel: string;
}

export interface AuraBriefPriorityItem {
  proPreview?: boolean;
  sourceLabel?: string;
  id: string;
  appId: string;
  emoji: string;
  category: string;
  title: string;
  summary: string;
  timeLabel: string;
  actionToast: string;
  priorityScore?: number;
  classification?: string;
  actionLabel?: string;
  /** KinSys shell: the notification this item came from, so a tap can
   *  reopen the exact conversation/event via its retained intent. */
  notificationId?: string;
  notificationRevision?: number;
  linkIndex?: number;
  sourcePackage?: string;
}

export interface AuraBriefSummary {
  headerLabel: string;
  shieldBadgeText: string;
  shieldTier: ShieldTier;
  shieldDetail: string;
  deepShieldLabel: string;
  silencedCount: number;
  silencedDigest: AuraSilencedTextItem[];
  priorityItems: AuraBriefPriorityItem[];
}

export const AURA_HOLD_BLOOM_MS = 250;
export const AURA_MAGNETIC_SNAP_RADIUS_PX = 50;

const ANCHOR_ARC_ANGLES_DEG = [-148, -110, -70, -32] as const;
const ANCHOR_ARC_RADIUS_PX = 86;

const SATELLITE_SLOTS: {
  contextType: ContextSatelliteType;
  contextLabel: string;
  detailLine: string;
  actionPill: string;
  candidateAppIds: string[];
  bloomAngleDeg: number;
  bloomRadiusPx: number;
  orbitPhaseDeg: number;
  orbitRadiusPx: number;
}[] = [
  {
    contextType: 'unread-message',
    contextLabel: 'Unread Message',
    detailLine: 'Maya · 2m ago',
    actionPill: 'Draft AI Reply',
    candidateAppIds: ['messages', 'slack', 'mail', 'phone'],
    bloomAngleDeg: -124,
    bloomRadiusPx: 164,
    orbitPhaseDeg: 215,
    orbitRadiusPx: 55,
  },
  {
    contextType: 'upcoming-event',
    contextLabel: 'Upcoming Event',
    detailLine: 'Design Sync · 18m',
    actionPill: 'Add to Calendar',
    candidateAppIds: ['calendar', 'clock', 'maps', 'mail'],
    bloomAngleDeg: -90,
    bloomRadiusPx: 174,
    orbitPhaseDeg: 335,
    orbitRadiusPx: 59,
  },
  {
    contextType: 'clipboard-note',
    contextLabel: 'Clipboard Note',
    detailLine: 'Copied address',
    actionPill: 'Save Smart Note',
    candidateAppIds: ['notes', 'files', 'calculator', 'chrome'],
    bloomAngleDeg: -56,
    bloomRadiusPx: 164,
    orbitPhaseDeg: 95,
    orbitRadiusPx: 54,
  },
];

const APP_THREE_WORD_ACTIONS: Record<string, string> = {
  camera: 'Capture Quick Scan',
  messages: 'Draft AI Reply',
  chrome: 'Summarize Open Tab',
  mail: 'Triage Priority Inbox',
  calendar: 'Add to Calendar',
  notes: 'Save Smart Note',
  slack: 'Catch Up Mentions',
  github: 'Review Open PRs',
  music: 'Queue Focus Mix',
  maps: 'Check Live Route',
  phone: 'Summarize Last Call',
  sudoku: 'Resume Daily Board',
  photos: 'Curate Best Shots',
  clock: 'Set Focus Timer',
  weather: 'Check Rain Window',
  files: 'Sort Recent Downloads',
  wallet: 'Ready Transit Pass',
  podcasts: 'Summarize Latest Episode',
  video: 'Recap Saved Queue',
  calculator: 'Split Recent Receipt',
  settings: 'Tune Kinto Rules',
  game: 'Enable Game Mode',
};

function degToOffset(angleDeg: number, radiusPx: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.round(Math.cos(rad) * radiusPx * 10) / 10,
    y: Math.round(Math.sin(rad) * radiusPx * 10) / 10,
  };
}

/**
 * Returns a strictly 3-word contextual AI action pill for any app or context satellite.
 */
export function resolveThreeWordAiAction(
  appId: string,
  contextType?: ContextSatelliteType
): string {
  if (contextType) {
    const sat = SATELLITE_SLOTS.find((s) => s.contextType === contextType);
    if (sat) return sat.actionPill;
  }
  return APP_THREE_WORD_ACTIONS[appId] ?? 'Run Smart Action';
}

/**
 * Resolves 4 ergonomic Pinned Anchor slots arranged in an arc above AURA,
 * prioritizing the user's Inner Ring apps (`config.ring1AppIds`) and deterministically
 * filling any remaining slot up to 4 without duplicates.
 */
export function resolvePinnedAnchors(
  config: Pick<LauncherConfig, 'ring1AppIds' | 'workRingAppIds' | 'mediaRingAppIds'> & { auraPins?: string[] | null },
  apps: InstalledApp[],
  maxCount = 4,
  learned?: string[],
  excludedPackages: readonly string[] = []
): AuraPinnedAnchor[] {
  const byId = new Map(apps.map((app) => [app.id, app]));
  const chosen: InstalledApp[] = [];
  const used = new Set<string>();

  // Empty, stale or duplicate recommendations must not leave an empty
  // automatic slot. Explicit pins (including an empty list) stay exact.
  const hidden = new Set(excludedPackages);
  const favorites = new Set(config.ring1AppIds);
  const candidateIds = config.auraPins ?? [
    ...favorites,
    ...(learned ?? []),
    ...config.workRingAppIds,
    ...config.mediaRingAppIds,
    ...apps.filter(app => app.id !== 'sudoku').map(app => app.id),
    'sudoku',
  ];

  for (const id of candidateIds) {
    if (chosen.length >= maxCount) break;
    if (used.has(id)) continue;
    const app = byId.get(id);
    if (!app) continue;
    if (config.auraPins == null && !favorites.has(id) && hidden.has(app.packageName)) continue;
    used.add(id);
    chosen.push(app);
  }

  return chosen.map((app, slotIndex) => {
    const angleDeg = ANCHOR_ARC_ANGLES_DEG[slotIndex] ?? -90;
    const { x, y } = degToOffset(angleDeg, ANCHOR_ARC_RADIUS_PX);
    return {
      slotIndex,
      app,
      x,
      y,
      angleDeg,
      actionPill: resolveThreeWordAiAction(app.id),
    };
  });
}

function mapClassificationToSatelliteType(
  classification: string | undefined,
  fallback: ContextSatelliteType
): ContextSatelliteType {
  if (classification === 'URGENT_REPLY') return 'unread-message';
  if (classification === 'UPCOMING_EVENT') return 'upcoming-event';
  if (classification === 'DELIVERY' || classification === 'CLIPBOARD_ACTION') {
    return 'clipboard-note';
  }
  return fallback;
}

/**
 * Resolves up to 3 live-context Orbital Satellites (Unread Message, Upcoming Event, Clipboard Note),
 * strictly deduplicating any app already occupying the 4 Pinned Anchors or an earlier satellite.
 * When `livePriorityItems` is provided from Kinto's AI parser store, the bloom satellites mirror
 * those exact live parsed items and their 3-word AI action labels.
 */
export function resolveContextSatellites(
  pinnedAnchorAppIds: readonly string[],
  apps: InstalledApp[],
  readyCount = 3,
  livePriorityItems?: readonly AuraBriefPriorityItem[]
): AuraContextSatellite[] {
  // A notification may come from an already pinned app. Never substitute
  // the next unused icon or an AI-guessed package for its actual sender.
  const sources = new Set<string>();
  livePriorityItems = livePriorityItems?.filter(item => {
    if (!item.sourcePackage) return true;
    if (sources.has(item.sourcePackage)) return false;
    sources.add(item.sourcePackage);
    return apps.some(app => app.packageName === item.sourcePackage) || !!item.sourceLabel;
  });
  const maxAvailable = livePriorityItems
    ? Math.min(SATELLITE_SLOTS.length, livePriorityItems.length)
    : SATELLITE_SLOTS.length;
  const clampedCount = Math.max(0, Math.min(maxAvailable, Math.floor(readyCount)));
  if (clampedCount === 0) return [];

  const byId = new Map(apps.map((app) => [app.id, app]));
  const excluded = new Set<string>(pinnedAnchorAppIds);
  const satellites: AuraContextSatellite[] = [];

  const arcLayoutForCount: Record<number, { angleDeg: number; radiusPx: number }[]> = {
    1: [{ angleDeg: -90, radiusPx: 168 }],
    2: [
      { angleDeg: -114, radiusPx: 164 },
      { angleDeg: -66, radiusPx: 164 },
    ],
    3: [
      { angleDeg: -124, radiusPx: 164 },
      { angleDeg: -90, radiusPx: 174 },
      { angleDeg: -56, radiusPx: 164 },
    ],
  };
  const arcPoints = arcLayoutForCount[clampedCount] ?? arcLayoutForCount[3];

  for (let i = 0; i < clampedCount; i += 1) {
    const slot = SATELLITE_SLOTS[i];
    const liveItem = livePriorityItems?.[i];
    let picked: InstalledApp | null = null;

    if (liveItem?.sourcePackage) {
      const pkg = liveItem.sourcePackage;
      picked = apps.find(app => app.packageName === pkg) ?? {
        id: pkg, packageName: pkg, label: liveItem.sourceLabel || pkg,
        category: 'Utilities', iconName: 'message', accentBg: '#253146',
        accentFg: '#ffffff', summary: liveItem.title,
      };
    } else if (liveItem && !excluded.has(liveItem.appId)) {
      const directApp = byId.get(liveItem.appId);
      if (directApp) {
        picked = directApp;
      }
    }

    if (!picked) {
      for (const candidateId of slot.candidateAppIds) {
        if (excluded.has(candidateId)) continue;
        const app = byId.get(candidateId);
        if (app) {
          picked = app;
          break;
        }
      }
    }

    if (!picked) {
      picked = apps.find((a) => !excluded.has(a.id)) ?? apps[0];
    }

    if (!picked) continue;
    excluded.add(picked.id);
    const pt = arcPoints[i] ?? { angleDeg: slot.bloomAngleDeg, radiusPx: slot.bloomRadiusPx };
    const { x, y } = degToOffset(pt.angleDeg, pt.radiusPx);
    const resolvedType = liveItem
      ? mapClassificationToSatelliteType(liveItem.classification, slot.contextType)
      : slot.contextType;

    satellites.push({
      id: liveItem ? `sat-${liveItem.id}` : `sat-${slot.contextType}`,
      contextType: resolvedType,
      contextLabel: liveItem?.sourcePackage
        ? (liveItem.category || 'Notification')
        : liveItem ? liveItem.category : slot.contextLabel,
      detailLine: liveItem ? liveItem.title : slot.detailLine,
      app: picked,
      x,
      y,
      orbitPhaseDeg: slot.orbitPhaseDeg,
      orbitRadiusPx: slot.orbitRadiusPx,
      actionPill: liveItem?.sourcePackage ? (liveItem.notificationRevision!=null && liveItem.actionLabel || 'Open notification') : liveItem?.actionLabel || slot.actionPill,
      notificationId: liveItem?.notificationId,
      notificationRevision: liveItem?.notificationRevision, linkIndex:liveItem?.linkIndex,
      sourcePackage: liveItem?.sourcePackage,
    });
  }

  return satellites;
}

/**
 * Combines the 4 Pinned Anchors and 3 Context Satellites into unified magnetic drop targets.
 */
export function buildAuraDropTargets(
  anchors: readonly AuraPinnedAnchor[],
  satellites: readonly AuraContextSatellite[]
): AuraDropTarget[] {
  return [
    ...anchors.map((a) => ({
      id: `anchor-${a.app.id}`,
      kind: 'anchor' as const,
      label: a.app.label,
      subtitle: 'Pinned Anchor',
      app: a.app,
      x: a.x,
      y: a.y,
      actionPill: a.actionPill,
    })),
    ...satellites.map((s) => ({
      id: s.id,
      kind: 'satellite' as const,
      label: s.app.label,
      subtitle: s.sourcePackage && !/^Copy (OTP|PIN)$/.test(s.actionPill) ? s.detailLine : s.contextLabel,
      app: s.app,
      x: s.x,
      y: s.y,
      actionPill: s.actionPill,
      notificationId: s.notificationId,
      notificationRevision: s.notificationRevision, linkIndex:s.linkIndex,
      sourcePackage: s.sourcePackage,
    })),
  ];
}

// Keep the existing pull and travel limits. A finger directly over an icon
// takes priority when the drag began off-center on the 112px orb.
export function resolveOrbDrag(delta:{x:number;y:number}, finger:{x:number;y:number}, targets:readonly AuraDropTarget[]) {
  const raw={x:Math.max(-136,Math.min(136,delta.x)), y:Math.max(-210,Math.min(36,delta.y))};
  if (Math.hypot(delta.x,delta.y)>18) {
    const hit=findMagneticSnapTarget(finger,targets,24);
    if(hit.target) return hit;
  }
  return findMagneticSnapTarget(raw,targets);
}

/**
 * Evaluates magnetic snap when dragging AURA over Pinned Anchors or expanded Orbital Satellites.
 * Applies an ergonomic magnetic pull toward the nearest target within `snapRadiusPx`.
 */
export function findMagneticSnapTarget(
  rawOffset: { x: number; y: number },
  targets: readonly AuraDropTarget[],
  snapRadiusPx = AURA_MAGNETIC_SNAP_RADIUS_PX
): MagneticSnapResult {
  let nearest: AuraDropTarget | null = null;
  let bestDist = Infinity;

  for (const t of targets) {
    const d = Math.hypot(rawOffset.x - t.x, rawOffset.y - t.y);
    if (d <= snapRadiusPx && d < bestDist) {
      bestDist = d;
      nearest = t;
    }
  }

  if (!nearest) {
    return {
      target: null,
      snappedOffset: rawOffset,
      actionPill: null,
      distancePx: null,
    };
  }

  // Smooth magnetic pull (62% toward target center so the snap locks decisively while staying fluid)
  const pull = 0.62;
  return {
    target: nearest,
    snappedOffset: {
      x: rawOffset.x + (nearest.x - rawOffset.x) * pull,
      y: rawOffset.y + (nearest.y - rawOffset.y) * pull,
    },
    actionPill: nearest.actionPill,
    distancePx: bestDist,
  };
}

/**
 * Produces the compact 'RIGHT NOW' Infomatic Brief payload displayed on single-tap of AURA.
 */
export function getAuraBriefSummary(
  shieldTier: ShieldTier,
  cleanedOutreach = false
): AuraBriefSummary {
  const silencedDigest: AuraSilencedTextItem[] = [
    {
      id: 'silenced-1',
      sender: 'Civic Action PAC',
      category: 'Political',
      summary: 'Urgent fundraising match deadline before midnight — muted automatically.',
      timeLabel: '18m ago',
    },
    {
      id: 'silenced-2',
      sender: '72840 · Retail Flash',
      category: 'Promo',
      summary: '40% off winter drop ending tonight with tracking link stripped.',
      timeLabel: '42m ago',
    },
    {
      id: 'silenced-3',
      sender: 'Alex · GrowthOps',
      category: 'Cold Outreach',
      summary: 'Unsolicited B2B calendar pitch flagged by on-device intent classifier.',
      timeLabel: '1h ago',
    },
    {
      id: 'silenced-4',
      sender: 'State Senate Alert',
      category: 'Political',
      summary: 'Duplicate poll survey text from rotating short-code sender.',
      timeLabel: '2h ago',
    },
    {
      id: 'silenced-5',
      sender: '90412 · Carrier Offer',
      category: 'Promo',
      summary: 'Promotional upgrade rebate disguised as account notice.',
      timeLabel: '4h ago',
    },
  ];

  const remainingCount = cleanedOutreach ? 0 : silencedDigest.length;

  return {
    headerLabel: 'RIGHT NOW',
    shieldBadgeText: cleanedOutreach
      ? '🛡️ 5 political & promo texts archived & cleaned'
      : '🛡️ 5 political & promo texts silenced today',
    shieldTier,
    shieldDetail:
      shieldTier === 'pro'
        ? 'AI Deep Shield & Batch Cleanup unlocked · 1-tap cold-outreach digest ready'
        : 'AI Deep Shield & Batch Cleanup',
    deepShieldLabel: 'AI Deep Shield & Batch Cleanup',
    silencedCount: remainingCount,
    silencedDigest,
    priorityItems: [
      {
        id: 'priority-sync',
        appId: 'calendar',
        emoji: '📅',
        category: 'Upcoming Event',
        title: 'Design Sync in 20m • Tap to join',
        summary: 'Studio B · 4 attendees confirmed',
        timeLabel: 'In 20m',
        actionToast: 'Joining Design Sync · Calendar',
      },
      {
        id: 'priority-package',
        appId: 'mail',
        emoji: '📦',
        category: 'Delivery',
        title: 'Package arriving by 3:15 PM',
        summary: 'Out for delivery · Front porch drop-off',
        timeLabel: '3:15 PM',
        actionToast: 'Tracking package · Mail',
      },
      {
        id: 'priority-krissy',
        appId: 'messages',
        emoji: '💬',
        category: 'Unread Text',
        title: 'Unread text from Krissy',
        summary: 'Still on for matcha before 4?',
        timeLabel: '2m ago',
        actionToast: 'Opening Krissy · Messages',
      },
    ],
  };
}
