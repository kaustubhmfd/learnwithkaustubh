import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, Bookmark, Square, X } from 'lucide-react';
import { pianoEngine } from '../audio/pianoEngine';
import {
  getDerivedChordsForScale,
  getRelatedModesAndRelative,
  getScaleMidiSequence,
} from '../theory/scales';
import { NotationMode, PitchClass, ScaleInstance } from '../theory/types';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { PianoKeyboard } from './PianoKeyboard';

interface ScaleDetailModalProps {
  scale: ScaleInstance;
  notation: NotationMode;
  isFavorite: boolean;
  onToggleFavorite: (scaleId: string) => void;
  onSelectScale: (scaleId: string) => void;
  onOpenChord: (chordId: string) => void;
  onClose: () => void;
  showLabels: boolean;
  tempoBpm: number;
  onTempoChange: (bpm: number) => void;
  backLabel?: string;
}

export const ScaleDetailModal: React.FC<ScaleDetailModalProps> = ({
  scale,
  notation,
  isFavorite,
  onToggleFavorite,
  onSelectScale,
  onOpenChord,
  onClose,
  showLabels,
  tempoBpm,
  onTempoChange,
  backLabel = 'Back to Scale Dictionary',
}) => {
  const [octave, setOctave] = useState(4);
  const [playingMidi, setPlayingMidi] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useBodyScrollLock(true);

  useEffect(() => {
    pianoEngine.clearSequences();
    setPlayingMidi(null);
    setIsPlaying(false);
  }, [scale.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      pianoEngine.clearSequences();
    };
  }, [onClose]);

  const pitchClassRoles = useMemo(() => {
    const roles: Partial<Record<PitchClass, 'root' | 'scale'>> = {};
    scale.pitchClasses.forEach((pc, idx) => {
      roles[pc] = idx === 0 ? 'root' : 'scale';
    });
    return roles;
  }, [scale]);

  const derived = useMemo(() => getDerivedChordsForScale(scale), [scale]);
  const relations = useMemo(
    () => getRelatedModesAndRelative(scale, notation),
    [scale, notation]
  );

  const playDirection = (dir: 'asc' | 'desc' | 'both') => {
    const seq = getScaleMidiSequence(scale, octave, dir);
    setIsPlaying(true);
    pianoEngine.playSequence(seq, {
      bpm: tempoBpm,
      onStep: (midi) => setPlayingMidi(midi),
      onComplete: () => {
        setPlayingMidi(null);
        setIsPlaying(false);
      },
    });
  };

  const handleStop = () => {
    pianoEngine.stopAll();
    setPlayingMidi(null);
    setIsPlaying(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/80 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${scale.name} details`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0c12] shadow-2xl">
        {/* Header */}
        <div className="lwk-aurora-bg flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] px-5 py-5 sm:px-7">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center gap-2 text-xs text-zinc-400">
              <span>{scale.family}</span>
              <span aria-hidden="true">·</span>
              <span>{scale.noteCount} notes</span>
              {scale.mood && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-teal-300">{scale.mood}</span>
                </>
              )}
            </div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {scale.name}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
              {scale.description}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(scale.id)}
              className={`flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                isFavorite
                  ? 'border-teal-400/50 bg-teal-500/20 text-teal-200'
                  : 'border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? 'Saved' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close scale details"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-7">
          {/* Playback Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => playDirection('asc')}
                className="flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200 whitespace-nowrap"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                Ascending
              </button>
              <button
                type="button"
                onClick={() => playDirection('desc')}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.1] whitespace-nowrap"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                Descending
              </button>
              <button
                type="button"
                onClick={() => playDirection('both')}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.1] whitespace-nowrap"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                Play Both
              </button>
              {isPlaying && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {/* Octave */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-400">Octave</span>
                <div className="flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5">
                  {[2, 3, 4, 5].map((oct) => (
                    <button
                      key={oct}
                      type="button"
                      onClick={() => setOctave(oct)}
                      className={`rounded-md px-2.5 py-1 font-mono text-xs tabular-nums transition-colors ${
                        octave === oct ? 'bg-white text-black font-semibold' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      C{oct}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tempo Slider */}
              <label className="flex items-center gap-2.5 text-xs text-zinc-400">
                <span className="whitespace-nowrap">Tempo: {tempoBpm} BPM</span>
                <input
                  type="range"
                  min={60}
                  max={200}
                  step={2}
                  value={tempoBpm}
                  onChange={(e) => onTempoChange(Number(e.target.value))}
                  className="h-1.5 w-24 cursor-pointer accent-teal-400"
                />
              </label>
            </div>
          </div>

          {/* Interactive Piano */}
          <PianoKeyboard
            pitchClassRoles={pitchClassRoles}
            playingMidi={playingMidi}
            notation={notation}
            defaultRange="3oct"
            defaultStartOctave={Math.max(1, Math.min(5, octave - 1))}
            height="md"
            showLabels={showLabels}
            showControls
            autoScrollToHighlight={false}
          />

          {/* Formula, Step Pattern, Sequences */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="mb-1.5 text-xs text-zinc-400">Notes</div>
              <div className="font-display text-lg font-semibold tracking-wide text-white">
                {scale.notes.join(' · ')}
              </div>
              <div className="mt-2 font-mono text-[11px] text-zinc-500">
                Simple: {scale.simpleNotes.join(' – ')}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="mb-1.5 text-xs text-zinc-400">Interval Formula</div>
              <div className="font-mono text-sm font-medium text-teal-300">
                {scale.formula.join(' – ')}
              </div>
              <div className="mt-2 font-mono text-[11px] tabular-nums text-zinc-500">
                Semitones: [{scale.intervals.join(', ')}]
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="mb-1.5 text-xs text-zinc-400">Step Pattern</div>
              <div className="font-mono text-sm font-medium text-sky-300">
                {scale.stepPattern.join(' – ')}
              </div>
              {scale.aliases.length > 0 && (
                <div className="mt-2 text-[11px] text-zinc-500">
                  Also known as: {scale.aliases.slice(0, 3).join(', ')}
                </div>
              )}
            </div>
          </div>

          {/* Ascending & Descending sequences */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="mb-1.5 text-xs text-zinc-400">Ascending Sequence</div>
              <div className="font-mono text-xs text-zinc-200 sm:text-sm">
                {scale.ascendingNotes.join(' → ')}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="mb-1.5 text-xs text-zinc-400">Descending Sequence</div>
              <div className="font-mono text-xs text-zinc-200 sm:text-sm">
                {scale.descendingNotes.join(' → ')}
              </div>
            </div>
          </div>

          {/* Derived Diatonic Chords */}
          {(derived.triads.length > 0 || derived.sevenths.length > 0) && (
            <div className="space-y-4 border-t border-white/[0.08] pt-5">
              {derived.triads.length > 0 && (
                <div>
                  <h3 className="mb-3 font-display text-sm font-semibold text-white">
                    Derived Triads
                  </h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
                    {derived.triads.map((ch) => (
                      <button
                        key={`tri-${ch.degreeIndex}`}
                        type="button"
                        onClick={() => {
                          if (ch.chordTemplateId) {
                            onOpenChord(`${ch.rootPc}:${ch.chordTemplateId}`);
                          }
                        }}
                        className="group flex flex-col items-start rounded-lg border border-white/[0.08] bg-white/[0.03] p-3 text-left transition-colors hover:border-sky-400/50 hover:bg-sky-500/10"
                      >
                        <span className="font-mono text-[11px] text-zinc-500 group-hover:text-sky-300">
                          {ch.degreeNumeral}
                        </span>
                        <span className="mt-0.5 font-display text-base font-semibold text-white">
                          {ch.symbol}
                        </span>
                        <span className="mt-1 font-mono text-[10px] text-zinc-400">
                          {ch.notes.join(' ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {derived.sevenths.length > 0 && (
                <div>
                  <h3 className="mb-3 font-display text-sm font-semibold text-white">
                    Derived Seventh Chords
                  </h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
                    {derived.sevenths.map((ch) => (
                      <button
                        key={`sev-${ch.degreeIndex}`}
                        type="button"
                        onClick={() => {
                          if (ch.chordTemplateId) {
                            onOpenChord(`${ch.rootPc}:${ch.chordTemplateId}`);
                          }
                        }}
                        className="group flex flex-col items-start rounded-lg border border-white/[0.08] bg-white/[0.03] p-3 text-left transition-colors hover:border-violet-400/50 hover:bg-violet-500/10"
                      >
                        <span className="font-mono text-[11px] text-zinc-500 group-hover:text-violet-300">
                          {ch.degreeNumeral}
                        </span>
                        <span className="mt-0.5 font-display text-base font-semibold text-white">
                          {ch.symbol}
                        </span>
                        <span className="mt-1 font-mono text-[10px] text-zinc-400">
                          {ch.notes.join(' ')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Relative Scales & Related Modes */}
          {(relations.relativeScales.length > 0 || relations.relatedModes.length > 0) && (
            <div className="space-y-4 border-t border-white/[0.08] pt-5">
              {relations.relativeScales.length > 0 && (
                <div>
                  <h3 className="mb-2.5 font-display text-sm font-semibold text-white">
                    Relative Scales
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {relations.relativeScales.map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => onSelectScale(rel.id)}
                        className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:border-teal-400/50 hover:bg-teal-500/10"
                      >
                        {rel.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {relations.relatedModes.length > 0 && (
                <div>
                  <h3 className="mb-2.5 font-display text-sm font-semibold text-white">
                    Related Modes (Same Parent Collection)
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {relations.relatedModes.map((mode) => {
                      const isCurr = mode.id === scale.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => onSelectScale(mode.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            isCurr
                              ? 'border-teal-400/60 bg-teal-500/20 text-teal-200'
                              : 'border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {mode.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end border-t border-white/[0.06] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
