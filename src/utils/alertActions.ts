import type {NativeNotification} from './nativeBridge';

export type Link = {index:number;label:string};
export function bestLink(n:NativeNotification, category:string):Link|undefined {
  // Only choose among navigation capabilities already checked by the listener.
  const links=n.links ?? [];
  const preferred:Record<string,RegExp>={
    Delivery:/track|order|shipment|package/i, Calendar:/join|event|calendar/i,
    'Home security':/camera|live|video/i, Message:/chat|thread|conversation|response|message/i,
  };
  const match=preferred[category];
  return links.find(l=>match?.test(l.label)) ??
    links.find(l=>l.index===n.analysis?.suggestedLink) ??
    links.find(l=>/^(?:track|view |open (?!app)|live view|watch |read more|see )/i.test(l.label)) ??
    (n.canOpen===false ? links[0] : undefined);
}

export function describeAlert(n:NativeNotification,category:string,action?:string) {
  if (action==='Copy OTP' || action==='Copy PIN') return {label:action};
  const link=bestLink(n,category);
  if (link) return {label:link.label,linkIndex:link.index};
  if (n.canOpen===false) return {label:'Read alert'};
  const label=category==='Message' ? 'Open conversation' :
    category==='Home security' ? 'View alert' : category==='Account' ? 'View activity' :
    category==='Delivery' ? 'View delivery' : category==='Calendar' ? 'View event' :
    n.category==='email' ? 'Open email' : action || 'Open notification';
  return {label};
}
