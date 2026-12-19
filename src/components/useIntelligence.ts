import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import type {InstalledApp} from '../types/launcher';
import {getKintoNative, isNativeShell, nativeGetAiStatus, nativeGetGrantStatus,
  nativeGetRecentNotifications, type NativeAiStatus, type NativeNotification} from '../utils/nativeBridge';
import {nativeAiGenerate} from '../utils/nativeBridge';
import {nanoFailure,readReview,reviewFailure,reviewLabel,reviewPrompt} from '../utils/nanoReview';
import {noticeKey, predict, rankBrief, readMemory, recordLaunch, type Routine} from '../utils/intelligence';
import {activeBrief, allowShieldApp, filterBrief, mergeShieldLog, allowShieldSender, readShield, priorityOf, type ShieldEntry,
  type SmartSliceAction} from '../utils/solicitationShield';

const tick = 'kinto.routine.changed';
function load() {
  return readMemory(getKintoNative()?.readRoutine?.() ?? '{}');
}

export function useIntelligence(apps: InstalledApp[], playing: boolean, overlay: boolean,
  open: boolean, settings: boolean) {
  const [memory, setMemory] = useState(load);
  const [now, setNow] = useState(Date.now);
  const [visible, setVisible] = useState(true);
  const [model, setModel] = useState<NativeAiStatus['status'] | 'checking'>('checking');
  const [access, setAccess] = useState<'checking'|'off'|'waiting'|'ready'>('checking');
  const [snapshot, setSnapshot] = useState<NativeNotification[]>([]);
  const [sampledAt, setSampledAt] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [nanoIssue,setNanoIssue] = useState('');
  const [testResult,setTestResult] = useState('');
  const [testing,setTesting] = useState(false);
  const [retryAt,setRetryAt] = useState(0);
  const streak = useRef(0);
  const pending = useRef(false);
  const failures = useRef(new Map<string,number>());
  const active = isNativeShell() && (overlay ? open : visible);
  const persist = useCallback((next: Routine) => {
    getKintoNative()?.writeRoutine?.(JSON.stringify(next));
    setMemory(next);
    setNow(Date.now());
    // Signal other WebViews without placing any history in web storage.
    try { localStorage.setItem(tick, String(Date.now())); } catch { /* refresh on resume */ }
  }, []);
  const change = (patch:Partial<Routine>) => persist({...load(),...patch});
  const learn = (pkg:string) => {
    const current = load();
    const next = recordLaunch(current, pkg, playing);
    if (current !== next) persist(next);
  };

  useEffect(() => {
    if (!isNativeShell()) return;
    function refresh() {
      const raw = getKintoNative()?.readRoutine?.() ?? '{}';
      const next = readMemory(raw);
      if (raw !== '{}' && JSON.stringify(next) !== raw) persist(next);
      else setMemory(next);
      setNow(Date.now());
    }
    function pause() { setVisible(false); }
    function resume() { setVisible(true); refresh(); }
    function storage(event:StorageEvent) { if (event.key === tick) refresh(); }
    window.addEventListener('storage',storage);
    window.addEventListener('kinsys-resume',resume);
    window.addEventListener('kinsys-pause',pause);
    window.addEventListener('kinsys-arc-pointer',gesture);
    function gesture(event:Event) { if ((event as CustomEvent).detail?.phase === 'start') refresh(); }
    refresh();
    const interval = !overlay ? window.setInterval(refresh, 5 * 60_000) : 0;
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('storage',storage);
      window.removeEventListener('kinsys-resume',resume);
      window.removeEventListener('kinsys-pause',pause);
      window.removeEventListener('kinsys-arc-pointer',gesture);
    };
  }, [overlay,persist]);

  const check = useCallback(() => {
    const bridge = getKintoNative();
    if (bridge?.checkModel) bridge.checkModel();
    else setModel(nativeGetAiStatus()?.status ?? 'unavailable');
  }, []);
  useEffect(() => {
    if (!active) return;
    const update = (e:Event) => setModel((e as CustomEvent).detail);
    window.addEventListener('kinsys-ai-status', update);
    const timer = window.setTimeout(check, open || settings ? 0 : 500);
    const poll = window.setInterval(check, model === 'downloading' ? 3000 : 60000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(poll);
      window.removeEventListener('kinsys-ai-status', update);
    };
  }, [active, open, settings, check, model === 'downloading']);

  // Keep the overlay slot current even when the brief is closed. No idle
  // overlay polling or inference. Android pulses on new, changed and removed alerts.
  const sample = useCallback(() => {
    const items = nativeGetRecentNotifications();
    // Only prune on a real sample. The temporary empty list while Home is
    // paused must not trigger another round of malformed replies on unlock.
    if (failures.current.size) {
      const live = new Set(items.map(noticeKey));
      for (const key of failures.current.keys()) if (!live.has(key)) failures.current.delete(key);
    }
    setSnapshot(old=>JSON.stringify(old)===JSON.stringify(items) ? old : items);
    setSampledAt(Date.now());
  }, []);
  useEffect(() => {
    if (!isNativeShell() || !memory.brief || (!overlay && !visible)) {
      setSnapshot([]);
      if (!memory.brief) failures.current.clear();
      setFailed(false);
      return;
    }
    const start = (e:Event) => { if ((e as CustomEvent).detail?.phase==='start') sample(); };
    const sync = () => {
      const grants = nativeGetGrantStatus();
      const state = !grants?.notificationAccess ? 'off' : !grants.listenerConnected ? 'waiting' : 'ready';
      setAccess(state);
      if (state==='ready') sample();
      else setSnapshot([]);
    };
    window.addEventListener('kinsys-notifications',sync);
    if (overlay) window.addEventListener('kinsys-arc-pointer',start);
    const refresh = () => getKintoNative()?.refreshNotifications?.();
    if (active) refresh();
    const rescan = active ? window.setInterval(refresh,60_000) : 0;
    const timer = window.setTimeout(sync, open || overlay ? 0 : 250);
    const poll = active ? window.setInterval(sync,open ? 3000 : 15000) : 0;
    return () => {
      window.removeEventListener('kinsys-notifications',sync);
      window.removeEventListener('kinsys-arc-pointer',start);
      clearTimeout(timer);
      clearInterval(rescan);
      clearInterval(poll);
    };
  }, [active, visible, overlay, memory.brief, memory.dismissPromosSince, open, sample]);

  const {blocked,eligible,review} = useMemo(()=>filterBrief(memory.brief ? snapshot : [],memory),[snapshot,memory]);
  useEffect(()=>{
    if (!blocked.length) return;
    const latest = load();
    if (!latest.brief || latest.shieldMode!==memory.shieldMode) return;
    const liveBlocks = blocked.filter(e=>!latest.shieldAllowed.includes(e.packageName) &&
      !latest.shieldSenders.some(s=>s.packageName===e.packageName && s.senderKey===e.senderKey));
    const next = mergeShieldLog(latest.shieldedEntries,liveBlocks);
    if (next!==latest.shieldedEntries) persist({...latest,shieldedEntries:next});

  },[blocked,snapshot,memory.shieldMode,persist]);

  const [retryGeneration,retryReviews]=useState(0);
  function retryFailed() {
    failures.current.clear();
    streak.current=0;
    setRetryAt(0);
    setNanoIssue('');
    retryReviews(v=>v+1);
  }

  async function testNano() {
    if (testing) return;
    setTesting(true);
    setTestResult('');
    try {
      const result=await nativeAiGenerate(reviewPrompt({title:'Kinto on-device diagnostic',text:''}));
      if (reviewLabel(result).classification!=='GENERAL') {
        setTestResult('Nano responded with an unexpected category. Local rules remain active.');
        return;
      }
      setTestResult('Passed · Nano classified the diagnostic as General');
      retryFailed();
    } catch (error) {
      setTestResult(nanoFailure(error));
    } finally {setTesting(false)}
  }

  // One on-device pass supplies both the semantic Free preview and Pro decision.
  // Never send obvious blasts or authentication codes to the language model.
  useEffect(()=>{
    if (!active || overlay) return;
    setFailed(review.some(n=>failures.current.has(noticeKey(n))));
    if (testing || model!=='available' || pending.current || !memory.brief ||
        Date.now()<retryAt) return;
    const item = review.filter(n=>(failures.current.get(noticeKey(n)) ?? 0)<Date.now())
      .sort((a,b)=>priorityOf(b,sampledAt).score-priorityOf(a,sampledAt).score)[0];
    if (!item) return;
    pending.current=true;
    setBusy(true);
    void nativeAiGenerate(reviewPrompt(item)).then(raw=>{
      const parsed=readReview(raw,item);
      streak.current=0;
      if (!load().brief) return;
      getKintoNative()?.updateBrief?.(item.id,item.revision!,JSON.stringify(parsed));
      failures.current.delete(noticeKey(item));
      if (failures.current.size===0) setNanoIssue('');
      setSnapshot(list=>list.map(n=>noticeKey(n)===noticeKey(item) ? {...n,analysis:parsed} : n));
    }).catch(error=>{
      setNanoIssue(nanoFailure(error));
      const policy=reviewFailure(error,streak.current,Date.now());
      streak.current=policy.streak;
      setRetryAt(policy.retryAt);
      failures.current.set(noticeKey(item),policy.itemRetry);
      setFailed(true);
    }).finally(()=>{pending.current=false;setBusy(false)});
  }, [snapshot,review,active,model,memory.brief,busy,sampledAt,overlay,testing,retryAt,retryGeneration]);

  // The same deterministic ranking drives every surface, even during inference.
  const suggestions = useMemo(() => predict(memory,apps,playing,now), [memory,apps,playing,now]);
  const {items:notices,smartSliceAction} = useMemo(()=>activeBrief(eligible,sampledAt,
    new Set(suggestions.map(s=>s.app.packageName))), [eligible,sampledAt,suggestions]);
  const {priority,filtered} = useMemo(() => rankBrief(notices,suggestions,sampledAt), [notices,suggestions,sampledAt]);
  const hideNotice = (id:string) => {
    const item = notices.find(n => n.id === id);
    if (item?.revision != null) getKintoNative()?.updateBrief?.(id,item.revision,'hide');
    setSnapshot(list => list.filter(n => n.id !== id));
  };
  const hideApp = (pkg:string) => change({
    history:memory.history.filter(e => e.pkg !== pkg), hidden:[...new Set([...memory.hidden,pkg])].slice(-128),
  });
  const allowApp = (pkg:string) => persist(allowShieldApp(load(),pkg));
  const allowSender = (entry:ShieldEntry) => persist(allowShieldSender(load(),entry));
  // Retain only the identity of a failed handoff. Resolve text from the
  // current eligible snapshot, so a dismissed or replaced message never leaks.
  const [focus,setFocus] = useState<{id:string; revision?:number; reason:string}|null>(null);
  const watch = useRef<number|undefined>(undefined);
  useEffect(()=>{
    const cancel = () => window.clearTimeout(watch.current);
    const events=['kinsys-pause','kinsys-home','kinsys-back','pointerdown'];
    events.forEach(event=>window.addEventListener(event,cancel,true));
    return ()=>{cancel();events.forEach(event=>window.removeEventListener(event,cancel,true))};
  },[]);
  const [outcome,setOutcome]=useState('');
  const useAlert = (id:string, revision?:number, label?:string, linkIndex?:number) => {
    window.clearTimeout(watch.current);
    setFocus(null);
    const fallback = (reason:string) => {
      setOutcome(reason);
      setFocus({id,revision,reason});
      return false;
    };
    const prefs=load();
    const current=nativeGetRecentNotifications().find(n=>n.id===id && n.revision===revision);
    const live=current && prefs.brief && filterBrief([current],prefs).eligible[0];
    if (!live || revision==null) return fallback('This alert changed or was removed.');
    const {action}=priorityOf(live,Date.now());
    try {
      const bridge=getKintoNative();
      if (label==='Copy OTP' || label==='Copy PIN') {
        if (action?.actionType!=='COPY_CODE' || action.label!==label)
          return fallback('This code is no longer current.');
        if (!bridge?.copySmartCode?.(id,revision,action.payload)) return fallback('Couldn’t copy this code.');
        setOutcome('Code copied');
        return true;
      }
      if (linkIndex!=null) {
        if (!live.links?.some(l=>l.index===linkIndex) || !bridge?.openAlertLink?.(id,revision,linkIndex))
          return fallback('This action is no longer available.');
        setOutcome('Android accepted the app action');
      } else {
        if (live.canOpen===false) return fallback('This app provided no direct link.');
        if (!bridge?.openSmartNotification?.(id,revision)) return fallback('The direct link is unavailable.');
        setOutcome('Android accepted the notification link');
      }
      // Sending an intent is not a confirmed launch. Never train on an attempt.
      // Staying on Home after a send is a useful failure signal. Overlay windows
      // do not receive the Home lifecycle, so don't infer failure there.
      if (!overlay) watch.current=window.setTimeout(()=>{
        setOutcome('Android kept Kinto on screen');
        setFocus({id,revision,reason:'Android kept Kinto on screen. Here’s the alert.'});
        window.dispatchEvent(new Event('kinsys-show-alert'));
      },1400);
      return true;
    } catch { return fallback('Couldn’t use this alert.'); }
  };
  const executeSmartSlice = (action:SmartSliceAction):boolean => {
    if (action.actionType==='OPEN_BRIEF') {setFocus(null);return false;}
    const original=notices.find(n=>n.id===action.id && n.packageName===action.sourcePackage);
    if (!original) return false;
    const check=priorityOf(original,Date.now()).action;
    if (!check || check.actionType!==action.actionType || check.payload!==action.payload) return false;
    return useAlert(action.id,original.revision,action.label,action.linkIndex);
  };
  const focusedNotice=focus && eligible.find(n=>n.id===focus.id && n.revision===focus.revision);
  const diagnostics = {
    received:snapshot.length, hidden:snapshot.filter(n=>n.hidden).length,
    shielded:blocked.length, eligible:eligible.length, displayed:notices.length,
    excluded:snapshot.length-blocked.length-eligible.length,
    reviewed:snapshot.filter(n=>n.analysis).length,
    failures:review.filter(n=>failures.current.has(noticeKey(n))).length,
    pending:review.filter(n=>!failures.current.has(noticeKey(n))).length,
  };
  const shieldedEntries=useMemo(()=>{
    try {
      const entries=JSON.parse(getKintoNative()?.shadeHistory?.() ?? '[]');
      return mergeShieldLog(memory.shieldedEntries,readShield({...memory,shieldedEntries:entries}).shieldedEntries);
    } catch { return memory.shieldedEntries; }
  },[memory,snapshot,sampledAt]);
  return {diagnostics,outcome,useAlert,focus,focusedNotice,clearFocus:()=>setFocus(null),allowSender,shieldedEntries,allowApp,smartSliceAction,executeSmartSlice,snapshot,
    nanoIssue:diagnostics.failures ? nanoIssue : '',retryFailed,testNano,testResult,testing,paused:retryAt>Date.now(),
    memory,change,learn,hideApp,suggestions,priority,filtered,hideNotice,model,check,access,busy,failed,
    checkingAlerts:review.length>0 && (busy || model==='checking'),
    count:notices.length, summarized:notices.filter(n=>n.analysis).length};
}

export const Intelligence = createContext<ReturnType<typeof useIntelligence> | null>(null);
export function useKinto() {
  const value = useContext(Intelligence);
  if (!value) throw new Error('Missing launcher context');
  return value;
}
