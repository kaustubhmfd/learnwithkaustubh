import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { pianoEngine } from '../../services/audio/pianoEngine';
import { formatNotesDisplay, semitonesToIntervalName } from '../../theory/notes';
import {
  getDerivedChordsForScale,
  getRelatedModesAndRelative,
  getScaleById,
  getScaleMidiSequence,
} from '../../theory/scales';
import { DerivedChord, NotationMode, PitchClass, ScaleInstance } from '../../types/theory';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { prefersReducedMotion, useModalFocus } from '../../hooks/useModalFocus';
import { PianoKeyboard } from '../piano/PianoKeyboard';

interface ScaleDetailModalProps {
  scale: ScaleInstance;
  notation: NotationMode;
  onSelectScale: (scaleId: string) => void;
  onOpenChord: (chordId: string) => void;
  onClose: () => void;
  showLabels: boolean;
  tempoBpm: number;
  onTempoChange: (bpm: number) => void;
  backLabel?: string;
}

function getDerivedChordMidiNotes(pitchClasses: PitchClass[], baseOctave: number): number[] {
  if (pitchClasses.length === 0) return [];
  const rootMidi = (baseOctave + 1) * 12 + pitchClasses[0];
  const midis = [rootMidi];
  let prev = rootMidi;
  for (let i = 1; i < pitchClasses.length; i++) {
    let next = prev + ((pitchClasses[i] - (prev % 12) + 12) % 12);
    if (next <= prev) next += 12;
    midis.push(next);
    prev = next;
  }
  return midis;
}

export const ScaleDetailModal: React.FC<ScaleDetailModalProps> = ({
  scale,
  notation,
  onSelectScale,
  onOpenChord,
  onClose,
  showLabels,
  tempoBpm,
  onTempoChange,
  backLabel = 'Back to scales',
}) => {
  const [octave, setOctave] = useState(4);
  const [playingMidi, setPlayingMidi] = useState<number | null>(null);
  const [playingChordKey, setPlayingChordKey] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const playTokenRef = useRef(0);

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
    playTokenRef.current += 1;
    pianoEngine.clearSequences();
    setPlayingMidi(null);
    setPlayingChordKey(null);
    setIsPlaying(false);
  }, [scale.id]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      pianoEngine.clearSequences();
    };
  }, []);

  const pitchClassRoles = useMemo(() => {
    const roles: Partial<Record<PitchClass, 'root' | 'scale'>> = {};
    scale.pitchClasses.forEach((pc, idx) => {
      roles[pc] = idx === 0 ? 'root' : 'scale';
    });
    return roles;
  }, [scale]);

  const displayNotes = useMemo(
    () => formatNotesDisplay(scale.notes, scale.simpleNotes, notation),
    [scale, notation]
  );

  const derived = useMemo(() => getDerivedChordsForScale(scale), [scale]);
  const relations = useMemo(
    () => getRelatedModesAndRelative(scale, notation),
    [scale, notation]
  );

  const classicalMelodicMinorDesc = useMemo(() => {
    if (scale.templateId !== 'melodic_minor') return null;
    const natMin = getScaleById(`${scale.rootPc}:natural_minor`, notation);
    return natMin?.descendingNotes ?? null;
  }, [scale.templateId, scale.rootPc, notation]);

  const playDirection = (dir: 'asc' | 'desc' | 'both') => {
    const token = ++playTokenRef.current;
    const seq = getScaleMidiSequence(scale, octave, dir);
    setPlayingChordKey(null);
    setIsPlaying(true);
    pianoEngine.playSequence(seq, {
      bpm: tempoBpm,
      onStep: (midi) => {
        if (playTokenRef.current === token) setPlayingMidi(midi);
      },
      onComplete: () => {
        if (playTokenRef.current === token) {
          setPlayingMidi(null);
          setIsPlaying(false);
        }
      },
    });
  };

  const handleStop = () => {
    playTokenRef.current += 1;
    pianoEngine.stopAll();
    setPlayingMidi(null);
    setPlayingChordKey(null);
    setIsPlaying(false);
  };

  const handleToggleDerivedChord = (ch: DerivedChord, key: string) => {
    if (playingChordKey === key) {
      handleStop();
      return;
    }
    const token = ++playTokenRef.current;
    const midis = getDerivedChordMidiNotes(ch.pitchClasses, octave);
    setPlayingMidi(null);
    setPlayingChordKey(key);
    setIsPlaying(true);
    pianoEngine.playChord(midis, {
      durationSec: 1.6,
      strumMs: 0,
      onComplete: () => {
        if (playTokenRef.current === token) {
          setPlayingChordKey(null);
          setIsPlaying(false);
        }
      },
    });
  };

  const modal = (
    <div
      className={`lwk-modal-backdrop items-end justify-center p-0 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:p-5 md:p-6 ${
        isClosing ? 'lwk-fade-out' : 'lwk-fade-in'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="scale-detail-modal-title"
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
                <span className="text-zinc-300">{scale.family}</span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="tabular-nums">{scale.noteCount} notes</span>
                {scale.mood && (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">
                      ·
                    </span>
                    <span className="text-teal-300">{scale.mood}</span>
                  </>
                )}
              </div>

              <h2
                id="scale-detail-modal-title"
                className="break-words font-display font-bold tracking-tight text-white"
                style={{ fontSize: 'clamp(1.5rem, 4.2vw, 2.35rem)', lineHeight: 1.08 }}
              >
                {scale.name}
              </h2>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={requestClose}
              aria-label="Close scale details"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/[0.14] bg-white/[0.06] text-zinc-200 transition-colors hover:border-white/25 hover:bg-white/[0.14] hover:text-white active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 sm:h-10 sm:w-10 sm:rounded-xl"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="lwk-modal-scroll lwk-safe-px lwk-safe-pb min-h-0 min-w-0 flex-1">
          <div className="lwk-landscape-compact-body space-y-4 px-4 py-4 sm:space-y-6 sm:px-7 sm:py-5">
            {/* Always-visible Scale Description — single source across mobile, tablet, and desktop */}
            {scale.description?.trim() ? (
              <div className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-3 sm:px-4 sm:py-3.5">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                  About This Scale
                </p>
                <p className="block break-words text-[13px] leading-relaxed text-zinc-200 sm:text-sm">
                  {scale.description.trim()}
                </p>
              </div>
            ) : null}

            {/* Scale Tones & Formula Strip */}
            <div className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 sm:p-3.5">
              <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  Scale Tones
                </span>
                <span className="break-words text-right font-mono text-[11px] text-teal-300/95">
                  {scale.formula.join(' · ')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {displayNotes.map((note, idx) => {
                  const isRoot = idx === 0;
                  return (
                    <div
                      key={`${note}-${scale.formula[idx]}-${idx}`}
                      className={`flex min-w-[44px] max-w-[84px] flex-1 flex-col items-center justify-center rounded-lg border px-2 py-2 sm:min-w-[56px] sm:max-w-none sm:flex-initial sm:px-3 ${
                        isRoot
                          ? 'border-teal-400/45 bg-teal-500/16 text-white'
                          : 'border-white/[0.09] bg-[#131520] text-zinc-100'
                      }`}
                    >
                      <span className="font-display text-sm font-bold leading-none sm:text-base">
                        {note}
                      </span>
                      <span
                        className={`mt-1 font-mono text-[10px] leading-none ${
                          isRoot ? 'text-teal-300' : 'text-sky-300/80'
                        }`}
                      >
                        {scale.formula[idx]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Playback, Octave & Tempo Controls */}
            <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
              <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() => playDirection('asc')}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white px-2.5 py-2 text-[12px] font-semibold text-[#060608] shadow-sm transition-colors hover:bg-zinc-200 active:scale-[0.98] whitespace-nowrap sm:min-h-[40px] sm:px-4 sm:text-sm"
                >
                  <ArrowUp className="h-3.5 w-3.5 shrink-0" />
                  <span>Asc<span className="hidden sm:inline">ending</span></span>
                </button>
                <button
                  type="button"
                  onClick={() => playDirection('desc')}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] px-2.5 py-2 text-[12px] font-medium text-white transition-colors hover:bg-white/[0.11] active:scale-[0.98] whitespace-nowrap sm:min-h-[40px] sm:px-4 sm:text-sm"
                >
                  <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                  <span>Desc<span className="hidden sm:inline">ending</span></span>
                </button>
                <button
                  type="button"
                  onClick={() => playDirection('both')}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] px-2.5 py-2 text-[12px] font-medium text-white transition-colors hover:bg-white/[0.11] active:scale-[0.98] whitespace-nowrap sm:min-h-[40px] sm:px-4 sm:text-sm"
                >
                  <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
                  <span>Both</span>
                </button>
                {isPlaying && (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="col-span-3 flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/12 px-3.5 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 whitespace-nowrap sm:col-span-1"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Stop Playback
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                {/* Octave */}
                <div className="flex items-center justify-between gap-2.5 sm:justify-start">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400 sm:text-xs sm:font-medium sm:normal-case sm:tracking-normal">
                    Octave
                  </span>
                  <div className="grid flex-1 grid-cols-4 items-center gap-0.5 rounded-xl border border-white/[0.09] bg-black/35 p-0.5 sm:flex sm:flex-initial">
                    {[2, 3, 4, 5].map((oct) => (
                      <button
                        key={oct}
                        type="button"
                        onClick={() => setOctave(oct)}
                        className={`min-h-[36px] rounded-lg px-2 py-1 font-mono text-xs tabular-nums transition-colors sm:min-h-[32px] sm:px-2.5 ${
                          octave === oct
                            ? 'bg-white font-semibold text-[#060608]'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        C{oct}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tempo Slider */}
                <label className="flex items-center justify-between gap-3 text-xs text-zinc-400 sm:justify-start">
                  <span className="shrink-0 tabular-nums whitespace-nowrap">
                    Tempo: <strong className="font-mono text-zinc-200">{tempoBpm}</strong> BPM
                  </span>
                  <input
                    type="range"
                    min={60}
                    max={200}
                    step={2}
                    value={tempoBpm}
                    onChange={(e) => onTempoChange(Number(e.target.value))}
                    className="h-2 w-full max-w-[160px] cursor-pointer accent-teal-400 sm:w-28"
                  />
                </label>
              </div>
            </div>

            {/* Interactive Reusable Piano */}
            <div className="min-w-0">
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
            </div>

            {/* Structured Musical Anatomy */}
            <div className="grid min-w-0 grid-cols-1 gap-4 border-t border-white/[0.08] pt-4 sm:gap-5 sm:pt-5 lg:grid-cols-2 lg:gap-6">
              {/* Interval Formula & Notes Table — fits cleanly down to 320px */}
              <div className="min-w-0">
                <h3 className="mb-2.5 font-display text-sm font-semibold text-white sm:mb-3">
                  Interval Formula &amp; Notes
                </h3>
                <div className="overflow-hidden rounded-xl border border-white/[0.09] bg-white/[0.015]">
                  <table className="w-full table-fixed text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] bg-white/[0.035] text-[11px] text-zinc-400 sm:text-xs">
                        <th className="w-[22%] px-2.5 py-2.5 font-medium sm:px-3.5">
                          Note
                        </th>
                        <th className="w-[18%] px-2 py-2.5 font-medium sm:px-3">
                          Deg.
                        </th>
                        <th className="w-[16%] px-1.5 py-2.5 font-medium sm:px-3">
                          <span className="sm:hidden">Semi</span>
                          <span className="hidden sm:inline">Semitones</span>
                        </th>
                        <th className="w-[44%] px-2.5 py-2.5 font-medium sm:px-3.5">
                          Interval &amp; Step
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {scale.intervals.map((iv, idx) => (
                        <tr
                          key={`${iv}-${idx}`}
                          className="transition-colors hover:bg-white/[0.03]"
                        >
                          <td className="px-2.5 py-2.5 font-display text-sm font-semibold text-white sm:px-3.5">
                            <span className="inline-flex flex-wrap items-baseline gap-x-1">
                              <span>{displayNotes[idx]}</span>
                              {scale.simpleNotes[idx] !== scale.notes[idx] && notation !== 'both' && (
                                <span className="font-mono text-[10px] font-normal text-zinc-500">
                                  ({scale.simpleNotes[idx]})
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 font-mono text-teal-300 sm:px-3">
                            {scale.formula[idx]}
                          </td>
                          <td className="px-1.5 py-2.5 font-mono tabular-nums text-zinc-300 sm:px-3">
                            +{iv}
                          </td>
                          <td className="px-2.5 py-2.5 text-[11px] leading-snug text-zinc-300 sm:px-3.5 sm:text-xs">
                            <span>{semitonesToIntervalName(iv, scale.formula[idx])}</span>
                            {scale.stepPattern[idx] && (
                              <span className="ml-1.5 rounded border border-white/[0.08] bg-white/[0.04] px-1 py-0.5 font-mono text-[10px] text-sky-300">
                                {scale.stepPattern[idx]}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Scale Specifications & Sequences */}
              <div className="min-w-0 space-y-3.5 sm:space-y-4">
                <div className="rounded-xl border border-white/[0.09] bg-white/[0.025] p-3.5 sm:p-4">
                  <h3 className="mb-3 font-display text-sm font-semibold text-white">
                    Scale Specifications
                  </h3>
                  <dl className="divide-y divide-white/[0.06] text-xs">
                    <div className="flex items-start justify-between gap-3 py-2 first:pt-0">
                      <dt className="shrink-0 text-zinc-400">Root Note</dt>
                      <dd className="text-right font-mono font-semibold text-white">
                        {scale.rootName}
                        {scale.rootAltName ? ` (${scale.rootAltName})` : ''}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3 py-2">
                      <dt className="shrink-0 text-zinc-400">Formula</dt>
                      <dd className="break-words text-right font-mono text-teal-300">
                        {scale.formula.join(' – ')}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3 py-2">
                      <dt className="shrink-0 text-zinc-400">Step Pattern</dt>
                      <dd className="break-words text-right font-mono text-sky-300">
                        {scale.stepPattern.join(' – ')}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3 py-2">
                      <dt className="shrink-0 text-zinc-400">Semitones</dt>
                      <dd className="break-words text-right font-mono tabular-nums text-zinc-200">
                        [{scale.intervals.join(', ')}]
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3 py-2">
                      <dt className="shrink-0 text-zinc-400">Family</dt>
                      <dd className="text-right text-zinc-200">{scale.family}</dd>
                    </div>
                    {scale.mood && (
                      <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                        <dt className="shrink-0 text-zinc-400">Character / Mood</dt>
                        <dd className="break-words text-zinc-200 sm:text-right">{scale.mood}</dd>
                      </div>
                    )}
                    {scale.aliases.length > 0 && (
                      <div className="flex flex-col gap-0.5 py-2 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                        <dt className="shrink-0 text-zinc-400">Alternative Names</dt>
                        <dd className="break-words text-zinc-200 sm:text-right">
                          {scale.aliases.join(', ')}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                {/* Ascending & Descending Sequences */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-400">
                      Ascending
                    </div>
                    <div className="break-words font-mono text-xs leading-relaxed text-zinc-100">
                      {scale.ascendingNotes.join(' → ')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-400">
                      {classicalMelodicMinorDesc ? 'Descending (Jazz Minor)' : 'Descending'}
                    </div>
                    <div className="break-words font-mono text-xs leading-relaxed text-zinc-100">
                      {scale.descendingNotes.join(' → ')}
                    </div>
                  </div>
                </div>

                {classicalMelodicMinorDesc && (
                  <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-3.5">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-200/90">
                      Classical Descending (Natural Minor)
                    </div>
                    <div className="break-words font-mono text-xs leading-relaxed text-amber-100">
                      {classicalMelodicMinorDesc.join(' → ')}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                      In traditional classical theory, Melodic Minor lowers the 6th and 7th degrees when descending, reverting to the Natural Minor scale.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Derived Diatonic / Contained Chords */}
            {(derived.triads.length > 0 || derived.sevenths.length > 0) && (
              <div className="space-y-4 border-t border-white/[0.08] pt-4 sm:space-y-5 sm:pt-5">
                {derived.triads.length > 0 && (
                  <div>
                    <div className="mb-2.5 flex items-center justify-between gap-3 sm:mb-3">
                      <h3 className="font-display text-sm font-semibold text-white">
                        Derived Triads
                      </h3>
                      {playingChordKey?.startsWith('tri-') && (
                        <button
                          type="button"
                          onClick={handleStop}
                          className="flex min-h-[30px] items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/12 px-2.5 py-1 text-[11px] font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 whitespace-nowrap"
                        >
                          <Square className="h-2.5 w-2.5 fill-current" />
                          Stop
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
                      {derived.triads.map((ch) => {
                        const chordKey = `tri-${ch.degreeIndex}`;
                        const isChordPlaying = playingChordKey === chordKey;
                        return (
                          <div
                            key={chordKey}
                            className={`group flex min-w-0 flex-col rounded-xl border p-2.5 transition-all duration-150 ${
                              isChordPlaying
                                ? 'border-sky-400/65 bg-sky-500/14 shadow-[0_0_20px_-6px_rgba(56,189,248,0.45)]'
                                : 'border-white/[0.08] bg-white/[0.03] hover:border-sky-400/45 hover:bg-sky-500/[0.07]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`font-mono text-[11px] leading-none transition-colors ${
                                  isChordPlaying
                                    ? 'text-sky-200'
                                    : 'text-zinc-500 group-hover:text-sky-300'
                                }`}
                              >
                                {ch.degreeNumeral}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleDerivedChord(ch, chordKey)}
                                aria-label={
                                  isChordPlaying
                                    ? `Stop ${ch.symbol} triad`
                                    : `Play ${ch.symbol} triad`
                                }
                                aria-pressed={isChordPlaying}
                                className={`flex h-7 w-7 shrink-0 touch-manipulation items-center justify-center rounded-lg border transition-all duration-150 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                                  isChordPlaying
                                    ? 'border-sky-400/75 bg-sky-500/30 text-white shadow-[0_0_12px_rgba(56,189,248,0.38)]'
                                    : 'border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:border-sky-400/60 hover:bg-sky-500/20 hover:text-white'
                                }`}
                              >
                                {isChordPlaying ? (
                                  <Square className="h-2.5 w-2.5 fill-current" />
                                ) : (
                                  <Volume2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                            {ch.chordTemplateId ? (
                              <button
                                type="button"
                                onClick={() => onOpenChord(`${ch.rootPc}:${ch.chordTemplateId}`)}
                                className="mt-1.5 flex min-w-0 flex-1 flex-col items-start text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 rounded"
                              >
                                <span className="max-w-full truncate font-display text-base font-semibold leading-tight text-white group-hover:text-sky-100">
                                  {ch.symbol}
                                </span>
                                <span className="mt-1 break-words font-mono text-[10px] leading-snug text-zinc-400">
                                  {ch.notes.join(' ')}
                                </span>
                              </button>
                            ) : (
                              <div className="mt-1.5 flex min-w-0 flex-1 flex-col items-start text-left">
                                <span className="max-w-full truncate font-display text-base font-semibold leading-tight text-white">
                                  {ch.symbol}
                                </span>
                                <span className="mt-1 break-words font-mono text-[10px] leading-snug text-zinc-400">
                                  {ch.notes.join(' ')}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {derived.sevenths.length > 0 && (
                  <div>
                    <div className="mb-2.5 flex items-center justify-between gap-3 sm:mb-3">
                      <h3 className="font-display text-sm font-semibold text-white">
                        Derived Seventh Chords
                      </h3>
                      {playingChordKey?.startsWith('sev-') && (
                        <button
                          type="button"
                          onClick={handleStop}
                          className="flex min-h-[30px] items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/12 px-2.5 py-1 text-[11px] font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 whitespace-nowrap"
                        >
                          <Square className="h-2.5 w-2.5 fill-current" />
                          Stop
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
                      {derived.sevenths.map((ch) => {
                        const chordKey = `sev-${ch.degreeIndex}`;
                        const isChordPlaying = playingChordKey === chordKey;
                        return (
                          <div
                            key={chordKey}
                            className={`group flex min-w-0 flex-col rounded-xl border p-2.5 transition-all duration-150 ${
                              isChordPlaying
                                ? 'border-violet-400/65 bg-violet-500/14 shadow-[0_0_20px_-6px_rgba(167,139,250,0.45)]'
                                : 'border-white/[0.08] bg-white/[0.03] hover:border-violet-400/45 hover:bg-violet-500/[0.07]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`font-mono text-[11px] leading-none transition-colors ${
                                  isChordPlaying
                                    ? 'text-violet-200'
                                    : 'text-zinc-500 group-hover:text-violet-300'
                                }`}
                              >
                                {ch.degreeNumeral}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleDerivedChord(ch, chordKey)}
                                aria-label={
                                  isChordPlaying
                                    ? `Stop ${ch.symbol} seventh chord`
                                    : `Play ${ch.symbol} seventh chord`
                                }
                                aria-pressed={isChordPlaying}
                                className={`flex h-7 w-7 shrink-0 touch-manipulation items-center justify-center rounded-lg border transition-all duration-150 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                                  isChordPlaying
                                    ? 'border-violet-400/75 bg-violet-500/30 text-white shadow-[0_0_12px_rgba(167,139,250,0.38)]'
                                    : 'border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:border-violet-400/60 hover:bg-violet-500/20 hover:text-white'
                                }`}
                              >
                                {isChordPlaying ? (
                                  <Square className="h-2.5 w-2.5 fill-current" />
                                ) : (
                                  <Volume2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                            {ch.chordTemplateId ? (
                              <button
                                type="button"
                                onClick={() => onOpenChord(`${ch.rootPc}:${ch.chordTemplateId}`)}
                                className="mt-1.5 flex min-w-0 flex-1 flex-col items-start text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 rounded"
                              >
                                <span className="max-w-full truncate font-display text-base font-semibold leading-tight text-white group-hover:text-violet-100">
                                  {ch.symbol}
                                </span>
                                <span className="mt-1 break-words font-mono text-[10px] leading-snug text-zinc-400">
                                  {ch.notes.join(' ')}
                                </span>
                              </button>
                            ) : (
                              <div className="mt-1.5 flex min-w-0 flex-1 flex-col items-start text-left">
                                <span className="max-w-full truncate font-display text-base font-semibold leading-tight text-white">
                                  {ch.symbol}
                                </span>
                                <span className="mt-1 break-words font-mono text-[10px] leading-snug text-zinc-400">
                                  {ch.notes.join(' ')}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Relative Scales & Related Modes */}
            {(relations.relativeScales.length > 0 || relations.relatedModes.length > 0) && (
              <div className="space-y-4 border-t border-white/[0.08] pt-4 sm:pt-5">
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
                          className="min-h-[40px] rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:border-teal-400/50 hover:bg-teal-500/10"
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
                            className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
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

            {/* Footer Hint & Back */}
            <div className="flex flex-col gap-2 rounded-xl border border-white/[0.09] bg-white/[0.02] px-3.5 py-3 text-xs text-zinc-400 sm:flex-row sm:items-center sm:justify-between sm:px-4">
              <span className="flex items-start gap-2 leading-relaxed sm:items-center">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-400 sm:mt-0" />
                Tap any key on the piano to hear individual scale tones.
              </span>
              <button
                type="button"
                onClick={requestClose}
                className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 font-medium text-white transition-colors hover:bg-white/[0.1] hover:text-teal-200 whitespace-nowrap sm:min-h-[36px] sm:w-auto sm:border-transparent sm:bg-transparent"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
