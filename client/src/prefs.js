// Learner preferences, kept on this device.
import { useEffect, useState } from 'react';

const KEY = 'hb_prefs_v1';
const DEFAULTS = { audioRate: 1, heSize: 'normal', showTr: 'auto' };

export function getPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export function applyPrefs(p = getPrefs()) {
  document.documentElement.dataset.heSize = p.heSize;
}

export function usePrefs() {
  const [prefs, setPrefs] = useState(getPrefs);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(prefs));
    applyPrefs(prefs);
  }, [prefs]);
  const set = (k, v) => setPrefs((p) => ({ ...p, [k]: v }));
  return [prefs, set];
}

// ---------- Install the site as an app ----------

let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

/** 'prompt' (browser can install), 'ios' (manual steps), 'installed', or 'none'. */
export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const fn = () => force((n) => n + 1);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);
  const mode = isStandalone() ? 'installed' : deferredPrompt ? 'prompt' : isIos() ? 'ios' : 'none';
  const install = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => {});
    deferredPrompt = null;
    notify();
  };
  return { mode, install };
}
