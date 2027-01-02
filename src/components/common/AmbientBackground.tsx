import React, { memo, useEffect, useRef } from 'react';

interface AmbientOrbConfig {
  id: string;
  positionClass: string;
  size: string;
  background: string;
  duration: number;
  delay: number;
}

interface TwinkleDotConfig {
  id: string;
  left: string;
  top: string;
  size: number;
  color: string;
  peakOpacity: number;
  duration: number;
  delay: number;
  driftY: string;
  desktopOnly?: boolean;
  lowPerfHide?: boolean;
}

interface GlowingParticleConfig {
  id: string;
  left: string;
  size: number;
  color: string;
  opacity: number;
  duration: number;
  delay: number;
  driftX: string;
  desktopOnly?: boolean;
  lowPerfHide?: boolean;
}

// 2 pre-softened radial aurora glows (zero CSS blur filter cost)
const AMBIENT_ORBS: readonly AmbientOrbConfig[] = [
  {
    id: 'orb-violet',
    positionClass: '-top-[14%] -right-[8%]',
    size: 'clamp(340px, 50vw, 720px)',
    background:
      'radial-gradient(circle, rgba(139, 92, 246, 0.14) 0%, rgba(124, 58, 237, 0.04) 44%, transparent 72%)',
    duration: 28,
    delay: -4,
  },
  {
    id: 'orb-teal',
    positionClass: '-bottom-[16%] -left-[10%]',
    size: 'clamp(320px, 46vw, 680px)',
    background:
      'radial-gradient(circle, rgba(45, 212, 191, 0.12) 0%, rgba(13, 148, 136, 0.035) 46%, transparent 72%)',
    duration: 32,
    delay: -14,
  },
];

// 9 delicate twinkling micro-dots with soft radial glow (varied sizes & gentle vertical float)
const TWINKLE_DOTS: readonly TwinkleDotConfig[] = [
  { id: 'tw-1', left: '6%', top: '14%', size: 4, color: 'rgba(237, 233, 254, 0.95)', peakOpacity: 0.62, duration: 5.8, delay: -1.1, driftY: '-5px' },
  { id: 'tw-2', left: '16%', top: '62%', size: 3, color: 'rgba(153, 246, 228, 0.9)', peakOpacity: 0.48, duration: 7.2, delay: -3.6, driftY: '-4px' },
  { id: 'tw-3', left: '24%', top: '26%', size: 3.5, color: 'rgba(186, 230, 253, 0.92)', peakOpacity: 0.44, duration: 6.6, delay: -2.2, driftY: '-6px', desktopOnly: true },
  { id: 'tw-4', left: '38%', top: '10%', size: 2.5, color: 'rgba(244, 244, 246, 0.9)', peakOpacity: 0.4, duration: 8.1, delay: -4.9, driftY: '-3px', desktopOnly: true, lowPerfHide: true },
  { id: 'tw-5', left: '54%', top: '84%', size: 3, color: 'rgba(216, 180, 254, 0.9)', peakOpacity: 0.42, duration: 7.5, delay: -1.9, driftY: '-5px', desktopOnly: true, lowPerfHide: true },
  { id: 'tw-6', left: '69%', top: '18%', size: 4, color: 'rgba(224, 242, 254, 0.95)', peakOpacity: 0.54, duration: 6.4, delay: -0.7, driftY: '-5px' },
  { id: 'tw-7', left: '82%', top: '52%', size: 3, color: 'rgba(153, 246, 228, 0.9)', peakOpacity: 0.46, duration: 7.9, delay: -5.4, driftY: '-4px', desktopOnly: true },
  { id: 'tw-8', left: '90%', top: '22%', size: 3.5, color: 'rgba(237, 233, 254, 0.95)', peakOpacity: 0.58, duration: 6.9, delay: -2.8, driftY: '-6px' },
  { id: 'tw-9', left: '93%', top: '78%', size: 4, color: 'rgba(204, 251, 241, 0.95)', peakOpacity: 0.5, duration: 7.4, delay: -4.2, driftY: '-5px' },
];

// 13 floating glowing light particles — fine dots, medium motes, and airy soft bokeh
const GLOWING_PARTICLES: readonly GlowingParticleConfig[] = [
  // Fine crisp luminous dots (4–5px)
  { id: 'pt-1', left: '4%', size: 4, color: 'rgba(237, 233, 254, 0.95)', opacity: 0.64, duration: 22, delay: -4, driftX: '18px' },
  { id: 'pt-2', left: '19%', size: 5, color: 'rgba(153, 246, 228, 0.92)', opacity: 0.52, duration: 26, delay: -15, driftX: '-16px' },
  { id: 'pt-3', left: '34%', size: 4, color: 'rgba(224, 242, 254, 0.95)', opacity: 0.46, duration: 29, delay: -8, driftX: '20px', desktopOnly: true },
  { id: 'pt-4', left: '58%', size: 4, color: 'rgba(244, 244, 246, 0.95)', opacity: 0.48, duration: 24, delay: -19, driftX: '-18px', desktopOnly: true, lowPerfHide: true },
  { id: 'pt-5', left: '78%', size: 5, color: 'rgba(216, 180, 254, 0.95)', opacity: 0.58, duration: 23, delay: -11, driftX: '-20px' },
  { id: 'pt-6', left: '95%', size: 4, color: 'rgba(186, 230, 253, 0.95)', opacity: 0.54, duration: 27, delay: -2, driftX: '-14px' },
  // Medium glowing dust motes (7–9px)
  { id: 'pt-7', left: '9%', size: 8, color: 'rgba(216, 180, 254, 0.9)', opacity: 0.46, duration: 28, delay: -13, driftX: '24px' },
  { id: 'pt-8', left: '27%', size: 7, color: 'rgba(125, 211, 252, 0.88)', opacity: 0.4, duration: 31, delay: -22, driftX: '-22px', desktopOnly: true, lowPerfHide: true },
  { id: 'pt-9', left: '66%', size: 8, color: 'rgba(153, 246, 228, 0.88)', opacity: 0.42, duration: 25, delay: -6, driftX: '22px', desktopOnly: true },
  { id: 'pt-10', left: '88%', size: 7, color: 'rgba(196, 181, 253, 0.9)', opacity: 0.48, duration: 30, delay: -17, driftX: '-18px' },
  // Soft ambient light orbs (12–15px, gentle low opacity)
  { id: 'pt-11', left: '13%', size: 13, color: 'rgba(153, 246, 228, 0.78)', opacity: 0.34, duration: 34, delay: -25, driftX: '-24px', lowPerfHide: true },
  { id: 'pt-12', left: '46%', size: 12, color: 'rgba(196, 181, 253, 0.72)', opacity: 0.28, duration: 36, delay: -10, driftX: '22px', desktopOnly: true, lowPerfHide: true },
  { id: 'pt-13', left: '83%', size: 14, color: 'rgba(125, 211, 252, 0.76)', opacity: 0.32, duration: 33, delay: -21, driftX: '-26px', desktopOnly: true },
];

function AmbientBackgroundImpl() {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = layerRef.current;
    if (!el || typeof document === 'undefined') return;

    // Detect low-core devices once without triggering any React re-render
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined;
    const memory =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
        : undefined;
    if ((typeof cores === 'number' && cores <= 4) || (typeof memory === 'number' && memory <= 4)) {
      el.dataset.lowPerf = 'true';
    }

    // Pause CSS animations automatically when tab is hidden (zero React state updates)
    const syncVisibility = () => {
      el.dataset.paused = document.hidden ? 'true' : 'false';
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);

    // Pause when viewport intersection drops to 0
    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const isVisible = entries.some((entry) => entry.isIntersecting);
          el.dataset.outOfView = isVisible ? 'false' : 'true';
        },
        { threshold: 0 }
      );
      observer.observe(el);
    }

    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="lwk-ambient-layer pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Layer 0: Slow-Breathing Stage Aurora Glows */}
      {AMBIENT_ORBS.map((orb) => (
        <span
          key={orb.id}
          className={`lwk-ambient-orb absolute rounded-full ${orb.positionClass}`}
          style={{
            width: orb.size,
            height: orb.size,
            background: orb.background,
            animationDuration: `${orb.duration}s`,
            animationDelay: `${orb.delay}s`,
          }}
        />
      ))}

      {/* Layer 1: Gentle Twinkling Glowing Dots */}
      {TWINKLE_DOTS.map((dot) => (
        <span
          key={dot.id}
          className={`lwk-ambient-twinkle absolute rounded-full ${
            dot.desktopOnly ? 'hidden sm:block' : ''
          } ${dot.lowPerfHide ? 'lwk-lowperf-hide' : ''}`}
          style={
            {
              left: dot.left,
              top: dot.top,
              width: `${dot.size * 2.4}px`,
              height: `${dot.size * 2.4}px`,
              background: `radial-gradient(circle, ${dot.color} 0%, transparent 66%)`,
              '--lwk-peak-opacity': dot.peakOpacity,
              '--lwk-drift-y': dot.driftY,
              animationDuration: `${dot.duration}s`,
              animationDelay: `${dot.delay}s`,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Layer 2: Drifting Floating Light Particles */}
      {GLOWING_PARTICLES.map((pt) => (
        <span
          key={pt.id}
          className={`lwk-ambient-particle absolute bottom-0 rounded-full ${
            pt.desktopOnly ? 'hidden sm:block' : ''
          } ${pt.lowPerfHide ? 'lwk-lowperf-hide' : ''}`}
          style={
            {
              left: pt.left,
              width: `${pt.size}px`,
              height: `${pt.size}px`,
              background: `radial-gradient(circle, ${pt.color} 0%, transparent 68%)`,
              '--lwk-peak-opacity': pt.opacity,
              '--lwk-drift-x': pt.driftX,
              animationDuration: `${pt.duration}s`,
              animationDelay: `${pt.delay}s`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

export const AmbientBackground = memo(AmbientBackgroundImpl);
