import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Database,
  Play,
  RefreshCw,
  Square,
  Trash2,
  UploadCloud,
  Volume2,
} from 'lucide-react';
import { useAppData } from '../contexts/AppDataContext';
import { pianoEngine } from '../services/audio/pianoEngine';
import {
  seedChordTemplatesAsAdmin,
  seedScaleTemplatesAsAdmin,
} from '../services/firebase';
import {
  findChordsByNotes,
  findScalesByNotes,
  ScaleMatchMode,
  ScaleMatchSort,
} from '../theory/matcher';
import { getSimpleNoteName, midiToOctave, midiToPitchClass } from '../theory/notes';
import { getScaleMidiSequence } from '../theory/scales';
import {
  ChordFamily,
  ChordInstance,
  KeyHighlight,
  NotationMode,
  PitchClass,
  ScaleFamily,
  ScaleInstance,
} from '../types/theory';
import { PianoKeyboard } from '../components/piano/PianoKeyboard';

interface FinderViewProps {
  notation: NotationMode;
  onChangeNotation?: (n: NotationMode) => void;
  onSelectChord: (chord: ChordInstance) => void;
  onSelectScale: (scale: ScaleInstance) => void;
  showLabels: boolean;
  tempoBpm?: number;
  initialMode?: 'chords' | 'scales';
  onModeChange?: (mode: 'chords' | 'scales') => void;
}

const CHORD_FAMILY_ACCENTS: Partial<Record<ChordFamily, string>> = {
  Major: 'text-violet-300',
  'Major Seventh': 'text-violet-300',
  Minor: 'text-sky-300',
  'Minor Seventh': 'text-sky-300',
  Dominant: 'text-amber-300',
  'Altered Dominant': 'text-rose-300',
  Diminished: 'text-fuchsia-300',
  'Half-Diminished': 'text-fuchsia-300',
  Augmented: 'text-orange-300',
  Suspended: 'text-teal-300',
  Quartal: 'text-teal-300',
  Jazz: 'text-indigo-300',
  Slash: 'text-cyan-300',
};

const SCALE_FAMILY_ACCENTS: Partial<Record<ScaleFamily, string>> = {
  Major: 'text-teal-300',
  Minor: 'text-sky-300',
  Modes: 'text-violet-300',
  Pentatonic: 'text-emerald-300',
  Blues: 'text-amber-300',
  Symmetrical: 'text-fuchsia-300',
  Bebop: 'text-indigo-300',
  'Exotic & World': 'text-rose-300',
  Jazz: 'text-cyan-300',
};

function formatSyncTime(timestamp: number | null): string | null {
  if (!timestamp) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return null;
  }
}

function getChordPreviewMidis(chord: ChordInstance): number[] {
  const rootMidi = 60 + chord.rootPc;
  const bassOffset = chord.isSlash
    ? chord.intervals.find((iv) => (chord.rootPc + iv) % 12 === chord.bassPc)
    : undefined;
  return chord.intervals.map((iv) => {
    if (bassOffset !== undefined && iv === bassOffset && iv >= 7) {
      return rootMidi + iv - 12;
    }
    return rootMidi + iv;
  });
}

export const FinderView: React.FC<FinderViewProps> = ({
  notation,
  onChangeNotation,
  onSelectChord,
  onSelectScale,
  showLabels,
  tempoBpm = 120,
  initialMode = 'chords',
  onModeChange,
}) => {
  const {
    chordStatus,
    chordError,
    chordOrigin,
    chordTemplateCount,
    chordLastSyncedAt,
    reloadChordCatalog,
    scaleStatus,
    scaleError,
    scaleOrigin,
    scaleTemplateCount,
    scaleLastSyncedAt,
    reloadScaleCatalog,
    theoryVersion,
  } = useAppData();

  const [mode, setMode] = useState<'chords' | 'scales'>(initialMode);
  const [selectedMidis, setSelectedMidis] = useState<number[]>([60, 64, 67]);

  // Chord finder options
  const [exactOnly, setExactOnly] = useState(false);
  const [includeInversions, setIncludeInversions] = useState(true);
  const [includeEnharmonics, setIncludeEnharmonics] = useState(true);

  // Scale finder options
  const [scaleMode, setScaleMode] = useState<ScaleMatchMode>('contains');
  const [scaleSort, setScaleSort] = useState<ScaleMatchSort>('match');

  // Firestore refresh / admin seeding states
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedProgress, setSeedProgress] = useState<string | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);

  // Audio playback state
  const [playingId, setPlayingId] = useState<string | null>(null);
  const playTokenRef = useRef(0);

  const activeStatus = mode === 'chords' ? chordStatus : scaleStatus;
  const activeError = mode === 'chords' ? chordError : scaleError;
  const activeOrigin = mode === 'chords' ? chordOrigin : scaleOrigin;
  const activeLastSynced = mode === 'chords' ? chordLastSyncedAt : scaleLastSyncedAt;
  const syncedLabel = formatSyncTime(activeLastSynced);

  const handleModeChange = (nextMode: 'chords' | 'scales') => {
    setMode(nextMode);
    setSeedError(null);
    setSeedProgress(null);
    onModeChange?.(nextMode);
  };

  const sortedMidis = useMemo(() => [...selectedMidis].sort((a, b) => a - b), [selectedMidis]);
  const selectedPcs = useMemo(
    () => Array.from(new Set(sortedMidis.map(midiToPitchClass))),
    [sortedMidis]
  );
  const bassPc: PitchClass | null =
    sortedMidis.length > 0 ? midiToPitchClass(sortedMidis[0]) : null;

  const toggleMidi = useCallback((midi: number) => {
    setSelectedMidis((prev) =>
      prev.includes(midi) ? prev.filter((m) => m !== midi) : [...prev, midi]
    );
  }, []);

  const highlights: KeyHighlight[] = useMemo(
    () =>
      sortedMidis.map((midi, i) => ({
        midi,
        role: i === 0 ? 'root' : 'selected',
        label: getSimpleNoteName(midiToPitchClass(midi), notation),
      })),
    [sortedMidis, notation]
  );

  const chordMatches = useMemo(() => {
    if (chordStatus !== 'ready') return [];
    return findChordsByNotes(selectedPcs, notation, {
      exactOnly,
      includeInversions,
      includeEnharmonics,
      bassPitchClass: bassPc,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedPcs,
    notation,
    exactOnly,
    includeInversions,
    includeEnharmonics,
    bassPc,
    chordStatus,
    theoryVersion,
  ]);

  const scaleMatches = useMemo(() => {
    if (scaleStatus !== 'ready') return [];
    return findScalesByNotes(selectedPcs, notation, {
      mode: scaleMode,
      sortBy: scaleSort,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPcs, notation, scaleMode, scaleSort, scaleStatus, theoryVersion]);

  const stopAudio = () => {
    playTokenRef.current += 1;
    pianoEngine.stopAll();
    setPlayingId(null);
  };

  const playSelection = () => {
    if (playingId === 'selection') {
      stopAudio();
      return;
    }
    if (sortedMidis.length === 0) return;
    const token = ++playTokenRef.current;
    setPlayingId('selection');
    pianoEngine.playChord(sortedMidis, {
      durationSec: 1.8,
      strumMs: 22,
      onComplete: () => {
        if (playTokenRef.current === token) setPlayingId(null);
      },
    });
  };

  const loadPreset = (midis: number[]) => {
    setSelectedMidis(midis);
    const token = ++playTokenRef.current;
    setPlayingId('selection');
    pianoEngine.playChord(midis, {
      durationSec: 1.5,
      strumMs: 20,
      onComplete: () => {
        if (playTokenRef.current === token) setPlayingId(null);
      },
    });
  };

  const playChordCard = (e: React.MouseEvent, chord: ChordInstance, cardKey: string) => {
    e.stopPropagation();
    if (playingId === cardKey) {
      stopAudio();
      return;
    }
    const token = ++playTokenRef.current;
    setPlayingId(cardKey);
    pianoEngine.playChord(getChordPreviewMidis(chord), {
      durationSec: 1.5,
      strumMs: 0,
      onComplete: () => {
        if (playTokenRef.current === token) setPlayingId(null);
      },
    });
  };

  const playScaleCard = (e: React.MouseEvent, scale: ScaleInstance, cardKey: string) => {
    e.stopPropagation();
    if (playingId === cardKey) {
      stopAudio();
      return;
    }
    const token = ++playTokenRef.current;
    setPlayingId(cardKey);
    const seq = getScaleMidiSequence(scale, 4, 'asc');
    pianoEngine.playSequence(seq, {
      bpm: tempoBpm,
      onComplete: () => {
        if (playTokenRef.current === token) setPlayingId(null);
      },
    });
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      if (mode === 'chords') {
        await reloadChordCatalog(true);
      } else {
        await reloadScaleCatalog(true);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleAdminSeed = async () => {
    setIsSeeding(true);
    setSeedError(null);
    setSeedProgress('Starting verified admin upload…');
    try {
      if (mode === 'chords') {
        const result = await seedChordTemplatesAsAdmin((_stage, message) => {
          setSeedProgress(message);
        });
        setSeedProgress(
          `Uploaded ${result.uploaded} · Verified ${result.verified}/${result.expected} in Firestore. Reloading…`
        );
        await reloadChordCatalog(true);
      } else {
        const result = await seedScaleTemplatesAsAdmin((_stage, message) => {
          setSeedProgress(message);
        });
        setSeedProgress(
          `Uploaded ${result.uploaded} · Verified ${result.verified}/${result.expected} in Firestore. Reloading…`
        );
        await reloadScaleCatalog(true);
      }
      setSeedProgress(null);
    } catch (err) {
      setSeedProgress(null);
      setSeedError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <h1
            className="font-display font-bold tracking-tight text-white"
            style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.25rem)', lineHeight: 1.15 }}
          >
            {mode === 'chords' ? 'Find Chords by Notes' : 'Find Scales by Notes'}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
            {activeStatus === 'ready' ? (
              mode === 'chords' ? (
                <>
                  Select keys on the piano to match across{' '}
                  <span className="font-medium text-zinc-200 tabular-nums">
                    {chordTemplateCount}
                  </span>{' '}
                  verified chord formulas, inversions, and enharmonic spellings.
                </>
              ) : (
                <>
                  Select keys on the piano to match across{' '}
                  <span className="font-medium text-zinc-200 tabular-nums">
                    {scaleTemplateCount}
                  </span>{' '}
                  verified scales, modes, and exact or partial collections.
                </>
              )
            ) : activeStatus === 'loading' ? (
              `Loading verified ${mode === 'chords' ? 'chords' : 'scales'} from Firebase Firestore…`
            ) : (
              'Powered by Firebase Firestore as the single source of truth.'
            )}
          </p>
        </div>

        {/* Balanced Controls Bar: stacked on mobile, single clean row on tablet & desktop */}
        <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:flex-nowrap sm:items-center sm:justify-between sm:gap-3 xl:w-auto xl:justify-end">
          <div className="flex w-full items-center gap-2 sm:w-auto">
            {onChangeNotation && (
              <div
                className="flex h-11 min-w-0 flex-1 items-center rounded-xl border border-white/[0.09] bg-[#101219] p-1 sm:h-10 sm:flex-initial"
                role="group"
                aria-label="Accidental notation"
              >
                {(
                  [
                    { id: 'sharp', label: 'Sharp (#)' },
                    { id: 'flat', label: 'Flat (♭)' },
                    { id: 'both', label: 'Both' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeNotation(opt.id)}
                    className={`flex h-full flex-1 items-center justify-center rounded-lg px-2 text-[11px] font-medium whitespace-nowrap transition-colors sm:flex-initial sm:px-3 sm:text-xs ${
                      notation === opt.id
                        ? 'bg-white text-black shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing || activeStatus === 'loading'}
              title={
                syncedLabel
                  ? `Refresh ${mode} from Firestore (last synced ${syncedLabel}${activeOrigin === 'cache' ? ', cached' : ''})`
                  : `Refresh ${mode} from Firestore`
              }
              aria-label={`Refresh ${mode} from Firestore`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#101219] text-zinc-300 transition-colors hover:border-white/25 hover:bg-white/[0.06] hover:text-white disabled:opacity-45 sm:h-10 sm:w-10"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  isRefreshing
                    ? mode === 'chords'
                      ? 'animate-spin text-violet-300'
                      : 'animate-spin text-teal-300'
                    : ''
                }`}
              />
            </button>
          </div>

          <div
            className="flex h-11 w-full items-center rounded-xl border border-white/[0.09] bg-[#101219] p-1 sm:h-10 sm:w-auto sm:shrink-0"
            role="tablist"
            aria-label="Finder mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'chords'}
              onClick={() => handleModeChange('chords')}
              className={`flex h-full flex-1 items-center justify-center rounded-lg px-4 text-center text-xs font-semibold whitespace-nowrap transition-colors sm:flex-initial sm:px-4 ${
                mode === 'chords'
                  ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Find Chords
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'scales'}
              onClick={() => handleModeChange('scales')}
              className={`flex h-full flex-1 items-center justify-center rounded-lg px-4 text-center text-xs font-semibold whitespace-nowrap transition-colors sm:flex-initial sm:px-4 ${
                mode === 'scales'
                  ? 'bg-gradient-to-r from-blue-600 to-teal-500 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Find Scales
            </button>
          </div>
        </div>
      </div>

      {/* Soft Warning Banner when serving cached Firestore data during refresh failure */}
      {activeStatus === 'ready' && activeError && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-amber-400/30 bg-amber-500/[0.07] px-4 py-3 text-xs text-amber-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2 leading-relaxed">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>
              {activeError} Showing your last cached Firestore snapshot
              {syncedLabel ? ` from ${syncedLabel}` : ''}.
            </span>
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-[36px] shrink-0 rounded-lg border border-amber-300/35 bg-amber-400/10 px-3 py-1.5 font-medium text-amber-100 hover:bg-amber-400/20 whitespace-nowrap"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* Interactive Selection Bar */}
      <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-400">Selected:</span>
          {sortedMidis.length === 0 ? (
            <span className="text-xs italic text-zinc-500">
              Tap piano keys below to start analyzing
            </span>
          ) : (
            sortedMidis.map((midi, i) => {
              const pc = midiToPitchClass(midi);
              const name = getSimpleNoteName(pc, notation);
              return (
                <button
                  key={midi}
                  type="button"
                  onClick={() => toggleMidi(midi)}
                  title="Tap to remove note"
                  className={`flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition-colors active:scale-95 ${
                    i === 0
                      ? mode === 'chords'
                        ? 'border-violet-400/50 bg-violet-500/20 text-violet-100 hover:bg-violet-500/30'
                        : 'border-teal-400/50 bg-teal-500/20 text-teal-100 hover:bg-teal-500/30'
                      : 'border-white/[0.12] bg-white/[0.05] text-zinc-100 hover:bg-white/[0.11]'
                  }`}
                >
                  <span>{name}</span>
                  <span className="text-[10px] opacity-65">{midiToOctave(midi)}</span>
                  {i === 0 && (
                    <span
                      className={`ml-0.5 text-[9px] uppercase tracking-wider ${
                        mode === 'chords' ? 'text-violet-300' : 'text-teal-300'
                      }`}
                    >
                      bass
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          {sortedMidis.length > 0 && (
            <button
              type="button"
              onClick={playSelection}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200 active:scale-[0.98] whitespace-nowrap sm:min-h-[38px]"
            >
              {playingId === 'selection' ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  Stop
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Play Selection
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopAudio();
              setSelectedMidis([]);
            }}
            disabled={selectedMidis.length === 0}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 whitespace-nowrap sm:min-h-[38px] ${
              sortedMidis.length === 0 ? 'col-span-2' : ''
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Notes
          </button>
        </div>
      </div>

      {/* Reusable Interactive Piano in Selection Mode */}
      <div className="min-w-0">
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
          onNotePress={toggleMidi}
        />
      </div>

      {/* Quick Examples */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs sm:gap-2">
        <span className="mr-0.5 text-zinc-500">Try example:</span>
        {mode === 'chords' ? (
          <>
            {[
              { label: 'C · E · G (Major)', midis: [60, 64, 67] },
              { label: 'E · G · C (1st Inv)', midis: [64, 67, 72] },
              { label: 'C · Eb · Gb · Bb (m7b5)', midis: [60, 63, 66, 70] },
              { label: 'A · C · E · G · B (Am9)', midis: [57, 60, 64, 67, 71] },
            ].map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => loadPreset(ex.midis)}
                className="min-h-[34px] rounded-lg border border-white/[0.08] bg-[#0e1017] px-2.5 py-1 text-zinc-300 transition-colors hover:border-violet-400/45 hover:bg-violet-500/10 hover:text-white active:scale-[0.98]"
              >
                {ex.label}
              </button>
            ))}
          </>
        ) : (
          <>
            {[
              { label: 'C · D · E · G · A (Pentatonic)', midis: [60, 62, 64, 67, 69] },
              { label: 'C · Eb · F · Gb · G · Bb (Blues)', midis: [60, 63, 65, 66, 67, 70] },
              { label: 'D · E · F · A · B (Dorian clue)', midis: [62, 64, 65, 69, 71] },
              { label: 'C · D · E · F · F# · G · A · B', midis: [60, 62, 64, 65, 66, 67, 69, 71] },
            ].map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => loadPreset(ex.midis)}
                className="min-h-[34px] rounded-lg border border-white/[0.08] bg-[#0e1017] px-2.5 py-1 text-zinc-300 transition-colors hover:border-teal-400/45 hover:bg-teal-500/10 hover:text-white active:scale-[0.98]"
              >
                {ex.label}
              </button>
            ))}
          </>
        )}
      </div>

      {/* Mode-Specific Controls */}
      {mode === 'chords' ? (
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
                className={`group flex min-h-[42px] cursor-pointer select-none items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all duration-150 sm:min-h-[38px] ${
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
          {chordStatus === 'ready' && (
            <span className="font-mono text-xs tabular-nums text-zinc-400">
              {chordMatches.length} matches
            </span>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div
            className="flex flex-wrap items-center rounded-xl border border-white/[0.09] bg-[#101219] p-1"
            role="group"
            aria-label="Scale match mode"
          >
            {(
              [
                { id: 'exact', label: 'Exact Match' },
                { id: 'contains', label: 'Contains Notes' },
                { id: 'partial', label: 'Close Matches' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScaleMode(opt.id)}
                className={`min-h-[36px] flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px] sm:flex-initial sm:px-3 ${
                  scaleMode === opt.id
                    ? 'bg-white text-black shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-start">
            <select
              aria-label="Sort matching scales"
              value={scaleSort}
              onChange={(e) => setScaleSort(e.target.value as ScaleMatchSort)}
              className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.09] bg-[#101219] px-3 text-xs text-zinc-200 focus:border-teal-400/60 focus:outline-none sm:h-9 sm:flex-initial"
            >
              <option value="match">Sort: Match Quality</option>
              <option value="name">Sort: Scale Name</option>
              <option value="root">Sort: Root Note</option>
              <option value="family">Sort: Scale Family</option>
            </select>
            {scaleStatus === 'ready' && (
              <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-400">
                {scaleMatches.length} matches
              </span>
            )}
          </div>
        </div>
      )}

      {/* Results Area: Loading / Error / Empty Firestore / Matches */}
      {activeStatus === 'loading' ? (
        <div
          aria-busy="true"
          aria-label={`Loading ${mode} from Firestore`}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 9 }).map((_, i) => (
            <div
              key={i}
              className="flex min-h-[148px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0d0e14] p-4 animate-pulse"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="h-6 w-28 rounded-md bg-white/[0.08]" />
                  <div className="h-3.5 w-36 rounded bg-white/[0.05]" />
                </div>
                <div className="h-9 w-9 rounded-lg bg-white/[0.06]" />
              </div>
              <div className="space-y-2.5 border-t border-white/[0.05] pt-3">
                <div className="h-3 w-full rounded bg-white/[0.05]" />
                <div className="h-4 w-2/3 rounded bg-white/[0.06]" />
              </div>
            </div>
          ))}
        </div>
      ) : activeStatus === 'error' ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-400/25 bg-[#0e0c12] px-6 py-14 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/10 text-rose-300">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-white">
            {mode === 'chords' ? 'Chord Matching Unavailable' : 'Scale Matching Unavailable'}
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
            {activeError ??
              `Unable to load ${mode} from Firebase Firestore right now.`}{' '}
            No offline fallback is shown so results always reflect verified Firestore records.
          </p>
          <button
            type="button"
            onClick={handleRefresh}
            className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200 sm:min-h-[42px] sm:w-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Retry Firestore Connection
          </button>
        </div>
      ) : activeStatus === 'empty' ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.1] bg-[#0c0d12] px-6 py-14 text-center">
          <div
            className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl border ${
              mode === 'chords'
                ? 'border-violet-400/30 bg-violet-500/10 text-violet-300'
                : 'border-teal-400/30 bg-teal-500/10 text-teal-300'
            }`}
          >
            <Database className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-white">
            {mode === 'chords'
              ? 'Chord Database Not Populated Yet'
              : 'Scale Database Not Populated Yet'}
          </h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-400">
            Find by Notes reads exclusively from the Firebase Firestore{' '}
            <span className="font-mono text-xs text-zinc-200">
              {mode === 'chords' ? 'chord_templates' : 'scale_templates'}
            </span>{' '}
            collection, which currently has no records. Sign in as the verified admin to
            populate it.
          </p>

          {seedProgress && (
            <p
              role="status"
              className="mt-4 max-w-lg rounded-lg border border-sky-400/30 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-100"
            >
              {seedProgress}
            </p>
          )}

          {seedError && (
            <p
              role="alert"
              className="mt-4 max-w-lg rounded-lg border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs leading-relaxed text-rose-100"
            >
              {seedError}
            </p>
          )}

          <div className="mt-5 flex w-full flex-col items-stretch justify-center gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              disabled={isSeeding || isRefreshing}
              onClick={handleAdminSeed}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200 disabled:opacity-55 sm:w-auto"
            >
              <UploadCloud className={`h-4 w-4 ${isSeeding ? 'animate-pulse' : ''}`} />
              {isSeeding
                ? 'Seeding Firestore…'
                : mode === 'chords'
                ? 'Sign in with Google & Seed Chords (116)'
                : 'Sign in with Google & Seed Scales (62)'}
            </button>
            <button
              type="button"
              disabled={isSeeding || isRefreshing}
              onClick={handleRefresh}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white disabled:opacity-55 sm:w-auto"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Check Firestore Again
            </button>
          </div>
          <p className="mt-4 max-w-md text-[11px] leading-relaxed text-zinc-500">
            Admin writes are enforced by Firestore security rules (verified account:{' '}
            <span className="font-mono text-zinc-400">kaustubh.mfd@gmail.com</span>).
          </p>
        </div>
      ) : mode === 'chords' ? (
        selectedPcs.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] px-6 py-14 text-center text-sm text-zinc-400">
            Tap any keys on the piano above to identify matching chords.
          </div>
        ) : chordMatches.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] px-6 py-14 text-center">
            <p className="font-display text-lg font-semibold text-white">No exact chords found</p>
            <p className="mt-1.5 text-sm text-zinc-400">
              Disable &ldquo;Exact matches only&rdquo; or enable inversions to view close candidates.
            </p>
          </div>
        ) : (
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {chordMatches.map((m) => {
              const cardKey = `chord-${m.chord.id}-${m.chord.symbol}-${m.inversionLabel ?? 'root'}`;
              const isPlaying = playingId === cardKey;
              const familyColor = CHORD_FAMILY_ACCENTS[m.chord.family] ?? 'text-zinc-400';

              return (
                <div
                  key={cardKey}
                  className={`group flex min-w-0 flex-col justify-between rounded-2xl border p-4 transition-all duration-150 ${
                    isPlaying
                      ? 'border-violet-400/60 bg-[#141724] shadow-[0_0_24px_-4px_rgba(139,92,246,0.28)]'
                      : 'border-white/[0.08] bg-[#0d0f16] hover:border-violet-400/45 hover:bg-[#131622]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectChord(m.chord)}
                      className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 rounded"
                    >
                      <div
                        className={`break-words font-display font-bold tracking-tight transition-colors ${
                          isPlaying
                            ? 'text-violet-100'
                            : 'text-white group-hover:text-violet-100'
                        }`}
                        style={{ fontSize: 'clamp(1.3rem, 1.8vw, 1.55rem)', lineHeight: 1.15 }}
                      >
                        {m.chord.symbol}
                      </div>
                      <div className="mt-1 line-clamp-2 text-xs leading-snug text-zinc-400">
                        {m.chord.name}
                      </div>
                    </button>

                    <div className="shrink-0 text-right">
                      <div
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          m.matchType === 'exact' ? 'text-teal-300' : 'text-sky-300'
                        }`}
                      >
                        {m.matchType === 'exact' ? 'Exact' : `${m.accuracy}%`}
                      </div>
                      {m.inversionLabel && (
                        <div className="mt-0.5 text-[10px] font-medium text-violet-300 whitespace-nowrap">
                          {m.inversionLabel}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex min-w-0 items-center justify-between gap-3 border-t border-white/[0.06] pt-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectChord(m.chord)}
                      className="flex min-w-0 flex-1 flex-col gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 rounded"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                        <span className={`font-medium ${familyColor}`}>{m.chord.family}</span>
                        <span className="text-zinc-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-sky-300/95">
                          {m.chord.formula.join(' – ')}
                        </span>
                        {m.isEnharmonicMatch && (
                          <>
                            <span className="text-zinc-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-zinc-400">Enharmonic</span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {m.chord.notes.map((n, idx) => (
                          <span
                            key={`${n}-${idx}`}
                            className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] leading-none ${
                              idx === 0
                                ? 'border-violet-400/35 bg-violet-500/15 font-semibold text-violet-100'
                                : 'border-white/[0.07] bg-white/[0.03] text-zinc-200'
                            }`}
                          >
                            {n}
                          </span>
                        ))}
                      </div>

                      {(m.missingPitchClasses.length > 0 || m.extraPitchClasses.length > 0) && (
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                          {m.missingPitchClasses.length > 0 && (
                            <span className="text-amber-300/90">
                              Missing:{' '}
                              {m.missingPitchClasses
                                .map((pc) => getSimpleNoteName(pc, notation))
                                .join(', ')}
                            </span>
                          )}
                          {m.extraPitchClasses.length > 0 && (
                            <span className="text-rose-300/85">
                              Extra:{' '}
                              {m.extraPitchClasses
                                .map((pc) => getSimpleNoteName(pc, notation))
                                .join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => playChordCard(e, m.chord, cardKey)}
                      aria-label={isPlaying ? `Stop ${m.chord.name}` : `Play ${m.chord.name}`}
                      aria-pressed={isPlaying}
                      className={`flex h-9 w-9 shrink-0 touch-manipulation items-center justify-center rounded-xl border transition-all duration-150 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                        isPlaying
                          ? 'border-violet-400/75 bg-violet-500/30 text-white shadow-[0_0_16px_rgba(139,92,246,0.38)]'
                          : 'border-white/[0.09] bg-white/[0.03] text-zinc-300 hover:border-violet-400/60 hover:bg-violet-500/20 hover:text-white'
                      }`}
                    >
                      {isPlaying ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : selectedPcs.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] px-6 py-14 text-center text-sm text-zinc-400">
          Tap notes on the piano above to discover compatible scales.
        </div>
      ) : scaleMatches.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] px-6 py-14 text-center">
          <p className="font-display text-lg font-semibold text-white">No scales match</p>
          <p className="mt-1.5 text-sm text-zinc-400">
            {scaleMode === 'exact'
              ? 'Switch to "Contains Notes" or "Close Matches" to discover compatible scales.'
              : 'Switch to "Close Matches" to see scales that allow passing or outside notes.'}
          </p>
        </div>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {scaleMatches.map((m) => {
            const cardKey = `scale-${m.scale.id}`;
            const isPlaying = playingId === cardKey;
            const familyColor = SCALE_FAMILY_ACCENTS[m.scale.family] ?? 'text-zinc-400';

            return (
              <div
                key={cardKey}
                className={`group flex min-w-0 flex-col justify-between rounded-2xl border p-4 transition-all duration-150 ${
                  isPlaying
                    ? 'border-teal-400/60 bg-[#121820] shadow-[0_0_24px_-4px_rgba(20,184,166,0.28)]'
                    : 'border-white/[0.08] bg-[#0d0f16] hover:border-teal-400/45 hover:bg-[#121820]'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectScale(m.scale)}
                    className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 rounded"
                  >
                    <div
                      className={`break-words font-display font-bold tracking-tight transition-colors ${
                        isPlaying
                          ? 'text-teal-100'
                          : 'text-white group-hover:text-teal-100'
                      }`}
                      style={{ fontSize: 'clamp(1.08rem, 1.45vw, 1.25rem)', lineHeight: 1.2 }}
                    >
                      {m.scale.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                      <span className={`font-medium ${familyColor}`}>{m.scale.family}</span>
                      <span className="text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-zinc-500 tabular-nums">
                        {m.scale.noteCount} notes
                      </span>
                    </div>
                  </button>

                  <span
                    className={`shrink-0 pt-0.5 font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                      m.matchType === 'exact'
                        ? 'text-teal-300'
                        : m.matchType === 'contains'
                        ? 'text-sky-300'
                        : 'text-amber-300'
                    }`}
                  >
                    {m.matchType === 'exact' ? 'Exact' : `${m.accuracy}%`}
                  </span>
                </div>

                <div className="mt-3 flex min-w-0 items-center justify-between gap-3 border-t border-white/[0.06] pt-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectScale(m.scale)}
                    className="flex min-w-0 flex-1 flex-col gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 rounded"
                  >
                    <div className="flex flex-wrap items-center gap-1">
                      {m.scale.notes.map((n, idx) => (
                        <span
                          key={`${n}-${idx}`}
                          className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] leading-none ${
                            idx === 0
                              ? 'border-teal-400/35 bg-teal-500/15 font-semibold text-teal-100'
                              : 'border-white/[0.07] bg-white/[0.03] text-zinc-200'
                          }`}
                        >
                          {n}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                      <span className="text-teal-300/90 tabular-nums">
                        Matched: {m.matchedPitchClasses.length}/{m.scale.noteCount}
                      </span>
                      {m.missingPitchClasses.length > 0 && (
                        <span className="text-zinc-400">
                          Remaining:{' '}
                          {m.missingPitchClasses
                            .map((pc) => getSimpleNoteName(pc, notation))
                            .join(', ')}
                        </span>
                      )}
                      {m.extraPitchClasses.length > 0 && (
                        <span className="text-rose-300/85">
                          Extra:{' '}
                          {m.extraPitchClasses
                            .map((pc) => getSimpleNoteName(pc, notation))
                            .join(', ')}
                        </span>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => playScaleCard(e, m.scale, cardKey)}
                    aria-label={isPlaying ? `Stop ${m.scale.name}` : `Play ${m.scale.name}`}
                    aria-pressed={isPlaying}
                    className={`flex h-9 w-9 shrink-0 touch-manipulation items-center justify-center rounded-xl border transition-all duration-150 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/70 ${
                      isPlaying
                        ? 'border-teal-400/75 bg-teal-500/30 text-white shadow-[0_0_16px_rgba(20,184,166,0.38)]'
                        : 'border-white/[0.09] bg-white/[0.03] text-zinc-300 hover:border-teal-400/60 hover:bg-teal-500/20 hover:text-white'
                    }`}
                  >
                    {isPlaying ? (
                      <Square className="h-3 w-3 fill-current" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
