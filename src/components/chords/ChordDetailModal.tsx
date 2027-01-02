import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Play, Sparkles, Square, Volume2, X } from 'lucide-react';
import { pianoEngine } from '../../services/audio/pianoEngine';
import { getChordInversions } from '../../theory/chords';
import { formatNotesDisplay, semitonesToIntervalName } from '../../theory/notes';
import { ChordInstance, KeyHighlight, NotationMode } from '../../types/theory';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { prefersReducedMotion, useModalFocus } from '../../hooks/useModalFocus';
import { PianoKeyboard } from '../piano/PianoKeyboard';

interface ChordDetailModalProps {
  chord: ChordInstance;
  notation: NotationMode;
  onClose: () => void;
  showLabels: boolean;
  tempoBpm: number;
}

export const ChordDetailModal: React.FC<ChordDetailModalProps> = ({
  chord,
  notation,
  onClose,
  showLabels,
  tempoBpm,
}) => {
  const [inversionIdx, setInversionIdx] = useState(0);
  const [baseOctave, setBaseOctave] = useState(4);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingMidi, setPlayingMidi] = useState<number | null>(null);
  const [isClosing, setIsClosing] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useBodyScrollLock(true);

  const requestClose = useCallback(() => {
    if (isClosing) return;
    pianoEngine.clearSequences();
    if (prefersReducedMotion()) {
      onClose();
      return;
    }
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 180);
  }, [isClosing, onClose]);

  useModalFocus({
    open: true,
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
    onEscape: requestClose,
  });

  useEffect(() => {
    setInversionIdx(0);
    setPlayingMidi(null);
    setIsPlaying(false);
  }, [chord.id]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      pianoEngine.clearSequences();
    };
  }, []);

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

  const modal = (
    <div
      className={`lwk-modal-backdrop items-end justify-center p-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-5 md:p-6 ${
        isClosing ? 'lwk-fade-out' : 'lwk-fade-in'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="chord-detail-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`lwk-sheet-surface flex max-h-[calc(100dvh-max(0.75rem,env(safe-area-inset-top)))] w-full flex-col overflow-hidden rounded-t-[24px] border-b-0 focus:outline-none sm:max-h-[min(92dvh,880px)] sm:w-[min(95vw,66rem)] sm:rounded-2xl sm:border-b 2xl:max-w-[72rem] ${
          isClosing ? 'lwk-modal-out' : 'lwk-modal-in'
        }`}
      >
        {/* Pinned Header */}
        <div className="lwk-aurora-bg lwk-safe-px lwk-landscape-compact-header relative shrink-0 border-b border-white/[0.09]">
          {/* Mobile Bottom-Sheet Grab Handle */}
          <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden" aria-hidden="true">
            <span className="lwk-sheet-handle" />
          </div>

          <div className="flex items-start justify-between gap-3 px-4 pt-2.5 pb-3.5 sm:gap-4 sm:px-7 sm:py-5">
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium tracking-wide text-zinc-400 sm:mb-1.5 sm:text-xs">
                <span className="text-zinc-300">{chord.family}</span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="tabular-nums">{chord.pitchClasses.length} notes</span>
                {chord.isSlash && (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">
                      ·
                    </span>
                    <span className="text-cyan-300">Slash chord</span>
                  </>
                )}
                {activeInversion.index > 0 || chord.isSlash ? (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">
                      ·
                    </span>
                    <span className="text-sky-300">{activeInversion.label}</span>
                  </>
                ) : null}
              </div>

              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 sm:gap-x-3.5">
                <h2
                  id="chord-detail-modal-title"
                  className="break-words font-display font-bold tracking-tight text-white"
                  style={{ fontSize: 'clamp(1.6rem, 4.4vw, 2.5rem)', lineHeight: 1.08 }}
                >
                  {activeInversion.symbol}
                </h2>
                <span className="break-words text-[13px] font-medium text-zinc-300 sm:text-lg">
                  {chord.name}
                </span>
              </div>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={requestClose}
              aria-label="Close chord details"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06] text-zinc-200 transition-colors hover:border-white/25 hover:bg-white/[0.14] hover:text-white active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 sm:h-10 sm:w-10 sm:rounded-xl"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="lwk-modal-scroll lwk-safe-px lwk-safe-pb min-h-0 min-w-0 flex-1">
          <div className="lwk-landscape-compact-body space-y-4 px-4 py-4 sm:space-y-6 sm:px-7 sm:py-5">
          {/* Always-visible Chord Description — single source across mobile, tablet, and desktop */}
          {chord.description?.trim() ? (
            <div className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-3 sm:px-4 sm:py-3.5">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                About This Chord
              </p>
              <p className="block break-words text-[13px] leading-relaxed text-zinc-200 sm:text-sm">
                {chord.description.trim()}
              </p>
            </div>
          ) : null}

          {/* Quick Notes & Degrees Strip — instantly readable on mobile & desktop */}
          <div className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 sm:p-3.5">
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                Chord Tones
              </span>
              <span className="break-words text-right font-mono text-[11px] text-sky-300/95">
                {chord.formula.join(' · ')}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {displayNotes.map((note, idx) => {
                const isRoot = chord.formula[idx] === '1';
                return (
                  <div
                    key={`${note}-${chord.formula[idx]}-${idx}`}
                    className={`flex min-w-[44px] max-w-[84px] flex-1 flex-col items-center justify-center rounded-lg border px-2 py-2 sm:min-w-[56px] sm:max-w-none sm:flex-initial sm:px-3 ${
                      isRoot
                        ? 'border-violet-400/45 bg-violet-500/16 text-white'
                        : 'border-white/[0.09] bg-[#131520] text-zinc-100'
                    }`}
                  >
                    <span className="font-display text-sm font-bold leading-none sm:text-base">
                      {note}
                    </span>
                    <span
                      className={`mt-1 font-mono text-[10px] leading-none ${
                        isRoot ? 'text-violet-300' : 'text-sky-300/80'
                      }`}
                    >
                      {chord.formula[idx]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Playback & Octave Controls */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={handlePlayChord}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#060608] shadow-sm transition-colors hover:bg-zinc-200 active:scale-[0.98] whitespace-nowrap sm:min-h-[40px] sm:text-sm"
              >
                <Volume2 className="h-4 w-4 shrink-0" />
                Play Chord
              </button>
              <button
                type="button"
                onClick={handleArpeggiate}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.05] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.11] active:scale-[0.98] whitespace-nowrap sm:min-h-[40px] sm:text-sm"
              >
                <Play className="h-3.5 w-3.5 shrink-0" />
                Arpeggiate
              </button>
              {isPlaying && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="col-span-2 flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/12 px-3.5 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 whitespace-nowrap sm:col-span-1"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop Playback
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2.5 sm:justify-start">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400 sm:normal-case sm:tracking-normal sm:text-xs sm:font-medium">
                Octave
              </span>
              <div className="grid flex-1 grid-cols-4 items-center gap-0.5 rounded-xl border border-white/[0.09] bg-black/35 p-0.5 sm:flex sm:flex-initial">
                {[2, 3, 4, 5].map((oct) => (
                  <button
                    key={oct}
                    type="button"
                    onClick={() => setBaseOctave(oct)}
                    className={`min-h-[36px] rounded-lg px-2 py-1 font-mono text-xs tabular-nums transition-colors sm:min-h-[32px] sm:px-2.5 ${
                      baseOctave === oct
                        ? 'bg-white font-semibold text-[#060608]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    C{oct}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Inversion Selector */}
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                Voicings &amp; Inversions
              </span>
              <span className="break-words font-mono text-[11px] tabular-nums text-zinc-400 sm:text-xs">
                Bass: <strong className="text-white">{activeInversion.bassNote}</strong>
                <span className="mx-1.5 text-zinc-600">·</span>
                <span className="text-zinc-300">{activeInversion.notes.join(' – ')}</span>
              </span>
            </div>
            <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto pb-1 touch-pan-x sm:flex-wrap sm:overflow-visible sm:pb-0">
              {inversions.map((inv) => {
                const active = inv.index === activeInversion.index;
                return (
                  <button
                    key={`${inv.index}-${inv.bassPc}`}
                    type="button"
                    onClick={() => {
                      setInversionIdx(inv.index);
                      pianoEngine.playChord(inv.midiNotes, { durationSec: 1.4, strumMs: 0 });
                    }}
                    className={`flex min-h-[46px] shrink-0 snap-start flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-violet-400/70 bg-violet-500/20 text-white shadow-[0_0_20px_-10px_rgba(167,139,250,0.85)]'
                        : 'border-white/[0.09] bg-white/[0.03] text-zinc-300 hover:border-white/22 hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="text-xs font-semibold whitespace-nowrap">{inv.label}</span>
                    <span className="font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                      {inv.symbol}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Reusable Piano */}
          <div className="min-w-0">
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
          </div>

          {/* Structured Musical Anatomy */}
          <div className="grid min-w-0 grid-cols-1 gap-4 border-t border-white/[0.08] pt-4 sm:gap-5 sm:pt-5 lg:grid-cols-2 lg:gap-6">
            {/* Formula & Notes Table — fits cleanly down to 320px with no horizontal scroll */}
            <div className="min-w-0">
              <h3 className="mb-2.5 font-display text-sm font-semibold text-white sm:mb-3">
                Interval Formula &amp; Notes
              </h3>
              <div className="overflow-hidden rounded-xl border border-white/[0.09] bg-white/[0.015]">
                <table className="w-full table-fixed text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-white/[0.035] text-[11px] text-zinc-400 sm:text-xs">
                      <th className="w-[24%] px-2.5 py-2.5 font-medium sm:w-[22%] sm:px-3.5">
                        Note
                      </th>
                      <th className="w-[20%] px-2 py-2.5 font-medium sm:w-[18%] sm:px-3">
                        Deg.
                      </th>
                      <th className="w-[18%] px-2 py-2.5 font-medium sm:w-[20%] sm:px-3">
                        <span className="sm:hidden">Semi</span>
                        <span className="hidden sm:inline">Semitones</span>
                      </th>
                      <th className="w-[38%] px-2.5 py-2.5 font-medium sm:w-[40%] sm:px-3.5">
                        <span className="sm:hidden">Interval</span>
                        <span className="hidden sm:inline">Interval Name</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {chord.intervals.map((iv, idx) => (
                      <tr
                        key={`${iv}-${idx}`}
                        className="transition-colors hover:bg-white/[0.03]"
                      >
                        <td className="px-2.5 py-2.5 font-display text-sm font-semibold text-white sm:px-3.5">
                          <span className="inline-flex flex-wrap items-baseline gap-x-1">
                            <span>{displayNotes[idx]}</span>
                            {chord.simpleNotes[idx] !== chord.notes[idx] && notation !== 'both' && (
                              <span className="font-mono text-[10px] font-normal text-zinc-500">
                                ({chord.simpleNotes[idx]})
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 font-mono text-violet-300 sm:px-3">
                          {chord.formula[idx]}
                        </td>
                        <td className="px-2 py-2.5 font-mono tabular-nums text-zinc-300 sm:px-3">
                          +{iv}
                        </td>
                        <td className="px-2.5 py-2.5 text-[11px] leading-snug text-zinc-300 sm:px-3.5 sm:text-xs">
                          {semitonesToIntervalName(iv, chord.formula[idx])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Metadata & Equivalents */}
            <div className="min-w-0 space-y-3.5 sm:space-y-4">
              <div className="rounded-xl border border-white/[0.09] bg-white/[0.025] p-3.5 sm:p-4">
                <h3 className="mb-3 font-display text-sm font-semibold text-white">
                  Chord Specifications
                </h3>
                <dl className="divide-y divide-white/[0.06] text-xs">
                  <div className="flex items-start justify-between gap-3 py-2 first:pt-0">
                    <dt className="shrink-0 text-zinc-400">Root Note</dt>
                    <dd className="text-right font-mono font-semibold text-white">
                      {chord.rootName}
                      {chord.rootAltName ? ` (${chord.rootAltName})` : ''}
                    </dd>
                  </div>
                  {chord.isSlash && (
                    <div className="flex items-start justify-between gap-3 py-2">
                      <dt className="shrink-0 text-zinc-400">Slash Bass</dt>
                      <dd className="text-right font-mono text-cyan-300">
                        {activeInversion.bassNote} (degree {chord.slashBassDegree ?? '—'})
                      </dd>
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-3 py-2">
                    <dt className="shrink-0 text-zinc-400">Formula</dt>
                    <dd className="break-words text-right font-mono text-sky-300">
                      {chord.formula.join(' – ')}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3 py-2">
                    <dt className="shrink-0 text-zinc-400">Semitones</dt>
                    <dd className="break-words text-right font-mono tabular-nums text-teal-300">
                      [{chord.intervals.join(', ')}]
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <dt className="shrink-0 text-zinc-400">Family</dt>
                    <dd className="break-words text-zinc-200 sm:text-right">
                      {[chord.family, ...chord.secondaryFamilies].join(' · ')}
                    </dd>
                  </div>
                  {chord.aliases.length > 0 && (
                    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <dt className="shrink-0 text-zinc-400">Alternative Names</dt>
                      <dd className="break-words font-mono text-zinc-200 sm:text-right">
                        {chord.aliases.join(', ')}
                      </dd>
                    </div>
                  )}
                  {chord.enharmonicEquivalent && (
                    <div className="flex flex-col gap-0.5 py-2 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <dt className="shrink-0 text-zinc-400">Enharmonic Spelling</dt>
                      <dd className="break-words font-mono text-zinc-200 sm:text-right">
                        {chord.enharmonicEquivalent.symbol} (
                        {chord.enharmonicEquivalent.notes.join(' – ')})
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="flex flex-col gap-2 rounded-xl border border-white/[0.09] bg-white/[0.02] px-3.5 py-3 text-xs text-zinc-400 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                <span className="flex items-start gap-2 leading-relaxed sm:items-center">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-400 sm:mt-0" />
                  Tap any key on the piano to audition individual chord voices.
                </span>
                <button
                  type="button"
                  onClick={requestClose}
                  className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 font-medium text-white transition-colors hover:bg-white/[0.1] hover:text-violet-200 whitespace-nowrap sm:min-h-[36px] sm:w-auto sm:border-transparent sm:bg-transparent"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to chords
                </button>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
