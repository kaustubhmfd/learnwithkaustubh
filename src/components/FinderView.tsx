import React, { useMemo, useState } from 'react';
import { Check, Trash2, Volume2 } from 'lucide-react';
import { pianoEngine } from '../audio/pianoEngine';
import {
  findChordsByNotes,
  findScalesByNotes,
  ScaleMatchMode,
  ScaleMatchSort,
} from '../theory/matcher';
import { getSimpleNoteName, midiToOctave, midiToPitchClass } from '../theory/notes';
import {
  ChordInstance,
  KeyHighlight,
  NotationMode,
  PitchClass,
  ScaleInstance,
} from '../theory/types';
import { PianoKeyboard } from './PianoKeyboard';

interface FinderViewProps {
  notation: NotationMode;
  onSelectChord: (chord: ChordInstance) => void;
  onSelectScale: (scale: ScaleInstance) => void;
  showLabels: boolean;
  initialMode?: 'chords' | 'scales';
  onModeChange?: (mode: 'chords' | 'scales') => void;
}

export const FinderView: React.FC<FinderViewProps> = ({
  notation,
  onSelectChord,
  onSelectScale,
  showLabels,
  initialMode = 'chords',
  onModeChange,
}) => {
  const [mode, setMode] = useState<'chords' | 'scales'>(initialMode);

  const handleModeChange = (nextMode: 'chords' | 'scales') => {
    setMode(nextMode);
    onModeChange?.(nextMode);
  };
  const [selectedMidis, setSelectedMidis] = useState<number[]>([60, 64, 67]); // Preloaded with C Major triad for immediate clarity

  // Chord finder options
  const [exactOnly, setExactOnly] = useState(false);
  const [includeInversions, setIncludeInversions] = useState(true);
  const [includeEnharmonics, setIncludeEnharmonics] = useState(true);

  // Scale finder options
  const [scaleMode, setScaleMode] = useState<ScaleMatchMode>('contains');
  const [scaleSort, setScaleSort] = useState<ScaleMatchSort>('match');

  const sortedMidis = useMemo(() => [...selectedMidis].sort((a, b) => a - b), [selectedMidis]);
  const selectedPcs = useMemo(
    () => Array.from(new Set(sortedMidis.map(midiToPitchClass))),
    [sortedMidis]
  );
  const bassPc: PitchClass | null =
    sortedMidis.length > 0 ? midiToPitchClass(sortedMidis[0]) : null;

  const toggleMidi = (midi: number) => {
    setSelectedMidis((prev) =>
      prev.includes(midi) ? prev.filter((m) => m !== midi) : [...prev, midi]
    );
  };

  const highlights: KeyHighlight[] = useMemo(
    () =>
      sortedMidis.map((midi, i) => ({
        midi,
        role: i === 0 ? 'root' : 'selected',
        label: getSimpleNoteName(midiToPitchClass(midi), notation),
      })),
    [sortedMidis, notation]
  );

  const chordMatches = useMemo(
    () =>
      findChordsByNotes(selectedPcs, notation, {
        exactOnly,
        includeInversions,
        includeEnharmonics,
        bassPitchClass: bassPc,
      }),
    [selectedPcs, notation, exactOnly, includeInversions, includeEnharmonics, bassPc]
  );

  const scaleMatches = useMemo(
    () =>
      findScalesByNotes(selectedPcs, notation, {
        mode: scaleMode,
        sortBy: scaleSort,
      }),
    [selectedPcs, notation, scaleMode, scaleSort]
  );

  const loadPreset = (midis: number[]) => {
    setSelectedMidis(midis);
    pianoEngine.playChord(midis, { durationSec: 1.5, strumMs: 20 });
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {mode === 'chords' ? 'Find Chords by Notes' : 'Find Scales by Notes'}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Select notes directly on the piano keyboard below to identify matching{' '}
            {mode === 'chords'
              ? 'chords, inversions, and enharmonic interpretations.'
              : 'scales, modes, and exact or partial pitch collections.'}
          </p>
        </div>

        <div className="flex w-full items-center rounded-xl border border-white/[0.09] bg-[#101219] p-1 sm:w-auto">
          <button
            type="button"
            onClick={() => handleModeChange('chords')}
            className={`flex-1 rounded-lg px-4 py-2 text-center text-xs font-semibold whitespace-nowrap transition-colors sm:flex-initial ${
              mode === 'chords'
                ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Find Chords
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('scales')}
            className={`flex-1 rounded-lg px-4 py-2 text-center text-xs font-semibold whitespace-nowrap transition-colors sm:flex-initial ${
              mode === 'scales'
                ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Find Scales
          </button>
        </div>
      </div>

      {/* Interactive Selection Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0c0d12] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-400">Selected:</span>
          {sortedMidis.length === 0 ? (
            <span className="text-xs italic text-zinc-500">Tap piano keys to start analyzing</span>
          ) : (
            sortedMidis.map((midi, i) => {
              const pc = midiToPitchClass(midi);
              const name = getSimpleNoteName(pc, notation);
              return (
                <button
                  key={midi}
                  type="button"
                  onClick={() => toggleMidi(midi)}
                  title="Click to remove note"
                  className={`flex items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                    i === 0
                      ? 'border-purple-400/50 bg-purple-500/20 text-purple-100 hover:bg-purple-500/30'
                      : 'border-indigo-400/40 bg-indigo-500/20 text-indigo-100 hover:bg-indigo-500/30'
                  }`}
                >
                  {name}
                  <span className="text-[10px] opacity-65">{midiToOctave(midi)}</span>
                  {i === 0 && <span className="ml-0.5 text-[9px] text-purple-300">bass</span>}
                </button>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sortedMidis.length > 0 && (
            <button
              type="button"
              onClick={() => pianoEngine.playChord(sortedMidis, { durationSec: 1.8, strumMs: 22 })}
              className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-zinc-200 whitespace-nowrap"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Play Selection
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedMidis([])}
            disabled={selectedMidis.length === 0}
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10 hover:text-white disabled:opacity-40 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Notes
          </button>
        </div>
      </div>

      {/* Reusable Interactive Piano in Selection Mode */}
      <PianoKeyboard
        highlights={highlights}
        notation={notation}
        defaultRange="3oct"
        defaultStartOctave={3}
        height="md"
        showLabels={showLabels}
        showControls
        selectionMode
        autoScrollToHighlight={false}
        onNotePress={(midi) => toggleMidi(midi)}
      />

      {/* Quick Examples */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-zinc-500">Try example:</span>
        {mode === 'chords' ? (
          <>
            <button
              type="button"
              onClick={() => loadPreset([60, 64, 67])}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-zinc-300 hover:border-white/25 hover:text-white"
            >
              C · E · G (Major)
            </button>
            <button
              type="button"
              onClick={() => loadPreset([64, 67, 72])}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-zinc-300 hover:border-white/25 hover:text-white"
            >
              E · G · C (1st Inv)
            </button>
            <button
              type="button"
              onClick={() => loadPreset([60, 63, 66, 70])}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-zinc-300 hover:border-white/25 hover:text-white"
            >
              C · Eb · Gb · Bb (m7b5)
            </button>
            <button
              type="button"
              onClick={() => loadPreset([57, 60, 64, 67, 71])}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-zinc-300 hover:border-white/25 hover:text-white"
            >
              A · C · E · G · B (Am9)
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => loadPreset([60, 62, 64, 67, 69])}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-zinc-300 hover:border-white/25 hover:text-white"
            >
              C · D · E · G · A (Pentatonic)
            </button>
            <button
              type="button"
              onClick={() => loadPreset([60, 63, 65, 66, 67, 70])}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-zinc-300 hover:border-white/25 hover:text-white"
            >
              C · Eb · F · Gb · G · Bb (Blues)
            </button>
            <button
              type="button"
              onClick={() => loadPreset([62, 64, 65, 69, 71])}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-zinc-300 hover:border-white/25 hover:text-white"
            >
              D · E · F · A · B (Dorian clue)
            </button>
          </>
        )}
      </div>

      {/* Mode-Specific Controls & Results */}
      {mode === 'chords' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              {(
                [
                  {
                    id: 'exact-only',
                    label: 'Exact matches only',
                    checked: exactOnly,
                    onChange: setExactOnly,
                  },
                  {
                    id: 'include-inversions',
                    label: 'Include inversions',
                    checked: includeInversions,
                    onChange: setIncludeInversions,
                  },
                  {
                    id: 'include-enharmonics',
                    label: 'Include enharmonic matches',
                    checked: includeEnharmonics,
                    onChange: setIncludeEnharmonics,
                  },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.id}
                  htmlFor={opt.id}
                  className={`group flex cursor-pointer select-none items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium transition-all duration-150 ${
                    opt.checked
                      ? 'border-violet-400/45 bg-violet-500/[0.12] text-white'
                      : 'border-white/[0.08] bg-[#101219] text-zinc-400 hover:border-white/[0.18] hover:text-zinc-200'
                  }`}
                >
                  <input
                    id={opt.id}
                    type="checkbox"
                    checked={opt.checked}
                    onChange={(e) => opt.onChange(e.target.checked)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-violet-400/70 ${
                      opt.checked
                        ? 'border-violet-400 bg-gradient-to-br from-violet-500 to-indigo-500 text-white shadow-[0_0_10px_rgba(139,92,246,0.35)]'
                        : 'border-white/[0.2] bg-black/40 text-transparent group-hover:border-white/[0.38]'
                    }`}
                  >
                    <Check className="h-3 w-3" strokeWidth={2.8} />
                  </span>
                  <span className="whitespace-nowrap">{opt.label}</span>
                </label>
              ))}
            </div>
            <span className="font-mono text-xs tabular-nums text-zinc-400">
              {chordMatches.length} matches
            </span>
          </div>

          {selectedPcs.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0d12] py-12 text-center text-sm text-zinc-400">
              Click any keys on the piano above to identify matching chords.
            </div>
          ) : chordMatches.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0d12] py-12 text-center">
              <p className="font-display text-base font-semibold text-white">No exact chords found</p>
              <p className="mt-1 text-xs text-zinc-400">
                Disable "Exact matches only" or enable inversions to view close candidates.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {chordMatches.map((m) => (
                <button
                  key={`${m.chord.id}-${m.chord.symbol}-${m.inversionLabel ?? 'root'}`}
                  type="button"
                  onClick={() => onSelectChord(m.chord)}
                  className="group flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0d0e14] p-4 text-left transition-all hover:border-violet-400/50 hover:bg-[#131521]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-display text-2xl font-bold text-white">
                        {m.chord.symbol}
                      </div>
                      <div className="text-xs text-zinc-400">{m.chord.name}</div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          m.matchType === 'exact' ? 'text-teal-300' : 'text-sky-300'
                        }`}
                      >
                        {m.matchType === 'exact' ? 'Exact' : `${m.accuracy}%`}
                      </div>
                      {m.inversionLabel && (
                        <div className="mt-0.5 text-[11px] text-purple-300">
                          {m.inversionLabel}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 border-t border-white/[0.06] pt-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-zinc-200">{m.chord.notes.join(' · ')}</span>
                      <span className="font-mono text-[11px] text-zinc-500">
                        {m.chord.formula.join('-')}
                      </span>
                    </div>
                    {(m.missingPitchClasses.length > 0 || m.extraPitchClasses.length > 0) && (
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                        {m.missingPitchClasses.length > 0 && (
                          <span className="text-amber-300/90">
                            Missing: {m.missingPitchClasses.map((pc) => getSimpleNoteName(pc, notation)).join(', ')}
                          </span>
                        )}
                        {m.extraPitchClasses.length > 0 && (
                          <span className="text-zinc-400">
                            Extra: {m.extraPitchClasses.map((pc) => getSimpleNoteName(pc, notation)).join(', ')}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#101219] p-0.5">
                <button
                  type="button"
                  onClick={() => setScaleMode('exact')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    scaleMode === 'exact' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Exact Match
                </button>
                <button
                  type="button"
                  onClick={() => setScaleMode('contains')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    scaleMode === 'contains' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Contains Selected Notes
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <select
                aria-label="Sort matching scales"
                value={scaleSort}
                onChange={(e) => setScaleSort(e.target.value as ScaleMatchSort)}
                className="h-9 rounded-lg border border-white/[0.09] bg-[#101219] px-3 text-xs text-zinc-200 focus:outline-none"
              >
                <option value="match">Sort: Match Quality</option>
                <option value="name">Sort: Scale Name</option>
                <option value="root">Sort: Root Note</option>
                <option value="family">Sort: Scale Family</option>
              </select>
              <span className="font-mono text-xs tabular-nums text-zinc-400">
                {scaleMatches.length} matches
              </span>
            </div>
          </div>

          {selectedPcs.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0d12] py-12 text-center text-sm text-zinc-400">
              Click notes on the piano above to discover compatible scales.
            </div>
          ) : scaleMatches.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0d12] py-12 text-center">
              <p className="font-display text-base font-semibold text-white">No scales match</p>
              <p className="mt-1 text-xs text-zinc-400">
                Switch to "Contains Selected Notes" to find larger scales holding your selection.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {scaleMatches.map((m) => (
                <button
                  key={m.scale.id}
                  type="button"
                  onClick={() => onSelectScale(m.scale)}
                  className="group flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0d0e14] p-4 text-left transition-all hover:border-teal-400/50 hover:bg-[#131521]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-display text-lg font-bold text-white">
                        {m.scale.name}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {m.scale.family} · {m.scale.noteCount} notes
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                        m.matchType === 'exact' ? 'text-teal-300' : 'text-sky-300'
                      }`}
                    >
                      {m.matchType === 'exact' ? '100% Exact' : `${m.accuracy}%`}
                    </span>
                  </div>

                  <div className="mt-4 space-y-1.5 border-t border-white/[0.06] pt-2.5 text-xs">
                    <div className="font-mono text-zinc-200">{m.scale.notes.join(' · ')}</div>
                    <div className="flex flex-wrap gap-x-3 text-[11px]">
                      <span className="text-teal-300/90">
                        Matched: {m.matchedPitchClasses.length}/{m.scale.noteCount}
                      </span>
                      {m.missingPitchClasses.length > 0 && (
                        <span className="text-zinc-400">
                          Remaining: {m.missingPitchClasses.map((pc) => getSimpleNoteName(pc, notation)).join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
