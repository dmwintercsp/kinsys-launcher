import {bestLink} from './alertActions';
import type {PieSlice} from '../types/launcher';
import type {NativeNotification} from './nativeBridge';

export type ShieldMode = 'free' | 'pro';
export type ShieldReason = 'FREE_KEYWORD' | 'PRO_SEMANTIC';
export type ShieldEntry = {
  dismissed?: boolean;
  failure?: 'request'|'timeout';
  senderKey?: string;
  detail?: string;
  key: string; packageName: string; appLabel: string; postedAt: number; reason: ShieldReason;
};
export type ShieldPreferences = {
  shieldSenders: {packageName:string; senderKey:string}[];
  shadeOffers?: boolean;
  dismissPromosSince: number;
  shieldMode: ShieldMode; shieldAllowed: string[]; shieldedEntries: ShieldEntry[];
};
export type BriefNotice = NativeNotification & {proPreview?: boolean};
export type SmartSliceAction = {
  id: string; label: string; sublabel: string;
  actionType: 'COPY_CODE' | 'OPEN_NOTIFICATION' | 'OPEN_BRIEF';
  linkIndex?: number;
  payload: string; sourcePackage?: string;
};

const validPkg = (value: unknown): value is string => typeof value === 'string' && /^[\w.]{1,240}$/.test(value);
const LOG_LIMIT = 30;
export function readShield(data: Partial<ShieldPreferences>): ShieldPreferences {
  const allowed = Array.isArray(data.shieldAllowed) ? [...new Set(data.shieldAllowed.filter(validPkg))].slice(-128) : [];
  const validSender = (key:unknown):key is string => typeof key==='string' && /^[a-f0-9]{64}$/.test(key);
  const shieldSenders = Array.isArray(data.shieldSenders) ? data.shieldSenders
    .filter(s=>validPkg(s?.packageName) && validSender(s.senderKey)).slice(-128)
    .map(({packageName,senderKey})=>({packageName,senderKey})) : [];
  const dismissPromosSince = Number.isSafeInteger(data.dismissPromosSince) && data.dismissPromosSince!>0
    ? data.dismissPromosSince! : 0;
  const entries: ShieldEntry[] = [];
  if (Array.isArray(data.shieldedEntries)) for (const e of data.shieldedEntries) {
    if (!validPkg(e?.packageName) || allowed.includes(e.packageName) || typeof e.key !== 'string' ||
        !/^[0-9a-f]{8}$/.test(e.key) || typeof e.appLabel !== 'string' || !Number.isFinite(e.postedAt) ||
        !['FREE_KEYWORD','PRO_SEMANTIC'].includes(e.reason)) continue;
    if (shieldSenders.some(s=>s.packageName===e.packageName && s.senderKey===e.senderKey)) continue;
    entries.push({...(e.dismissed===true ? {dismissed:true} :
      (e.failure==='request' || e.failure==='timeout') ? {failure:e.failure} : {}),...(validSender(e.senderKey) ? {senderKey:e.senderKey} : {}),
      ...(e.detail && reasons.includes(e.detail) ? {detail:e.detail} : {}),key:e.key, packageName:e.packageName, appLabel:e.appLabel.slice(0,80), postedAt:e.postedAt, reason:e.reason});
    if (entries.length === LOG_LIMIT) break;
  }
  return {...(data.shadeOffers===true?{shadeOffers:true}:{}),shieldSenders,dismissPromosSince,shieldMode:data.shieldMode === 'pro' ? 'pro' : 'free', shieldAllowed:allowed, shieldedEntries:entries};
}

// Shield exceptions and suggestion exclusions have different meanings. Never change launch history here.
export function allowShieldApp<T extends ShieldPreferences>(prefs:T, pkg:string): T {
  if (!validPkg(pkg)) return prefs;
  return {...prefs, shieldAllowed:[...new Set([...prefs.shieldAllowed,pkg])].slice(-128),
    shieldedEntries:prefs.shieldedEntries.filter(e=>e.packageName!==pkg)};
}

export function allowShieldSender<T extends ShieldPreferences>(prefs:T, entry:ShieldEntry):T {
  if (!entry.senderKey || !/^[a-f0-9]{64}$/.test(entry.senderKey)) return prefs;
  const {packageName,senderKey} = entry;
  const other = (e:{packageName:string;senderKey?:string}) => e.packageName!==packageName || e.senderKey!==senderKey;
  return {...prefs,shieldSenders:[...prefs.shieldSenders.filter(other),{packageName,senderKey}].slice(-128),
    shieldedEntries:prefs.shieldedEntries.filter(other)};
}

// An Android notification key can include a conversation tag. Store only a
// compact deduplication fingerprint, never its key, title, text, analysis or PIN.
export function auditKey(n:NativeNotification) {
  let hash = 2166136261;
  for (const c of JSON.stringify([n.packageName,n.id,n.firstSeen ?? n.senderKey ?? null])) {
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8,'0');
}

export function mergeShieldLog(previous:ShieldEntry[], blocked:ShieldEntry[]) {
  const seen = new Map(previous.map(e=>[e.key,e]));
  for (const entry of blocked) seen.set(entry.key,entry);
  const next = Array.from(seen.values()).sort((a,b)=>b.postedAt-a.postedAt).slice(0,LOG_LIMIT);
  return next.every((e,i)=>e.key===previous[i]?.key && e.reason===previous[i]?.reason &&
    e.failure===previous[i]?.failure && e.dismissed===previous[i]?.dismissed && e.postedAt===previous[i]?.postedAt && e.detail===previous[i]?.detail && e.senderKey===previous[i]?.senderKey) &&
    next.length===previous.length ? previous : next;
}

// A native removal can happen before either WebView observes the notification.
// Count a Brief block only when its own audit contains that notification.
export function shieldCounts(log:ShieldEntry[],brief:ShieldEntry[]) {
  const filtered=new Set(brief.map(e=>e.key));
  return {detected:log.length,filtered:log.filter(e=>filtered.has(e.key)).length,
    dismissed:log.filter(e=>e.dismissed).length,failed:log.filter(e=>e.failure && !e.dismissed).length};
}

const content = (n:NativeNotification) => (n.title+' '+n.text).normalize('NFKC').replace(/\s+/g,' ').trim();
const reasons = ['Opt-out footer','Promotion','Fundraising','Carrier offer','Shortcode campaign','Outreach or digest','On-device review','App engagement reminder'];
const free = [
  /\b(?:unsubscribe|reply\s+["']?stop|text\s+stop|stop\s+to\s+(?:opt[ -]?out|end|cancel|quit|unsubscribe)|opt[ -]?out\s+by\s+replying)\b/i,
  /(?:\d+(?:\.\d+)?\s*)?%\s*off\b|\b(?:flash sale|promo code|coupon code|shop now|limited[- ]time (?:offer|deal)|claim your (?:reward|prize)|exclusive deal|get your (?:kid|teen) a \$\d+ bonus)\b/i,
  /\b(?:donate (?:now|\$\d+)|(?:donate|contribute|chip in).{0,55}(?:campaign|election|ballot|PAC|match|majority)|chip in (?:today|now|\$)|(?:campaign|election|political|donation|fundraising|PAC|vote|ballot|majority)\b.{0,90}\b(?:donate|deadline|contribute|match|chip in|donation))|(?:actblue|winred)\.(?:com|org)\b/i,
  /\b(?:carrier|wireless|mobile|unlimited (?:data|plan)|verizon|t-mobile|at&t)\b.{0,75}\b(?:upgrade (?:now|today|your (?:phone|device|plan))|free (?:phone|line|upgrade)|special offer|save \$|deal today|add (?:a |a new )?(?:wireless )?line)/i,
  /\btext\s+[a-z]{2,14}\s+to\s+\d{5,6}\b/i,
];
const reengagement = /\b(?:your comeback starts (?:now|today)|we miss you|it.s been (?:about )?\d+ (?:days|weeks|months) since your last (?:check-in|visit|workout)|come back (?:and|to) (?:earn|claim|collect|shop))\b/i;
const semantic = [
  /\b(?:came across|impressed by|reviewed|saw|found)\b.{0,45}\b(?:profile|background|resume|experience)\b.{0,110}\b(?:role|opportunity|opening|hiring|position|fit|chat|connect|call)\b/i,
  /\b(?:open to |recruiting for |hiring for |great fit for |reach(?:ing)? out about (?:a )?)(?:[\w-]+ ){0,4}(?:opportunit(?:y|ies)|role|position|opening|career move)\b/i,
  /\b(?:help (?:teams|companies|businesses)|our (?:solution|platform|services)|your (?:sales|pipeline|business)|introduce (?:our|my)|similar companies)\b.{0,160}\b(?:call|chat|demo|connect|minutes|interested|quick conversation|calendar)\b/i,
  /\b(?:recruiter|talent acquisition|recruiting team|your (?:experience|background|profile))\b.{0,95}\b(?:fit|opportunit(?:y|ies)|openings?|positions?|roles?|quick (?:call|chat))\b/i,
  /\b(?:worth (?:a )?(?:quick )?chat|quick (?:intro|introduction)|connect (?:for|on) (?:a )?(?:short|quick) call)\b.{0,95}\b(?:business|sales|solution|offer|team|demo|product)\b/i,
  /\b(?:all[- ]cash offer|buy your (?:home|house|property)|quick demo|show you how we|book a demo|explore (?:a )?(?:partnership|synergies))\b/i,
  /\b(?:people you may know|suggested (?:posts|friends|connections|accounts)|trending (?:on|posts|in)|posts? you (?:may have missed|might like)|(?:daily|weekly|social) (?:digest|roundup|highlights)|viewed your profile|what you missed on)\b/i,
];

function decision(n:NativeNotification):{reason:ShieldReason;detail:string}|null {
  const text = content(n);
  // A footer by itself never invalidates a transactional code or security alert.
  if (free[1].test(text)) return {reason:'FREE_KEYWORD',detail:reasons[1]};
  if (extractCode(n) || protectedAlert(n,text)) return null;
  const hit = free.findIndex(r=>r.test(text));
  if (hit>=0) return {reason:'FREE_KEYWORD',detail:reasons[hit]};
  if (/^\d{5,6}\b/.test(n.title) && /\b(?:deals?|sale|claim|redeem|campaign|donate|vote|boost your plan)\b/i.test(n.text))
    return {reason:'FREE_KEYWORD',detail:reasons[4]};
  if (n.category!=='msg' && reengagement.test(text)) return {reason:'PRO_SEMANTIC',detail:'App engagement reminder'};
  if (semantic.some(r=>r.test(text))) return {reason:'PRO_SEMANTIC',detail:reasons[5]};
  if (n.analysis?.classification==='SHIELDED') return {reason:'PRO_SEMANTIC',detail:reasons[6]};
  return null;
}

export function classifySolicitation(n:NativeNotification):ShieldReason|null {
  return decision(n)?.reason ?? null;
}

// Android dismissal is explicitly opt-in, prospective and deliberately narrower than the Brief.
export function canDismissPromo(n:NativeNotification, prefs:ShieldPreferences, now:number) {
  if (!prefs.dismissPromosSince || n.postedAt<=prefs.dismissPromosSince || now-n.postedAt>60_000 ||
      n.postedAt>now || !n.clearable || n.hidden || n.revision==null || extractCode(n) ||
      prefs.shieldAllowed.includes(n.packageName) || prefs.shieldSenders.some(s=>s.packageName===n.packageName && s.senderKey===n.senderKey)) return false;
  const text=content(n);
  return !protectedAlert(n,text) && !/\b(?:code|pin|otp|passcode|order|payment|transaction|delivery|receipt|appointment|meeting|reminder|account|security|fraud|urgent)\b/i.test(text)
    && free[0].test(text) && (free[1].test(text) || free[2].test(text) || free[3].test(text));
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
    const allowed = prefs.shieldAllowed.includes(n.packageName) ||
      prefs.shieldSenders.some(s=>s.packageName===n.packageName && s.senderKey===n.senderKey);
    const match = allowed ? null : decision(n);
    const reason = match?.reason;
    if (!allowed && !reason && !protectedAlert(n,content(n)) && !statusUpdate(n) && !n.analysis && n.revision!=null && !extractCode(n)) {
      review.push(n);
    }
    if (reason==='FREE_KEYWORD' || (reason && prefs.shieldMode==='pro')) {
      blocked.push({...(n.senderKey ? {senderKey:n.senderKey} : {}),detail:match?.detail,key:auditKey(n),packageName:n.packageName,appLabel:n.appLabel.slice(0,80),postedAt:n.postedAt,reason});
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

const threat = /\b(?:unrecognized (?:login|sign-in|device)|security alert|suspicious (?:activity|login|sign-in)|fraud alert|break[- ]in|smoke detected|carbon monoxide)\b/i;
const missed = /\bmissed (?:voice |video |phone )?call\b/i;
const door = /\b(?:motion detected|(?:person|someone|new face|visitor) (?:detected|at (?:the )?.{0,20}door)|doorbell (?:rang|pressed)|alarm triggered)\b/i;
const finance = /\b(?:transaction|withdrawal|deposit|transfer|payment (?:due|received|declined)|card (?:used|declined)|purchase approved|account balance)\b/i;
const delivery = /\b(?:out for delivery|ready for (?:pick[- ]?up|collection)|track (?:your )?(?:order|package)|package (?:arrived|delivered))\b/i;
const event = /\b(?:starts? in \d+ min(?:ute)?s?|(?:meeting|appointment|event|class|call|webinar|conference|interview|reservation) starts? (?:now|soon)|meeting in \d+ min|join (?:your )?(?:meeting|call)|event starting)\b/i;
const urgent = /\b(?:urgent|asap|please (?:call|respond|reply) (?:me )?(?:now|immediately)|need (?:you|a reply) (?:right )?now)\b/i;

function protectedAlert(n:NativeNotification,text:string) {
  return ['missed_call','call','alarm','event'].includes(n.category ?? '') ||
    [threat,missed,door,finance,delivery,event].some(rule=>rule.test(text));
}
function statusUpdate(n:NativeNotification) {
  return ['status','service','progress','transport'].includes(n.category ?? '') ||
    /^(?:(?:device|vehicle|bluetooth|car) )?(?:connected|disconnected|charging|synced|online|offline)[.!]?$/i.test((n.text || n.title).trim());
}

export function priorityOf(n:BriefNotice, now:number, preferred=false) {
  const text = content(n);
  const age = Math.max(0,now-n.postedAt);
  const code = extractCode(n);
  const pickup = /\b(pick[- ]?up|delivery|locker|collection)\b/i.test(text);
  const ai = n.analysis;
  const base = {id:n.id,sourcePackage:n.packageName,sublabel:n.appLabel};
  function ranked(category:string, score:number, label?:string, payload?:string) {
    const link = !payload && label ? bestLink(n,category) : undefined;
    const actionable = label && (link || payload || n.canOpen!==false) && age<=86400000;
    const action:SmartSliceAction|null = actionable ? {...base,label:link ? link.label.slice(0,14) : label,...(link?{linkIndex:link.index}:{}),
      actionType:payload ? 'COPY_CODE':'OPEN_NOTIFICATION',payload:payload ?? n.id} : null;
    const decay = Math.min(18,Math.floor(age/3600000));
    return {category,score:score===100 ? score : Math.max(0,score-decay+(preferred ? 2 : 0)),action};
  }
  if (n.hidden || n.proPreview || ai?.classification==='SHIELDED') return ranked('Outreach',0);
  if (code) return age <= (pickup ? 1440 : 15)*60000
    ? ranked(pickup?'Pickup':'Verification',pickup?80:100,pickup?'Copy PIN':'Copy OTP',code)
    : ranked('Expired code',1);
  if (threat.test(text) || n.category==='alarm') return ranked('Security',100,'Open Alert');
  if (missed.test(text) || n.category==='missed_call') return ranked('Missed call',age>4*3600000 ? 72 : 90,'Missed Call');
  if (door.test(text)) return age > 60*60000 ? ranked('Earlier activity',25) : ranked('Home security',90,'Open Alert');
  if (event.test(text) || n.category==='event' || ai?.classification==='UPCOMING_EVENT') {
    const minutes = text.match(/\bin (\d+) min/i);
    const fresh = age <= (minutes ? Number(minutes[1])+30 : 120)*60000;
    return fresh ? ranked('Calendar',85,'Open Event') : ranked('Earlier event',25);
  }
  if (delivery.test(text)) return ranked('Delivery',80,'Track Order');
  if (finance.test(text)) return ranked('Account',70);
  if (statusUpdate(n)) return ranked('Device status',10);
  if (urgent.test(text) || (ai?.classification==='URGENT_REPLY' && ai.priorityScore>=80)) return ranked('Urgent',95,'Open Alert');
  if (ai?.classification==='DELIVERY') return ranked('Delivery',80,'Track Order');
  if (n.category==='msg' || /messag|sms|chat|signal|whatsapp/i.test(n.packageName)) return ranked('Message',70);
  return ranked('Update',30);
}

export function urgentAction(n:BriefNotice, now:number) {
  const {score,action}=priorityOf(n,now);
  return action ? {score,action} : null;
}

export function activeBrief(eligible:BriefNotice[], now=Date.now(), preferred=new Set<string>()) {
  const ranked = eligible.filter(n=>!n.hidden).map(n=>({n,...priorityOf(n,now,preferred.has(n.packageName))}))
    .sort((a,b)=>b.score-a.score || b.n.postedAt-a.n.postedAt).slice(0,12);
  return {items:ranked.map(r=>r.n),smartSliceAction:ranked.find(r=>r.action)?.action ?? openBrief};
}
