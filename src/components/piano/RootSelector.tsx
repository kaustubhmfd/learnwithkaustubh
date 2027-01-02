import React from 'react';
import { ALL_PITCH_CLASSES, formatRootLabel, isBlackKeyPc } from '../../theory/notes';
import { NotationMode, PitchClass } from '../../types/theory';

interface RootSelectorProps {
  selectedRoot: PitchClass;
  onSelect: (pc: PitchClass) => void;
  notation: NotationMode;
  compact?: boolean;
}

export const RootSelector: React.FC<RootSelectorProps> = ({
  selectedRoot,
  onSelect,
  notation,
  compact = false,
}) => {
  return (
    <div
      className={`grid min-w-0 gap-1.5 ${
        compact
          ? 'grid-cols-6 sm:grid-cols-12'
          : 'grid-cols-3 min-[380px]:grid-cols-4 sm:grid-cols-6 lg:grid-cols-12'
      }`}
      role="tablist"
      aria-label="Select root note"
    >
      {ALL_PITCH_CLASSES.map((pc) => {
        const isActive = selectedRoot === pc;
        const isAccidental = isBlackKeyPc(pc);
        const label = formatRootLabel(pc, notation);
        return (
          <button
            key={pc}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(pc)}
            className={`group flex min-h-[44px] min-w-0 flex-col items-center justify-center rounded-lg border px-1.5 py-2 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:min-h-[40px] sm:px-2 ${
              isActive
                ? 'border-violet-400/70 bg-gradient-to-b from-violet-600/35 to-blue-600/20 text-white shadow-[0_0_20px_-6px_rgba(168,85,247,0.55)]'
                : isAccidental
                  ? 'border-white/[0.06] bg-[#101219] text-zinc-300 hover:border-white/20 hover:bg-[#171a24] hover:text-white'
                  : 'border-white/[0.09] bg-[#151722] text-zinc-100 hover:border-white/25 hover:bg-[#1d2030] hover:text-white'
            }`}
          >
            <span
              className={`font-display font-semibold tracking-tight leading-tight ${
                label.includes('/') ? 'text-[11px] sm:text-xs' : 'text-sm'
              }`}
            >
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
};
