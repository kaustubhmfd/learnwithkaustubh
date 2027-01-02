import React, { useEffect, useRef } from 'react';

interface StemWaveformProps {
  peaks: number[];
  durationSec: number;
  currentTimeSec: number;
  accentColor: string; // hex e.g. '#a78bfa'
  height?: number;
  className?: string;
  dimmed?: boolean;
  label: string;
  onSeek: (timeSec: number) => void;
}

/**
 * High-DPI real-waveform canvas renderer with interactive pointer seek/scrubbing.
 * Displays real amplitude peaks extracted directly from decoded AudioBuffers.
 */
export const StemWaveform: React.FC<StemWaveformProps> = ({
  peaks,
  durationSec,
  currentTimeSec,
  accentColor,
  height = 58,
  className = '',
  dimmed = false,
  label,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const seekFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el || durationSec <= 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    onSeek(ratio * durationSec);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(80, Math.floor(rect.width));
      const drawHeight = Math.max(40, Math.floor(rect.height || height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(drawHeight * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${drawHeight}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, drawHeight);

      const midY = drawHeight / 2;

      // Subtle center baseline
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, midY - 0.5, width, 1);

      const barCount = peaks.length;
      if (barCount === 0) return;

      const progress = durationSec > 0 ? Math.max(0, Math.min(1, currentTimeSec / durationSec)) : 0;
      const playheadX = progress * width;

      const step = width / barCount;
      const barWidth = Math.max(1, Math.min(3, step * 0.68));
      const maxAmp = midY - 5;

      for (let i = 0; i < barCount; i++) {
        const x = i * step;
        const amp = Math.max(1.5, peaks[i] * maxAmp);
        const passed = x <= playheadX;

        if (dimmed) {
          ctx.fillStyle = passed ? 'rgba(148,163,184,0.38)' : 'rgba(148,163,184,0.16)';
        } else if (passed) {
          ctx.fillStyle = accentColor;
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
        }

        ctx.fillRect(x, midY - amp, barWidth, amp * 2);
      }

      // Playhead cursor
      if (durationSec > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.max(0, Math.min(width - 1.5, playheadX - 0.75)), 0, 1.5, drawHeight);
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    return () => ro.disconnect();
  }, [peaks, durationSec, currentTimeSec, accentColor, height, dimmed]);

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label={`${label} timeline seek`}
      aria-valuemin={0}
      aria-valuemax={Math.round(durationSec)}
      aria-valuenow={Math.round(currentTimeSec)}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) seekFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={(e) => {
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onKeyDown={(e) => {
        if (durationSec <= 0) return;
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onSeek(Math.min(durationSec, currentTimeSec + 5));
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onSeek(Math.max(0, currentTimeSec - 5));
        } else if (e.key === 'Home') {
          e.preventDefault();
          onSeek(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          onSeek(durationSec);
        }
      }}
      className={`relative w-full min-w-0 cursor-pointer touch-pan-y select-none overflow-hidden rounded-xl border border-white/[0.06] bg-[#08090d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 ${className}`}
      style={className ? undefined : { height }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
};
