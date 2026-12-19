import {useEffect, useRef, useState} from 'react';
import {ArrowUp, ChevronDown, ChevronRight, EyeOff, ShieldCheck, Sparkles, X} from 'lucide-react';
import type { InstalledApp } from '../types/launcher';
import type { AuraBriefPriorityItem } from '../utils/auraOrbital';
import {type NativeNotification,getKintoNative,nativeAiDownload, nativeAiGenerate, nativeOpenGrant} from '../utils/nativeBridge';
import {findAlertAnswers} from '../utils/intelligence';
import {nanoFailure} from '../utils/nanoReview';
import {auditKey,filterBrief,shieldCounts} from '../utils/solicitationShield';
import {useKinto} from './useIntelligence';
import {AppIconGlyph} from './AppIconGlyph';
import './intelligence.css';

function ModelStatus() {
  const {model,check,busy,failed,diagnostics} = useKinto();
  const label = {checking:'Checking Gemini Nano…', available:busy ? 'Gemini Nano reviewing…' :
      failed ? 'Nano active · Some alerts use local rules' : diagnostics.reviewed ? 'Gemini Nano active' : 'Gemini Nano available',
    unavailable:'Gemini Nano unavailable', downloadable:'Gemini Nano needs a download',
    downloading:'Downloading Gemini Nano…'}[model];
  return <div className="ki-status">
    <span><i className={model === 'available' && !failed ? 'ready' : ''}/>{label}</span>
    {model === 'downloadable' && <button onClick={()=>{nativeAiDownload();check()}}>Download</button>}
    {model === 'unavailable' && <button onClick={check}>Recheck</button>}
  </div>;
}

function BriefStatus() {
  const {memory,access,model,count,summarized,failed,busy,diagnostics} = useKinto();
  if (!memory.brief) return <>Notification brief off</>;
  if (access === 'off') return <>Notification access is off.</>;
  if (access === 'waiting') return <>Waiting for Android to connect the notification listener.</>;
  if (access === 'checking') return <>Checking notification access…</>;
  if (!count) return diagnostics.shielded ? <>{diagnostics.shielded} active alerts filtered by Shield.</> :
    <>No eligible notifications in the current feed.</>;
  if (failed) return <>{count} shown · {summarized} reviewed by Nano · Local rules active</>;
  if (model !== 'available') return <>{count} shown · Local rules</>;
  return <>{count} active · {summarized} reviewed by Nano{busy ? ' · Updating…' : ''}</>;
}

function ShieldModeControl() {
  const {memory,change} = useKinto();
  return <div className="ki-modes" role="group" aria-label="Shield mode">
    {(['free','pro'] as const).map(mode=>
      <button type="button" key={mode} aria-pressed={memory.shieldMode===mode}
        onClick={()=>change({shieldMode:mode})}>{mode==='free'?'Free':'Pro'}</button>)}
  </div>;
}

function InlineReply({id,revision,title}:{id:string;revision:number;title:string}) {
  const [draft,setDraft]=useState('');
  const [state,setState]=useState<'idle'|'writing'|'sent'|'failed'>('idle');
  if(state==='sent') return <small role="status">Reply handed to app</small>;
  if(state==='idle') return <button type="button" className="ki-link" onClick={()=>setState('writing')}>Reply</button>;
  return <div className="px-2 py-2 w-full bg-white/5 rounded-xl">
    <input autoFocus aria-label={'Reply to '+title} value={draft} maxLength={2000}
      className="bg-white/10 text-white w-full rounded-xl p-3" placeholder={'Reply to '+title}
      onChange={e=>setDraft(e.target.value)}/>
    <div className="flex gap-5 py-2 justify-end text-sm">
      <button onClick={()=>{setDraft('');setState('idle')}}>Cancel</button>
      <button className="text-cyan-200 disabled:opacity-40" disabled={!draft.trim()} onClick={()=>{
        if(getKintoNative()?.sendAlertReply?.(id,revision,draft.trim())) {setDraft('');setState('sent')}
        else setState('failed');
      }}>Send</button>
    </div>
    {state==='failed' && <small>Couldn’t send. Check the original conversation.</small>}
  </div>;
}

function ShieldLog() {
  const {shieldedEntries,allowApp,allowSender,snapshot} = useKinto();
  const [expanded,setExpanded] = useState(false);
  return <div className="ki-shield">
    <div className="ki-shield-head">
      <button type="button" className="ki-counter" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
        <ShieldCheck size={15}/><span>Solicitation Shield</span><b>{shieldedEntries.length}</b><ChevronDown size={13}/>
      </button>
      <ShieldModeControl/>
    </div>
    {expanded && <section className="ki-audit" aria-label="Shield log">
      <p>{shieldedEntries.length ? 'Up to 30 recent alerts. “Shade cleared” means Android confirmed removal.' : 'No blocked alerts yet.'}</p>
      {shieldedEntries.map(entry=>{
        const live = snapshot.find(n=>n.packageName===entry.packageName && auditKey(n)===entry.key);
        return <div key={entry.key} className="ki-log-row">
          <strong>{entry.appLabel}</strong>
          <small>{entry.dismissed?'Shade cleared':entry.failure==='timeout'?'Removal unconfirmed':entry.failure?'Dismissal failed':'Brief only'} · {entry.detail ?? (entry.reason==='FREE_KEYWORD'?'Keyword':'Outreach or digest')} · {new Date(entry.postedAt).toLocaleString()}</small>
          {live && <p>{[live.title,live.text].filter(Boolean).join(' · ')}</p>}
          {entry.senderKey && <button type="button" onClick={()=>allowSender(entry)}>Allow sender</button>}
          <button type="button" onClick={()=>allowApp(entry.packageName)}>Allow / Whitelist App</button>
        </div>;
      })}
    </section>}
  </div>;
}

type TestStatus = {stage?:string;message?:string;entry?:NativeNotification;requested?:boolean};
function getTestStatus():TestStatus {
  try { return JSON.parse(getKintoNative()?.shieldTestStatus?.() || '{}') }
  catch { return {stage:'failed',message:'Couldn’t read the Android test result.'} }
}

function ShieldDiagnostics() {
  const {memory,shieldedEntries,access}=useKinto();
  const [result,setResult]=useState(getTestStatus);
  const running=['starting','posted','permission','requested'].includes(result.stage ?? '');
  useEffect(()=>{
    if (!running) return;
    const poll=window.setInterval(()=>setResult(getTestStatus()),300);
    return ()=>window.clearInterval(poll);
  },[running]);
  const counts=shieldCounts(shieldedEntries,memory.shieldedEntries);
  const test=()=>{
    if (getKintoNative()?.startShieldTest?.()) setResult({stage:'starting',message:'Starting test…'});
    else setResult({stage:'blocked',message:'Open Kinto Settings from your unlocked Home screen.'});
  };
  const help=!memory.brief ? 'Turn on Notification brief below.' :
    access!=='ready' ? 'Check Notification access below and wait for Android to connect.' :
    !memory.dismissPromosSince ? 'Turn on Android dismissal above to test removal.' : '';
  // Run the same Brief filter on the real listener payload in isolation.
  // Never add a diagnostic alert to the user's feed, audit log or Nano queue.
  const filtered=result.entry && filterBrief([result.entry],memory).blocked.length===1;
  const passed=result.stage==='confirmed' && filtered && result.requested;
  return <section className="ki-diagnostics ki-shield-check" aria-label="Shield diagnostics">
    <header><strong>Shield diagnostics</strong>
      <button type="button" disabled={running} onClick={test}>{running?'Testing…':'Test Shield'}</button>
    </header>
    <dl>{[
      ['Detected',counts.detected],['Filtered from Brief',counts.filtered],
      ['Dismissed from Android',counts.dismissed],['Dismissal failed',counts.failed],
    ].map(([label,count])=><div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}</dl>
    <p>Last 30 Shield log entries. Android may clear an alert before Brief sees it. Failed includes unconfirmed requests.</p>
    <p>One silent test notification checks both filters. It stays out of your history and counts.</p>
    <div role="status" aria-live="polite">
      {result.stage && <div className={'ki-test-result '+(passed?'passed':running?'running':'issue')}>
        <strong>{passed?'Passed':running?'Testing Shield':result.stage==='blocked'?'Test unavailable':'Test incomplete'}</strong>
        {result.entry && <span>Listener received · {filtered?'Brief filtered':'Brief filter missed'}</span>}
        <span>{result.message}</span>
      </div>}
      {help && !running && <p>{help}</p>}
    </div>
  </section>;
}

export function IntelligenceSettings({apps}:{apps:InstalledApp[]}) {
  const {memory,change,suggestions,hideApp,model,outcome,diagnostics,snapshot,access,nanoIssue,retryFailed,testNano,testing,testResult,paused} = useKinto();
  const [confirm,setConfirm] = useState(false);
  const option = (key:'learning'|'brief',label:string,description:string) =>
    <button type="button" role="switch" aria-label={label} aria-checked={memory[key]}
      onClick={()=>change({[key]:!memory[key]})}>
      <span className="grow text-left">{label}<small>{description}</small></span>
      <span className="ks-switch"><i/></span>
    </button>;
  return <>
    <h3>Personalization</h3>
    <div className="ks-group">
      {option('learning','Learn my routine','Use repeated app launches, time of day and media playback to suggest what comes next.')}
      <div className="p-4 text-sm" data-testid="memory-size">{memory.history.length} launches remembered
        <small>Only apps opened through Kinto count. Up to 480 launches from the past 28 days stay on this phone. Turning learning off pauses collection and suggestions.</small>
      </div>
      {confirm ? <div className="p-4"><p>Forget learned routines? Pins and hidden apps stay unchanged.</p>
        <div className="ks-side"><button onClick={()=>setConfirm(false)}>Cancel</button>
          <button onClick={()=>{change({history:[]});setConfirm(false)}}>Forget routines</button></div></div>
        : <button onClick={()=>setConfirm(true)}>Clear learning history<ChevronRight size={15}/></button>}
    </div>
    <h3>Suggestions</h3>
    {suggestions.length ? <div className="ks-group">{suggestions.map(({app,reason})=>
      <button key={app.id} onClick={()=>hideApp(app.packageName)} aria-label={'Hide '+app.label+' from suggestions'}>
        <AppIconGlyph app={app} size={33}/><span className="text-left grow">{app.label}<small>{reason}</small></span>
        <EyeOff size={16}/></button>)}</div> :
      <p>{!memory.learning ? 'Learning is paused.' : 'Suggestions appear after repeated app sequences or use across multiple days.'}</p>}
    {memory.hidden.length>0 && <div className="ks-group">{memory.hidden.map(pkg=>
      <button key={pkg} onClick={()=>change({hidden:memory.hidden.filter(id=>id!==pkg)})}>
        <span className="truncate">{apps.find(a=>a.packageName===pkg)?.label ?? pkg}</span> Allow again</button>)}</div>}
    <h3>Solicitation Shield</h3>
    <div className="ks-group">
      <div className="ks-row"><span>Shield mode<small>Pro preview · on this phone</small></span><ShieldModeControl/></div>
      <div className="p-4 text-sm">
        {memory.shieldMode==='free' ? 'Free filters promotions and opt-out blasts. Likely outreach stays visible with a Pro badge.' :
          'Pro also filters cold outreach and social digests. Local rules work even without Gemini Nano.'}
        <small>Review the last 30 blocks in AURA. Message text stays in memory. Sender exceptions use a local conversation fingerprint.</small>
      </div>
    </div>
    <div className="ks-group">
      <button type="button" role="switch" aria-checked={!!memory.dismissPromosSince}
        onClick={()=>change({dismissPromosSince:memory.dismissPromosSince ? 0 : Date.now(),shadeOffers:false})}>
        <span className="grow text-left">Dismiss clear promotions in Android
          <small>With Brief on, remove new offers with an opt-out footer, even when Home is closed. This can’t restore dismissed alerts. AI guesses alone never trigger dismissal.</small>
        </span><span className="ks-switch"><i/></span>
      </button>
    </div>
    {memory.dismissPromosSince>0 && <div className="ks-group">
      <button type="button" role="switch" aria-checked={!!memory.shadeOffers}
        onClick={()=>change({shadeOffers:!memory.shadeOffers,dismissPromosSince:Date.now()})}>
        <span className="grow text-left">Also clear recognizable offers
          <small>Includes explicit sales, trial campaigns and fundraising without a footer. Pro includes engagement reminders. Protects conversation and security alerts. AI guesses alone never clear alerts. Clearing can’t be undone.</small>
        </span><span className="ks-switch"><i/></span>
      </button>
    </div>}
    <ShieldDiagnostics/>
    {memory.shieldSenders.length>0 && <><h3>Allowed senders</h3>
      <div className="ks-group">{memory.shieldSenders.map(s=>
        <button key={s.senderKey} onClick={()=>change({shieldSenders:memory.shieldSenders.filter(e=>e.senderKey!==s.senderKey)})}>
          <span className="grow text-left">{apps.find(a=>a.packageName===s.packageName)?.label ?? s.packageName}
            <small>{snapshot.find(n=>n.senderKey===s.senderKey)?.title || 'Conversation · '+s.senderKey.slice(0,6)}</small>
          </span>Remove</button>)}</div></>}
    {memory.shieldAllowed.length>0 && <><h3>Allowed through Shield</h3>
      <div className="ks-group">{memory.shieldAllowed.map(pkg=>
        <button key={pkg} onClick={()=>change({shieldAllowed:memory.shieldAllowed.filter(id=>id!==pkg)})}>
          <span className="truncate">{apps.find(a=>a.packageName===pkg)?.label ?? pkg}</span>Remove</button>)}</div></>}
    <h3>On-device AI</h3>
    <div className="ks-group">
      <ModelStatus/>
      {model==='available' && <button disabled={testing} onClick={testNano}>
        <span className="grow text-left">{testing ? 'Testing Nano…' : 'Test Gemini Nano'}
          <small role="status">{testResult || 'Check the review format without using your notifications. A pass retries failed reviews.'}</small>
        </span><Sparkles size={16}/></button>}
      {diagnostics.failures>0 && model==='available' && <button onClick={retryFailed} disabled={testing}>
        <span className="grow text-left">Retry failed reviews · {diagnostics.failures}
          <small>{nanoIssue} · {paused?'Service retry paused temporarily':'Local rules cover skipped alerts'}</small>
        </span><ChevronRight size={16}/></button>}
      {option('brief','Notification brief','Show up to 12 recent active notifications. Nano can identify urgent messages, upcoming events and outreach.')}
      {memory.brief && <button onClick={()=>nativeOpenGrant('notifications')}>
        <span className="text-left grow">Notification access<small><BriefStatus/></small></span><ChevronRight size={16}/></button>}
    </div>
    {memory.brief && access==='ready' && <details className="ki-diagnostics">
      <summary>Notification diagnostics</summary>
      <p>{memory.dismissPromosSince ? memory.shadeOffers?'Shade filtering · Expanded':'Shade filtering · Offer and footer':'Brief filtering only'}</p>
      {outcome && <p>Last AURA action · {outcome}</p>}
      <p>Current listener snapshot</p>
      <dl>{[
        ['App actions',snapshot.reduce((sum,n)=>sum+(n.links?.length||0),0)],['Reply enabled',snapshot.filter(n=>n.canReply).length],
        ['Received',diagnostics.received],['Hidden',diagnostics.hidden],
        ['System excluded',diagnostics.excluded-diagnostics.hidden],['Filtered from active Brief',diagnostics.shielded],
        ['Eligible',diagnostics.eligible],['Shown in Brief',diagnostics.displayed],
        ['Reviewed by Nano',diagnostics.reviewed],['Awaiting review',diagnostics.pending],
        ['Review failed',diagnostics.failures],
      ].map(([label,count])=><div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}</dl>
      <p>The Shield log includes past alerts. Review counts overlap the feed.</p>
    </details>}
    <p>Open AURA to ask a question or find an app. {model!=='available' && 'App search and routine learning work without the model. '}
      Kinto keeps conversations in this session only. Hiding an alert in AURA leaves the original Android notification alone.</p>
  </>;
}

type Props = {
  apps: InstalledApp[];
  dismiss: () => void;
  launch: (app:InstalledApp) => void;
  openItem?: (item:AuraBriefPriorityItem) => void;
};
type Turn = {question:string; answer:string; matches?:{id:string; revision?:number}[]};

function Ask({apps,launch,openItem}:Pick<Props,'apps'|'launch'|'openItem'>) {
  const {model,suggestions,count,access,memory,priority} = useKinto();
  const [query,setQuery] = useState('');
  const [turns,setTurns] = useState<Turn[]>([]);
  const [working,setWorking] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const term = query.trim().replace(/^(?:open|launch|find)\s+/i,'').toLowerCase();
  const matches = term ? apps.filter(a=>a.label.toLowerCase().includes(term))
    .sort((a,b)=>a.label.length-b.label.length).slice(0,4) : [];
  useEffect(()=>{ if (turns.length || working || matches.length) bottom.current?.scrollIntoView({block:'nearest'}); },
    [turns,working,matches.length]);
  async function send() {
    const question = query.trim();
    if (!question || working) return;
    if (matches.length && /^(open|launch|find)\s+/i.test(question)) {
      setTurns(old=>[...old.slice(-3),{question,answer:'Tap the app below to open it.'}]);
      return;
    }
    setWorking(true);
    setQuery('');
    let answer = '';
    const found=findAlertAnswers(question,priority);
    if (found) {
      const matches=memory.brief && access==='ready' ? found.map(i=>({id:i.id,revision:i.notificationRevision})) : [];
      answer=!memory.brief ? 'Your brief is off.' : access!=='ready' ? 'Notification access is unavailable.' :
        matches.length ? 'From your current Brief' : 'No matching alert in the current Brief.';
      setTurns(old=>[...old.slice(-3),{question,answer,matches}]);
      setWorking(false);
      return;
    }
    if (/^(what.*next|why.*suggest|what.*routine)/i.test(question)) {
      answer = suggestions.map(s=>s.app.label+' · '+s.reason).join('\n') ||
        (memory.learning ? 'I haven’t seen a repeatable pattern yet.' : 'Learning is paused.');
    } else if (model !== 'available') {
      answer = 'Gemini Nano isn’t ready. You can still type an app name to find it or ask “What’s next?”';
    } else {
      try {
        const context = {localTime:new Date().toLocaleString(),
          suggestions:suggestions.map(s=>[s.app.label,s.reason]),
          activeAlerts:memory.brief && access==='ready' ? count : 'unknown'};
        answer = (await nativeAiGenerate([
          'You are AURA inside the Kinto Android launcher. Reply briefly in plain text.',
          'Only the supplied context is known about this phone. You cannot execute commands, access accounts or see message content. Never claim actions were performed.',
          'Current context: '+JSON.stringify(context),
          'Conversation: '+JSON.stringify(turns.slice(-2)),
          'Question: '+question,
        ].join('\n'))).trim().slice(0,1200) || 'No answer was returned.';
      } catch (error) { answer = nanoFailure(error); }
    }
    setTurns(old=>[...old.slice(-3),{question,answer}]);
    setWorking(false);
  }
  return <>
    {turns.map(({question,answer,matches},i)=><div className="ki-turn" key={i}><b>{question}</b><p>{answer}</p>
      {matches?.map(({id,revision})=>{
        const item=priority.find(n=>n.id===id && n.notificationRevision===revision && !n.proPreview);
        return item ? <button className="ki-find" key={id} onClick={()=>openItem?.(item)}>
          <span>{item.sourceLabel} · {item.category}<small>{item.title}</small></span>
          <em className="ki-do">{item.actionLabel}</em></button> : <small key={id}>Alert no longer active</small>;
      })}</div>)}
    {working && <p role="status">Thinking on device…</p>}
    {matches.map(app=><button key={app.id} className="ki-find" onClick={()=>launch(app)}>
      <AppIconGlyph app={app} size={26}/>Open {app.label}<ChevronRight size={15}/></button>)}
    <form onSubmit={e=>{e.preventDefault();void send()}}>
      <input maxLength={480} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ask AURA or find an app"
        aria-label="Ask AURA or find an app" autoComplete="off" spellCheck={false}/>
      <button disabled={working || !query.trim()} aria-label="Ask AURA"><ArrowUp size={18}/></button>
    </form>
    <div ref={bottom}/>
  </>;
}

export function IntelligenceBrief({apps,dismiss,launch,openItem}:Props) {
  const {suggestions,priority,hideNotice,snapshot,access,memory,focus,focusedNotice,clearFocus} = useKinto();
  const detail=useRef<HTMLDivElement>(null);
  useEffect(()=>{ if (focus) detail.current?.scrollIntoView({block:'nearest'}); },[focus]);
  useEffect(()=>{
    const close = (e:Event) => { e.preventDefault();e.stopImmediatePropagation();dismiss(); };
    window.addEventListener('kinsys-back',close,true);
    window.addEventListener('kinsys-home',close,true);
    return ()=>{
      window.removeEventListener('kinsys-back',close,true);
      window.removeEventListener('kinsys-home',close,true);
    };
  },[dismiss]);
  const go = (app:InstalledApp) => {dismiss();launch(app)};
  function row(item:AuraBriefPriorityItem) {
    const live=snapshot.find(n=>n.id===item.id && n.revision===item.notificationRevision);
    return <div key={item.id+'-'+item.notificationRevision}><div className="ki-alert">
      <button onClick={()=>{dismiss();openItem?.(item)}}>
        <small>{item.sourceLabel} · {item.category} · {item.timeLabel}</small>
        {item.proPreview && <em className="ki-preview">Pro Shield Would Block</em>}
        <strong>{item.title}</strong>
        {item.summary && item.summary!==item.title && <span>{item.summary}</span>}
        <em className="ki-do">{item.actionLabel}</em>
      </button>
      <button aria-label={'Hide from brief · '+item.sourceLabel} onClick={()=>hideNotice(item.id)}><X size={15}/></button>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {live?.canReply && live.revision!=null && !item.proPreview && <InlineReply id={item.id} revision={live.revision} title={item.title}/>}
      {live?.links?.filter(link=>link.index!==item.linkIndex).map(link=>
        <button className="ki-link" key={link.index} onClick={()=>{dismiss();openItem?.({...item,actionLabel:link.label,linkIndex:link.index})}}>{link.label}</button>)}
      {live?.canOpen && item.linkIndex!=null && <button className="ki-link" onClick={()=>{dismiss();openItem?.({...item,actionLabel:'Open notification',linkIndex:undefined})}}>Open notification</button>}
      {live && <details className="ml-auto text-[11px] text-slate-400 p-1"><summary>Why</summary>
        <p>{live.analysis?'Nano · '+live.analysis.classification.replaceAll('_',' ').toLowerCase():'Local rules'} · {item.category}</p>
        <p>{item.actionLabel?.startsWith('Copy ')?'On-device clipboard':item.linkIndex!=null?'App action':live.canOpen?'Notification link':'Read in AURA'}</p>
      </details>}
    </div></div>;
  }
  return <div className="ki-scrim" onPointerDown={e=>{e.stopPropagation();if (e.target===e.currentTarget) dismiss()}}>
    <section role="dialog" aria-label="AURA" data-testid="aura-brief-popover" className="ki-sheet sensu-scroll">
      <header><Sparkles size={19}/>AURA<button aria-label="Close AURA" onClick={dismiss}><X size={18}/></button></header>
      {focus && <div ref={detail} className="ki-focus" role="status">
        <small>{focus.reason}</small>
        {focusedNotice && <><h3>{focusedNotice.appLabel}</h3>
          <strong>{focusedNotice.title}</strong><p>{focusedNotice.text}</p></>}
        <button className="ki-link" onClick={clearFocus}>Back to Brief</button>
      </div>}
      <ModelStatus/>
      <ShieldLog/>
      {suggestions.length>0 && <><h3>Likely next</h3>
        {suggestions.slice(0,2).map(({app,reason})=><button className="ki-suggestion" key={app.id} onClick={()=>go(app)}>
          <AppIconGlyph app={app} size={34}/><span>{app.label}<small>{reason}</small></span><ChevronRight size={16}/></button>)}</>}
      <h3>Right now</h3>
      <p role="status"><BriefStatus/></p>
      {memory.brief && access==='off' && <button className="ki-link" onClick={()=>{dismiss();nativeOpenGrant('notifications')}}>Set up notification access</button>}
      <div className="ki-feed" data-testid="aura-brief-items">
        {priority.map(row)}
      </div>
      <Ask apps={apps} launch={go} openItem={item=>{dismiss();openItem?.(item)}}/>
    </section>
  </div>;
}
