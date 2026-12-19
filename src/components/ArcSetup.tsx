import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { getKintoNative, nativeOpenGrant } from '../utils/nativeBridge';

type Setup = {current: string; home: string; isHome: boolean; overlay: boolean; others: string[]};

function readSetup(): Setup | null {
  try {
    const data = JSON.parse(getKintoNative()?.getArcSetup?.() ?? 'null');
    return data?.current && Array.isArray(data.others) ? data : null;
  } catch { return null; }
}

export function ArcSetup() {
  const [setup, setSetup] = useState(readSetup);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const refresh = () => setSetup(readSetup());
    window.addEventListener('kinsys-resume', refresh);
    window.addEventListener('kinsys-packages', refresh);
    return () => {
      window.removeEventListener('kinsys-resume', refresh);
      window.removeEventListener('kinsys-packages', refresh);
    };
  }, []);
  if (!setup) return null;
  const {current, home, isHome, overlay, others} = setup;
  if (isHome && overlay && !others.length) return null;
  return <section className="mx-4 mb-2 rounded-2xl bg-white/[0.06] text-xs overflow-auto max-h-[32dvh] shrink-0">
    <button className="flex w-full items-center justify-between px-4 py-3 text-left text-teal-200"
      aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      {!isHome ? 'Check Home app · '+(home || 'No default detected') :
        others.length ? 'Two different Arcs? Check installed builds' : 'Arc is available on Home only'}
      <ChevronDown size={16} className={expanded?'rotate-180':''}/>
    </button>
    {expanded && <div className="px-4 pb-3 leading-relaxed text-slate-300">
      <p>Editing {current} · Home uses {isHome ? current : home || 'an unconfirmed launcher'}.</p>
      {!isHome && <button className="py-2 text-teal-200" onClick={()=>nativeOpenGrant('home')}>Choose {current} as Home</button>}
      {!!others.length && <p>Also installed · {others.join(', ')}. Each build has its own slices.
        In Appear on top, leave {current} on and turn off older Kinto builds.</p>}
      {!others.length && !overlay && <p>Allow {current} to appear on top to use these slices in other apps.</p>}
      <button className="py-2 text-teal-200" onClick={()=>nativeOpenGrant(others.length ? 'overlay-list' : 'overlay')}>Manage Appear on top</button>
    </div>}
  </section>;
}
