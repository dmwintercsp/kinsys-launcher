import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import type {InstalledApp} from '../types/launcher';
import {getKintoNative, isNativeShell, nativeGetAiStatus, nativeGetGrantStatus,
  nativeGetRecentNotifications, type NativeAiStatus, type NativeNotification} from '../utils/nativeBridge';
import {parseIncomingOnDevice} from '../utils/kintoAIBridge';
import {noticeKey, predict, rankBrief, readMemory, recordLaunch, type Routine} from '../utils/intelligence';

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
  const [notices, setNotices] = useState<NativeNotification[]>([]);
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

  useEffect(() => {
    if (!active || !memory.brief) {
      failures.current.clear();
      setNotices([]);
      setFailed(false);
      return;
    }
    let stopped = false;
    let previous = '';
    const sync = async () => {
      const grants = nativeGetGrantStatus();
      const state = !grants?.notificationAccess ? 'off' : !grants.listenerConnected ? 'waiting' : 'ready';
      setAccess(state);
      const items = state !== 'ready' ? [] : nativeGetRecentNotifications().filter(n =>
        !n.hidden && !['android','com.android.systemui','com.android.shell'].includes(n.packageName)
      ).slice(0,12);
      const stamp = JSON.stringify(items);
      if (stamp !== previous) {
        previous = stamp;
        setNotices(items);
        const live = new Set(items.map(noticeKey));
        for (const key of failures.current.keys()) if (!live.has(key)) failures.current.delete(key);
      }
      setFailed(items.some(n => !n.analysis && failures.current.has(noticeKey(n))));
      if (model !== 'available' || pending.current || stopped) return;
      const item = items.find(n => !n.analysis && (failures.current.get(noticeKey(n)) ?? 0) < Date.now());
      if (!item) return;
      pending.current = true;
      setBusy(true);
      try {
        const text = item.text || item.title;
        const {parsed} = await parseIncomingOnDevice({
          source: /messag|sms|chat/i.test(item.packageName) ? 'sms' : 'notification',
          text, sender:item.title || item.appLabel, shieldTier:'pro',
        }, text, true);
        if (item.revision != null && (!stopped || load().brief)) {
          getKintoNative()?.updateBrief?.(item.id,item.revision,JSON.stringify(parsed));
          failures.current.delete(noticeKey(item));
          if (!stopped) setNotices(list => list.map(n => noticeKey(n) === noticeKey(item) ? {...n,analysis:parsed} : n));
        }
      } catch {
        if (!stopped) {
          failures.current.set(noticeKey(item), Date.now() + 120000);
          setFailed(true);
        }
      } finally { pending.current = false; setBusy(false); }
    };
    const timer = window.setTimeout(sync,open ? 0 : 350);
    const poll = window.setInterval(sync, open ? 3000 : 15000);
    return () => { stopped = true; window.clearTimeout(timer); window.clearInterval(poll); };
  }, [active, memory.brief, model, open]);

  const suggestions = useMemo(() => predict(memory,apps,playing,now), [memory,apps,playing,now]);
  const {priority,filtered} = useMemo(() => rankBrief(notices,suggestions), [notices,suggestions]);
  const hideNotice = (id:string) => {
    const item = notices.find(n => n.id === id);
    if (item?.revision != null) getKintoNative()?.updateBrief?.(id,item.revision,'hide');
    setNotices(list => list.filter(n => n.id !== id));
  };
  const hideApp = (pkg:string) => change({
    history:memory.history.filter(e => e.pkg !== pkg), hidden:[...new Set([...memory.hidden,pkg])].slice(-128),
  });
  return {memory,change,learn,hideApp,suggestions,priority,filtered,hideNotice,model,check,access,busy,failed,
    count:notices.length, summarized:notices.filter(n=>n.analysis).length};
}

export const Intelligence = createContext<ReturnType<typeof useIntelligence> | null>(null);
export function useKinto() {
  const value = useContext(Intelligence);
  if (!value) throw new Error('Missing launcher context');
  return value;
}
