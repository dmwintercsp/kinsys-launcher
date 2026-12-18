import type {InstalledApp, SliceIconType} from '../types/launcher';
import type {InnerSliceSpec} from './slicesArchitect';
import type {Launch} from './intelligence';

export const groups = {
  social: ['Social','group-social',/\b(?:social(?: media| networks?)?|socials)\b/i],
  gaming: ['Gaming','group-game',/\b(?:gaming|games?|gamer)\b/i],
  ai: ['AI','aura-smart',/\b(?:a[. ]?i|artificial intelligence|chatbots?|ai assistants?)\b/i],
  chat: ['Messages','group-chat',/\b(?:communication|messaging|messages|chat|texting|chats)\b/i],
  navigation: ['Maps','group-maps',/\b(?:maps?|directions|navigation|gps)\b/i],
  music: ['Music','group-music',/\b(?:music|audio|podcasts?)\b/i],
  video: ['Video','sub-media',/\b(?:videos?|streaming|movies?|entertainment)\b/i],
  productivity: ['Productivity','sub-work',/\b(?:productivity|office|work|business)\b/i],
  frequent: ['Most used','sub-recents',/\b(?:most[ -]used|use (?:the )?most|frequently used|frequent|daily apps)\b/i],
  photos: ['Photos','group-photos',/\b(?:photography|photos?|pictures|cameras?)\b/i],
} as const satisfies Record<string,readonly [string,SliceIconType,RegExp]>;
export type Group = keyof typeof groups;
export const groupKeys=Object.keys(groups) as Group[];
export const isGroup=(key:unknown):key is Group=>typeof key==='string' && Object.hasOwn(groups,key);
export type GroupContext={history:Launch[]; hidden:string[]; learning:boolean; suggested?:string[]};
export const emptyContext:GroupContext={history:[],hidden:[],learning:false};

function matches(g:Group,a:InstalledApp) {
  const name=a.label+' '+a.packageName;
  switch(g) {
    case 'social':return a.androidCategory==='social' || /instagram|facebook|snapchat|tiktok|musically|twitter|^x |threads|reddit|pinterest|linkedin|bluesky|mastodon|discord|tumblr|lemon8|barcelona|bereal|truth social|wechat|nextdoor/i.test(name);
    case 'gaming':return a.androidCategory==='game' || a.category==='Games' || a.iconName==='gamepad';
    case 'ai':return a.category==='AI' || /chatgpt|openai|claude|anthropic|gemini|bard|copilot|grok|perplexity|deepseek|meta ai|notebooklm|suno|mistral|chatbot|character.ai|\bpoe\b/i.test(name);
    case 'chat':return a.iconName==='message'|| /messages|discord|whatsapp|telegram|messenger|signal|teams|slack|wechat|textnow|googlevoice/i.test(name);
    case 'navigation':return a.androidCategory==='maps' || a.iconName==='map'||/waze|navigation|maps|tomtom|here wego/i.test(name);
    case 'music':return a.androidCategory==='music_and_audio' || ['music','radio'].includes(a.iconName)||/spotify|music|podcast|audible|soundcloud|tidal|pandora|deezer|poweramp/i.test(name);
    case 'video':return a.androidCategory==='video_and_streaming' || (a.iconName==='play' || /netflix|youtube|prime video|twitch|disney|hulu|plex|vlc|player|hbo/i.test(name)) && !/music/i.test(name);
    case 'productivity':return a.category==='Productivity'||['mail','calendar','file-text'].includes(a.iconName)||/teams|slack|zoom|meet\b|outlook|notion|google.docs/i.test(name);
    case 'photos':return a.androidCategory==='image' || ['image','camera'].includes(a.iconName)||/photos|gallery|camera|lightroom|snapseed/i.test(name);
    case 'frequent':return true;
  }
}

// Only installed, permitted packages enter a fan. Stable mode remembers packages,
// not launcher aliases, so a removed app cannot point to its replacement.
export function groupApps(group:Group, apps:InstalledApp[], ctx:GroupContext, fixed?:string[], contextual=false) {
  const hidden=new Set(ctx.hidden);
  const available=apps.filter(a=>!hidden.has(a.packageName) && !!a.packageName && a.id!=='sudoku');
  const byPkg=new Map(available.map(a=>[a.packageName,a]));
  if(fixed) return fixed.flatMap(p=>byPkg.get(p)??[]);
  const counts=new Map<string,number>(),latest=new Map<string,number>();
  if(ctx.learning) for(const e of ctx.history) {
    counts.set(e.pkg,(counts.get(e.pkg)??0)+1);
    latest.set(e.pkg,Math.max(e.at,latest.get(e.pkg)??0));
  }
  const predicted=ctx.learning && contextual ? ctx.suggested??[] : [];
  function priority(pkg:string) {
    const index=predicted.indexOf(pkg);
    return index<0?0:predicted.length-index;
  }
  return available.filter(a=>matches(group,a) && (group!=='frequent'||counts.has(a.packageName)))
    .sort((a,b)=>priority(b.packageName)-priority(a.packageName) ||
      (counts.get(b.packageName)??0)-(counts.get(a.packageName)??0) ||
      (latest.get(b.packageName)??0)-(latest.get(a.packageName)??0) ||
      a.label.localeCompare(b.label)||a.packageName.localeCompare(b.packageName));
}

export function groupMembers(spec:InnerSliceSpec,apps:InstalledApp[],ctx:GroupContext=emptyContext) {
  if(!isGroup(spec.subRingId)) return [];
  return groupApps(spec.subRingId,apps,ctx,spec.groupPackages,spec.groupMode==='contextual')
    .slice(0,spec.subRingCount??6);
}
