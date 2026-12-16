import {useEffect, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Grip, Pencil, X, Plus, Check, Phone, MessageCircle, Trash2, Navigation, CloudSun, Copy, Search} from 'lucide-react';
import type {InstalledApp} from '../types/launcher';
import {getKintoNative} from '../utils/nativeBridge';
import type {WeatherNow} from '../utils/weather';
import {AppIconGlyph} from './AppIconGlyph';
import './edgePanel.css';

const tabs = ['Apps', 'Clipboard', 'Compass', 'Weather', 'People'];
const favoritesKey = 'kinsys.edge.favorites';
const recentKey = 'kinsys.edge.launched';
function readList(raw?: string | null): string[] {
  try {
    const v = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? v.filter(id => typeof id === 'string') : [];
  } catch { return []; }
}
export function rememberLaunch(pkg: string) {
  const list = readList(localStorage.getItem(recentKey));
  localStorage.setItem(recentKey, JSON.stringify([pkg, ...list.filter(x => x !== pkg)].slice(0, 24)));
}

interface Props {
  apps: InstalledApp[];
  pinned: string[];
  left: boolean;
  weather: WeatherNow | null;
  allApps: boolean;
  dismiss: () => void;
  launch: (app: InstalledApp) => void;
}

export function EdgePanel({apps, pinned, left, weather, allApps, dismiss, launch}: Props) {
  const [tab, setTab] = useState(0);
  const [mode, setMode] = useState<'compact'|'all'|'edit'>(allApps ? 'all' : 'compact');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [notice, setNotice] = useState('');
  const bridge = getKintoNative();
  const [recents] = useState(() => [...new Set([...readList(bridge?.edgeRecentPackages?.()), ...readList(localStorage.getItem(recentKey))])]);
  const [favorites, setFavorites] = useState(() => {
    const saved = localStorage.getItem(favoritesKey);
    return saved !== null ? readList(saved) : pinned.flatMap(id => apps.filter(a => a.id === id).map(a => a.packageName)).filter((pkg,i,a)=>a.indexOf(pkg)===i).slice(0,12);
  });
  const byPackage = new Map(apps.map(app => [app.packageName, app]));
  const resolve = (keys: string[]) => keys.map(pkg => byPackage.get(pkg)).filter((a): a is InstalledApp => !!a);
  const pins = resolve(favorites);
  const recent = resolve(recents).filter(a => !favorites.includes(a.packageName)).slice(0,4);
  const filtered = apps.filter(a => a.label.toLowerCase().includes(query.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length/25));
  const currentPage = Math.min(page, pages-1);
  const wide = mode !== 'compact';
  const back = () => {
    if (!wide) { dismiss(); return; }
    setMode('compact'); setQuery(''); setPage(0); setNotice('');
  };
  useEffect(() => {
    const close = (e: Event) => {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.type === 'kinsys-home') dismiss(); else back();
    };
    window.addEventListener('kinsys-home', close, true);
    window.addEventListener('kinsys-back', close, true);
    return () => {
      window.removeEventListener('kinsys-home', close, true);
      window.removeEventListener('kinsys-back', close, true);
    };
  });
  const switchTab = (delta: number) => {
    setNotice('');
    if (wide) setPage((currentPage+delta+pages)%pages);
    else setTab((tab+delta+tabs.length)%tabs.length);
  };
  const pick = (app: InstalledApp) => {
    if (mode !== 'edit') { dismiss(); launch(app); return; }
    const pkgs = pins.map(a => a.packageName);
    const pkg = app.packageName;
    if (!pkgs.includes(pkg) && pkgs.length>=12) { setNotice('Remove a pin first.'); return; }
    const next = pkgs.includes(pkg) ? pkgs.filter(p => p!==pkg) : [...pkgs, pkg];
    localStorage.setItem(favoritesKey, JSON.stringify(next));
    setFavorites(next); setNotice('');
  };
  const tile = (app: InstalledApp) => (
    <button key={app.packageName} className="ke-tile" aria-label={app.label} onClick={()=>pick(app)}
      aria-pressed={mode==='edit'?favorites.includes(app.packageName):undefined}>
      <AppIconGlyph app={app} size={wide?36:40}/>
      <span>{app.label}</span>
      {mode==='edit' && favorites.includes(app.packageName) && <Check size={13}/>}
    </button>
  );
  const touch = useRef<{x:number;y:number}|null>(null);
  const swiped = useRef(false);
  return <div className="ke-backdrop" data-testid="edge-panel" role="dialog" aria-label="Edge Panel"
    onPointerDown={e=>{e.stopPropagation(); if(e.target===e.currentTarget) dismiss()}}
    onPointerMove={e=>e.stopPropagation()} onPointerUp={e=>e.stopPropagation()}>
    <section className={'ke-card'+(wide?' ke-wide':'')} style={left?{left:8}:{right:8}}
      onPointerDown={e=>{swiped.current=false; touch.current={x:e.clientX,y:e.clientY};}}
      onPointerUp={e=>{
        const t=touch.current; touch.current=null; if(!t) return;
        const dx=e.clientX-t.x, dy=e.clientY-t.y;
        if(Math.abs(dx)>42 && Math.abs(dx)>Math.abs(dy)*1.4) {swiped.current=true; switchTab(dx<0?1:-1);}
      }}
      onPointerCancel={()=>{touch.current=null}}
      onClickCapture={e=>{if(swiped.current){e.stopPropagation();e.preventDefault();swiped.current=false;}}}>
      <header>
        {wide && <button aria-label="Back to shortcuts" onClick={back}><ChevronLeft size={18}/></button>}
        <strong>{mode==='edit'?'Edit pins · '+pins.length+'/12':wide?'All apps':tabs[tab]}</strong>
        <button aria-label="Dismiss panel" onClick={dismiss}><X size={17}/></button>
      </header>
      {wide ? <>
        <label className="ke-search"><Search size={16}/><input placeholder="Search apps" value={query} onChange={e=>{setPage(0);setQuery(e.target.value)}}/>
          {query && <button aria-label="Clear search" onClick={()=>{setPage(0);setQuery('')}}><X size={15}/></button>}
        </label>
        <div className="ke-scroll" key={currentPage}>
          {mode==='edit' && !query && pins.length>0 && <><small>Pinned · tap to remove</small><div className="ke-grid">{pins.map(tile)}</div><hr/></>}
          <div className="ke-grid">{filtered.slice(currentPage*25,currentPage*25+25).map(tile)}</div>
          {!filtered.length && <p>No matching apps</p>}
        </div>
      </> : tab===0 ? <>
        <div className="ke-scroll">
          {recent.length>0 && <><small>Recent</small><div className="ke-grid">{recent.map(tile)}</div><hr/></>}
          <small>Pinned</small><div className="ke-grid">{pins.map(tile)}
            {pins.length<12 && <button aria-label="Add pins" className="ke-tile" onClick={()=>setMode('edit')}><Plus size={22}/><span>Add</span></button>}
          </div>
        </div>
        <div className="ke-actions">
          <button onClick={()=>setMode('all')}><Grip size={18}/>All apps</button>
          <button onClick={()=>setMode('edit')}><Pencil size={16}/>Edit</button>
        </div>
      </> : <div className="ke-scroll ke-tools" key={tab}>
        {tab===1 && <ClipboardPanel/>}
        {tab===2 && <CompassPanel/>}
        {tab===3 && <WeatherPanel weather={weather}/>}
        {tab===4 && <PeoplePanel dismiss={dismiss}/>}
      </div>}
      {notice && <p role="status">{notice}</p>}
      <footer>
        <button aria-label="Previous" onClick={()=>switchTab(-1)}><ChevronLeft size={16}/></button>
        {wide ? <span>{currentPage+1} / {pages}</span> : <span className="ke-dots">{tabs.map((name,i)=>
          <button key={name} aria-label={name} aria-pressed={tab===i} onClick={()=>setTab(i)}/>)}</span>}
        <button aria-label="Next" onClick={()=>switchTab(1)}><ChevronRight size={16}/></button>
      </footer>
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
    window.addEventListener('kinsys-packages',refresh);
    return ()=>{window.removeEventListener('focus',refresh);window.removeEventListener('kinsys-packages',refresh)};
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
