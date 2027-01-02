import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, MoreVertical, Share, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { prefersReducedMotion, useModalFocus } from '../../hooks/useModalFocus';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'drawer';
}

type GuideMode = 'ios' | 'manual' | null;

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstalled, isInstallable, platform, wasDismissed, promptInFlight, install } =
    usePWAInstall();
  const [guideMode, setGuideMode] = useState<GuideMode>(null);
  const [guideMounted, setGuideMounted] = useState(false);
  const [guideClosing, setGuideClosing] = useState(false);
  const [dismissNotice, setDismissNotice] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (guideMode) {
      setGuideMounted(true);
      setGuideClosing(false);
      return;
    }
    if (!guideMounted) return;
    if (prefersReducedMotion()) {
      setGuideMounted(false);
      setGuideClosing(false);
      return;
    }
    setGuideClosing(true);
    const timer = window.setTimeout(() => {
      setGuideMounted(false);
      setGuideClosing(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [guideMode, guideMounted]);

  useEffect(() => {
    if (!dismissNotice) return;
    const timer = window.setTimeout(() => setDismissNotice(false), 5500);
    return () => window.clearTimeout(timer);
  }, [dismissNotice]);

  useBodyScrollLock(Boolean(guideMode) || guideMounted);

  useModalFocus({
    open: Boolean(guideMode) && guideMounted,
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
    onEscape: () => setGuideMode(null),
  });

  // Once installed, replace the Install App button with a subtle status indicator
  if (isInstalled) {
    if (variant === 'drawer') {
      return (
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-emerald-400/20 bg-emerald-500/[0.06] px-4 text-xs font-medium text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>App Installed</span>
        </div>
      );
    }

    return (
      <span
        role="status"
        aria-live="polite"
        title="App Installed"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-500/[0.06] px-2.5 text-xs font-medium whitespace-nowrap text-emerald-300"
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden xl:inline">App Installed</span>
        <span className="hidden sm:inline xl:hidden">Installed</span>
      </span>
    );
  }

  const handleClick = async () => {
    setDismissNotice(false);
    const result = await install();
    if (result === 'ios-guide') {
      setGuideMode('ios');
    } else if (result === 'manual-guide') {
      setGuideMode('manual');
    } else if (result === 'dismissed') {
      setDismissNotice(true);
    }
  };

  const renderGuideContent = () => {
    if (guideMode === 'ios') {
      return (
        <>
          <h2 className="font-display text-lg font-semibold text-white">
            Install on iPhone / iPad
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Safari installs web apps directly from the Share menu for full-screen access.
          </p>
          <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-zinc-300">
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-teal-300">1.</span>
              <span>
                Open this page in <strong className="font-semibold text-white">Safari</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-teal-300">2.</span>
              <span>
                Tap the <Share className="mx-1 inline h-4 w-4 align-text-bottom text-white" />{' '}
                <strong className="font-semibold text-white">Share</strong> button.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-teal-300">3.</span>
              <span>
                Scroll down and tap{' '}
                <strong className="font-semibold text-white">Add to Home Screen</strong>, then tap{' '}
                <strong className="font-semibold text-white">Add</strong>.
              </span>
            </li>
          </ol>
        </>
      );
    }

    const isAndroid = platform === 'android';
    const isDesktopChrome = platform === 'desktop-chrome';

    return (
      <>
        <h2 className="font-display text-lg font-semibold text-white">
          Install Learn With Kaustubh
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          {wasDismissed
            ? 'The browser temporarily paused the automatic install popup after it was dismissed. You can still install anytime using your browser menu below, or reload and click Install App again.'
            : 'The automatic install prompt is not ready in this browser right now. You can install directly from your browser menu:'}
        </p>
        <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-zinc-300">
          {isAndroid ? (
            <>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-teal-300">1.</span>
                <span>
                  Tap the{' '}
                  <MoreVertical className="mx-0.5 inline h-4 w-4 align-text-bottom text-white" />{' '}
                  <strong className="font-semibold text-white">menu</strong> button in Chrome.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-teal-300">2.</span>
                <span>
                  Tap <strong className="font-semibold text-white">Install app</strong> or{' '}
                  <strong className="font-semibold text-white">Add to Home screen</strong>.
                </span>
              </li>
            </>
          ) : isDesktopChrome ? (
            <>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-teal-300">1.</span>
                <span>
                  Click the <strong className="font-semibold text-white">Install icon</strong> on
                  the right side of your address bar.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-teal-300">2.</span>
                <span>
                  Or open the{' '}
                  <MoreVertical className="mx-0.5 inline h-4 w-4 align-text-bottom text-white" />{' '}
                  <strong className="font-semibold text-white">browser menu</strong> →{' '}
                  <strong className="font-semibold text-white">Install Learn With Kaustubh</strong>{' '}
                  (in Chrome: <span className="text-zinc-200">Cast, save, and share</span>).
                </span>
              </li>
            </>
          ) : (
            <>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-teal-300">1.</span>
                <span>
                  This browser does not provide a native app-install prompt. For the best
                  installable experience, open{' '}
                  <strong className="font-semibold text-white">learnwithkaustubh.vercel.app</strong>{' '}
                  in <strong className="font-semibold text-white">Chrome</strong>,{' '}
                  <strong className="font-semibold text-white">Edge</strong>, or{' '}
                  <strong className="font-semibold text-white">Safari</strong> (iPhone/iPad).
                </span>
              </li>
            </>
          )}
        </ol>
      </>
    );
  };

  return (
    <>
      {variant === 'drawer' ? (
        <div className="space-y-1.5">
          <button
            type="button"
            disabled={promptInFlight}
            onClick={() => void handleClick()}
            aria-label="Install Learn With Kaustubh app"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.06] px-4 text-xs font-semibold text-white transition-colors hover:border-teal-400/40 hover:bg-white/[0.12] disabled:opacity-60"
          >
            <Download className="h-4 w-4 shrink-0 text-teal-300" aria-hidden="true" />
            <span>Install App</span>
          </button>
          {dismissNotice && (
            <p role="status" className="text-center text-[11px] leading-snug text-zinc-400">
              Installation cancelled. Tap Install App anytime to try again.
            </p>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={promptInFlight}
          onClick={() => void handleClick()}
          aria-label="Install Learn With Kaustubh app"
          title={
            isInstallable
              ? 'Install Learn With Kaustubh'
              : 'Install App (view instructions if prompt is unavailable)'
          }
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] px-2.5 text-xs font-medium whitespace-nowrap text-zinc-200 transition-colors hover:border-teal-400/40 hover:bg-white/[0.1] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 disabled:opacity-60 sm:px-3"
        >
          <Download className="h-3.5 w-3.5 shrink-0 text-teal-300" aria-hidden="true" />
          <span className="hidden min-[380px]:inline xl:hidden">Install</span>
          <span className="hidden xl:inline">Install App</span>
        </button>
      )}

      {dismissNotice &&
        variant === 'header' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed top-[76px] right-4 z-50 max-w-xs rounded-xl border border-white/[0.14] bg-[#0d0f17]/95 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-200 shadow-[0_14px_38px_rgba(0,0,0,0.75)] backdrop-blur-md"
          >
            Installation cancelled. Click{' '}
            <strong className="font-semibold text-white">Install App</strong> anytime to try again
            or install from your browser menu.
          </div>,
          document.body
        )}

      {guideMounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`lwk-modal-backdrop items-end justify-center p-0 pt-[max(1rem,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
              guideClosing ? 'lwk-fade-out' : 'lwk-fade-in'
            }`}
            role="dialog"
            aria-modal="true"
            aria-label={
              guideMode === 'ios' ? 'Install on iPhone or iPad' : 'Install Learn With Kaustubh'
            }
            onClick={() => setGuideMode(null)}
          >
            <div
              ref={dialogRef}
              tabIndex={-1}
              className={`lwk-sheet-surface lwk-modal-scroll max-h-[calc(100dvh-max(1.5rem,env(safe-area-inset-top)))] w-full max-w-sm rounded-t-[24px] border-b-0 pt-2.5 pr-[max(1.25rem,env(safe-area-inset-right,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pl-[max(1.25rem,env(safe-area-inset-left,0px))] focus:outline-none sm:rounded-2xl sm:border-b sm:p-6 ${
                guideClosing ? 'lwk-modal-out' : 'lwk-modal-in'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center pb-3 sm:hidden" aria-hidden="true">
                <span className="lwk-sheet-handle" />
              </div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">{renderGuideContent()}</div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  aria-label="Close install instructions"
                  onClick={() => setGuideMode(null)}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1] hover:text-white active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 sm:h-8 sm:w-8 sm:rounded-lg sm:border-transparent sm:bg-transparent"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setGuideMode(null)}
                className="mt-6 min-h-[44px] w-full rounded-xl bg-white text-sm font-semibold text-[#060608] transition-colors hover:bg-zinc-200 sm:min-h-[42px]"
              >
                Got it
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
