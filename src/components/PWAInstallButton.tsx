import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'drawer';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useBodyScrollLock(showIOSGuide);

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

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Install on iPhone or iPad"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/[0.14] bg-[#0d0f17] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.9)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-white">
                Install on iPhone / iPad
              </h2>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowIOSGuide(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white"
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
              className="mt-6 min-h-[42px] w-full rounded-xl bg-white text-sm font-semibold text-[#060608] transition-colors hover:bg-zinc-200"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
