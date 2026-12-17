import { useEffect, useState } from 'react';
import { ArrowDownToLine, CheckCircle2, ShieldCheck } from 'lucide-react';
import { getKintoNative } from '../utils/nativeBridge';

type UpdateState = {
  version?: string; phase?: 'idle'|'checking'|'available'|'downloading'|'verifying'|'ready';
  checked: number; auto: boolean; allowed: boolean; progress: number;
  next?: string; bytes?: number; notes?: string; error?: string;
};

function read(): UpdateState | null {
  try {
    const s = JSON.parse(getKintoNative()?.getUpdateState?.() ?? '{}');
    return s.phase ? s : null;
  } catch { return null; }
}

export function UpdateDot() {
  const [available, show] = useState(false);
  useEffect(() => {
    const refresh = () => show(Boolean(read()?.next));
    let timer = 0;
    const later = () => { clearTimeout(timer); timer = window.setTimeout(refresh, 1500); };
    later();
    window.addEventListener('kinsys-resume', later);
    window.addEventListener('kinsys-update', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('kinsys-resume', later);
      window.removeEventListener('kinsys-update', refresh);
    };
  }, []);
  return available ? <span aria-label="Update available" className="absolute top-0 right-0 rounded-full w-2.5 h-2.5 bg-teal-300"/> : null;
}

export function useUpdateState() {
  const [s, set] = useState(read);
  useEffect(() => {
    if (!s) return;
    const refresh = () => set(read());
    const id = window.setInterval(refresh, s.phase==='downloading' ? 350 : 1200);
    window.addEventListener('kinsys-resume', refresh);
    return () => { clearInterval(id); window.removeEventListener('kinsys-resume', refresh); };
  }, [s?.phase]);
  useEffect(() => { window.dispatchEvent(new Event('kinsys-update')); }, [s?.next]);
  return [s, (action: string) => {
    getKintoNative()?.updateAction?.(action);
    set(read());
  }] as const;
}

export function SoftwareUpdate() {
  const [s, act] = useUpdateState();
  if (!s) return <p>Updates are available in KinSys Arc Test on Android.</p>;
  const ready = s.phase === 'ready';
  const downloading = s.phase === 'downloading';
  const current = !s.next && !!s.checked && !s.error && s.phase === 'idle';
  const status = s.phase === 'checking' ? 'Checking for updates…' :
    downloading ? 'Downloading · '+s.progress+'%' : s.phase === 'verifying' ? 'Verifying file…' :
    ready ? 'Verified and ready' : s.next ? 'Update available' :
    s.error ? 'Check unsuccessful' : current ? 'You’re up to date' : 'Check for updates';
  const Icon = ready ? ShieldCheck : current ? CheckCircle2 : ArrowDownToLine;
  return <>
    <section className="ks-update">
      <Icon size={30} strokeWidth={1.6} color="#93edda"/>
      <h3>KinSys Arc Test · {s.version ?? '…'}</h3>
      <div role="status">{status}</div>
      {downloading && <progress value={s.progress} max="100"/>}
      <p>{s.checked ? 'Last checked '+new Date(s.checked).toLocaleString() : 'No successful check yet'}</p>
      {s.error && <p role="alert">{s.error}</p>}
      {s.next && <div className="ks-notes">
        <strong>Kinto {s.next} · {((s.bytes ?? 0)/1048576).toFixed(1)} MiB</strong>
        <p>{s.notes}</p>
      </div>}
      {s.phase==='available' && <button onClick={()=>act('download')}>Download update</button>}
      {downloading && <button onClick={()=>act('cancel')}>Cancel download</button>}
      {ready && <>
        <p>{s.allowed ? 'Android will ask you to confirm installation.' :
          'Allow installs from KinSys Arc Test in Android settings. Then return here to install.'}</p>
        <button onClick={()=>act(s.allowed ? 'install' : 'permission')}>{s.allowed ? 'Install update' : 'Open install settings'}</button>
      </>}
      {['available','idle','ready'].includes(s.phase ?? '') &&
        <button onClick={()=>act('check')}>Check for updates</button>}
    </section>
    <div className="ks-group">
      <button role="switch" aria-checked={s.auto} aria-label="Automatic checks" onClick={()=>act(s.auto?'autoOff':'autoOn')}>
        <span className="grow text-left">Automatic checks<small>Check GitHub when you return Home, at most once every 12 hours.</small></span>
        <span className="ks-switch"><i/></span>
      </button>
    </div>
    <p>Downloads start only when you choose. Kinto verifies the package, version, file size, SHA-256 and signing certificate before installation.</p>
  </>;
}
