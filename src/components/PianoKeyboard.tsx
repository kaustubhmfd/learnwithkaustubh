import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { pianoEngine } from '../audio/pianoEngine';
import {
  FLAT_NAMES,
  isBlackKeyPc,
  midiToOctave,
  midiToPitchClass,
  SHARP_NAMES,
} from '../theory/notes';
import { KeyHighlight, NotationMode, PitchClass } from '../theory/types';

export interface PianoKeyboardProps {
  /** Exact MIDI note highlights (e.g. chord inversions or playback cursor) */
  highlights?: KeyHighlight[];
  /** Pitch-class highlights applied across visible octaves (e.g. scales or selected finder notes) */
  pitchClassRoles?: Partial<Record<PitchClass, 'root' | 'chord' | 'scale' | 'selected'>>;
  /** Currently playing MIDI note (e.g. during scale/arpeggio playback) */
  playingMidi?: number | null;
  /** Notation preference for key labels */
  notation: NotationMode;
  /** Optional starting MIDI (overrides range selector when controlled) */
  minMidi?: number;
  /** Optional ending MIDI (default C8=108 when full 88-key) */
  maxMidi?: number;
  /** Enable full A0-C8 scrollable range controls */
  showControls?: boolean;
  /** Enable range selector presets (2 Oct, 3 Oct, 4 Oct, 88 Keys) */
  defaultRange?: '2oct' | '3oct' | '4oct' | '88';
  /** Start octave for focused ranges (1..6) */
  defaultStartOctave?: number;
  /** Visual height density */
  height?: 'sm' | 'md' | 'lg';
  /** Show note names on keys */
  showLabels?: boolean;
  /** Show computer keyboard key hints */
  showKeyHints?: boolean;
  /** Enable computer keyboard input */
  enableComputerKeyboard?: boolean;
  /** Velocity (0.2 - 1.0) */
  velocity?: number;
  /** Called when a user clicks/taps a piano key */
  onNotePress?: (midi: number, pc: PitchClass) => void;
  /** Called when a user releases a piano key */
  onNoteRelease?: (midi: number, pc: PitchClass) => void;
  /** Mute audio (for silent selection if desired) */
  silent?: boolean;
  /** Auto-scroll so highlighted notes are centered on mount/change */
  autoScrollToHighlight?: boolean;
  /** Selection mode highlights clicked keys cleanly as toggleable */
  selectionMode?: boolean;
}

const COMPUTER_KEY_MAP: Readonly<Record<string, number>> = {
  a: 0, // C
  w: 1, // C#
  s: 2, // D
  e: 3, // D#
  d: 4, // E
  f: 5, // F
  t: 6, // F#
  g: 7, // G
  y: 8, // G#
  h: 9, // A
  u: 10, // A#
  j: 11, // B
  k: 12, // C+1
  o: 13, // C#+1
  l: 14, // D+1
  p: 15, // D#+1
  ';': 16, // E+1
  "'": 17, // F+1
};

const MIDI_TO_KEY_HINT: Record<number, string> = {};
Object.entries(COMPUTER_KEY_MAP).forEach(([key, offset]) => {
  MIDI_TO_KEY_HINT[offset] = key.toUpperCase();
});

const ROLE_STYLES: Record<
  KeyHighlight['role'],
  { whiteBg: string; blackBg: string; badge: string; labelText: string }
> = {
  root: {
    whiteBg: 'linear-gradient(180deg, #9333ea 0%, #a855f7 68%, #7e22ce 100%)',
    blackBg: 'linear-gradient(180deg, #c084fc 0%, #9333ea 55%, #581c87 100%)',
    badge: 'bg-purple-950/65 text-white border border-purple-200/40',
    labelText: 'text-white',
  },
  chord: {
    whiteBg: 'linear-gradient(180deg, #0284c7 0%, #38bdf8 72%, #0369a1 100%)',
    blackBg: 'linear-gradient(180deg, #7dd3fc 0%, #0284c7 55%, #0c4a6e 100%)',
    badge: 'bg-sky-950/65 text-white border border-sky-200/40',
    labelText: 'text-white',
  },
  scale: {
    whiteBg: 'linear-gradient(180deg, #0d9488 0%, #2dd4bf 75%, #0f766e 100%)',
    blackBg: 'linear-gradient(180deg, #5eead4 0%, #0d9488 55%, #115e59 100%)',
    badge: 'bg-teal-950/65 text-white border border-teal-200/40',
    labelText: 'text-white',
  },
  selected: {
    whiteBg: 'linear-gradient(180deg, #4f46e5 0%, #818cf8 74%, #3730a3 100%)',
    blackBg: 'linear-gradient(180deg, #a5b4fc 0%, #4f46e5 55%, #312e81 100%)',
    badge: 'bg-indigo-950/65 text-white border border-indigo-200/40',
    labelText: 'text-white',
  },
  playing: {
    whiteBg: 'linear-gradient(180deg, #22d3ee 0%, #a855f7 100%)',
    blackBg: 'linear-gradient(180deg, #67e8f9 0%, #9333ea 100%)',
    badge: 'bg-black/60 text-white border border-white/50',
    labelText: 'text-white',
  },
};

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  highlights = [],
  pitchClassRoles,
  playingMidi = null,
  notation,
  minMidi,
  maxMidi,
  showControls = true,
  defaultRange = '3oct',
  defaultStartOctave = 3,
  height = 'md',
  showLabels = true,
  showKeyHints = false,
  enableComputerKeyboard = true,
  velocity = 0.78,
  onNotePress,
  onNoteRelease,
  silent = false,
  autoScrollToHighlight = true,
  selectionMode = false,
}) => {
  const [range, setRange] = useState<'2oct' | '3oct' | '4oct' | '88'>(defaultRange);
  const [startOctave, setStartOctave] = useState<number>(defaultStartOctave);
  const [pressedMidis, setPressedMidis] = useState<Set<number>>(new Set());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const activePointerNotesRef = useRef<Map<number, number>>(new Map());
  const heldKeyboardKeysRef = useRef<Map<string, number>>(new Map());

  const [computedMin, computedMax] = useMemo(() => {
    if (minMidi !== undefined && maxMidi !== undefined) {
      return [minMidi, maxMidi];
    }
    if (range === '88') {
      return [21, 108]; // Full A0 to C8
    }
    const octCount = range === '2oct' ? 2 : range === '3oct' ? 3 : 4;
    const safeStart = Math.max(1, Math.min(8 - octCount, startOctave));
    const low = (safeStart + 1) * 12; // C of startOctave
    const high = Math.min(108, low + octCount * 12); // inclusive C
    return [low, high];
  }, [minMidi, maxMidi, range, startOctave]);

  const { whiteKeys, blackKeys, whiteKeyWidthPx } = useMemo(() => {
    const whites: { midi: number; pc: PitchClass; octave: number; index: number }[] = [];
    const blacks: { midi: number; pc: PitchClass; octave: number; afterWhiteIdx: number }[] = [];
    let whiteIdx = 0;
    for (let m = computedMin; m <= computedMax; m++) {
      const pc = midiToPitchClass(m);
      const octave = midiToOctave(m);
      if (isBlackKeyPc(pc)) {
        blacks.push({ midi: m, pc, octave, afterWhiteIdx: whiteIdx - 1 });
      } else {
        whites.push({ midi: m, pc, octave, index: whiteIdx });
        whiteIdx++;
      }
    }
    const width = range === '88' ? 34 : whites.length <= 15 ? 46 : whites.length <= 22 ? 40 : 36;
    return { whiteKeys: whites, blackKeys: blacks, whiteKeyWidthPx: width };
  }, [computedMin, computedMax, range]);

  const highlightMap = useMemo(() => {
    const map = new Map<number, KeyHighlight>();
    highlights.forEach((h) => map.set(h.midi, h));
    return map;
  }, [highlights]);

  const getKeyRole = useCallback(
    (midi: number, pc: PitchClass): KeyHighlight['role'] | null => {
      if (playingMidi === midi) return 'playing';
      const exact = highlightMap.get(midi);
      if (exact) return exact.role;
      if (pitchClassRoles?.[pc]) return pitchClassRoles[pc]!;
      return null;
    },
    [highlightMap, pitchClassRoles, playingMidi]
  );

  const getKeyDisplayName = useCallback(
    (midi: number, pc: PitchClass): string => {
      const exact = highlightMap.get(midi);
      if (exact?.label) return exact.label;
      if (notation === 'flat') return FLAT_NAMES[pc];
      return SHARP_NAMES[pc];
    },
    [highlightMap, notation]
  );

  const triggerDown = useCallback(
    (midi: number) => {
      const pc = midiToPitchClass(midi);
      if (!silent) pianoEngine.playNote(midi, velocity, selectionMode ? 0.55 : undefined);
      setPressedMidis((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
      onNotePress?.(midi, pc);
    },
    [onNotePress, selectionMode, silent, velocity]
  );

  const triggerUp = useCallback(
    (midi: number) => {
      const pc = midiToPitchClass(midi);
      if (!silent) pianoEngine.releaseNote(midi);
      setPressedMidis((prev) => {
        if (!prev.has(midi)) return prev;
        const next = new Set(prev);
        next.delete(midi);
        return next;
      });
      onNoteRelease?.(midi, pc);
    },
    [onNoteRelease, silent]
  );

  // Computer keyboard support
  useEffect(() => {
    if (!enableComputerKeyboard) return;
    const baseMidi = Math.max(24, Math.min(84, (startOctave + 1) * 12));

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === 'z') {
        setStartOctave((o) => Math.max(1, o - 1));
        return;
      }
      if (key === 'x') {
        setStartOctave((o) => Math.min(6, o + 1));
        return;
      }
      const offset = COMPUTER_KEY_MAP[key];
      if (offset === undefined) return;
      const midi = baseMidi + offset;
      if (midi > 108) return;
      if (!heldKeyboardKeysRef.current.has(key)) {
        heldKeyboardKeysRef.current.set(key, midi);
        triggerDown(midi);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const midi = heldKeyboardKeysRef.current.get(key);
      if (midi !== undefined) {
        heldKeyboardKeysRef.current.delete(key);
        triggerUp(midi);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [enableComputerKeyboard, startOctave, triggerDown, triggerUp]);

  // Auto-scroll container to highlighted range when highlights change
  useEffect(() => {
    if (!autoScrollToHighlight || !scrollContainerRef.current) return;
    if (highlights.length === 0) return;
    const minH = Math.min(...highlights.map((h) => h.midi));
    const maxH = Math.max(...highlights.map((h) => h.midi));
    const midH = (minH + maxH) / 2;
    const closestWhite = whiteKeys.find((w) => w.midi >= midH) ?? whiteKeys[Math.floor(whiteKeys.length / 2)];
    if (!closestWhite) return;
    const container = scrollContainerRef.current;
    const targetX = closestWhite.index * whiteKeyWidthPx - container.clientWidth / 2 + whiteKeyWidthPx / 2;
    container.scrollTo({ left: Math.max(0, targetX), behavior: 'smooth' });
  }, [autoScrollToHighlight, highlights, whiteKeys, whiteKeyWidthPx]);

  const heightClasses =
    height === 'sm' ? 'h-32 sm:h-36' : height === 'lg' ? 'h-48 sm:h-56 md:h-64' : 'h-40 sm:h-44';
  const blackHeightPct = height === 'sm' ? '58%' : '60%';
  const totalWidth = whiteKeys.length * whiteKeyWidthPx;
  const computerBaseMidi = Math.max(24, Math.min(84, (startOctave + 1) * 12));

  const maxOctaveForRange = range === '2oct' ? 6 : range === '3oct' ? 5 : 4;

  const hasRoleLegend =
    highlights.length > 0 ||
    (pitchClassRoles && Object.keys(pitchClassRoles).length > 0);

  return (
    <div className="w-full rounded-xl border border-white/[0.08] bg-[#0a0b10] p-3 sm:p-4">
      {showControls && (
        <div className="mb-3 flex w-full flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            {/* Range Selector */}
            <div className="flex w-full items-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5 sm:w-auto">
              {(
                [
                  { id: '2oct', label: '2 Oct' },
                  { id: '3oct', label: '3 Oct' },
                  { id: '4oct', label: '4 Oct' },
                  { id: '88', label: '88 Keys' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRange(item.id)}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-center text-xs font-medium whitespace-nowrap transition-colors sm:flex-initial sm:py-1 ${
                    range === item.id
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Octave Navigator */}
            {range !== '88' && (
              <div className="flex w-full items-center justify-between gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-1.5 py-1 sm:w-auto sm:justify-start sm:px-1 sm:py-0.5">
                <button
                  type="button"
                  onClick={() => setStartOctave((o) => Math.max(1, o - 1))}
                  disabled={startOctave <= 1}
                  aria-label="Shift octave down"
                  className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30 sm:h-6 sm:w-6"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[54px] text-center font-mono text-xs tabular-nums text-zinc-200">
                  C{startOctave}–C{startOctave + (range === '2oct' ? 2 : range === '3oct' ? 3 : 4)}
                </span>
                <button
                  type="button"
                  onClick={() => setStartOctave((o) => Math.min(maxOctaveForRange, o + 1))}
                  disabled={startOctave >= maxOctaveForRange}
                  aria-label="Shift octave up"
                  className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30 sm:h-6 sm:w-6"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Clear Accessible Role Legend */}
          {hasRoleLegend && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-purple-500" />
                Root
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-sky-400" />
                Chord
              </span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-teal-400" />
                Scale
              </span>
              {selectionMode && (
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-indigo-400" />
                  Selected
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Scrollable Piano Bed */}
      <div
        ref={scrollContainerRef}
        className="piano-scroll relative overflow-x-auto rounded-lg border border-white/[0.1] bg-[#050507] p-1.5 pb-2 select-none touch-pan-x"
      >
        <div
          className={`relative mx-auto ${heightClasses}`}
          style={{ width: `${totalWidth}px`, minWidth: '100%' }}
        >
          {/* White Keys */}
          <div className="flex h-full w-full">
            {whiteKeys.map((wk) => {
              const role = getKeyRole(wk.midi, wk.pc);
              const isPressed = pressedMidis.has(wk.midi);
              const noteLabel = getKeyDisplayName(wk.midi, wk.pc);
              const isC = wk.pc === 0;
              const hint = showKeyHints ? MIDI_TO_KEY_HINT[wk.midi - computerBaseMidi] : undefined;

              return (
                <button
                  key={wk.midi}
                  type="button"
                  aria-label={`${noteLabel}${wk.octave}`}
                  data-midi={wk.midi}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    activePointerNotesRef.current.set(e.pointerId, wk.midi);
                    triggerDown(wk.midi);
                  }}
                  onPointerUp={(e) => {
                    const active = activePointerNotesRef.current.get(e.pointerId);
                    if (active !== undefined) {
                      activePointerNotesRef.current.delete(e.pointerId);
                      triggerUp(active);
                    }
                  }}
                  onPointerCancel={(e) => {
                    const active = activePointerNotesRef.current.get(e.pointerId);
                    if (active !== undefined) {
                      activePointerNotesRef.current.delete(e.pointerId);
                      triggerUp(active);
                    }
                  }}
                  style={{
                    width: `${whiteKeyWidthPx}px`,
                    flexGrow: 1,
                    background: role ? ROLE_STYLES[role].whiteBg : undefined,
                  }}
                  className={`piano-white-key relative flex h-full flex-col items-center justify-end rounded-b-[6px] border-r border-zinc-900/25 pb-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 ${
                    isPressed ? 'is-pressed' : ''
                  }`}
                >
                  {hint && (
                    <span
                      className={`mb-1 font-mono text-[9px] font-medium ${
                        role ? 'text-white/85' : 'text-zinc-400'
                      }`}
                    >
                      {hint}
                    </span>
                  )}
                  {(showLabels || role || isC) && (
                    <span
                      className={`flex flex-col items-center leading-tight ${
                        role ? 'text-white font-semibold' : isC ? 'text-zinc-700 font-semibold' : 'text-zinc-400'
                      }`}
                    >
                      <span className="text-[10px] tracking-tight">
                        {noteLabel}
                        {isC ? wk.octave : ''}
                      </span>
                      {role && (
                        <span className="mt-0.5 font-mono text-[8px] uppercase tracking-wider text-white/85">
                          {role === 'root' ? 'R' : role === 'chord' ? '●' : role === 'selected' ? '◆' : ''}
                        </span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Black Keys */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-full">
            {blackKeys.map((bk) => {
              if (bk.afterWhiteIdx < 0) return null;
              const role = getKeyRole(bk.midi, bk.pc);
              const isPressed = pressedMidis.has(bk.midi);
              const noteLabel = getKeyDisplayName(bk.midi, bk.pc);
              const blackWidth = Math.max(20, Math.round(whiteKeyWidthPx * 0.62));
              const leftPct = ((bk.afterWhiteIdx + 1) / whiteKeys.length) * 100;
              const hint = showKeyHints ? MIDI_TO_KEY_HINT[bk.midi - computerBaseMidi] : undefined;

              return (
                <button
                  key={bk.midi}
                  type="button"
                  aria-label={`${noteLabel}${bk.octave}`}
                  data-midi={bk.midi}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    activePointerNotesRef.current.set(e.pointerId, bk.midi);
                    triggerDown(bk.midi);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    const active = activePointerNotesRef.current.get(e.pointerId);
                    if (active !== undefined) {
                      activePointerNotesRef.current.delete(e.pointerId);
                      triggerUp(active);
                    }
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    const active = activePointerNotesRef.current.get(e.pointerId);
                    if (active !== undefined) {
                      activePointerNotesRef.current.delete(e.pointerId);
                      triggerUp(active);
                    }
                  }}
                  style={{
                    left: `${leftPct}%`,
                    width: `${blackWidth}px`,
                    height: blackHeightPct,
                    transform: isPressed ? 'translate(-50%, 2px)' : 'translateX(-50%)',
                    background: role ? ROLE_STYLES[role].blackBg : undefined,
                  }}
                  className={`piano-black-key pointer-events-auto absolute top-0 z-10 flex flex-col items-center justify-end rounded-b-[5px] border-x border-b border-black/80 pb-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 ${
                    isPressed ? 'is-pressed' : ''
                  }`}
                >
                  {hint && (
                    <span className="mb-0.5 font-mono text-[8px] text-white/70">{hint}</span>
                  )}
                  {(role || showLabels) && (
                    <span
                      className={`text-[9px] font-medium leading-none tracking-tight ${
                        role ? 'text-white font-semibold' : 'text-zinc-400'
                      }`}
                    >
                      {noteLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {enableComputerKeyboard && showKeyHints && (
        <p className="mt-2 text-center font-mono text-[11px] text-zinc-500">
          Keyboard: A–L white keys · W E T Y U O P black keys · Z / X shift octave
        </p>
      )}
    </div>
  );
};
