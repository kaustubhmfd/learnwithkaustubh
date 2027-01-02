import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __lwkDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __lwkAppInstalled?: boolean;
  }
}

export type InstallPlatform = 'ios' | 'android' | 'desktop-chrome' | 'desktop-other';
export type InstallAttemptResult =
  | 'accepted'
  | 'dismissed'
  | 'ios-guide'
  | 'manual-guide'
  | 'already-installed';

interface InstallStoreState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  wasDismissed: boolean;
  promptInFlight: boolean;
  platform: InstallPlatform;
}

const STANDALONE_QUERIES = [
  '(display-mode: standalone)',
  '(display-mode: fullscreen)',
  '(display-mode: minimal-ui)',
  '(display-mode: window-controls-overlay)',
] as const;

function detectIsInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.__lwkAppInstalled) return true;
  if ((window.navigator as unknown as { standalone?: boolean }).standalone === true) return true;
  if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
    return true;
  }
  return STANDALONE_QUERIES.some((q) => {
    try {
      return window.matchMedia(q).matches;
    } catch {
      return false;
    }
  });
}

function detectPlatform(): InstallPlatform {
  if (typeof window === 'undefined') return 'desktop-other';
  const ua = window.navigator.userAgent.toLowerCase();
  const isLegacyIOS = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
  if (isLegacyIOS || isIPadOS) return 'ios';
  if (/android/.test(ua)) return 'android';
  if (/edg\/|chrome\/|crios\/|opr\/|brave/.test(ua)) return 'desktop-chrome';
  return 'desktop-other';
}

function detectIsIOS(): boolean {
  return detectPlatform() === 'ios';
}

// Shared module-level store so header and mobile drawer buttons stay perfectly in sync
// and never lose an early `beforeinstallprompt` event fired before React mounts.
let listenersAttached = false;
const subscribers = new Set<() => void>();

let storeState: InstallStoreState = {
  deferredPrompt:
    typeof window !== 'undefined' ? (window.__lwkDeferredInstallPrompt ?? null) : null,
  isInstalled: detectIsInstalled(),
  wasDismissed: false,
  promptInFlight: false,
  platform: detectPlatform(),
};

function emitChange() {
  subscribers.forEach((cb) => cb());
}

function updateStore(patch: Partial<InstallStoreState>) {
  storeState = { ...storeState, ...patch };
  emitChange();
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  // Sync anything captured by the early inline script in index.html
  if (window.__lwkDeferredInstallPrompt && !storeState.deferredPrompt) {
    storeState = { ...storeState, deferredPrompt: window.__lwkDeferredInstallPrompt };
  }
  if (window.__lwkAppInstalled && !storeState.isInstalled) {
    storeState = { ...storeState, isInstalled: true, deferredPrompt: null };
  }

  const handleBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    window.__lwkDeferredInstallPrompt = promptEvent;
    updateStore({
      deferredPrompt: promptEvent,
      // A fresh event arrived, so the browser is ready to show the native prompt again
      wasDismissed: false,
    });
  };

  const handleEarlyPromptReady = () => {
    const promptEvent = window.__lwkDeferredInstallPrompt ?? null;
    if (promptEvent) {
      updateStore({
        deferredPrompt: promptEvent,
        wasDismissed: false,
      });
    }
  };

  const handleAppInstalled = () => {
    window.__lwkDeferredInstallPrompt = null;
    window.__lwkAppInstalled = true;
    updateStore({
      isInstalled: true,
      deferredPrompt: null,
      promptInFlight: false,
    });
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('lwk:installpromptready', handleEarlyPromptReady);
  window.addEventListener('appinstalled', handleAppInstalled);
  window.addEventListener('lwk:appinstalled', handleAppInstalled);

  // Track standalone / display-mode transitions dynamically
  const handleDisplayModeChange = () => {
    const installed = detectIsInstalled();
    if (installed !== storeState.isInstalled) {
      updateStore({
        isInstalled: installed,
        ...(installed ? { deferredPrompt: null } : {}),
      });
    }
  };

  STANDALONE_QUERIES.forEach((query) => {
    try {
      const mql = window.matchMedia(query);
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', handleDisplayModeChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(handleDisplayModeChange);
      }
    } catch {
      // Ignore unsupported media queries
    }
  });
}

export function usePWAInstall() {
  ensureGlobalListeners();
  const [state, setState] = useState<InstallStoreState>(() => storeState);

  useEffect(() => {
    ensureGlobalListeners();
    const sync = () => setState(storeState);
    subscribers.add(sync);
    // Sync immediately in case an event fired between render and effect subscription
    sync();
    return () => {
      subscribers.delete(sync);
    };
  }, []);

  const install = useCallback(async (): Promise<InstallAttemptResult> => {
    if (storeState.isInstalled || detectIsInstalled()) {
      updateStore({ isInstalled: true, deferredPrompt: null });
      return 'already-installed';
    }

    if (storeState.platform === 'ios') {
      return 'ios-guide';
    }

    const promptEvent =
      storeState.deferredPrompt ??
      (typeof window !== 'undefined' ? (window.__lwkDeferredInstallPrompt ?? null) : null);

    if (!promptEvent) {
      return 'manual-guide';
    }

    updateStore({ promptInFlight: true });
    // Per the Chromium BeforeInstallPromptEvent spec, calling prompt() consumes this exact event
    // instance; clear the consumed reference while keeping the Install App button permanently visible
    // so the user can retry via a fresh event or guided browser install instructions.
    if (typeof window !== 'undefined') {
      window.__lwkDeferredInstallPrompt = null;
    }
    updateStore({ deferredPrompt: null });

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        // Keep waiting for `appinstalled` to confirm, while also marking installed immediately on acceptance
        updateStore({ isInstalled: true, wasDismissed: false, promptInFlight: false });
        return 'accepted';
      }
      updateStore({ wasDismissed: true, promptInFlight: false });
      return 'dismissed';
    } catch {
      updateStore({ promptInFlight: false });
      return 'manual-guide';
    }
  }, []);

  return {
    isInstallable: Boolean(state.deferredPrompt),
    isInstalled: state.isInstalled,
    isIOS: state.platform === 'ios' || detectIsIOS(),
    platform: state.platform,
    wasDismissed: state.wasDismissed,
    promptInFlight: state.promptInFlight,
    install,
  };
}
