import {useEffect, useState} from 'react';
import {Phone, MessageCircle, Trash2, Navigation, CloudSun, Copy, Plus, X} from 'lucide-react';
import {getKintoNative} from '../utils/nativeBridge';
import type {WeatherNow} from '../utils/weather';
import type {KintoTool} from '../utils/slicesArchitect';
import './edgePanel.css';

const recentKey = 'kinsys.edge.launched';
export function readList(raw?: string | null): string[] {
  try {
    const v = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? v.filter(id => typeof id === 'string') : [];
  } catch { return []; }
}
export function rememberLaunch(pkg: string) {
  const list = readList(localStorage.getItem(recentKey));
  localStorage.setItem(recentKey, JSON.stringify([pkg, ...list.filter(x => x !== pkg)].slice(0, 24)));
}

export function recentPackages() {
  return [...new Set([...readList(getKintoNative()?.edgeRecentPackages?.()), ...readList(localStorage.getItem(recentKey))])];
}

interface Props {
  tool: KintoTool;
  weather: WeatherNow | null;
  dismiss: () => void;
}
export function ToolContent({tool, weather, dismiss}: Props) {
  switch (tool) {
    case 'clipboard': return <ClipboardPanel/>;
    case 'people': return <PeoplePanel dismiss={dismiss}/>;
    case 'compass': return <CompassPanel/>;
    case 'weather': return <WeatherPanel weather={weather}/>;
  }
}

export function KintoToolSheet(props: Props) {
  useEffect(() => {
    const close = (event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      props.dismiss();
    };
    window.addEventListener('kinsys-back', close, true);
    window.addEventListener('kinsys-home', close, true);
    return () => {
      window.removeEventListener('kinsys-back', close, true);
      window.removeEventListener('kinsys-home', close, true);
    };
  }, [props.dismiss]);
  return <div className="ke-backdrop" data-testid="kinto-tool"
    onPointerDown={e=>{e.stopPropagation(); if(e.target===e.currentTarget) props.dismiss()}}>
    <section className="ke-card ke-tool-sheet" role="dialog" aria-label={props.tool}>
      <header><strong className="capitalize">{props.tool}</strong>
        <button aria-label="Close tool" onClick={props.dismiss}><X size={20}/></button>
      </header>
      <div className="ke-scroll ke-tools"><ToolContent {...props}/></div>
    </section>
  </div>;
}

function ClipboardPanel(){
  const [text,setText]=useState('');
  const [status,setStatus]=useState('');
  const bridge=getKintoNative();
  return <>
    <Copy size={25}/>
    <p>Read the current text from your clipboard.</p>
    <button onClick={()=>{
      const next=bridge?.edgeReadText?.() ?? '';
      setText(next);setStatus(next?'':'No text available.');
    }}>Read text</button>
    {text && <>
      <textarea aria-label="Clipboard text" value={text} onChange={e=>setText(e.target.value)}/>
      <button onClick={()=>setStatus(bridge?.edgeCopyText?.(text)?'Copied':'Copy unavailable')}>Copy text</button>
    </>}
    <p role="status">{status}</p>
  </>;
}

function CompassPanel(){
  const [heading,setHeading]=useState<number|null>(null);
  useEffect(()=>{
    const bridge=getKintoNative();
    const update=(e:Event)=>setHeading((e as CustomEvent<number>).detail);
    const start=()=>bridge?.edgeCompass?.(!document.hidden);
    window.addEventListener('kinsys-heading',update);
    document.addEventListener('visibilitychange',start);
    start();
    return ()=>{
      window.removeEventListener('kinsys-heading',update);
      document.removeEventListener('visibilitychange',start);
      bridge?.edgeCompass?.(false);
    };
  },[]);
  return <>
    <div className="ke-dial">{heading!==null && <Navigation size={42} style={{transform:'rotate('+(-45-heading)+'deg)'}}/>}</div>
    <strong>{heading===null?'Waiting for sensor':heading+'° '+['N','NE','E','SE','S','SW','W','NW'][Math.round(heading/45)%8]}</strong>
    <p>Hold the phone flat. The arrow points to magnetic north.</p>
  </>;
}

function WeatherPanel({weather:w}:{weather:WeatherNow|null}){
  return <><CloudSun size={34}/>
    {w ? <><strong style={{fontSize:32}}>{Math.round(w.tempF)}°F</strong><p>{w.label}</p>
      {w.feelsLike!=null && <p>Feels like {Math.round(w.feelsLike)}°</p>}
      {w.humidity!=null && <p>Humidity {w.humidity}%</p>}
      {w.uv!=null && <p>UV index {w.uv}</p>}
    </> : <p>Local weather unavailable. Check weather settings, location access and connection.</p>}
  </>;
}

function PeoplePanel({dismiss}:{dismiss:()=>void}){
  const bridge=getKintoNative();
  const list=():{name:string;id:string}[]=>JSON.parse(bridge?.edgePeople?.() ?? '[]');
  const [people,setPeople]=useState(list);
  const [error,setError]=useState('');
  useEffect(()=>{
    const refresh=()=>setPeople(list());
    window.addEventListener('focus',refresh);
    window.addEventListener('kinsys-resume',refresh);
    return ()=>{window.removeEventListener('focus',refresh);window.removeEventListener('kinsys-resume',refresh)};
  },[bridge]);
  return <>
    {people.map(({id,name})=><div className="ke-person" key={id}>
      <strong>{name}</strong>
      <div className="ke-actions">{(['dial','message','remove'] as const).map(mode=>
        <button key={mode} aria-label={mode+' '+name} onClick={()=>{
          if(!bridge?.edgePerson?.(id,mode)){setError('Action unavailable.');return;}
          if(mode==='remove') setPeople(list());else dismiss();
        }}>{mode==='dial'?<Phone size={15}/>:mode==='message'?<MessageCircle size={15}/>:<Trash2 size={15}/>}</button>
      )}</div>
    </div>)}
    {!people.length && <p>Pick a phone number to keep it on this device.</p>}
    <button onClick={()=>{dismiss();bridge?.pickEdgePerson?.()}}><Plus size={16}/>Add person</button>
    {error && <p>{error}</p>}
  </>;
}
