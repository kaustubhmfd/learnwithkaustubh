import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Music2, Search, X } from 'lucide-react';
import { getAllChords } from '../theory/chords';
import { getAllScales } from '../theory/scales';
import { ChordInstance, NotationMode, ScaleInstance } from '../theory/types';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface GlobalSearchModalProps {
  open: boolean;
  notation: NotationMode;
  onClose: () => void;
  onSelectChord: (chord: ChordInstance) => void;
  onSelectScale: (scale: ScaleInstance) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  notation,
  onClose,
  onSelectChord,
  onSelectScale,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const allChords = useMemo(() => (open ? getAllChords(notation) : []), [open, notation]);
  const allScales = useMemo(() => (open ? getAllScales(notation) : []), [open, notation]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        chords: allChords.filter((c) => c.rootPc === 0 && ['maj', 'min', 'maj7', 'm7', '7', 'm7b5'].includes(c.templateId)),
        scales: allScales.filter((s) => s.rootPc === 0 && ['major', 'natural_minor', 'dorian', 'minor_blues', 'lydian'].includes(s.templateId)),
      };
    }

    const chords = allChords
      .filter((c) =>
        `${c.symbol} ${c.name} ${c.family} ${c.notes.join(' ')} ${c.aliases.join(' ')}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 12);

    const scales = allScales
      .filter((s) =>
        `${s.name} ${s.family} ${s.notes.join(' ')} ${s.aliases.join(' ')}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 10);

    return { chords, scales };
  }, [query, allChords, allScales]);

  if (!open) return null;

  const isEmpty = results.chords.length === 0 && results.scales.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overscroll-contain bg-black/75 p-4 pt-16 backdrop-blur-sm sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Global music theory search"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0c0d13] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <Search className="h-4 w-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chords, scales, or notes (e.g. F#m7b5, Dorian, C E G)..."
            className="w-full bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] space-y-5 overflow-y-auto p-4">
          {isEmpty ? (
            <p className="py-10 text-center text-sm text-zinc-400">
              No matches for "{query}". Try searching a root note, chord symbol, or scale name.
            </p>
          ) : (
            <>
              {results.chords.length > 0 && (
                <div>
                  <div className="mb-2 px-1 text-[11px] font-semibold text-zinc-500">Chords</div>
                  <div className="space-y-1">
                    {results.chords.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          onSelectChord(ch);
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Music2 className="h-4 w-4 text-violet-400 shrink-0" />
                          <span className="font-display text-sm font-bold text-white">{ch.symbol}</span>
                          <span className="truncate text-xs text-zinc-400">{ch.name}</span>
                        </span>
                        <span className="ml-3 shrink-0 font-mono text-[11px] text-zinc-500">
                          {ch.notes.join(' · ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.scales.length > 0 && (
                <div>
                  <div className="mb-2 px-1 text-[11px] font-semibold text-zinc-500">
                    Scales &amp; Modes
                  </div>
                  <div className="space-y-1">
                    {results.scales.map((sc) => (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => {
                          onSelectScale(sc);
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Compass className="h-4 w-4 text-teal-400 shrink-0" />
                          <span className="truncate text-sm font-medium text-white">{sc.name}</span>
                          <span className="shrink-0 text-[11px] text-zinc-500">{sc.family}</span>
                        </span>
                        <span className="ml-3 shrink-0 font-mono text-[11px] text-zinc-500">
                          {sc.notes.slice(0, 5).join(' ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
