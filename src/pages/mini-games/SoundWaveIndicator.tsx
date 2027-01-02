import React from 'react';

interface SoundWaveIndicatorProps {
  active: boolean;
  accent?: 'violet' | 'teal' | 'sky' | 'emerald' | 'amber';
  size?: 'sm' | 'md';
}

const BAR_HEIGHTS = [16, 28, 38, 24, 34, 20, 32, 18, 26];
const BAR_DELAYS = [0, 110, 220, 70, 180, 280, 140, 250, 90];
const BAR_DURATIONS = [680, 560, 740, 620, 790, 650, 710, 590, 760];

const ACCENT_GRADIENTS: Record<NonNullable<SoundWaveIndicatorProps['accent']>, string> = {
  violet: 'bg-gradient-to-t from-violet-500 via-indigo-400 to-sky-300',
  teal: 'bg-gradient-to-t from-blue-500 via-sky-400 to-teal-300',
  sky: 'bg-gradient-to-t from-indigo-500 via-sky-400 to-cyan-200',
  emerald: 'bg-gradient-to-t from-emerald-500 via-teal-400 to-emerald-200',
  amber: 'bg-gradient-to-t from-orange-500 via-amber-400 to-yellow-200',
};

export const SoundWaveIndicator: React.FC<SoundWaveIndicatorProps> = ({
  active,
  accent = 'violet',
  size = 'md',
}) => {
  const barColor = ACCENT_GRADIENTS[accent];
  const scaleFactor = size === 'sm' ? 0.58 : 1;

  return (
    <div
      aria-hidden="true"
      className={`flex items-end justify-center ${
        size === 'sm' ? 'h-5 gap-[3px]' : 'h-11 gap-1.5'
      }`}
    >
      {BAR_HEIGHTS.slice(0, size === 'sm' ? 5 : 9).map((height, idx) => {
        const px = Math.round(height * scaleFactor);
        return (
          <span
            key={idx}
            className={`${
              size === 'sm' ? 'w-[3px]' : 'w-1.5'
            } rounded-full transition-[opacity,transform] duration-200 ${
              active ? `${barColor} lwk-wave-bar` : 'bg-white/[0.14]'
            }`}
            style={
              {
                height: `${px}px`,
                transform: active ? undefined : 'scaleY(0.24)',
                transformOrigin: 'center bottom',
                animationDelay: active ? `${BAR_DELAYS[idx]}ms` : undefined,
                '--lwk-wave-dur': `${BAR_DURATIONS[idx]}ms`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
};
