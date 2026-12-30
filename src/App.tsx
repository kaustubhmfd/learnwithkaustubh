import { useCallback, useEffect, useState } from 'react';
import { pianoEngine } from './audio/pianoEngine';
import { BrandFooter } from './components/BrandFooter';
import { BrandHeader } from './components/BrandHeader';
import { ChordDetailModal } from './components/ChordDetailModal';
import { ChordDictionaryView } from './components/ChordDictionaryView';
import { CoursesView } from './components/CoursesView';
import { FinderView } from './components/FinderView';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { MusicUtilitiesView } from './components/MusicUtilitiesView';
import { NotFoundView } from './components/NotFoundView';
import { PWAUpdateToast } from './components/PWAUpdateToast';
import { ScaleDetailModal } from './components/ScaleDetailModal';
import { ScaleDictionaryView } from './components/ScaleDictionaryView';
import { usePreferences } from './hooks/usePreferences';
import {
  AppRoute,
  FINDER_PATHS,
  SECTION_PATHS,
  UTILITY_PATHS,
  UtilityToolRoute,
  applyRouteSeo,
  buildSectionPath,
  parseRoute,
} from './routing/router';
import { getChordById } from './theory/chords';
import { getScaleById } from './theory/scales';
import { ChordInstance, NavSection, ScaleInstance } from './theory/types';

function readInitialRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return { kind: 'section', section: 'chords', chordId: null, path: '/' };
  }
  return parseRoute(window.location.pathname);
}

export default function App() {
  const { prefs, updatePrefs, toggleFavoriteChord, toggleFavoriteScale } = usePreferences();
  const [route, setRoute] = useState<AppRoute>(readInitialRoute);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedChordId, setSelectedChordId] = useState<string | null>(() => {
    const initial = readInitialRoute();
    return initial.kind === 'section' && initial.section === 'chords' ? initial.chordId : null;
  });
  const [selectedScaleId, setSelectedScaleId] = useState<string | null>(() => {
    const initial = readInitialRoute();
    return initial.kind === 'section' && initial.section === 'scales' ? initial.scaleId : null;
  });
  const [scaleModalBackLabel, setScaleModalBackLabel] = useState<string>('Back to Scale Dictionary');
  const [muted, setMuted] = useState(false);

  const activeNav: NavSection | null = route.kind === 'section' ? route.section : null;

  const navigateTo = useCallback((rawPath: string, options?: { replace?: boolean; scrollTop?: boolean }) => {
    const nextRoute = parseRoute(rawPath);
    if (typeof window !== 'undefined') {
      if (options?.replace) {
        window.history.replaceState(null, '', nextRoute.path);
      } else if (window.location.pathname !== nextRoute.path) {
        window.history.pushState(null, '', nextRoute.path);
      }
    }
    setRoute(nextRoute);
    if (options?.scrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Sync browser Back / Forward buttons
  useEffect(() => {
    const onPopState = () => {
      const next = parseRoute(window.location.pathname);
      setRoute(next);
      if (next.kind === 'section' && next.section === 'chords') {
        setSelectedScaleId(null);
        setSelectedChordId(next.chordId);
      } else if (next.kind === 'section' && next.section === 'scales') {
        setSelectedChordId(null);
        setSelectedScaleId(next.scaleId);
      } else {
        setSelectedChordId(null);
        setSelectedScaleId(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Keep page title, meta description, canonical URL, OpenGraph, and robots tag synced with active route
  useEffect(() => {
    applyRouteSeo(route);
  }, [route]);

  // Preload real concert grand piano samples in background and sync master volume
  useEffect(() => {
    pianoEngine.preload();
  }, []);

  useEffect(() => {
    pianoEngine.setVolume(muted ? 0 : prefs.volume);
  }, [prefs.volume, muted]);

  // Global Cmd/Ctrl + K search shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const selectedChord: ChordInstance | undefined = selectedChordId
    ? getChordById(selectedChordId, prefs.notation)
    : undefined;

  const selectedScale: ScaleInstance | undefined = selectedScaleId
    ? getScaleById(selectedScaleId, prefs.notation)
    : undefined;

  const handleNavigate = (section: NavSection, finderTab?: 'chords' | 'scales') => {
    setSelectedChordId(null);
    setSelectedScaleId(null);
    const targetPath = buildSectionPath(section, finderTab ? { finderTab } : undefined);
    navigateTo(targetPath, { scrollTop: true });
  };

  const handleOpenChord = (chord: ChordInstance) => {
    setSelectedScaleId(null);
    setSelectedChordId(chord.id);
    if (activeNav === 'chords') {
      navigateTo(`${SECTION_PATHS.chords}/${encodeURIComponent(chord.id)}`);
    }
  };

  const handleOpenChordById = (chordId: string) => {
    setSelectedScaleId(null);
    setSelectedChordId(chordId);
    if (activeNav === 'chords') {
      navigateTo(`${SECTION_PATHS.chords}/${encodeURIComponent(chordId)}`);
    }
  };

  const handleCloseChordModal = () => {
    setSelectedChordId(null);
    if (route.kind === 'section' && route.section === 'chords' && route.chordId) {
      navigateTo(SECTION_PATHS.chords, { replace: true });
    }
  };

  const handleOpenScale = (scale: ScaleInstance) => {
    setSelectedChordId(null);
    setScaleModalBackLabel(
      activeNav === 'utilities' ? 'Back to Key Finder' : 'Back to Scale Dictionary'
    );
    setSelectedScaleId(scale.id);
    if (activeNav === 'scales') {
      navigateTo(`${SECTION_PATHS.scales}/${encodeURIComponent(scale.id)}`);
    }
  };

  const handleOpenScaleById = (scaleId: string, backLabel?: string) => {
    setSelectedChordId(null);
    setScaleModalBackLabel(
      backLabel ?? (activeNav === 'utilities' ? 'Back to Key Finder' : 'Back to Scale Dictionary')
    );
    setSelectedScaleId(scaleId);
    if (activeNav === 'scales') {
      navigateTo(`${SECTION_PATHS.scales}/${encodeURIComponent(scaleId)}`);
    }
  };

  const handleCloseScaleModal = () => {
    setSelectedScaleId(null);
    if (route.kind === 'section' && route.section === 'scales' && route.scaleId) {
      navigateTo(SECTION_PATHS.scales, { replace: true });
    }
  };

  const handleSelectUtilityTool = (tool: UtilityToolRoute) => {
    navigateTo(UTILITY_PATHS[tool], { scrollTop: false });
  };

  const handleFinderModeChange = (mode: 'chords' | 'scales') => {
    navigateTo(FINDER_PATHS[mode], { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#060608] text-white">
      <BrandHeader
        activeNav={activeNav}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
        prefs={prefs}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        onUpdatePrefs={updatePrefs}
      />

      {/* Active Workspace View */}
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {route.kind === 'not-found' && (
          <NotFoundView
            requestedPath={route.path}
            onNavigate={(section) => handleNavigate(section)}
          />
        )}

        {route.kind === 'section' && route.section === 'chords' && (
          <ChordDictionaryView
            notation={prefs.notation}
            onChangeNotation={(n) => updatePrefs({ notation: n })}
            onSelectChord={handleOpenChord}
            favoriteChordIds={prefs.favorites.chords}
            onToggleFavorite={toggleFavoriteChord}
            onGoToFinder={() => handleNavigate('finder', 'chords')}
          />
        )}

        {route.kind === 'section' && route.section === 'scales' && (
          <ScaleDictionaryView
            notation={prefs.notation}
            onChangeNotation={(n) => updatePrefs({ notation: n })}
            onSelectScale={handleOpenScale}
            favoriteScaleIds={prefs.favorites.scales}
            onToggleFavorite={toggleFavoriteScale}
            tempoBpm={prefs.tempoBpm}
            onGoToFinder={() => handleNavigate('finder', 'scales')}
          />
        )}

        {route.kind === 'section' && route.section === 'finder' && (
          <FinderView
            key={route.finderTab}
            notation={prefs.notation}
            onSelectChord={handleOpenChord}
            onSelectScale={handleOpenScale}
            showLabels={prefs.showNoteLabels}
            initialMode={route.finderTab}
            onModeChange={handleFinderModeChange}
          />
        )}

        {route.kind === 'section' && route.section === 'utilities' && (
          <MusicUtilitiesView
            notation={prefs.notation}
            onChangeNotation={(n) => updatePrefs({ notation: n })}
            onOpenScale={(scaleId) => handleOpenScaleById(scaleId, 'Back to Key Finder')}
            activeTool={route.utilityTool}
            onSelectTool={handleSelectUtilityTool}
          />
        )}

        {route.kind === 'section' && route.section === 'courses' && <CoursesView />}
      </main>

      <BrandFooter activeNav={activeNav} onNavigate={handleNavigate} />

      {/* Modals */}
      {selectedChord && (
        <ChordDetailModal
          chord={selectedChord}
          notation={prefs.notation}
          isFavorite={prefs.favorites.chords.includes(selectedChord.id)}
          onToggleFavorite={toggleFavoriteChord}
          onClose={handleCloseChordModal}
          showLabels={prefs.showNoteLabels}
          tempoBpm={prefs.tempoBpm}
        />
      )}

      {selectedScale && (
        <ScaleDetailModal
          scale={selectedScale}
          notation={prefs.notation}
          isFavorite={prefs.favorites.scales.includes(selectedScale.id)}
          onToggleFavorite={toggleFavoriteScale}
          onSelectScale={(scaleId) => {
            setSelectedScaleId(scaleId);
            if (activeNav === 'scales') {
              navigateTo(`${SECTION_PATHS.scales}/${encodeURIComponent(scaleId)}`, {
                replace: true,
              });
            }
          }}
          onOpenChord={handleOpenChordById}
          onClose={handleCloseScaleModal}
          showLabels={prefs.showNoteLabels}
          tempoBpm={prefs.tempoBpm}
          onTempoChange={(bpm) => updatePrefs({ tempoBpm: bpm })}
          backLabel={scaleModalBackLabel}
        />
      )}

      <GlobalSearchModal
        open={searchOpen}
        notation={prefs.notation}
        onClose={() => setSearchOpen(false)}
        onSelectChord={handleOpenChord}
        onSelectScale={handleOpenScale}
      />

      <PWAUpdateToast />
    </div>
  );
}
