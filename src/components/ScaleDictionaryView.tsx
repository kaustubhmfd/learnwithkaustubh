import React, { useMemo, useState } from 'react';
import { Bookmark, Play, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { pianoEngine } from '../audio/pianoEngine';
import { ALL_PITCH_CLASSES, formatRootLabel } from '../theory/notes';
import {
  getAllScales,
  getScaleMidiSequence,
  getScalesForRoot,
  SCALE_FAMILIES,
} from '../theory/scales';
import { NotationMode, PitchClass, ScaleFamily, ScaleInstance } from '../theory/types';
import { RootSelector } from './RootSelector';

interface ScaleDictionaryViewProps {
  notation: NotationMode;
  onChangeNotation: (n: NotationMode) => void;
  onSelectScale: (scale: ScaleInstance) => void;
  favoriteScaleIds: string[];
  onToggleFavorite: (scaleId: string) => void;
  tempoBpm: number;
  onGoToFinder: () => void;
}

export const ScaleDictionaryView: React.FC<ScaleDictionaryViewProps> = ({
  notation,
  onChangeNotation,
  onSelectScale,
  favoriteScaleIds,
  onToggleFavorite,
  tempoBpm,
  onGoToFinder,
}) => {
  const [selectedRoot, setSelectedRoot] = useState<PitchClass | 'all'>(0);
  const [familyFilter, setFamilyFilter] = useState<ScaleFamily | 'All'>('All');
  const [noteCountFilter, setNoteCountFilter] = useState<number | 'all'>('all');
  const [patternQuery, setPatternQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'name' | 'notes'>('default');
  const [savedOnly, setSavedOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const sourceScales = useMemo(() => {
    if (selectedRoot === 'all') return getAllScales(notation);
    return getScalesForRoot(selectedRoot, notation);
  }, [selectedRoot, notation]);

  const filteredScales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pQ = patternQuery.trim().toLowerCase().replace(/\s+/g, '');

    let list = sourceScales.filter((sc) => {
      if (savedOnly && !favoriteScaleIds.includes(sc.id)) return false;
      if (familyFilter !== 'All' && sc.family !== familyFilter) return false;
      if (noteCountFilter !== 'all') {
        if (noteCountFilter === 8) {
          if (sc.noteCount < 8) return false;
        } else if (sc.noteCount !== noteCountFilter) {
          return false;
        }
      }
      if (pQ) {
        const stepStr = sc.stepPattern.join('-').toLowerCase();
        const formStr = sc.formula.join('-').toLowerCase();
        if (!stepStr.includes(pQ) && !formStr.includes(pQ)) return false;
      }
      if (q) {
        const haystack = [
          sc.name,
          sc.family,
          sc.notes.join(' '),
          sc.simpleNotes.join(' '),
          sc.formula.join(' '),
          sc.stepPattern.join(' '),
          sc.mood ?? '',
          ...sc.aliases,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === 'notes') list = [...list].sort((a, b) => a.noteCount - b.noteCount);
    return list;
  }, [
    sourceScales,
    savedOnly,
    favoriteScaleIds,
    familyFilter,
    noteCountFilter,
    patternQuery,
    searchQuery,
    sortBy,
  ]);

  const clearFilters = () => {
    setSelectedRoot(0);
    setFamilyFilter('All');
    setNoteCountFilter('all');
    setPatternQuery('');
    setSearchQuery('');
    setSavedOnly(false);
    setSortBy('default');
  };

  const hasActiveFilters =
    familyFilter !== 'All' ||
    noteCountFilter !== 'all' ||
    patternQuery.trim() !== '' ||
    searchQuery.trim() !== '' ||
    savedOnly ||
    selectedRoot === 'all';

  const quickPlayScale = (e: React.MouseEvent, scale: ScaleInstance) => {
    e.stopPropagation();
    const seq = getScaleMidiSequence(scale, 4, 'asc');
    pianoEngine.playSequence(seq, { bpm: tempoBpm });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Scale Dictionary
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Browse {filteredScales.length} scales and modes
            {selectedRoot !== 'all' ? ` starting on ${formatRootLabel(selectedRoot, notation)}` : ' across all 12 pitch classes'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            Find Scales by Notes
          </button>
        </div>
      </div>

      {/* Root Selector */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0c0d12] p-3.5 sm:p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">Root Note</span>
          <button
            type="button"
            onClick={() => setSelectedRoot(selectedRoot === 'all' ? 0 : 'all')}
            className={`text-xs font-medium transition-colors ${
              selectedRoot === 'all' ? 'text-teal-300' : 'text-zinc-400 hover:text-white'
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

      {/* Search & Filter Row */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:min-w-[220px] sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search scale name, mode, world tradition, or notes (e.g. Dorian, Hirajoshi, Altered)..."
              className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#101219] pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-teal-400/60 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`flex h-10 w-full items-center justify-center gap-2 rounded-lg border px-3.5 text-xs font-medium transition-colors whitespace-nowrap sm:w-auto ${
              showFilters
                ? 'border-teal-400/60 bg-teal-500/20 text-white'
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
                ? 'border-teal-400/60 bg-teal-500/20 text-teal-200'
                : 'border-white/[0.09] bg-[#101219] text-zinc-300 hover:text-white'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${savedOnly ? 'fill-current' : ''}`} />
            Saved
          </button>

          <select
            aria-label="Sort scales"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'default' | 'name' | 'notes')}
            className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#101219] px-3 text-xs text-zinc-200 focus:border-teal-400/60 focus:outline-none sm:w-auto"
          >
            <option value="default">Sort: Family Order</option>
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

        {/* Family Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['All', ...SCALE_FAMILIES] as const).map((fam) => {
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

        {showFilters && (
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#0c0d12] p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Number of Notes</label>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 5, 6, 7, 8] as const).map((cnt) => (
                  <button
                    key={String(cnt)}
                    type="button"
                    onClick={() => setNoteCountFilter(cnt)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      noteCountFilter === cnt
                        ? 'border-teal-400/60 bg-teal-500/25 text-white'
                        : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {cnt === 'all' ? 'Any' : cnt === 8 ? '8+' : `${cnt} notes`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">
                Interval / Step Pattern
              </label>
              <input
                type="text"
                value={patternQuery}
                onChange={(e) => setPatternQuery(e.target.value)}
                placeholder="e.g. W-W-H or b2-3"
                className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#101219] px-3 font-mono text-xs text-white placeholder-zinc-500 focus:border-teal-400/60 focus:outline-none"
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
                className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#101219] px-3 text-xs text-white focus:border-teal-400/60 focus:outline-none"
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
      {filteredScales.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#0c0d12] px-6 py-16 text-center">
          <p className="font-display text-lg font-semibold text-white">No scales match your filters</p>
          <p className="mt-1.5 text-sm text-zinc-400">
            Adjust the note count, interval pattern, or family filter to see more scales.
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredScales.slice(0, 120).map((scale) => {
            const isSaved = favoriteScaleIds.includes(scale.id);
            return (
              <div
                key={scale.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectScale(scale)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectScale(scale);
                  }
                }}
                className="group flex cursor-pointer flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0d0e14] p-4 transition-all hover:border-teal-400/45 hover:bg-[#12141e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-display text-lg font-bold tracking-tight text-white group-hover:text-teal-100">
                        {scale.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500">
                        <span>{scale.family}</span>
                        <span aria-hidden="true">·</span>
                        <span>{scale.noteCount} notes</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Play ${scale.name}`}
                        onClick={(e) => quickPlayScale(e, scale)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-300 transition-colors hover:border-teal-400/60 hover:bg-teal-500/20 hover:text-white"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={isSaved ? 'Unsave scale' : 'Save scale'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(scale.id);
                        }}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                          isSaved
                            ? 'border-teal-400/40 bg-teal-500/20 text-teal-300'
                            : 'border-white/[0.08] bg-white/[0.03] text-zinc-500 hover:text-white'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {scale.mood && (
                    <p className="mt-2.5 text-xs text-zinc-400">{scale.mood}</p>
                  )}
                </div>

                <div className="mt-4 space-y-1.5 border-t border-white/[0.06] pt-2.5">
                  <div className="truncate font-mono text-xs text-zinc-100">
                    {scale.notes.join(' · ')}
                  </div>
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="truncate text-teal-300">{scale.formula.join('-')}</span>
                    <span className="shrink-0 text-zinc-500">{scale.stepPattern.slice(0, 7).join('-')}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
