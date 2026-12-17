import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {HandleSurface} from './components/HandleSurface.tsx';
import './index.css';
import {getKintoNative} from './utils/nativeBridge';

const surface = new URLSearchParams(window.location.search).get('surface');

if (surface) document.documentElement.dataset.surface = surface;

// The main WebView fills the physical screen. Overlay windows have their own
// geometry and must never inherit the launcher's bar or keyboard offsets.
if (!surface && getKintoNative()?.getHomeInsets) {
  const syncInsets = () => {
    const edges = JSON.parse(getKintoNative()!.getHomeInsets!()) as number[];
    if (!Array.isArray(edges) || edges.length !== 4 || !edges.every(Number.isFinite)) return;
    const values = edges.map(px => Math.max(0, px) / window.devicePixelRatio + 'px');
    document.documentElement.style.setProperty('--home-insets', values.join(' '));
  };
  window.addEventListener('kinsys-insets', syncInsets);
  window.addEventListener('resize', syncInsets);
  syncInsets();
}

// The always-on-top tab window must be fully transparent — clear any
// page background before first paint.
if (surface === 'handle') {
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
}

createRoot(document.getElementById('root')!).render(
  surface === 'handle' ? <HandleSurface /> : <App />,
);
