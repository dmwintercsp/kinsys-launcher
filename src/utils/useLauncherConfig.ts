import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { DEFAULT_LAUNCHER_CONFIG } from '../data/apps';
import type { LauncherConfig } from '../types/launcher';
import { sanitizeStoredConfig } from './launcherState';

const STORAGE_KEY = 'sensu_launcher_config_v3';
const LEGACY_STORAGE_KEY = 'sensu_launcher_config_v2';

export function loadInitialConfig(): LauncherConfig {
  if (typeof window === 'undefined') return DEFAULT_LAUNCHER_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      const current = sanitizeStoredConfig(saved);
      // Upgrade the previous default once. A later selection of Glass must stick.
      if (!saved?.arcDesignVersion && current.arcSkin === 'glass' &&
          current.theme === 'opalescent' && current.edgeControlStyle === 'orbit') {
        return { ...current, arcSkin: 'graphite' };
      }
      return current;
    }
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = sanitizeStoredConfig(JSON.parse(legacy));
      return {
        ...parsed,
        edgeControlStyle: DEFAULT_LAUNCHER_CONFIG.edgeControlStyle,
        handleShape: DEFAULT_LAUNCHER_CONFIG.handleShape,
      };
    }
    return DEFAULT_LAUNCHER_CONFIG;
  } catch {
    return DEFAULT_LAUNCHER_CONFIG;
  }
}

export function storeConfig(config: LauncherConfig) {
  const raw = JSON.stringify({ ...config, arcDesignVersion: 2 });
  window.localStorage.setItem(STORAGE_KEY, raw);
  return raw;
}

// Home owns edits. The fan and tab are readers except for explicit drawer pins.
// All WebViews use the same origin and the same upgrade and validation path.
export function useLauncherConfig(writer: boolean) {
  const [config, setConfig] = useState(loadInitialConfig);
  const lastRead = useRef<string | null>(null);
  const received = useRef<LauncherConfig | null>(null);

  useLayoutEffect(() => {
    if (!writer || received.current === config) return;
    try {
      lastRead.current = storeConfig(config);
    } catch {
      // Keep the live layout if storage is temporarily unavailable.
    }
  }, [config, writer]);

  useLayoutEffect(() => {
    function refresh() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw || raw === lastRead.current) return;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed?.innerSlices) || !parsed.innerSlices.length) return;
        const next = sanitizeStoredConfig(parsed);
        received.current = next;
        lastRead.current = raw;
        // Android dispatches the first pointer in this same JS turn. Install
        // both the visible slices and their event handlers before returning.
        flushSync(() => setConfig(next));
      } catch {
        // An incomplete write must never replace the live fan with defaults.
      }
    }
    const storage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) refresh();
    };
    window.addEventListener('storage', storage);
    window.addEventListener('kinsys-arc-sync', refresh);
    window.addEventListener('kinsys-resume', refresh);
    window.addEventListener('kinsys-home', refresh);
    return () => {
      window.removeEventListener('storage', storage);
      window.removeEventListener('kinsys-arc-sync', refresh);
      window.removeEventListener('kinsys-resume', refresh);
      window.removeEventListener('kinsys-home', refresh);
    };
  }, []);

  return [config, setConfig] as const;
}
