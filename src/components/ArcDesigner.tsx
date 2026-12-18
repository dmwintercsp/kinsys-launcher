import {useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Check,Mic,Sparkles,Square,Undo2,X} from 'lucide-react';
import type {InstalledApp,LauncherConfig,WallpaperOption} from '../types/launcher';
import {buildPrimaryPieSlices,buildOuterQuickSlices} from '../utils/launcherState';
import {moveInnerSlice} from '../utils/slicesArchitect';
import {isGroup,groupApps,groupMembers} from '../utils/arcGroups';
import {designArc,layoutOf,needsInterpretation,parseDesign,promptForDesign,readProfiles,type DesignMode,type Profile,type Draft,type Layout} from '../utils/arcDesigner';
import {getKintoNative,nativeAiGenerate,nativeGetGrantStatus,nativeOpenGrant} from '../utils/nativeBridge';
import {bindSmartSlice} from '../utils/solicitationShield';
import {useKinto} from './useIntelligence';
import {SlicesArcPreview} from './SlicesArcPreview';
import {AppIconGlyph,SliceSymbol} from './AppIconGlyph';
import './arcDesigner.css';

const profilesKey='kinto.arc.profiles.v1', undoKey='kinto.arc.undo.v1';
const modes={designed:'Keep the selected apps in a fixed order.',adaptive:'Sort each group by launches on this phone.',contextual:'Prioritize likely next apps and suggest saved layouts. Positions stay fixed.'};
const examples=['Social, gaming and AI','Driving with music and maps','Apps I use most','Work and chat'];
function load(key:string){
  try{return readProfiles(localStorage.getItem(key))}catch{return []}
}
type Props={config:LauncherConfig;apps:InstalledApp[];wallpaper?:WallpaperOption;update:(patch:Partial<LauncherConfig>)=>void};
export function ArcDesigner({config,apps,wallpaper,update}:Props) {
  const {model,memory,suggestions,smartSliceAction}=useKinto();
  const ctx={history:memory.history,hidden:memory.hidden,learning:memory.learning,suggested:suggestions.map(s=>s.app.packageName)};
  const [mode,setMode]=useState<DesignMode>(()=>config.innerSlices.find(s=>s.groupMode)?.groupMode??'designed');
  const [request,setRequest]=useState('');
  const [draft,setDraft]=useState<Draft|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [name,setName]=useState('');
  const [selected,select]=useState('');
  const [profiles,setProfiles]=useState(()=>load(profilesKey));
  const [undo,setUndo]=useState(()=>load(undoKey)[0] as Profile|undefined);
  const [listening,setListening]=useState(false);
  const generation=useRef(0);
  const input=useRef<HTMLTextAreaElement>(null);
  const root=useRef<HTMLDivElement>(null);
  const bridge=getKintoNative();
  const layout=draft?.layout??layoutOf(config);
  const appMap=new Map(apps.map(a=>[a.id,a]));
  const render=(l:Layout)=>buildPrimaryPieSlices({...config,...l},apps,[],null,ctx).map(s=>bindSmartSlice(s,smartSliceAction));
  const slices=render(layout);
  const before=render(layoutOf(config));
  const changed=JSON.stringify(layout)!==JSON.stringify(layoutOf(config));
  const missing=slices.some(s=>s.subtitle==='App unavailable'||s.subtitle==='No matching apps');
  const recommendation=mode==='contextual' && memory.learning ? profiles.map(p=>({
    profile:p,score:p.layout.innerSlices.reduce((sum,s)=>sum+groupMembers(s,apps,ctx)
      .filter(a=>ctx.suggested.includes(a.packageName)).length,0)
  })).filter(r=>r.score>0).sort((a,b)=>b.score-a.score)[0]?.profile : undefined;

  useEffect(()=>{
    function voice(e:Event){
      const data=(e as CustomEvent).detail;
      setListening(false);
      if(data?.text){setRequest(String(data.text).slice(0,450));setMessage('Review your words before designing.')}
      else setMessage('On-device speech unavailable. Type your request or try again.');
    }
    const pause=()=>{setListening(false);setMessage(m=>m==='Listening on this device…'?'':m)};
    window.addEventListener('kinsys-pause',pause);
    window.addEventListener('kinto-arc-voice',voice);
    return ()=>{generation.current++;window.removeEventListener('kinsys-pause',pause);window.removeEventListener('kinto-arc-voice',voice);bridge?.arcVoice?.(false)};
  },[bridge]);

  function dictate(){
    if(listening){bridge?.arcVoice?.(false);setListening(false);setMessage('');return}
    if(!nativeGetGrantStatus()?.audioCapture){nativeOpenGrant('audio');setMessage('Allow microphone access, then tap the mic again.');return}
    setListening(true);setMessage('Listening on this device…');bridge?.arcVoice?.(true);
  }
  function preview(next:Draft){
    setDraft(next);
    select(next.layout.innerSlices.find((s,i)=>JSON.stringify(s)!==JSON.stringify(config.innerSlices[i]))?.id??next.layout.innerSlices[0].id);
    setRequest('');
  }
  async function generate(){
    if(!request.trim() || busy || listening)return;
    const id=++generation.current;
    setBusy(true);setMessage('');
    let plan=null;
    let timer:number|undefined;
    const tryNano=model==='available' && needsInterpretation(request,apps);
    if(tryNano){
      try {
        const result=await Promise.race([nativeAiGenerate(promptForDesign(request,layout)),new Promise<string>(resolve=>{timer=window.setTimeout(()=>resolve(''),10000)})]);
        plan=parseDesign(result);
      }catch{/* use local grammar */}
      finally{clearTimeout(timer)}
    }
    if(id!==generation.current)return;
    const next=designArc(request,layout,apps,ctx,mode,plan);
    preview(next);
    setBusy(false);
    setMessage(next.usedNano?'Gemini Nano + local rules':tryNano&&!plan?'Nano unavailable for this request · Local rules':'Local rules');
  }
  function cancel(){
    generation.current++;bridge?.arcVoice?.(false);setListening(false);setBusy(false);
    setDraft(null);setRequest('');setName('');setMessage('');select('');
  }
  function changeMode(next:DesignMode){
    setMode(next);
    if(draft)setDraft({...draft,layout:{...layout,innerSlices:layout.innerSlices.map(s=>{
      if(!isGroup(s.subRingId))return s;
      return {...s,groupMode:next,groupPackages:next==='designed'?groupApps(s.subRingId,apps,ctx).slice(0,8).map(a=>a.packageName):undefined};
    })}});
  }
  function apply(next:Layout,restoring=false){
    const previous={layout:layoutOf(config),mode,name:'Previous layout'};
    try {localStorage.setItem(undoKey,JSON.stringify([previous]))}
    catch{setMessage('Could not save your previous layout. Nothing changed.');return}
    setUndo(previous);update(layoutOf(next));cancel();
    setMessage(restoring?'Previous layout restored.':'Applied to Home and the Arc overlay.');
    root.current?.scrollTo({top:0});
  }
  function save(next:Profile[]){
    try {localStorage.setItem(profilesKey,JSON.stringify(next));setProfiles(next);return true}
    catch{setMessage('Could not save layouts on this device.');return false}
  }
  function saveLayout(){
    const key=name.trim();
    if(!key)return;
    if(profiles.some(p=>p.name.toLowerCase()===key.toLowerCase())){setMessage('Choose a different layout name.');return}
    if(profiles.length>=12){setMessage('Remove one saved layout first.');return}
    if(save([{name:key,mode,layout:layoutOf(layout)},...profiles])){setName('');setMessage('Saved on this phone.')}
  }
  function loadLayout(p:Profile){
    setMode(p.mode);preview({layout:p.layout,notes:[],usedNano:false});setMessage('Previewing '+p.name);root.current?.scrollTo({top:0});
  }
  return <div className="ad-page sensu-scroll" ref={root}>
    <header><Sparkles size={20}/><h3>Design with AURA</h3><small>On device</small></header>
    <div className="ad-compose">
      <textarea ref={input} aria-label="Describe your Arc" maxLength={450} rows={3} value={request} disabled={busy||listening}
        placeholder={draft?'Refine this layout, e.g. replace Social with Music':'What should Arc put within reach?'}
        onChange={e=>setRequest(e.target.value)}/>
      <div className="ad-bar">
        {bridge?.arcVoice && <button aria-label={listening?'Stop dictation':'Dictate on device'} onClick={dictate} disabled={busy}>{listening?<Square size={18}/>:<Mic size={18}/>}</button>}
        {(draft||busy||listening) && <button onClick={cancel}>Cancel</button>}
        <button className="ad-main" disabled={!request.trim()||busy||listening} onClick={generate}>
          <Sparkles size={15}/>{busy?'Designing…':draft?'Refine':'Preview'}</button>
      </div>
    </div>
    {!draft && <div className="ad-presets">{examples.map(e=><button key={e} disabled={busy||listening} onClick={()=>setRequest(e)}>{e}</button>)}</div>}
    <div className="ad-modes">{(Object.keys(modes) as DesignMode[]).map(m=><button key={m} disabled={busy}
      aria-pressed={mode===m} onClick={()=>changeMode(m)}>{m}</button>)}</div>
    <p>{modes[mode]}</p>
    <div role="status">{message}</div>
    {!draft && undo && !busy && <button className="ad-undo" onClick={()=>apply(undo.layout,true)}><Undo2 size={15}/>Restore previous layout</button>}
    {draft && <>
      {draft.notes.map((s,i)=><p key={i} className="ad-note">{s}</p>)}
      <SlicesArcPreview compact ring1Slices={slices} outerSlices={buildOuterQuickSlices(layout.outerRingActionIds)}
        outerRingEnabled={layout.outerRingEnabled} sliderMode={layout.sliderMode} edgeControlStyle={config.edgeControlStyle}
        motionStyle={config.motionStyle} arcSkin={config.arcSkin} theme={config.theme} wallpaper={wallpaper}
        appsById={appMap} selectedSliceId={selected} onSelectSlice={select}/>
      <p>Release for the first app. Hold for the group. Use the arrows to move a slice.</p>
      <section className="ad-list">
        {slices.map((slice,i)=>{
          const spec=layout.innerSlices[i];
          const group=isGroup(spec.subRingId);
          const members=group?groupMembers(spec,apps,ctx):[];
          const different=before[i]?.id!==slice.id;
          const title=slice.isAuraSmart?'Smart Slice':slice.label;
          return <div key={slice.id} data-selected={selected===slice.id}>
            <div className="ad-row">
              <button onClick={()=>select(slice.id)} aria-pressed={selected===slice.id}>
                {slice.appId && appMap.has(slice.appId)?<AppIconGlyph app={appMap.get(slice.appId)!} size={24}/>:<SliceSymbol iconType={slice.iconType} size={19} color="#acf1e0"/>}
                <span>{title}{different && <small>{before[i]?'Was '+(before[i].isAuraSmart?'Smart Slice':before[i].label):'New position'}</small>}</span>
              </button>
              {(['up','down'] as const).map(dir=><button key={dir} aria-label={'Move '+title+' '+dir} disabled={busy||(dir==='up'?i===0:i===slices.length-1)}
                onClick={()=>{select(slice.id);setDraft({...draft,layout:{...layout,innerSlices:moveInnerSlice(layout.innerSlices,i,dir)}})}}>
                {dir==='up'?<ArrowUp size={16}/>:<ArrowDown size={16}/>}</button>)}
            </div>
            {group && <div className="ad-members">{members.length?members.map(a=><span key={a.id}><AppIconGlyph app={a} size={19}/>{a.label}</span>):'No available apps'}</div>}
          </div>;
        })}
      </section>
      {before.length>slices.length && <p>Previous layout had {before.length} slices. This one has {slices.length}.</p>}
      <p>Sliders · {layout.sliderMode}　 Outer ring · {layout.outerRingEnabled?buildOuterQuickSlices(layout.outerRingActionIds).map(s=>s.label).join(', '):'off'}</p>
      {missing && <p className="ad-note">Unavailable shortcuts will open All Apps until a matching app is available.</p>}
    </>}
    {!busy && <div className="ad-save"><input maxLength={32} placeholder={draft?'Name this preview':'Name current layout'} aria-label="Layout name" value={name} onChange={e=>setName(e.target.value)}/>
      <button disabled={busy||listening||!name.trim()} onClick={saveLayout}>Save</button></div>}
    {!busy && profiles.length>0 && <section className="ad-list">
      {profiles.map(p=><div className="ad-row" key={p.name}>
        <button onClick={()=>loadLayout(p)}><span>{p.name}<small>{p===recommendation?'Suggested from recent routines':p.mode+' · '+p.layout.innerSlices.length+' slices'}</small></span></button>
        <button aria-label={'Delete '+p.name} onClick={()=>save(profiles.filter(other=>other!==p))}><X size={17}/></button>
      </div>)}
    </section>}
    {draft && <div className="ad-bar ad-footer"><button disabled={busy} onClick={()=>{input.current?.focus();root.current?.scrollTo({top:0})}}>Edit request</button>
      <button className="ad-main" disabled={!changed||busy||listening||!!request.trim()} onClick={()=>apply(layout)}><Check size={17}/>Apply layout</button></div>}
  </div>;
}
