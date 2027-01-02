import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Database,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  UploadCloud,
  Volume2,
  X,
} from 'lucide-react';
import { useAppData } from '../contexts/AppDataContext';
import { seedChordTemplatesAsAdmin } from '../services/firebase';
import { pianoEngine } from '../services/audio/pianoEngine';
import { CHORD_FAMILIES, getAllChords, getChordsForRoot } from '../theory/chords';
import { ALL_PITCH_CLASSES, formatRootLabel } from '../theory/notes';
import { ChordFamily, ChordInstance, NotationMode, PitchClass } from '../types/theory';
import { RootSelector } from '../components/piano/RootSelector';

interface ChordDictionaryViewProps {
  notation: NotationMode;
  onChangeNotation: (n: NotationMode) => void;
  onSelectChord: (chord: ChordInstance) => void;
  initialRoot?: PitchClass;
  onGoToFinder: () => void;
}

const PAGE_SIZE_SINGLE_ROOT = 120;
const PAGE_SIZE_ALL_ROOTS = 60;

const QUICK_FORMULA_CHIPS = ['b3', '3', 'b5', '#5', 'b7', '7', 'b9', '#9', '#11', 'b13'] as const;

const SUGGESTED_SEARCHES = [
  { label: 'maj7', hint: 'Major 7th' },
  { label: 'm7b5', hint: 'Half-Diminished' },
  { label: '7#9', hint: 'Hendrix Chord' },
  { label: 'sus4', hint: 'Suspended' },
  { label: 'dim7', hint: 'Symmetrical' },
  { label: 'So What', hint: 'Quartal Jazz' },
] as const;

const FAMILY_ACCENT_STYLES: Partial<Record<ChordFamily, string>> = {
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

export const ChordDictionaryView: React.FC<ChordDictionaryViewProps> = ({
  notation,
  onChangeNotation,
  onSelectChord,
  initialRoot = 0,
  onGoToFinder,
}) => {
  const {
    chordStatus,
    chordError,
    chordOrigin,
    chordTemplateCount,
    chordLastSyncedAt,
    reloadChordCatalog,
    theoryVersion,
  } = useAppData();

  const [selectedRoot, setSelectedRoot] = useState<PitchClass | 'all'>(initialRoot);
  const [familyFilter, setFamilyFilter] = useState<ChordFamily | 'All'>('All');
  const [noteCountFilter, setNoteCountFilter] = useState<number | 'all'>('all');
  const [formulaQuery, setFormulaQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'name' | 'notes'>('default');
  const [showFilters, setShowFilters] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE_SINGLE_ROOT);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedProgress, setSeedProgress] = useState<string | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);
  const [playingChordId, setPlayingChordId] = useState<string | null>(null);

  const playTokenRef = useRef(0);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Close search suggestions on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Reset pagination whenever filters change
  useEffect(() => {
    setVisibleLimit(
      selectedRoot === 'all' ? PAGE_SIZE_ALL_ROOTS : PAGE_SIZE_SINGLE_ROOT
    );
  }, [selectedRoot, familyFilter, noteCountFilter, formulaQuery, searchQuery, sortBy]);

  const sourceChords = useMemo(() => {
    if (chordStatus !== 'ready') return [];
    if (selectedRoot === 'all') return getAllChords(notation);
    return getChordsForRoot(selectedRoot, notation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRoot, notation, chordStatus, theoryVersion]);

  const filteredChords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const fQ = formulaQuery.trim().toLowerCase();
    const formulaTokens = fQ.split(/[,\-\s]+/).filter(Boolean);

    let list = sourceChords.filter((ch) => {
      if (familyFilter !== 'All') {
        const matchesFamily =
          ch.family === familyFilter || ch.secondaryFamilies.includes(familyFilter);
        if (!matchesFamily) return false;
      }
      if (noteCountFilter !== 'all') {
        if (noteCountFilter === 6) {
          if (ch.pitchClasses.length < 6) return false;
        } else if (ch.pitchClasses.length !== noteCountFilter) {
          return false;
        }
      }
      if (formulaTokens.length > 0) {
        const degrees = ch.formula.map((d) => d.toLowerCase());
        if (!formulaTokens.every((t) => degrees.includes(t))) return false;
      }
      if (q) {
        const haystack = [
          ch.name,
          ch.symbol,
          ch.family,
          ch.secondaryFamilies.join(' '),
          ch.notes.join(' '),
          ch.simpleNotes.join(' '),
          ch.formula.join(' '),
          ...ch.aliases,
          ch.enharmonicEquivalent?.symbol ?? '',
          ch.enharmonicEquivalent?.notes.join(' ') ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'name') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'notes') {
      list = [...list].sort(
        (a, b) =>
          a.pitchClasses.length - b.pitchClasses.length ||
          a.name.localeCompare(b.name)
      );
    }
    return list;
  }, [
    sourceChords,
    familyFilter,
    noteCountFilter,
    formulaQuery,
    searchQuery,
    sortBy,
  ]);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || chordStatus !== 'ready') return [];
    return sourceChords
      .map((ch) => {
        const sym = ch.symbol.toLowerCase();
        const name = ch.name.toLowerCase();
        const aliasHit = ch.aliases.some((a) => a.toLowerCase().includes(q));
        let score = 0;
        if (sym === q) score = 100;
        else if (sym.startsWith(q)) score = 80;
        else if (name.startsWith(q)) score = 60;
        else if (sym.includes(q)) score = 50;
        else if (name.includes(q)) score = 40;
        else if (aliasHit) score = 30;
        else if (ch.notes.join(' ').toLowerCase().includes(q)) score = 20;
        else if (ch.formula.join(' ').toLowerCase().includes(q)) score = 15;
        return score > 0 ? { ch, score } : null;
      })
      .filter((x): x is { ch: ChordInstance; score: number } => x !== null)
      .sort((a, b) => b.score - a.score || a.ch.name.localeCompare(b.ch.name))
      .slice(0, 6)
      .map((x) => x.ch);
  }, [searchQuery, sourceChords, chordStatus]);

  const activeAdvancedFilterCount =
    (noteCountFilter !== 'all' ? 1 : 0) + (formulaQuery.trim() !== '' ? 1 : 0);

  const hasActiveFilters =
    familyFilter !== 'All' ||
    noteCountFilter !== 'all' ||
    formulaQuery.trim() !== '' ||
    searchQuery.trim() !== '' ||
    selectedRoot === 'all';

  const clearFilters = useCallback(() => {
    setSelectedRoot(0);
    setFamilyFilter('All');
    setNoteCountFilter('all');
    setFormulaQuery('');
    setSearchQuery('');
    setSortBy('default');
  }, []);

  const toggleFormulaChip = (token: string) => {
    setFormulaQuery((prev) => {
      const tokens = prev
        .trim()
        .split(/[,\-\s]+/)
        .filter(Boolean);
      const exists = tokens.some((t) => t.toLowerCase() === token.toLowerCase());
      if (exists) {
        return tokens
          .filter((t) => t.toLowerCase() !== token.toLowerCase())
          .join(', ');
      }
      return [...tokens, token].join(', ');
    });
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await reloadChordCatalog(true);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleAdminSeed = async () => {
    setIsSeeding(true);
    setSeedError(null);
    setSeedProgress('Starting verified admin upload…');
    try {
      const result = await seedChordTemplatesAsAdmin((_stage, message) => {
        setSeedProgress(message);
      });
      setSeedProgress(
        `Uploaded ${result.uploaded} · Verified ${result.verified}/${result.expected} in Firestore. Reloading…`
      );
      await reloadChordCatalog(true);
      setSeedProgress(null);
    } catch (err) {
      setSeedProgress(null);
      setSeedError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSeeding(false);
    }
  };

  const quickPlay = (e: React.MouseEvent, chord: ChordInstance) => {
    e.stopPropagation();
    const token = ++playTokenRef.current;
    setPlayingChordId(chord.id);
    const rootMidi = 60 + chord.rootPc;
    const bassOffset = chord.isSlash
      ? chord.intervals.find((iv) => (chord.rootPc + iv) % 12 === chord.bassPc)
      : undefined;
    const midis = chord.intervals.map((iv) => {
      if (bassOffset !== undefined && iv === bassOffset && iv >= 7) {
        return rootMidi + iv - 12;
      }
      return rootMidi + iv;
    });
    pianoEngine.playChord(midis, {
      durationSec: 1.5,
      strumMs: 0,
      onComplete: () => {
        if (playTokenRef.current === token) {
          setPlayingChordId(null);
        }
      },
    });
  };

  const displayedChords = useMemo(
    () => filteredChords.slice(0, visibleLimit),
    [filteredChords, visibleLimit]
  );
  const remainingCount = Math.max(0, filteredChords.length - displayedChords.length);
  const syncedLabel = formatSyncTime(chordLastSyncedAt);

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h1
            className="font-display font-bold tracking-tight text-white"
            style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.25rem)', lineHeight: 1.15 }}
          >
            Chord Dictionary
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
            {chordStatus === 'ready' ? (
              <>
                Explore{' '}
                <span className="font-medium text-zinc-200 tabular-nums">
                  {filteredChords.length.toLocaleString()}
                </span>{' '}
                verified chord voicings
                {selectedRoot !== 'all'
                  ? ` rooted on ${formatRootLabel(selectedRoot, notation)}`
                  : ` across all 12 roots (${chordTemplateCount} formulas)`}
                .
              </>
            ) : chordStatus === 'loading' ? (
              'Loading verified chords from Firebase Firestore…'
            ) : (
              'Powered by Firebase Firestore as the single source of truth.'
            )}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
          {/* Notation Switch */}
          <div
            className="flex min-w-0 flex-1 items-center rounded-xl border border-white/[0.09] bg-[#101219] p-1 sm:flex-initial"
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
                className={`min-h-[36px] flex-1 rounded-lg px-1.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:flex-initial sm:min-h-[32px] sm:px-2.5 sm:text-xs ${
                  notation === opt.id
                    ? 'bg-white text-black shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing || chordStatus === 'loading'}
            title={
              syncedLabel
                ? `Refresh chord data from Firestore (last synced ${syncedLabel}${chordOrigin === 'cache' ? ', cached' : ''})`
                : 'Refresh chord data from Firestore'
            }
            aria-label="Refresh chords from Firestore"
            className="flex min-h-[44px] w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#101219] text-zinc-300 transition-colors hover:border-white/25 hover:bg-white/[0.06] hover:text-white disabled:opacity-45 sm:min-h-[40px] sm:w-10"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-violet-300' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onGoToFinder}
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-violet-400/40 hover:bg-violet-500/10 hover:text-white active:scale-[0.99] whitespace-nowrap sm:min-h-[40px] sm:w-auto sm:px-3.5"
          >
            Find by Piano Notes
          </button>
        </div>
      </div>

      {/* Soft Warning Banner when showing verified cached Firestore chords during refresh error */}
      {chordStatus === 'ready' && chordError && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-amber-400/30 bg-amber-500/[0.07] px-4 py-3 text-xs text-amber-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2 leading-relaxed">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>
              {chordError} Showing your last cached Firestore snapshot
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

      {/* 12-Tone Root Selector */}
      <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-3.5 sm:p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-400">Root Note</span>
          <button
            type="button"
            onClick={() => setSelectedRoot(selectedRoot === 'all' ? 0 : 'all')}
            className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              selectedRoot === 'all'
                ? 'bg-violet-500/20 text-violet-200 border border-violet-400/40'
                : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            {selectedRoot === 'all' ? 'Showing all 12 roots' : 'Show all 12 roots'}
          </button>
        </div>
        <RootSelector
          selectedRoot={selectedRoot === 'all' ? 0 : selectedRoot}
          onSelect={(pc) => setSelectedRoot(pc)}
          notation={notation}
        />
      </div>

      {/* Search & Filter Toolbar */}
      <div className="min-w-0 space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          {/* Search input with intelligent suggestions dropdown */}
          <div ref={searchWrapperRef} className="relative w-full min-w-0 sm:min-w-[240px] sm:flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchFocused(false);
                  searchInputRef.current?.blur();
                }
              }}
              placeholder="Search name, symbol, alias, formula, or notes (e.g. m7b5, 7#9, C E G)…"
              aria-label="Search chords"
              className="h-11 w-full rounded-xl border border-white/[0.09] bg-[#101219] pl-10 pr-10 text-sm text-white placeholder-zinc-500 transition-colors focus:border-violet-400/60 focus:outline-none sm:h-10"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Suggestions Dropdown */}
            {searchFocused && chordStatus === 'ready' && (
              <div
                role="listbox"
                aria-label="Chord search suggestions"
                className="lwk-popover-in lwk-modal-scroll absolute inset-x-0 top-full z-30 mt-2 max-h-[min(52dvh,360px)] rounded-xl border border-white/[0.12] bg-[#0e1017] shadow-2xl"
              >
                {!searchQuery.trim() ? (
                  <div className="p-3">
                    <div className="mb-2 text-[11px] font-medium text-zinc-500">
                      Popular chord searches
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTED_SEARCHES.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setSearchQuery(item.label);
                            setSearchFocused(false);
                          }}
                          className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-200 transition-colors hover:border-violet-400/50 hover:bg-violet-500/15 hover:text-white sm:min-h-[36px]"
                        >
                          <span className="font-mono font-semibold text-white">
                            {item.label}
                          </span>
                          <span className="text-[11px] text-zinc-500">{item.hint}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : searchSuggestions.length > 0 ? (
                  <div className="divide-y divide-white/[0.06] py-1">
                    {searchSuggestions.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        role="option"
                        aria-selected="false"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setSearchFocused(false);
                          onSelectChord(ch);
                        }}
                        className="flex min-h-[44px] w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors hover:bg-white/[0.06]"
                      >
                        <span className="flex min-w-0 items-baseline gap-2.5">
                          <span className="shrink-0 font-display text-sm font-bold text-white">
                            {ch.symbol}
                          </span>
                          <span className="truncate text-xs text-zinc-400">{ch.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                          {ch.notes.slice(0, 4).join(' · ')}
                          {ch.notes.length > 4 ? '…' : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="px-4 py-3 text-xs text-zinc-400">
                    No instant match for “{searchQuery.trim()}”. Try a symbol, formula (e.g. b3), or note name.
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`flex h-11 items-center justify-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors whitespace-nowrap sm:h-10 ${
                showFilters || activeAdvancedFilterCount > 0
                  ? 'border-violet-400/60 bg-violet-500/18 text-white'
                  : 'border-white/[0.09] bg-[#101219] text-zinc-300 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
              {activeAdvancedFilterCount > 0 && (
                <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-violet-400 px-1 text-[10px] font-bold text-black">
                  {activeAdvancedFilterCount}
                </span>
              )}
            </button>

            <select
              aria-label="Sort chords"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'default' | 'name' | 'notes')}
              className="h-11 w-full min-w-0 rounded-xl border border-white/[0.09] bg-[#101219] px-2.5 text-[11.5px] text-zinc-200 focus:border-violet-400/60 focus:outline-none sm:h-10 sm:w-auto sm:px-3 sm:text-xs"
            >
              <option value="default">Musical Order</option>
              <option value="name">Name (A–Z)</option>
              <option value="notes">Note Count</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.02] px-3 text-xs text-zinc-300 transition-colors hover:bg-white/[0.07] hover:text-white whitespace-nowrap sm:h-10 sm:w-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        {/* Family Quick Tabs */}
        {chordStatus === 'ready' && CHORD_FAMILIES.length > 0 && (
          <div className="relative min-w-0">
            <div className="flex gap-1.5 overflow-x-auto pb-1.5 touch-pan-x [scrollbar-width:thin]">
              {(['All', ...CHORD_FAMILIES] as const).map((fam) => {
                const active = familyFilter === fam;
                return (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => setFamilyFilter(fam)}
                    className={`flex min-h-[38px] shrink-0 items-center rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[34px] ${
                      active
                        ? 'border-white/30 bg-white text-black'
                        : 'border-white/[0.07] bg-[#0e1017] text-zinc-400 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {fam}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsible Advanced Filters */}
        {showFilters && (
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-4 lg:grid-cols-3">
            <div>
              <label className="mb-2 block text-xs font-medium text-zinc-400">
                Number of Notes
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 2, 3, 4, 5, 6] as const).map((cnt) => (
                  <button
                    key={String(cnt)}
                    type="button"
                    onClick={() => setNoteCountFilter(cnt)}
                    className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-[32px] ${
                      noteCountFilter === cnt
                        ? 'border-violet-400/60 bg-violet-500/25 text-white'
                        : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {cnt === 'all' ? 'Any' : cnt === 6 ? '6+' : `${cnt} notes`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="chord-formula-filter"
                className="mb-2 block text-xs font-medium text-zinc-400"
              >
                Interval Formula Contains
              </label>
              <input
                id="chord-formula-filter"
                type="text"
                value={formulaQuery}
                onChange={(e) => setFormulaQuery(e.target.value)}
                placeholder="e.g. b3, b7 or #11"
                className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#101219] px-3 font-mono text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none sm:h-9"
              />
              <div className="mt-2 flex flex-wrap gap-1">
                {QUICK_FORMULA_CHIPS.map((tok) => {
                  const active = formulaQuery
                    .toLowerCase()
                    .split(/[,\-\s]+/)
                    .includes(tok.toLowerCase());
                  return (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => toggleFormulaChip(tok)}
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                        active
                          ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                          : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {tok}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="chord-jump-root"
                className="mb-2 block text-xs font-medium text-zinc-400"
              >
                Jump to Root
              </label>
              <select
                id="chord-jump-root"
                value={selectedRoot === 'all' ? 'all' : String(selectedRoot)}
                onChange={(e) =>
                  setSelectedRoot(
                    e.target.value === 'all' ? 'all' : (Number(e.target.value) as PitchClass)
                  )
                }
                className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#101219] px-3 text-xs text-white focus:border-violet-400/60 focus:outline-none sm:h-9"
              >
                <option value="all">All 12 Roots</option>
                {ALL_PITCH_CLASSES.map((pc) => (
                  <option key={pc} value={pc}>
                    {formatRootLabel(pc, notation)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area: Loading / Empty (Firestore unseeded) / Error / Results */}
      {chordStatus === 'loading' ? (
        <div
          aria-busy="true"
          aria-label="Loading chord dictionary"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="flex min-h-[144px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0d0e14] p-4 animate-pulse"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="h-7 w-20 rounded-md bg-white/[0.08]" />
                  <div className="h-3.5 w-32 rounded bg-white/[0.05]" />
                </div>
                <div className="h-9 w-9 rounded-lg bg-white/[0.06]" />
              </div>
              <div className="space-y-2.5 border-t border-white/[0.05] pt-3">
                <div className="h-3 w-24 rounded bg-white/[0.05]" />
                <div className="h-4 w-full rounded bg-white/[0.06]" />
              </div>
            </div>
          ))}
        </div>
      ) : chordStatus === 'error' ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-400/25 bg-[#0e0c12] px-6 py-14 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/10 text-rose-300">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-white">
            Chord Dictionary Unavailable
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
            {chordError ??
              'Unable to load chords from Firebase Firestore right now.'}{' '}
            No offline fallback is shown so you never see outdated theory data.
          </p>
          <div className="mt-5 flex w-full flex-col items-stretch justify-center gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={handleRefresh}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200 sm:min-h-[42px] sm:w-auto"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Retry Firestore Connection
            </button>
            <button
              type="button"
              onClick={onGoToFinder}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white sm:min-h-[42px] sm:w-auto"
            >
              Open Note Finder
            </button>
          </div>
        </div>
      ) : chordStatus === 'empty' ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.1] bg-[#0c0d12] px-6 py-14 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/10 text-violet-300">
            <Database className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-white">
            Chord Database Not Populated Yet
          </h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-400">
            The Chord Dictionary reads exclusively from the Firebase Firestore{' '}
            <span className="font-mono text-xs text-zinc-200">chord_templates</span>{' '}
            collection, which currently has no records. Sign in as the verified admin to
            upload and verify all 116 audited chord templates into Firestore.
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
                : 'Sign in with Google & Seed Chords (116)'}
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
            <button
              type="button"
              onClick={onGoToFinder}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] hover:text-white sm:w-auto"
            >
              Go to Scale &amp; Note Finder
            </button>
          </div>
          <p className="mt-4 max-w-md text-[11px] leading-relaxed text-zinc-500">
            Admin writes are enforced by Firestore security rules (verified account:{' '}
            <span className="font-mono text-zinc-400">kaustubh.mfd@gmail.com</span>).
            Re-running is idempotent and never creates duplicate records.
          </p>
        </div>
      ) : filteredChords.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#0c0d12] px-6 py-16 text-center">
          <p className="font-display text-lg font-semibold text-white">
            No chords match your filters
          </p>
          <p className="mt-1.5 max-w-sm text-sm text-zinc-400">
            Try clearing your search query, note count, or interval formula filter.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-5 min-h-[42px] rounded-xl bg-white px-5 py-2 text-xs font-semibold text-black transition-colors hover:bg-zinc-200"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {displayedChords.map((chord) => {
              const isPlaying = playingChordId === chord.id;
              const familyColor = FAMILY_ACCENT_STYLES[chord.family] ?? 'text-zinc-400';

              return (
                <div
                  key={chord.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectChord(chord)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectChord(chord);
                    }
                  }}
                  className={`group flex min-w-0 cursor-pointer flex-col justify-between rounded-2xl border p-4 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 active:scale-[0.99] ${
                    isPlaying
                      ? 'border-violet-400/60 bg-[#141724] shadow-[0_0_24px_-4px_rgba(139,92,246,0.28)]'
                      : 'border-white/[0.08] bg-[#0d0f16] hover:border-violet-400/45 hover:bg-[#131622]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div
                          className={`break-words font-display font-bold tracking-tight transition-colors ${
                            isPlaying
                              ? 'text-violet-100'
                              : 'text-white group-hover:text-violet-100'
                          }`}
                          style={{
                            fontSize: 'clamp(1.3rem, 1.8vw, 1.55rem)',
                            lineHeight: 1.15,
                          }}
                        >
                          {chord.symbol}
                        </div>
                        <div className="mt-1 line-clamp-2 text-xs leading-snug text-zinc-400">
                          {chord.name}
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={`Play ${chord.name}`}
                        aria-pressed={isPlaying}
                        onClick={(e) => quickPlay(e, chord)}
                        className={`flex h-10 w-10 shrink-0 touch-manipulation items-center justify-center rounded-xl border transition-all duration-150 active:scale-95 sm:h-9 sm:w-9 ${
                          isPlaying
                            ? 'border-violet-400/75 bg-violet-500/30 text-white shadow-[0_0_16px_rgba(139,92,246,0.38)]'
                            : 'border-white/[0.09] bg-white/[0.03] text-zinc-300 hover:border-violet-400/60 hover:bg-violet-500/20 hover:text-white'
                        }`}
                      >
                        <Volume2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                      <span className={`font-medium ${familyColor}`}>{chord.family}</span>
                      <span className="text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-zinc-500 tabular-nums">
                        {chord.pitchClasses.length} notes
                      </span>
                      {chord.isSlash && (
                        <>
                          <span className="text-zinc-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-cyan-300/90">Slash bass</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 space-y-2 border-t border-white/[0.06] pt-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {chord.notes.map((n, idx) => (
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
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-mono text-sky-300/95">
                        {chord.formula.join(' – ')}
                      </span>
                      {chord.enharmonicEquivalent && (
                        <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                          ≈ {chord.enharmonicEquivalent.symbol}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {remainingCount > 0 && (
            <div className="flex flex-col items-center justify-center gap-2 pt-2 sm:flex-row sm:gap-3">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE_ALL_ROOTS)}
                className="min-h-[44px] w-full rounded-xl border border-white/[0.12] bg-[#101219] px-5 py-2 text-xs font-semibold text-white transition-colors hover:border-violet-400/50 hover:bg-violet-500/15 sm:w-auto"
              >
                Show {Math.min(remainingCount, PAGE_SIZE_ALL_ROOTS)} More Chords ({remainingCount} remaining)
              </button>
              {remainingCount > PAGE_SIZE_ALL_ROOTS && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit(filteredChords.length)}
                  className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.07] hover:text-white sm:w-auto"
                >
                  Show All ({filteredChords.length})
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
