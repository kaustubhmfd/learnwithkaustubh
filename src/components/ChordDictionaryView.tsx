import React, { useMemo, useState } from 'react';
import { Bookmark, RotateCcw, Search, SlidersHorizontal, Volume2 } from 'lucide-react';
import { pianoEngine } from '../audio/pianoEngine';
import { CHORD_FAMILIES, getAllChords, getChordsForRoot } from '../theory/chords';
import { ALL_PITCH_CLASSES, formatRootLabel } from '../theory/notes';
import { ChordFamily, ChordInstance, NotationMode, PitchClass } from '../theory/types';
import { RootSelector } from './RootSelector';

interface ChordDictionaryViewProps {
  notation: NotationMode;
  onChangeNotation: (n: NotationMode) => void;
  onSelectChord: (chord: ChordInstance) => void;
  favoriteChordIds: string[];
  onToggleFavorite: (chordId: string) => void;
  initialRoot?: PitchClass;
  onGoToFinder: () => void;
}

export const ChordDictionaryView: React.FC<ChordDictionaryViewProps> = ({
  notation,
  onChangeNotation,
  onSelectChord,
  favoriteChordIds,
  onToggleFavorite,
  initialRoot = 0,
  onGoToFinder,
}) => {
  const [selectedRoot, setSelectedRoot] = useState<PitchClass | 'all'>(initialRoot);
  const [familyFilter, setFamilyFilter] = useState<ChordFamily | 'All'>('All');
  const [noteCountFilter, setNoteCountFilter] = useState<number | 'all'>('all');
  const [formulaQuery, setFormulaQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'name' | 'notes'>('default');
  const [savedOnly, setSavedOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const sourceChords = useMemo(() => {
    if (selectedRoot === 'all') return getAllChords(notation);
    return getChordsForRoot(selectedRoot, notation);
  }, [selectedRoot, notation]);

  const filteredChords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const fQ = formulaQuery.trim().toLowerCase().replace(/\s+/g, '');

    let list = sourceChords.filter((ch) => {
      if (savedOnly && !favoriteChordIds.includes(ch.id)) return false;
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
      if (fQ) {
        const fStr = ch.formula.join(',').toLowerCase();
        const tokens = fQ.split(/[,\-\s]+/).filter(Boolean);
        if (!tokens.every((t) => fStr.split(',').includes(t))) return false;
      }
      if (q) {
        const haystack = [
          ch.name,
          ch.symbol,
          ch.family,
          ch.notes.join(' '),
          ch.simpleNotes.join(' '),
          ch.formula.join(' '),
          ...ch.aliases,
          ch.enharmonicEquivalent?.symbol ?? '',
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
      list = [...list].sort((a, b) => a.pitchClasses.length - b.pitchClasses.length);
    }
    return list;
  }, [
    sourceChords,
    savedOnly,
    favoriteChordIds,
    familyFilter,
    noteCountFilter,
    formulaQuery,
    searchQuery,
    sortBy,
  ]);

  const hasActiveFilters =
    familyFilter !== 'All' ||
    noteCountFilter !== 'all' ||
    formulaQuery.trim() !== '' ||
    searchQuery.trim() !== '' ||
    savedOnly ||
    selectedRoot === 'all';

  const clearFilters = () => {
    setSelectedRoot(0);
    setFamilyFilter('All');
    setNoteCountFilter('all');
    setFormulaQuery('');
    setSearchQuery('');
    setSavedOnly(false);
    setSortBy('default');
  };

  const quickPlay = (e: React.MouseEvent, chord: ChordInstance) => {
    e.stopPropagation();
    const baseMidi = 60 + chord.rootPc;
    const midis = chord.intervals.map((iv) => baseMidi + iv);
    pianoEngine.playChord(midis, { durationSec: 1.5, strumMs: 0 });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Chord Dictionary
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Explore {filteredChords.length} accurate chord voicings
            {selectedRoot !== 'all' ? ` rooted on ${formatRootLabel(selectedRoot, notation)}` : ' across all 12 chromatic roots'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Notation Switch */}
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#101219] p-0.5">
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
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  notation === opt.id
                    ? 'bg-white text-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onGoToFinder}
            className="rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] hover:text-white whitespace-nowrap"
          >
            Filter by Piano Notes
          </button>
        </div>
      </div>

      {/* 12-Tone Root Selector */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0c0d12] p-3.5 sm:p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">Root Note</span>
          <button
            type="button"
            onClick={() => setSelectedRoot(selectedRoot === 'all' ? 0 : 'all')}
            className={`text-xs font-medium transition-colors ${
              selectedRoot === 'all' ? 'text-violet-300' : 'text-zinc-400 hover:text-white'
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
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:min-w-[220px] sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chord name, symbol, alias, or notes (e.g. m7b5, Hendrix, C E G)..."
              className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#101219] pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`flex h-10 w-full items-center justify-center gap-2 rounded-lg border px-3.5 text-xs font-medium transition-colors whitespace-nowrap sm:w-auto ${
              showFilters
                ? 'border-violet-400/60 bg-violet-500/20 text-white'
                : 'border-white/[0.09] bg-[#101219] text-zinc-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </button>

          <button
            type="button"
            onClick={() => setSavedOnly((s) => !s)}
            className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap sm:w-auto ${
              savedOnly
                ? 'border-violet-400/60 bg-violet-500/20 text-violet-200'
                : 'border-white/[0.09] bg-[#101219] text-zinc-300 hover:text-white'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${savedOnly ? 'fill-current' : ''}`} />
            Saved
          </button>

          <select
            aria-label="Sort chords"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'default' | 'name' | 'notes')}
            className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#101219] px-3 text-xs text-zinc-200 focus:border-violet-400/60 focus:outline-none sm:w-auto"
          >
            <option value="default">Sort: Musical Order</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="notes">Sort: Note Count</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.09] px-3 text-xs text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-white whitespace-nowrap sm:w-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        {/* Family Quick Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['All', ...CHORD_FAMILIES] as const).map((fam) => {
            const active = familyFilter === fam;
            return (
              <button
                key={fam}
                type="button"
                onClick={() => setFamilyFilter(fam)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-white/30 bg-white text-black'
                    : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-white'
                }`}
              >
                {fam}
              </button>
            );
          })}
        </div>

        {/* Collapsible Advanced Filters */}
        {showFilters && (
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#0c0d12] p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Number of Notes</label>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 2, 3, 4, 5, 6] as const).map((cnt) => (
                  <button
                    key={String(cnt)}
                    type="button"
                    onClick={() => setNoteCountFilter(cnt)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
              <label className="mb-1.5 block text-xs text-zinc-400">
                Interval Formula Contains
              </label>
              <input
                type="text"
                value={formulaQuery}
                onChange={(e) => setFormulaQuery(e.target.value)}
                placeholder="e.g. b3, b7 or #11"
                className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#101219] px-3 font-mono text-xs text-white placeholder-zinc-500 focus:border-violet-400/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Jump to Root</label>
              <select
                value={selectedRoot === 'all' ? 'all' : String(selectedRoot)}
                onChange={(e) =>
                  setSelectedRoot(
                    e.target.value === 'all' ? 'all' : (Number(e.target.value) as PitchClass)
                  )
                }
                className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#101219] px-3 text-xs text-white focus:border-violet-400/60 focus:outline-none"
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

      {/* Results Grid */}
      {filteredChords.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#0c0d12] px-6 py-16 text-center">
          <p className="font-display text-lg font-semibold text-white">No chords match your filters</p>
          <p className="mt-1.5 text-sm text-zinc-400">
            Try clearing your search query, note count, or formula filter.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredChords.slice(0, 140).map((chord) => {
            const isSaved = favoriteChordIds.includes(chord.id);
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
                className="group flex cursor-pointer flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0d0e14] p-4 transition-all hover:border-violet-400/45 hover:bg-[#12141e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-display text-2xl font-bold tracking-tight text-white group-hover:text-violet-100">
                        {chord.symbol}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-zinc-400">{chord.name}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Play ${chord.name}`}
                        onClick={(e) => quickPlay(e, chord)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-300 transition-colors hover:border-violet-400/60 hover:bg-violet-500/20 hover:text-white"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={isSaved ? 'Unsave chord' : 'Save chord'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(chord.id);
                        }}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                          isSaved
                            ? 'border-violet-400/40 bg-violet-500/20 text-violet-300'
                            : 'border-white/[0.08] bg-white/[0.03] text-zinc-500 hover:text-white'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 text-[11px] text-zinc-500">
                    <span>{chord.family}</span>
                    <span aria-hidden="true">·</span>
                    <span>{chord.pitchClasses.length} notes</span>
                  </div>
                </div>

                <div className="mt-3 border-t border-white/[0.06] pt-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-mono text-zinc-200">
                      {chord.notes.join(' · ')}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-sky-300">
                      {chord.formula.join('-')}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filteredChords.length > 140 && (
        <p className="text-center text-xs text-zinc-500">
          Showing the first 140 of {filteredChords.length} matches. Narrow by root or family to inspect specific chords.
        </p>
      )}
    </div>
  );
};
