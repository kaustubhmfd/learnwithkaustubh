import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bookmark, Play, Sparkles, Square, Volume2, X } from 'lucide-react';
import { pianoEngine } from '../audio/pianoEngine';
import { getChordInversions } from '../theory/chords';
import { formatNotesDisplay, semitonesToIntervalName } from '../theory/notes';
import { ChordInstance, KeyHighlight, NotationMode } from '../theory/types';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { PianoKeyboard } from './PianoKeyboard';

interface ChordDetailModalProps {
  chord: ChordInstance;
  notation: NotationMode;
  isFavorite: boolean;
  onToggleFavorite: (chordId: string) => void;
  onClose: () => void;
  showLabels: boolean;
  tempoBpm: number;
}

export const ChordDetailModal: React.FC<ChordDetailModalProps> = ({
  chord,
  notation,
  isFavorite,
  onToggleFavorite,
  onClose,
  showLabels,
  tempoBpm,
}) => {
  const [inversionIdx, setInversionIdx] = useState(0);
  const [baseOctave, setBaseOctave] = useState(4);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingMidi, setPlayingMidi] = useState<number | null>(null);

  useBodyScrollLock(true);

  useEffect(() => {
    setInversionIdx(0);
    setPlayingMidi(null);
    setIsPlaying(false);
  }, [chord.id]);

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

  const inversions = useMemo(() => getChordInversions(chord, baseOctave), [chord, baseOctave]);
  const activeInversion = inversions[Math.min(inversionIdx, inversions.length - 1)] ?? inversions[0];

  const highlights: KeyHighlight[] = useMemo(() => {
    return activeInversion.midiNotes.map((midi, i) => ({
      midi,
      role: activeInversion.pitchClasses[i] === chord.rootPc ? 'root' : 'chord',
      label: activeInversion.notes[i],
    }));
  }, [activeInversion, chord.rootPc]);

  const displayNotes = useMemo(
    () => formatNotesDisplay(chord.notes, chord.simpleNotes, notation),
    [chord, notation]
  );

  const handlePlayChord = () => {
    setIsPlaying(true);
    setPlayingMidi(null);
    pianoEngine.playChord(activeInversion.midiNotes, {
      durationSec: 2.0,
      strumMs: 0,
      onComplete: () => setIsPlaying(false),
    });
  };

  const handleArpeggiate = () => {
    setIsPlaying(true);
    pianoEngine.playSequence(activeInversion.midiNotes, {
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
      aria-label={`${chord.name} details`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0b0c12] shadow-2xl">
        {/* Header */}
        <div className="lwk-aurora-bg flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] px-5 py-5 sm:px-7">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center gap-2 text-xs text-zinc-400">
              <span>{chord.family}</span>
              <span aria-hidden="true">·</span>
              <span>{chord.pitchClasses.length} notes</span>
              {activeInversion.index > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-sky-300">{activeInversion.label}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {activeInversion.symbol}
              </h2>
              <span className="text-base text-zinc-300 sm:text-lg">{chord.name}</span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
              {chord.description}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(chord.id)}
              aria-label={isFavorite ? 'Remove from saved chords' : 'Save chord'}
              className={`flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                isFavorite
                  ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                  : 'border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? 'Saved' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chord details"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-7">
          {/* Playback & Inversion Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePlayChord}
                className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-zinc-200 whitespace-nowrap"
              >
                <Volume2 className="h-4 w-4" />
                Play Chord
              </button>
              <button
                type="button"
                onClick={handleArpeggiate}
                className="flex items-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.05] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/[0.1] whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                Arpeggiate
              </button>
              {isPlaying && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white whitespace-nowrap"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">Octave</span>
              <div className="flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5">
                {[2, 3, 4, 5].map((oct) => (
                  <button
                    key={oct}
                    type="button"
                    onClick={() => setBaseOctave(oct)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs tabular-nums transition-colors ${
                      baseOctave === oct ? 'bg-white text-black font-semibold' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    C{oct}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Inversion Selector */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Inversions</span>
              <span className="font-mono text-xs tabular-nums text-zinc-500">
                Bass: {activeInversion.bassNote}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {inversions.map((inv) => {
                const active = inv.index === activeInversion.index;
                return (
                  <button
                    key={inv.index}
                    type="button"
                    onClick={() => {
                      setInversionIdx(inv.index);
                      pianoEngine.playChord(inv.midiNotes, { durationSec: 1.4, strumMs: 0 });
                    }}
                    className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-violet-400/70 bg-violet-500/20 text-white'
                        : 'border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:border-white/20 hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="text-xs font-semibold whitespace-nowrap">{inv.label}</span>
                    <span className="font-mono text-[11px] text-zinc-400">{inv.symbol}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Reusable Piano */}
          <PianoKeyboard
            highlights={highlights}
            playingMidi={playingMidi}
            notation={notation}
            defaultRange={activeInversion.midiNotes.length > 5 ? '4oct' : '3oct'}
            defaultStartOctave={Math.max(1, Math.min(5, baseOctave - 1))}
            height="md"
            showLabels={showLabels}
            showControls
            autoScrollToHighlight
          />

          {/* Structured Musical Anatomy */}
          <div className="grid grid-cols-1 gap-6 border-t border-white/[0.08] pt-5 md:grid-cols-2">
            {/* Formula & Notes Table */}
            <div>
              <h3 className="mb-3 font-display text-sm font-semibold text-white">
                Interval Formula &amp; Constituent Notes
              </h3>
              <div className="overflow-hidden rounded-xl border border-white/[0.08]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-white/[0.03] text-zinc-400">
                      <th className="px-3 py-2 font-medium">Note</th>
                      <th className="px-3 py-2 font-medium">Degree</th>
                      <th className="px-3 py-2 font-medium">Semitones</th>
                      <th className="px-3 py-2 font-medium">Interval Name</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {chord.intervals.map((iv, idx) => (
                      <tr
                        key={`${iv}-${idx}`}
                        className="transition-colors hover:bg-white/[0.03]"
                      >
                        <td className="px-3 py-2 font-display text-sm font-semibold text-white">
                          {displayNotes[idx]}
                          {chord.simpleNotes[idx] !== chord.notes[idx] && notation !== 'both' && (
                            <span className="ml-1.5 font-mono text-[10px] font-normal text-zinc-500">
                              ({chord.simpleNotes[idx]})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-violet-300">
                          {chord.formula[idx]}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-zinc-300">
                          +{iv}
                        </td>
                        <td className="px-3 py-2 text-zinc-400">
                          {semitonesToIntervalName(iv)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Metadata & Equivalents */}
            <div className="space-y-4">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                <h3 className="mb-3 font-display text-sm font-semibold text-white">
                  Chord Specifications
                </h3>
                <dl className="space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-2">
                    <dt className="text-zinc-400">Root Note</dt>
                    <dd className="font-mono font-medium text-white">
                      {chord.rootName}
                      {chord.rootAltName ? ` (${chord.rootAltName})` : ''}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-2">
                    <dt className="text-zinc-400">Formula</dt>
                    <dd className="font-mono text-sky-300">{chord.formula.join(' – ')}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-2">
                    <dt className="text-zinc-400">Semitone Structure</dt>
                    <dd className="font-mono tabular-nums text-teal-300">
                      [{chord.intervals.join(', ')}]
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-2">
                    <dt className="text-zinc-400">Family</dt>
                    <dd className="text-right text-zinc-200">
                      {[chord.family, ...chord.secondaryFamilies].join(' · ')}
                    </dd>
                  </div>
                  {chord.aliases.length > 0 && (
                    <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] pb-2">
                      <dt className="text-zinc-400">Alternative Names</dt>
                      <dd className="text-right font-mono text-zinc-200">
                        {chord.aliases.join(', ')}
                      </dd>
                    </div>
                  )}
                  {chord.enharmonicEquivalent && (
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-zinc-400">Enharmonic Spelling</dt>
                      <dd className="text-right font-mono text-zinc-200">
                        {chord.enharmonicEquivalent.symbol} ({chord.enharmonicEquivalent.notes.join(' – ')})
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-xs text-zinc-400">
                <span className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-teal-400" />
                  Tap any key on the piano to audition individual chord voices.
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex items-center gap-1 font-medium text-white hover:text-violet-300 whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
