import React, { useEffect, useRef } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000; // Check hourly while tab stays open

export const PWAUpdateToast: React.FC = () => {
  const isOnline = useOnlineStatus();
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      registrationRef.current = registration;
      // Trigger a fresh check when registration finishes so stale deploys update promptly
      if (navigator.onLine) {
        void registration.update().catch(() => {});
      }
    },
    onRegisterError() {
      // Ignore silent registration failures in restricted sandboxed previews
    },
  });

  useEffect(() => {
    const checkForUpdates = () => {
      if (!navigator.onLine || !registrationRef.current) return;
      void registrationRef.current.update().catch(() => {});
    };

    const intervalId = window.setInterval(checkForUpdates, UPDATE_CHECK_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  if (isOnline && !needRefresh) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex flex-col items-end gap-2 sm:left-auto sm:max-w-sm">
      {!isOnline && (
        <div
          role="status"
          className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-amber-400/35 bg-[#12100a]/95 px-3.5 py-2.5 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span>Offline mode — cached content is available.</span>
        </div>
      )}

      {needRefresh && (
        <div
          role="alert"
          className="pointer-events-auto w-full rounded-2xl border border-white/[0.16] bg-[#0d0f17]/95 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.85)] backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-display text-sm font-semibold text-white">
                Update available
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                A newer version of Learn With Kaustubh is ready to load.
              </p>
            </div>
            <button
              type="button"
              aria-label="Dismiss update notification"
              onClick={() => setNeedRefresh(false)}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void updateServiceWorker(true)}
              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-[#060608] transition-colors hover:bg-zinc-200"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload &amp; Update
            </button>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              Later
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
