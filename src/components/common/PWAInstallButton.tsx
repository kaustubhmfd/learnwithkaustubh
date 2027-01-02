import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X } from 'lucide-react';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { prefersReducedMotion, useModalFocus } from '../../hooks/useModalFocus';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'drawer';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [guideMounted, setGuideMounted] = useState(false);
  const [guideClosing, setGuideClosing] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (showIOSGuide) {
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
  }, [showIOSGuide, guideMounted]);

  useBodyScrollLock(showIOSGuide || guideMounted);

  useModalFocus({
    open: showIOSGuide && guideMounted,
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
    onEscape: () => setShowIOSGuide(false),
  });

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'drawer' ? (
        <button
          type="button"
          onClick={handleClick}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.06] px-4 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12]"
        >
          <Download className="h-4 w-4 text-teal-300" />
          Install App
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Install Learn With Kaustubh app"
          title="Install App"
          className="hidden h-9 items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] px-3 text-xs font-medium whitespace-nowrap text-zinc-200 transition-colors hover:border-teal-400/40 hover:bg-white/[0.1] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 sm:inline-flex"
        >
          <Download className="h-3.5 w-3.5 text-teal-300" />
          <span>Install</span>
        </button>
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
          aria-label="Install on iPhone or iPad"
          onClick={() => setShowIOSGuide(false)}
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
              <h2 className="font-display text-lg font-semibold text-white">
                Install on iPhone / iPad
              </h2>
              <button
                ref={closeBtnRef}
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowIOSGuide(false)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1] hover:text-white active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 sm:h-8 sm:w-8 sm:rounded-lg sm:border-transparent sm:bg-transparent"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-zinc-300">
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-teal-300">1.</span>
                <span>
                  Tap the <Share className="mx-1 inline h-4 w-4 align-text-bottom text-white" />{' '}
                  <strong className="font-semibold text-white">Share</strong> button in Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-teal-300">2.</span>
                <span>
                  Scroll down and tap{' '}
                  <strong className="font-semibold text-white">Add to Home Screen</strong>.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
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
