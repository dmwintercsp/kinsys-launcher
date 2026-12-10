import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {HandleSurface} from './components/HandleSurface.tsx';
import './index.css';

const surface = new URLSearchParams(window.location.search).get('surface');

if (surface) document.documentElement.dataset.surface = surface;

// The always-on-top tab window must be fully transparent — clear any
// page background before first paint.
if (surface === 'handle') {
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
}

createRoot(document.getElementById('root')!).render(
  surface === 'handle' ? <HandleSurface /> : <App />,
);
