import {readShield, type ShieldPreferences, type BriefNotice, priorityOf} from './solicitationShield';
import type { InstalledApp } from '../types/launcher';
import type { NativeNotification } from './nativeBridge';
import type { AuraBriefPriorityItem } from './auraOrbital';

export type Launch = { pkg: string; at: number; playing: boolean };
export type Routine = ShieldPreferences & {
  learning: boolean;
  brief: boolean;
  history: Launch[];
  hidden: string[];
};
export type Suggestion = { app: InstalledApp; reason: string; score: number };
const DAY = 86_400_000;
const SESSION = 15 * 60_000;
const validPkg = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w.]{1,240}$/.test(value);

export function readMemory(raw: string, now = Date.now()): Routine {
  let data: Partial<Routine> = {};
  try { data = JSON.parse(raw) ?? {}; } catch { /* Ignore corrupt snapshots. */ }
  return {
    ...readShield(data),
    learning: data.learning !== false,
    brief: data.brief !== false,
    hidden: Array.isArray(data.hidden) ? data.hidden.filter(validPkg).slice(0, 128) : [],
    history: Array.isArray(data.history) ? data.history.filter(e =>
      validPkg(e?.pkg) && Number.isFinite(e.at) && e.at <= now && now - e.at < 28 * DAY
    ).slice(-480).map(({pkg, at, playing}) => ({pkg, at, playing: playing === true})) : [],
  };
}

export function recordLaunch(memory: Routine, pkg: string, playing: boolean, at = Date.now()): Routine {
  const last = memory.history.at(-1);
  if (!memory.learning || !validPkg(pkg) || memory.hidden.includes(pkg) ||
      (last?.pkg === pkg && at - last.at < 60_000)) return memory;
  return { ...memory, history: [...memory.history.slice(-479), {pkg, at, playing}] };
}

function localTime(at: number) {
  const d = new Date(at);
  return {hour: d.getHours(), weekend: d.getDay() === 6 || d.getDay() === 0,
    date: d.toDateString()};
}

// Recent evidence counts more. Require repeated behavior before displacing a shortcut.
export function predict(memory: Routine, apps: InstalledApp[], playing: boolean, now = Date.now()): Suggestion[] {
  if (!memory.learning) return [];
  const history = memory.history.filter(e => now >= e.at && now - e.at < 28 * DAY);
  const byPkg = new Map(apps.map(app => [app.packageName, app]));
  const last = history.at(-1);
  const previous = last && now - last.at < SESSION ? byPkg.get(last.pkg) : undefined;
  const context = localTime(now);
  const stats = new Map<string, {score:number; days:Set<string>; timing:number; pairs:number; media:number; hits:number}>();
  history.forEach(({pkg,at,playing:wasPlaying}, i) => {
    if (!byPkg.has(pkg) || memory.hidden.includes(pkg) || previous?.packageName === pkg) return;
    const row = stats.get(pkg) ?? {score:0, days:new Set<string>(), timing:0, pairs:0, media:0, hits:0};
    const when = localTime(at);
    const difference = Math.abs(context.hour - when.hour);
    const sameHour = Math.min(difference, 24 - difference) <= 1;
    const pair = previous && i > 0 && history[i-1].pkg === previous.packageName && at - history[i-1].at < SESSION;
    const media = playing && wasPlaying;
    row.days.add(when.date);
    row.hits++;
    if (sameHour) row.timing++;
    if (pair) row.pairs++;
    if (media) row.media++;
    const weight = 2 ** (-(now - at) / (7 * DAY));
    row.score += weight * (1 + (sameHour ? 2 : 0) + (pair ? 5 : 0) +
      (media ? 1.5 : 0) + (when.weekend === context.weekend ? 0.5 : 0));
    stats.set(pkg, row);
  });
  return [...stats].flatMap(([pkg, row]) => {
    if (row.pairs < 2 && (row.hits < 3 || row.days.size < 2)) return [];
    const reason = row.pairs >= 2 ? 'Often after ' + previous!.label :
      row.timing >= 2 ? 'Often around this time' : row.media >= 2 ? 'Often during playback' :
      'Opened on ' + row.days.size + ' days';
    return [{ app: byPkg.get(pkg)!, score: row.score, reason }];
  }).sort((a,b) => b.score - a.score || a.app.label.localeCompare(b.app.label)).slice(0,4);
}

export function noticeKey(n: NativeNotification) {
  return JSON.stringify([n.id,n.revision,n.postedAt]);
}

export function rankBrief(notices: BriefNotice[], suggestions: Suggestion[], now=Date.now()) {
  const priority: AuraBriefPriorityItem[] = [];
  const filtered: AuraBriefPriorityItem[] = [];
  for (const n of notices) {
    if (n.hidden) continue;
    const ai = n.analysis;
    const contextual = suggestions.some(s => s.app.packageName === n.packageName);
    const {category,score,action} = priorityOf(n,now,contextual);
    const title = ai && ai.classification!=='GENERAL' && !/unknown|unclassified/i.test(ai.headline) ? ai.headline : n.title || n.appLabel;
    const item: AuraBriefPriorityItem = {
      id: n.id, appId: n.packageName, sourcePackage:n.packageName, sourceLabel:n.appLabel,
      notificationId:n.id, notificationRevision:n.revision, title, summary:ai?.classification==='GENERAL' ? n.text : ai?.summary || n.text, emoji:'',
      category, timeLabel:new Date(n.postedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}),
      actionLabel:action?.label ?? (n.canOpen===false ? 'Read alert' :
        category==='Message' ? 'Open message' : category==='Account' ? 'View activity' : 'Open notification'),
      actionToast:n.appLabel, classification:ai?.classification,
      proPreview:n.proPreview,
      priorityScore:score,
    };
    (ai?.classification === 'SHIELDED' ? filtered : priority).push(item);
  }
  priority.sort((a,b) => b.priorityScore! - a.priorityScore!);
  return { priority, filtered };
}

// Match questions against eligible live cards only. The answer contains references
// for tappable actions, never generated URLs, packages or clipboard contents.
export function findAlertAnswers(question:string, items:AuraBriefPriorityItem[]) {
  const q=question.trim().toLowerCase();
  const category = /\b(missed calls?|called me|call back|who called)\b/.test(q) ? ['Missed call']
    : /\b(packages?|orders?|deliver(?:y|ies)|pick[ -]?up|shipments?)\b/.test(q) ? ['Delivery','Pickup']
    : /\b(otp|2fa|verification code|login code|passcode)\b/.test(q) ? ['Verification']
    : /\b(doorbell|front door|motion|visitors?)\b/.test(q) ? ['Home security','Earlier activity']
    : /\b(events?|meetings?|appointments?|calendar)\b/.test(q) ? ['Calendar']
    : /\b(texts?|messages?|repl(?:y|ies))\b/.test(q) ? ['Message','Urgent']
    : null;
  const active=items.filter(i=>!i.proPreview);
  const app=active.filter(i=>i.sourceLabel && i.sourceLabel.length>=3 && q.includes(i.sourceLabel.toLowerCase()));
  const match=category ? active.filter(i=>category.includes(i.category)) :
    /\b(alerts?|notifications?|attention|urgent|missed|brief)\b/.test(q) ? active : null;
  if (!match) return null;
  return (app.length ? match.filter(i=>app.includes(i)) : match).slice(0,3);
}
