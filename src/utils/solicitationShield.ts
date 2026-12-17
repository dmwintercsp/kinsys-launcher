import type {PieSlice} from '../types/launcher';
import type {NativeNotification} from './nativeBridge';

export type ShieldMode = 'free' | 'pro';
export type ShieldReason = 'FREE_KEYWORD' | 'PRO_SEMANTIC';
export type ShieldEntry = {
  key: string; packageName: string; appLabel: string; postedAt: number; reason: ShieldReason;
};
export type ShieldPreferences = {
  shieldMode: ShieldMode; shieldAllowed: string[]; shieldedEntries: ShieldEntry[];
};
export type BriefNotice = NativeNotification & {proPreview?: boolean};
export type SmartSliceAction = {
  id: string; label: string; sublabel: string;
  actionType: 'COPY_CODE' | 'OPEN_NOTIFICATION' | 'OPEN_BRIEF';
  payload: string; sourcePackage?: string;
};

const validPkg = (value: unknown): value is string => typeof value === 'string' && /^[\w.]{1,240}$/.test(value);
const LOG_LIMIT = 30;
export function readShield(data: Partial<ShieldPreferences>): ShieldPreferences {
  const allowed = Array.isArray(data.shieldAllowed) ? [...new Set(data.shieldAllowed.filter(validPkg))].slice(-128) : [];
  const entries: ShieldEntry[] = [];
  if (Array.isArray(data.shieldedEntries)) for (const e of data.shieldedEntries) {
    if (!validPkg(e?.packageName) || allowed.includes(e.packageName) || typeof e.key !== 'string' ||
        !/^[0-9a-f]{8}$/.test(e.key) || typeof e.appLabel !== 'string' || !Number.isFinite(e.postedAt) ||
        !['FREE_KEYWORD','PRO_SEMANTIC'].includes(e.reason)) continue;
    entries.push({key:e.key, packageName:e.packageName, appLabel:e.appLabel.slice(0,80), postedAt:e.postedAt, reason:e.reason});
    if (entries.length === LOG_LIMIT) break;
  }
  return {shieldMode:data.shieldMode === 'pro' ? 'pro' : 'free', shieldAllowed:allowed, shieldedEntries:entries};
}

// Shield exceptions and suggestion exclusions have different meanings. Never change launch history here.
export function allowShieldApp<T extends ShieldPreferences>(prefs:T, pkg:string): T {
  if (!validPkg(pkg)) return prefs;
  return {...prefs, shieldAllowed:[...new Set([...prefs.shieldAllowed,pkg])].slice(-128),
    shieldedEntries:prefs.shieldedEntries.filter(e=>e.packageName!==pkg)};
}

// An Android notification key can include a conversation tag. Store only a
// compact deduplication fingerprint, never its key, title, text, analysis or PIN.
export function auditKey(n:NativeNotification) {
  let hash = 2166136261;
  for (const c of JSON.stringify([n.packageName,n.id,n.postedAt])) {
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8,'0');
}

export function mergeShieldLog(previous:ShieldEntry[], blocked:ShieldEntry[]) {
  const seen = new Map(previous.map(e=>[e.key,e]));
  for (const entry of blocked) seen.set(entry.key,entry);
  const next = Array.from(seen.values()).sort((a,b)=>b.postedAt-a.postedAt).slice(0,LOG_LIMIT);
  return next.every((e,i)=>e.key===previous[i]?.key && e.reason===previous[i]?.reason) &&
    next.length===previous.length ? previous : next;
}

const content = (n:NativeNotification) => (n.title+' '+n.text).normalize('NFKC').replace(/\s+/g,' ').trim();
const free = [
  /\b(?:unsubscribe|reply\s+["']?stop|text\s+stop|stop\s+to\s+(?:opt[ -]?out|end|cancel|quit|unsubscribe)|opt[ -]?out\s+by\s+replying)\b/i,
  /(?:\d+(?:\.\d+)?\s*)?%\s*off\b|\b(?:flash sale|promo code|coupon code|shop now|limited[- ]time (?:offer|deal)|claim your (?:reward|prize)|exclusive deal)\b/i,
  /\b(?:donate (?:now|\$\d+)|(?:donate|contribute|chip in).{0,55}(?:campaign|election|ballot|PAC|match|majority)|chip in (?:today|now|\$)|(?:campaign|election|political|donation|fundraising|PAC|vote|ballot|majority)\b.{0,90}\b(?:donate|deadline|contribute|match|chip in|donation))|(?:actblue|winred)\.(?:com|org)\b/i,
  /\b(?:carrier|wireless|mobile|unlimited (?:data|plan)|verizon|t-mobile|at&t)\b.{0,75}\b(?:upgrade (?:now|today|your (?:phone|device|plan))|free (?:phone|line|upgrade)|special offer|save \$|deal today|add a line)/i,
  /\btext\s+[a-z]{2,14}\s+to\s+\d{5,6}\b/i,
];
const semantic = [
  /\b(?:came across|impressed by|reviewed|saw|found)\b.{0,45}\b(?:profile|background|resume|experience)\b.{0,110}\b(?:role|opportunity|opening|hiring|position|fit|chat|connect|call)\b/i,
  /\b(?:open to |recruiting for |hiring for |great fit for |reach(?:ing)? out about (?:a )?)(?:[\w-]+ ){0,4}(?:opportunit(?:y|ies)|role|position|opening|career move)\b/i,
  /\b(?:help (?:teams|companies|businesses)|our (?:solution|platform|services)|your (?:sales|pipeline|business)|introduce (?:our|my)|similar companies)\b.{0,160}\b(?:call|chat|demo|connect|minutes|interested|quick conversation|calendar)\b/i,
  /\b(?:recruiter|talent acquisition|recruiting team|your (?:experience|background|profile))\b.{0,95}\b(?:fit|opportunit(?:y|ies)|openings?|positions?|roles?|quick (?:call|chat))\b/i,
  /\b(?:worth (?:a )?(?:quick )?chat|quick (?:intro|introduction)|connect (?:for|on) (?:a )?(?:short|quick) call)\b.{0,95}\b(?:business|sales|solution|offer|team|demo|product)\b/i,
  /\b(?:all[- ]cash offer|buy your (?:home|house|property)|quick demo|show you how we|book a demo|explore (?:a )?(?:partnership|synergies))\b/i,
  /\b(?:people you may know|suggested (?:posts|friends|connections|accounts)|trending (?:on|posts|in)|posts? you (?:may have missed|might like)|(?:daily|weekly|social) (?:digest|roundup|highlights)|viewed your profile|what you missed on)\b/i,
];

export function classifySolicitation(n:NativeNotification):ShieldReason|null {
  const text = content(n);
  if (free.some(r=>r.test(text)) ||
    (/^\d{5,6}\b/.test(n.title) && /\b(?:deals?|sale|claim|redeem|campaign|donate|vote|boost your plan)\b/i.test(n.text))) return 'FREE_KEYWORD';
  if (extractCode(n)) return null;
  if (semantic.some(r=>r.test(text)) || n.analysis?.classification==='SHIELDED') return 'PRO_SEMANTIC';
  return null;
}

// Only extract a number adjacent to an explicit authentication or pickup cue.
// Neither generated summaries nor order numbers can populate the clipboard.
export function extractCode(n:NativeNotification) {
  const text = content(n);
  const cue = /\b(?:one[- ]time(?: (?:passcode|password|code|pin))?|otp(?: code)?|2fa(?: code)?|two[- ]factor(?: authentication)? code|(?:security|verification|authentication|login|sign[- ]?in|access|pick[- ]?up|delivery|locker|collection|confirmation) (?:code|pin|passcode)|passcode|your (?:code|pin))\b/i;
  const after = text.match(new RegExp(cue.source + String.raw`(?:\s+(?:is|for (?:your )?[\w.-]+ is))?[\s:#=–—-]{1,10}(\d{4,8})\b(?![-.]\d)`,'i'));
  const before = text.match(new RegExp(String.raw`\b(\d{4,8})\s+is\s+(?:your\s+)?(?:[\w.-]+\s+)?` + cue.source,'i'));
  const standalone = text.match(/^(?:code|pin)\s*[:#-]\s*(\d{4,8})\b/i);
  return after?.[1] ?? before?.[1] ?? standalone?.[1];
}

export function filterBrief(input:NativeNotification[], prefs:ShieldPreferences) {
  const blocked:ShieldEntry[] = [];
  const eligible:BriefNotice[] = [];
  const review:NativeNotification[] = [];
  for (const n of input) {
    if (n.hidden || ['android','com.android.systemui','com.android.shell'].includes(n.packageName)) continue;
    const allowed = prefs.shieldAllowed.includes(n.packageName);
    const reason = allowed ? null : classifySolicitation(n);
    if (!allowed && reason!=='FREE_KEYWORD' && !n.analysis && n.revision!=null && !extractCode(n)) {
      review.push(n);
    }
    if (reason==='FREE_KEYWORD' || (reason && prefs.shieldMode==='pro')) {
      blocked.push({key:auditKey(n),packageName:n.packageName,appLabel:n.appLabel.slice(0,80),postedAt:n.postedAt,reason});
    } else {
      // A model's "shielded" summary must never replace the original on pass-through.
      eligible.push({...n,analysis:n.analysis?.classification==='SHIELDED' ? undefined : n.analysis,
        proPreview:reason==='PRO_SEMANTIC'});
    }
  }
  return {eligible,blocked,review};
}

export const openBrief:SmartSliceAction = {
  id:'brief', label:'Open Brief', sublabel:'AURA · Right now', actionType:'OPEN_BRIEF', payload:'',
};

export function bindSmartSlice(slice:PieSlice, smart:SmartSliceAction):PieSlice {
  if (!slice.isAuraSmart) return slice;
  return {...slice, label:smart.label, subtitle:smart.sublabel, appId:undefined,
    action:{type:'smart-slice'},
    iconType:smart.actionType==='OPEN_BRIEF' ? 'aura-smart' :
      smart.actionType==='COPY_CODE' ? 'smart-code' :
      smart.label==='Open Event' ? 'smart-event' : smart.label==='Track Order' ? 'smart-delivery' : 'notifications'};
}

export function urgentAction(n:BriefNotice, now:number) {
  if (n.hidden || n.proPreview) return null;
  const text = content(n);
  const age = now - n.postedAt;
  const code = extractCode(n);
  const pickup = /\b(pick[- ]?up|delivery|locker|collection)\b/i.test(text);
  const ai = n.analysis;
  const base = {id:n.id, sourcePackage:n.packageName, sublabel:n.appLabel};
  if (code) {
    if (age > (pickup ? 24*60 : 15)*60_000) return null;
    return {score:pickup ? 105 : 110, action:{...base,label:pickup?'Copy PIN':'Copy OTP',
      actionType:'COPY_CODE',payload:code} satisfies SmartSliceAction};
  }
  if (age > 24*60*60_000 || ai?.classification==='SHIELDED') return null;
  const event = ai?.classification==='UPCOMING_EVENT' ||
    /\b(?:starts? (?:in \d+ min(?:ute)?s?|now|soon)|meeting in \d+ min|join (?:your )?(?:meeting|call)|event starting)\b/i.test(text);
  const delivery = ai?.classification==='DELIVERY' ||
    /\b(?:out for delivery|ready for (?:pick[- ]?up|collection)|track (?:your )?(?:order|package)|package (?:arrived|delivered))\b/i.test(text);
  const urgent = (ai?.classification==='URGENT_REPLY' && ai.priorityScore>=80) ||
    /\b(?:urgent|asap|please (?:call|respond|reply) (?:me )?(?:now|immediately)|need (?:you|a reply) (?:right )?now)\b/i.test(text);
  if (!event && !delivery && !urgent) return null;
  return {score:Math.max(71,ai?.priorityScore ?? (urgent ? 95 : event ? 90 : 75)),
    action:{...base,label:event?'Open Event':delivery?'Track Order':'Open Alert',
      actionType:'OPEN_NOTIFICATION',payload:n.id} satisfies SmartSliceAction};
}

export function activeBrief(eligible:BriefNotice[], now=Date.now()) {
  const ranked = eligible.map(n=>({n,candidate:urgentAction(n,now)})).sort((a,b)=>
    (b.candidate?.score ?? 0)-(a.candidate?.score ?? 0) || b.n.postedAt-a.n.postedAt);
  return {items:ranked.slice(0,12).map(r=>r.n),smartSliceAction:ranked[0]?.candidate?.action ?? openBrief};
}
