import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { pianoEngine } from '../services/audio/pianoEngine';
import { AmbientBackground } from '../components/common/AmbientBackground';
import { BrandFooter } from '../components/brand/BrandFooter';
import { BrandHeader } from '../components/brand/BrandHeader';
import { CoursesView } from '../pages/CoursesView';
import { PWAUpdateToast } from '../components/common/PWAUpdateToast';
import { useAppData } from '../contexts/AppDataContext';
import { usePreferences } from '../hooks/usePreferences';

const ChordDictionaryView = lazy(() =>
  import('../pages/ChordDictionaryView').then((m) => ({ default: m.ChordDictionaryView }))
);
const ScaleDictionaryView = lazy(() =>
  import('../pages/ScaleDictionaryView').then((m) => ({ default: m.ScaleDictionaryView }))
);
const FinderView = lazy(() =>
  import('../pages/FinderView').then((m) => ({ default: m.FinderView }))
);
const MusicUtilitiesView = lazy(() =>
  import('../pages/MusicUtilitiesView').then((m) => ({ default: m.MusicUtilitiesView }))
);
const MiniGamesView = lazy(() =>
  import('../pages/MiniGamesView').then((m) => ({ default: m.MiniGamesView }))
);
const NotFoundView = lazy(() =>
  import('../pages/NotFoundView').then((m) => ({ default: m.NotFoundView }))
);
const ChordDetailModal = lazy(() =>
  import('../components/chords/ChordDetailModal').then((m) => ({ default: m.ChordDetailModal }))
);
const ScaleDetailModal = lazy(() =>
  import('../components/scales/ScaleDetailModal').then((m) => ({ default: m.ScaleDetailModal }))
);
const GlobalSearchModal = lazy(() =>
  import('../components/common/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
import {
  AppRoute,
  DEFAULT_ROUTE_PATH,
  FINDER_PATHS,
  GAME_PATHS,
  MiniGameRoute,
  SECTION_PATHS,
  UTILITY_PATHS,
  UtilityToolRoute,
  applyRouteSeo,
  buildSectionPath,
  needsCanonicalRedirect,
  parseRoute,
} from '../routing/router';
import { getChordById } from '../theory/chords';
import { getScaleById } from '../theory/scales';
import { ChordInstance, NavSection, ScaleInstance } from '../types/theory';

function readInitialRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return { kind: 'section', section: 'courses', path: DEFAULT_ROUTE_PATH };
  }
  return parseRoute(window.location.pathname);
}

export default function App() {
  const { theoryVersion, coursesData } = useAppData();
  const { prefs, updatePrefs } = usePreferences();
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

  // Ensure root URL (`/`) canonically updates to `/courses` without pushing a history entry or looping
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const redirectTarget = needsCanonicalRedirect(window.location.pathname);
    if (redirectTarget) {
      window.history.replaceState(
        null,
        '',
        `${redirectTarget}${window.location.search}${window.location.hash}`
      );
    }
  }, []);

  // Sync browser Back / Forward buttons
  useEffect(() => {
    const onPopState = () => {
      const redirectTarget = needsCanonicalRedirect(window.location.pathname);
      if (redirectTarget) {
        window.history.replaceState(
          null,
          '',
          `${redirectTarget}${window.location.search}${window.location.hash}`
        );
      }
      const next = parseRoute(redirectTarget ?? window.location.pathname);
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

  // Keep page title, meta description, canonical URL, OpenGraph, robots, and JSON-LD synced with active route
  useEffect(() => {
    applyRouteSeo(route, coursesData);
  }, [route, coursesData]);

  // Defer concert grand piano sample preload to idle time so initial page paint stays instantaneous
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (win.requestIdleCallback) {
      const id = win.requestIdleCallback(() => pianoEngine.preload(), { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => pianoEngine.preload(), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const level = muted ? 0 : prefs.volume;
    pianoEngine.setVolume(level);
    if (activeNav === 'games') {
      void import('../services/audio/instrumentEngine').then((m) => {
        m.instrumentEngine.setVolume(level);
      });
    }
  }, [prefs.volume, muted, activeNav]);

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

  const handleNavigate = useCallback(
    (section: NavSection, finderTab?: 'chords' | 'scales') => {
      setSelectedChordId(null);
      setSelectedScaleId(null);
      const targetPath = buildSectionPath(section, finderTab ? { finderTab } : undefined);
      navigateTo(targetPath, { scrollTop: true });
    },
    [navigateTo]
  );

  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);
  const handleCloseSearch = useCallback(() => setSearchOpen(false), []);
  const handleToggleMute = useCallback(() => setMuted((m) => !m), []);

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

  const handleOpenCourseSection = useCallback(
    (sectionId?: string) => {
      setSelectedChordId(null);
      setSelectedScaleId(null);
      navigateTo(SECTION_PATHS.courses, { scrollTop: !sectionId });
      if (sectionId) {
        window.setTimeout(() => {
          const el = document.getElementById(sectionId);
          el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
    },
    [navigateTo]
  );

  const handleCloseScaleModal = () => {
    setSelectedScaleId(null);
    if (route.kind === 'section' && route.section === 'scales' && route.scaleId) {
      navigateTo(SECTION_PATHS.scales, { replace: true });
    }
  };

  const handleSelectUtilityTool = (tool: UtilityToolRoute) => {
    navigateTo(UTILITY_PATHS[tool], { scrollTop: false });
  };

  const handleOpenUtilityFromSearch = useCallback(
    (tool: UtilityToolRoute) => {
      setSelectedChordId(null);
      setSelectedScaleId(null);
      navigateTo(UTILITY_PATHS[tool], { scrollTop: true });
    },
    [navigateTo]
  );

  const handleFinderModeChange = (mode: 'chords' | 'scales') => {
    navigateTo(FINDER_PATHS[mode], { replace: true });
  };

  const handleSelectMiniGame = useCallback(
    (game: MiniGameRoute) => {
      navigateTo(GAME_PATHS[game], { scrollTop: true });
    },
    [navigateTo]
  );

  const handleOpenGameFromSearch = useCallback(
    (game: MiniGameRoute) => {
      setSelectedChordId(null);
      setSelectedScaleId(null);
      navigateTo(GAME_PATHS[game], { scrollTop: true });
    },
    [navigateTo]
  );

  return (
    <div className="relative flex min-h-screen flex-col bg-[#060608] text-white">
      <AmbientBackground />
      <BrandHeader
        activeNav={activeNav}
        onNavigate={handleNavigate}
        onOpenSearch={handleOpenSearch}
        prefs={prefs}
        muted={muted}
        onToggleMute={handleToggleMute}
        onUpdatePrefs={updatePrefs}
      />

      {/* Active Workspace View */}
      <main className="relative z-10 mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <Suspense fallback={<div className="min-h-[55vh]" aria-hidden="true" />}>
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
              onGoToFinder={() => handleNavigate('finder', 'chords')}
            />
          )}

          {route.kind === 'section' && route.section === 'scales' && (
            <ScaleDictionaryView
              key={`scales-${theoryVersion}`}
              notation={prefs.notation}
              onChangeNotation={(n) => updatePrefs({ notation: n })}
              onSelectScale={handleOpenScale}
              tempoBpm={prefs.tempoBpm}
              onGoToFinder={() => handleNavigate('finder', 'scales')}
            />
          )}

          {route.kind === 'section' && route.section === 'finder' && (
            <FinderView
              key={route.finderTab}
              notation={prefs.notation}
              onChangeNotation={(n) => updatePrefs({ notation: n })}
              onSelectChord={handleOpenChord}
              onSelectScale={handleOpenScale}
              showLabels={prefs.showNoteLabels}
              tempoBpm={prefs.tempoBpm}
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

          {route.kind === 'section' && route.section === 'games' && (
            <MiniGamesView
              activeGame={route.game}
              onSelectGame={handleSelectMiniGame}
            />
          )}

          {route.kind === 'section' && route.section === 'courses' && <CoursesView />}
        </Suspense>
      </main>

      <BrandFooter activeNav={activeNav} onNavigate={handleNavigate} />

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {selectedChord && (
          <ChordDetailModal
            chord={selectedChord}
            notation={prefs.notation}
            onClose={handleCloseChordModal}
            showLabels={prefs.showNoteLabels}
            tempoBpm={prefs.tempoBpm}
          />
        )}

        {selectedScale && (
          <ScaleDetailModal
            scale={selectedScale}
            notation={prefs.notation}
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

        {searchOpen && (
          <GlobalSearchModal
            open={searchOpen}
            notation={prefs.notation}
            onClose={handleCloseSearch}
            onSelectChord={handleOpenChord}
            onSelectScale={handleOpenScale}
            onSelectCourseSection={handleOpenCourseSection}
            onSelectUtility={handleOpenUtilityFromSearch}
            onSelectGame={handleOpenGameFromSearch}
          />
        )}
      </Suspense>

      <PWAUpdateToast />
    </div>
  );
}
