import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import type {InstalledApp} from '../types/launcher';
import {getKintoNative, isNativeShell, nativeGetAiStatus, nativeGetGrantStatus,
  nativeGetRecentNotifications, type NativeAiStatus, type NativeNotification} from '../utils/nativeBridge';
import {parseIncomingOnDevice} from '../utils/kintoAIBridge';
import {noticeKey, predict, rankBrief, readMemory, recordLaunch, type Routine} from '../utils/intelligence';
import {activeBrief, allowShieldApp, filterBrief, mergeShieldLog, urgentAction,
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
    const items = nativeGetRecentNotifications().slice(0,30);
    setSnapshot(old=>JSON.stringify(old)===JSON.stringify(items) ? old : items);
    setSampledAt(Date.now());
  }, []);
  useEffect(() => {
    if (!isNativeShell() || !memory.brief || (!overlay && !visible)) {
      setSnapshot([]);
      failures.current.clear();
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
    const timer = window.setTimeout(sync, open || overlay ? 0 : 250);
    const poll = active ? window.setInterval(sync,open ? 3000 : 15000) : 0;
    return () => {
      window.removeEventListener('kinsys-notifications',sync);
      window.removeEventListener('kinsys-arc-pointer',start);
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, [active, visible, overlay, memory.brief, open, sample]);

  const {blocked,eligible,review} = useMemo(()=>filterBrief(memory.brief ? snapshot : [],memory),[snapshot,memory]);
  useEffect(()=>{
    if (!blocked.length) return;
    const latest = load();
    if (!latest.brief || latest.shieldMode!==memory.shieldMode) return;
    const next = mergeShieldLog(latest.shieldedEntries, blocked.filter(e=>!latest.shieldAllowed.includes(e.packageName)));
    if (next!==latest.shieldedEntries) persist({...latest,shieldedEntries:next});
  },[blocked,memory.shieldMode,persist]);

  // One on-device pass supplies both the semantic Free preview and Pro decision.
  // Never send obvious blasts or authentication codes to the language model.
  useEffect(()=>{
    const live = new Set(snapshot.map(noticeKey));
    for (const key of failures.current.keys()) if (!live.has(key)) failures.current.delete(key);
    setFailed(review.some(n=>failures.current.has(noticeKey(n))));
    if (!active || model!=='available' || pending.current || !memory.brief) return;
    const item = review.find(n=>(failures.current.get(noticeKey(n)) ?? 0)<Date.now());
    if (!item) return;
    pending.current=true;
    setBusy(true);
    const text = item.text || item.title;
    void parseIncomingOnDevice({
      source:/messag|sms|chat/i.test(item.packageName) ? 'sms' : 'notification',
      text, sender:item.title || item.appLabel, shieldTier:'pro',
    },text,true).then(({parsed})=>{
      if (!load().brief) return;
      getKintoNative()?.updateBrief?.(item.id,item.revision!,JSON.stringify(parsed));
      failures.current.delete(noticeKey(item));
      setSnapshot(list=>list.map(n=>noticeKey(n)===noticeKey(item) ? {...n,analysis:parsed} : n));
    }).catch(()=>{
      failures.current.set(noticeKey(item),Date.now()+120000);
      setFailed(true);
    }).finally(()=>{pending.current=false;setBusy(false)});
  }, [snapshot,review,active,model,memory.brief,busy,sampledAt]);

  // While Nano is reviewing Pro items, keep unclassified outreach out of
  // the brief. Immediate codes, allowed apps and fallback results stay usable.
  const {items:notices,smartSliceAction} = useMemo(()=>{
    const waiting = memory.shieldMode==='pro' && active && (model==='available' || model==='checking')
      ? new Set(review.filter(n=>!failures.current.has(noticeKey(n)) && !urgentAction(n,sampledAt)).map(noticeKey))
      : new Set<string>();
    return activeBrief(eligible.filter(n=>!waiting.has(noticeKey(n))),sampledAt);
  }, [eligible,memory,active,model,review,sampledAt,failed,busy]);

  const suggestions = useMemo(() => predict(memory,apps,playing,now), [memory,apps,playing,now]);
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
  const executeSmartSlice = (action:SmartSliceAction):boolean => {
    if (action.actionType==='OPEN_BRIEF') return false;
    const original = notices.find(n=>n.id===action.id);
    const latest = load();
    if (!latest.brief || original?.revision==null) return false;
    // Recheck against the listener on release. Never silently substitute
    // a different alert if another message arrived under the same key.
    const current = nativeGetRecentNotifications().find(n=>noticeKey(n)===noticeKey(original));
    if (!current) return false;
    const live = activeBrief(filterBrief([current],latest).eligible).smartSliceAction;
    if (live.actionType!==action.actionType || live.payload!==action.payload ||
        live.sourcePackage!==action.sourcePackage) return false;
    const bridge = getKintoNative();
    try {
      if (action.actionType==='COPY_CODE') return !!bridge?.copySmartCode?.(action.id,original.revision,action.payload);
      if (!bridge?.openSmartNotification?.(action.payload,original.revision)) return false;
      hideNotice(action.id);
      learn(original.packageName);
      return true;
    } catch { return false; }
  };
  return {shieldedEntries:memory.shieldedEntries,allowApp,smartSliceAction,executeSmartSlice,snapshot,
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
