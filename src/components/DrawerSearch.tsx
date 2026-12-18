import {useMemo, useState} from 'react';
import {getKintoNative} from '../utils/nativeBridge';
import {useKinto} from './useIntelligence';

export function DrawerSearch({query,close}:{query:string;close:()=>void}) {
  const {priority,useAlert,access,memory}=useKinto();
  const bridge=getKintoNative();
  const [error,setError]=useState('');
  const [people]=useState<{name:string;id:string}[]>(()=>{
    try {return JSON.parse(bridge?.edgePeople?.()||'[]')} catch {return []}
  });
  const term=query.trim().toLowerCase();
  const matches=priority.filter(p=>!p.proPreview && [p.title,p.summary,p.category,p.sourceLabel,p.actionLabel,
    p.category==='Delivery'?'package shipment tracking':''].join(' ').toLowerCase().includes(term)).slice(0,3);
  const wifi=/^wi[ -]?fi$/.test(term);
  const bluetooth=/^bluetooth$/.test(term);
  const media=useMemo(()=>{
    if (!/^(music|media|play|pause|resume)$/.test(term)) return;
    try {return JSON.parse(bridge?.getMediaState()||'{}')} catch {return}
  },[term,bridge]);
  if(!bridge || term.length<2) return null;
  function done(ok?:boolean) {if(ok) close();else setError('This action is unavailable.')}
  return <section className="drawer-results" aria-label="On this phone">
    {(wifi||bluetooth) && <button onClick={()=>done(bridge?.drawerSearchAction?.(wifi?'wifi':'bluetooth'))}>
      {wifi?'Wi-Fi':'Bluetooth'} settings</button>}
    {media?.available && <button onClick={()=>{bridge.mediaCommand(media.playing?'pause':'play');close()}}>
      {media.playing?'Pause':'Resume'} · {media.title || 'Media'}</button>}
    {people.filter(p=>p.name.toLowerCase().includes(term)).slice(0,3).map(p=>
      <div key={p.id} className="flex gap-4 items-center"><span className="truncate grow">{p.name}</span>
        <button onClick={()=>done(bridge?.edgePerson?.(p.id,'dial'))}>Dial</button>
        <button onClick={()=>done(bridge?.edgePerson?.(p.id,'message'))}>Message</button></div>)}
    {matches.map(p=><button key={p.id} onClick={()=>{
      close();
      if(!useAlert(p.id,p.notificationRevision,p.actionLabel,p.linkIndex)) window.dispatchEvent(new Event('kinsys-show-alert'));
    }}><small>{p.sourceLabel} · {p.actionLabel}</small><span className="block truncate">{p.title}</span></button>)}
    {memory.brief && access==='off' && <small>Notification access is off</small>}
    {error && <small role="status">{error}</small>}
  </section>;
}
