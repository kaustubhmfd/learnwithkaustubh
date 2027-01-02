import { useEffect } from 'react';

let activeLocks = 0;
let savedHtmlOverflow = '';
let savedHtmlOverscroll = '';
let savedBodyOverflow = '';
let savedBodyOverscroll = '';
let savedBodyPaddingRight = '';
let savedBodyPosition = '';
let savedBodyTop = '';
let savedBodyLeft = '';
let savedBodyRight = '';
let savedScrollY = 0;

/**
 * Freezes background page scrolling while any modal or slide-out drawer is open.
 * Uses reference counting so nested/overlapping overlays unlock cleanly only
 * after the last one closes, while preserving the exact scroll position.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked || typeof window === 'undefined') return;

    if (activeLocks === 0) {
      const html = document.documentElement;
      const body = document.body;

      savedScrollY = window.scrollY;
      savedHtmlOverflow = html.style.overflow;
      savedHtmlOverscroll = html.style.overscrollBehavior;
      savedBodyOverflow = body.style.overflow;
      savedBodyOverscroll = body.style.overscrollBehavior;
      savedBodyPaddingRight = body.style.paddingRight;
      savedBodyPosition = body.style.position;
      savedBodyTop = body.style.top;
      savedBodyLeft = body.style.left;
      savedBodyRight = body.style.right;

      const scrollbarWidth = window.innerWidth - html.clientWidth;
      if (scrollbarWidth > 0) {
        body.style.paddingRight = `${scrollbarWidth}px`;
      }

      html.style.overflow = 'hidden';
      html.style.overscrollBehavior = 'none';
      body.style.overflow = 'hidden';
      body.style.overscrollBehavior = 'none';
      // Pin body so iOS/touch devices cannot rubber-band scroll behind modals
      body.style.position = 'fixed';
      body.style.top = `-${savedScrollY}px`;
      body.style.left = '0';
      body.style.right = '0';
    }

    activeLocks += 1;

    return () => {
      activeLocks = Math.max(0, activeLocks - 1);
      if (activeLocks === 0) {
        const html = document.documentElement;
        const body = document.body;

        html.style.overflow = savedHtmlOverflow;
        html.style.overscrollBehavior = savedHtmlOverscroll;
        body.style.overflow = savedBodyOverflow;
        body.style.overscrollBehavior = savedBodyOverscroll;
        body.style.paddingRight = savedBodyPaddingRight;
        body.style.position = savedBodyPosition;
        body.style.top = savedBodyTop;
        body.style.left = savedBodyLeft;
        body.style.right = savedBodyRight;

        window.scrollTo(0, savedScrollY);
      }
    };
  }, [locked]);
}
