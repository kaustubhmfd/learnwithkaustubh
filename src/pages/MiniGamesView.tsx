import React, { useEffect, useMemo, useState } from 'react';
import {
  AudioLines,
  BarChart3,
  ChevronRight,
  Ear,
  Keyboard,
  Layers,
  Music,
  Play,
} from 'lucide-react';
import { MiniGameRoute } from '../routing/router';
import { GuessTheInstrumentGame } from './mini-games/GuessTheInstrumentGame';
import { GuessTheNoteGame } from './mini-games/GuessTheNoteGame';
import { MajorOrMinorGame } from './mini-games/MajorOrMinorGame';
import { FindTheKeyGame } from './mini-games/FindTheKeyGame';
import { BuildTheChordGame } from './mini-games/BuildTheChordGame';
import {
  StoredGameProgress,
  getTabSessionId,
  readIsolatedProgress,
} from './mini-games/gameLogic';
import { instrumentEngine } from '../services/audio/instrumentEngine';
import { XpStreakBanner } from './mini-games/XpStreakBanner';
import {
  MINI_GAMES_PROFILE_STORAGE_KEY,
  MiniGameId,
  MiniGamesProfile,
  readMiniGamesProfile,
} from './mini-games/xpStreakStore';

import imgGuessInstrument from '../assets/images/game_guess_instrument_1798899332561.jpg';
import imgGuessNote from '../assets/images/game_guess_note_1798899332650.jpg';
import imgMajorMinor from '../assets/images/game_major_minor_1798899332498.jpg';
import imgBuildChord from '../assets/images/game_build_chord_1798899332969.jpg';

interface MiniGamesViewProps {
  activeGame: MiniGameRoute;
  onSelectGame: (game: MiniGameRoute) => void;
}

interface GameCardConfig {
  id: MiniGameId;
  title: string;
  description: string;
  meta: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
  hoverBorder: string;
  iconBox: string;
  statAccent: string;
  barColor: string;
  ctaClass: string;
  focusRing: string;
  radialGlow: string;
  image?: string;
  imagePosition?: string;
  customVisual?: 'find-the-key';
}

const GAME_CARDS: GameCardConfig[] = [
  {
    id: 'guess-instrument',
    title: 'Guess the Instrument',
    description:
      'Hear Indian, Western, and percussion recordings — from Sitar, Tabla, and Ghatam to Piano, Violin, Brass, and Drums.',
    meta: 'Difficulty: Beginner · 19 Instruments',
    icon: AudioLines,
    hoverBorder: 'hover:border-violet-400/50',
    iconBox: 'border-violet-400/35 bg-violet-500/20 text-violet-200',
    statAccent: 'text-violet-300',
    barColor: 'bg-gradient-to-r from-violet-500 to-indigo-400',
    ctaClass:
      'bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500 shadow-lg shadow-violet-950/40',
    focusRing: 'focus-visible:ring-violet-300',
    radialGlow:
      'radial-gradient(65% 85% at 100% 0%, rgba(139, 92, 246, 0.22), transparent 65%)',
    image: imgGuessInstrument,
    imagePosition: 'object-center',
  },
  {
    id: 'guess-note',
    title: 'Guess the Note',
    description:
      'Listen to a single grand piano note in the middle octave (C4 to B4) and identify it across all 12 chromatic notes.',
    meta: 'Difficulty: Beginner · C4–B4 Pitch Ear',
    icon: Music,
    hoverBorder: 'hover:border-teal-400/50',
    iconBox: 'border-teal-400/35 bg-teal-500/20 text-teal-200',
    statAccent: 'text-teal-300',
    barColor: 'bg-gradient-to-r from-teal-400 to-cyan-400',
    ctaClass:
      'bg-gradient-to-r from-blue-600 to-teal-500 text-white hover:from-blue-500 hover:to-teal-400 shadow-lg shadow-teal-950/40',
    focusRing: 'focus-visible:ring-teal-300',
    radialGlow:
      'radial-gradient(65% 85% at 100% 0%, rgba(20, 184, 166, 0.22), transparent 65%)',
    image: imgGuessNote,
    imagePosition: 'object-[70%_35%]',
  },
  {
    id: 'major-or-minor',
    title: 'Major or Minor?',
    description:
      'Hear grand piano triads across all 12 keys and decide quickly whether each chord sounds Major or Minor.',
    meta: 'Difficulty: Beginner · All 12 Keys',
    icon: Ear,
    hoverBorder: 'hover:border-sky-400/50',
    iconBox: 'border-sky-400/35 bg-sky-500/20 text-sky-200',
    statAccent: 'text-sky-300',
    barColor: 'bg-gradient-to-r from-sky-400 to-indigo-400',
    ctaClass:
      'bg-gradient-to-r from-sky-600 to-indigo-600 text-white hover:from-sky-500 hover:to-indigo-500 shadow-lg shadow-sky-950/40',
    focusRing: 'focus-visible:ring-sky-300',
    radialGlow:
      'radial-gradient(65% 85% at 100% 0%, rgba(56, 189, 248, 0.22), transparent 65%)',
    image: imgMajorMinor,
    imagePosition: 'object-center',
  },
  {
    id: 'find-the-key',
    title: 'Find the Key',
    description:
      'Beat the timer by clicking the matching piano key — including sharps, flats, and enharmonics like E#, Fb, B#, and Cb.',
    meta: 'Difficulty: Beginner · Timed Keyboard',
    icon: Keyboard,
    hoverBorder: 'hover:border-amber-400/50',
    iconBox: 'border-amber-400/35 bg-amber-500/20 text-amber-200',
    statAccent: 'text-amber-300',
    barColor: 'bg-gradient-to-r from-amber-400 to-orange-400',
    ctaClass:
      'bg-gradient-to-r from-amber-500 to-orange-500 text-[#060608] hover:from-amber-400 hover:to-orange-400 shadow-lg shadow-amber-950/40',
    focusRing: 'focus-visible:ring-amber-300',
    radialGlow:
      'radial-gradient(65% 85% at 100% 0%, rgba(245, 158, 11, 0.20), transparent 65%)',
    customVisual: 'find-the-key',
  },
  {
    id: 'build-the-chord',
    title: 'Build the Chord',
    description:
      'Select all three notes of each Major or Minor triad directly on the piano in Root, 1st, or 2nd inversion.',
    meta: 'Difficulty: Beginner · Triads & Inversions',
    icon: Layers,
    hoverBorder: 'hover:border-emerald-400/50',
    iconBox: 'border-emerald-400/35 bg-emerald-500/20 text-emerald-200',
    statAccent: 'text-emerald-300',
    barColor: 'bg-gradient-to-r from-emerald-400 to-teal-400',
    ctaClass:
      'bg-gradient-to-r from-emerald-500 to-teal-500 text-[#060608] hover:from-emerald-400 hover:to-teal-400 shadow-lg shadow-emerald-950/40',
    focusRing: 'focus-visible:ring-emerald-300',
    radialGlow:
      'radial-gradient(65% 85% at 100% 0%, rgba(16, 185, 129, 0.20), transparent 65%)',
    image: imgBuildChord,
    imagePosition: 'object-center',
  },
];

/**
 * Musically accurate 1-octave C–B studio piano illustration (2-3 black-key grouping)
 * with subtle warm amber spotlight for the Find the Key card.
 */
const FindTheKeyOctaveArtwork: React.FC = () => {
  // Exact 7 white keys: C, D, E, F, G, A, B
  const whiteKeys = [0, 1, 2, 3, 4, 5, 6];
  // Exact black-key center boundaries relative to white-key index:
  // Group of 2: C# (1), D# (2); Group of 3: F# (4), G# (5), A# (6)
  const blackKeys = [
    { boundary: 1, highlighted: false },
    { boundary: 2, highlighted: false },
    { boundary: 4, highlighted: true }, // F# / Gb spotlight
    { boundary: 5, highlighted: false },
    { boundary: 6, highlighted: false },
  ];

  return (
    <div
      aria-hidden="true"
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#090807] px-6 pt-5 pb-6 transition-transform duration-500 ease-out group-hover:scale-[1.035]"
    >
      {/* Warm studio amber spotlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(70% 85% at 58% 22%, rgba(245, 158, 11, 0.34), rgba(234, 88, 12, 0.08) 52%, transparent 78%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(50% 60% at 15% 100%, rgba(120, 53, 15, 0.25), transparent 70%)',
        }}
      />

      {/* Keyboard chassis */}
      <div className="relative w-full max-w-[268px] rounded-xl border border-white/[0.12] bg-[#060608]/95 p-2 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.95)]">
        <div className="relative h-[94px] w-full">
          {/* 7 White keys */}
          <div className="flex h-full w-full gap-[2.5px]">
            {whiteKeys.map((k) => (
              <div
                key={k}
                className="flex h-full flex-1 flex-col items-center justify-end rounded-b-[4px] bg-gradient-to-b from-[#d8dbe2] via-[#f5f6f8] to-[#cfd5e0] pb-1.5 shadow-[inset_0_-3px_5px_rgba(15,23,42,0.16)]"
              >
                {k === 0 && (
                  <span className="font-mono text-[8px] font-bold text-zinc-500">C</span>
                )}
              </div>
            ))}
          </div>

          {/* 5 Black keys (accurate 2 + 3 pattern) */}
          {blackKeys.map((bk) => (
            <div
              key={bk.boundary}
              style={{
                left: `${(bk.boundary / 7) * 100}%`,
                width: `${(0.6 / 7) * 100}%`,
                transform: 'translateX(-50%)',
              }}
              className={`absolute top-0 z-10 h-[60%] rounded-b-[3.5px] border ${
                bk.highlighted
                  ? 'border-amber-200/80 bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_18px_rgba(245,158,11,0.75)]'
                  : 'border-black bg-gradient-to-b from-[#2f323d] via-[#171921] to-[#08090d] shadow-[0_4px_8px_rgba(0,0,0,0.75)]'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

interface GameCardMediaProps {
  config: GameCardConfig;
}

const GameCardMedia: React.FC<GameCardMediaProps> = ({ config }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const Icon = config.icon;

  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#090a10]">
      {config.customVisual === 'find-the-key' ? (
        <FindTheKeyOctaveArtwork />
      ) : config.image && !imgFailed ? (
        <img
          src={config.image}
          alt={config.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover ${
            config.imagePosition ?? 'object-center'
          } transition-transform duration-500 ease-out group-hover:scale-[1.045]`}
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center"
          style={{ background: config.radialGlow }}
        >
          <Icon className="h-12 w-12 text-white/35" strokeWidth={1.5} />
        </div>
      )}

      {/* Subtle bottom scrim merging media cleanly into card surface */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0c0d13] via-[#0c0d13]/25 to-transparent"
      />
      {/* Corner icon emblem */}
      <div
        className={`absolute bottom-3 left-5 flex h-10 w-10 items-center justify-center rounded-xl border backdrop-blur-sm ${config.iconBox}`}
      >
        <Icon className="h-5 w-5" strokeWidth={1.9} />
      </div>
    </div>
  );
};

export const MiniGamesView: React.FC<MiniGamesViewProps> = ({
  activeGame,
  onSelectGame,
}) => {
  // Strictly isolated per-tab/browser session ID (never shared globally across users or tabs)
  const sessionId = useMemo(() => getTabSessionId(), []);
  const [userInitiatedLaunch, setUserInitiatedLaunch] = useState(false);

  const [instrumentProgress, setInstrumentProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('guess-instrument', sessionId)
  );
  const [noteProgress, setNoteProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('guess-note', sessionId)
  );
  const [majorMinorProgress, setMajorMinorProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('major-or-minor', sessionId)
  );
  const [findKeyProgress, setFindKeyProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('find-the-key', sessionId)
  );
  const [buildChordProgress, setBuildChordProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('build-the-chord', sessionId)
  );

  const [profile, setProfile] = useState<MiniGamesProfile>(() => readMiniGamesProfile());
  const [lastXpDelta, setLastXpDelta] = useState<number | null>(null);

  const handleProfileUpdate = (nextProfile: MiniGamesProfile, xpDelta: number) => {
    setProfile(nextProfile);
    setLastXpDelta(xpDelta);
  };

  // Keep XP & streak in sync if another tab in the same browser profile updates localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === MINI_GAMES_PROFILE_STORAGE_KEY) {
        setProfile(readMiniGamesProfile());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Re-read fresh localStorage snapshot and stop playing audio when returning to the hub
  useEffect(() => {
    if (activeGame === 'hub') {
      instrumentEngine.stopAll();
      setProfile(readMiniGamesProfile());
    }
  }, [activeGame]);

  const handleLaunchGame = (game: MiniGameRoute) => {
    setUserInitiatedLaunch(true);
    setLastXpDelta(null);
    onSelectGame(game);
  };

  if (activeGame === 'guess-instrument') {
    return (
      <GuessTheInstrumentGame
        sessionId={sessionId}
        profile={profile}
        lastXpDelta={lastXpDelta}
        autoStartAudio={userInitiatedLaunch}
        onBack={() => onSelectGame('hub')}
        onProgressChange={setInstrumentProgress}
        onProfileUpdate={handleProfileUpdate}
      />
    );
  }

  if (activeGame === 'guess-note') {
    return (
      <GuessTheNoteGame
        sessionId={sessionId}
        profile={profile}
        lastXpDelta={lastXpDelta}
        autoStartAudio={userInitiatedLaunch}
        onBack={() => onSelectGame('hub')}
        onProgressChange={setNoteProgress}
        onProfileUpdate={handleProfileUpdate}
      />
    );
  }

  if (activeGame === 'major-or-minor') {
    return (
      <MajorOrMinorGame
        sessionId={sessionId}
        profile={profile}
        lastXpDelta={lastXpDelta}
        autoStartAudio={userInitiatedLaunch}
        onBack={() => onSelectGame('hub')}
        onProgressChange={setMajorMinorProgress}
        onProfileUpdate={handleProfileUpdate}
      />
    );
  }

  if (activeGame === 'find-the-key') {
    return (
      <FindTheKeyGame
        sessionId={sessionId}
        profile={profile}
        lastXpDelta={lastXpDelta}
        onBack={() => onSelectGame('hub')}
        onProgressChange={setFindKeyProgress}
        onProfileUpdate={handleProfileUpdate}
      />
    );
  }

  if (activeGame === 'build-the-chord') {
    return (
      <BuildTheChordGame
        sessionId={sessionId}
        profile={profile}
        lastXpDelta={lastXpDelta}
        autoStartAudio={userInitiatedLaunch}
        onBack={() => onSelectGame('hub')}
        onProgressChange={setBuildChordProgress}
        onProfileUpdate={handleProfileUpdate}
      />
    );
  }

  const sessionMap: Record<MiniGameId, StoredGameProgress> = {
    'guess-instrument': instrumentProgress,
    'guess-note': noteProgress,
    'major-or-minor': majorMinorProgress,
    'find-the-key': findKeyProgress,
    'build-the-chord': buildChordProgress,
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Arcade Header */}
      <header className="max-w-2xl">
        <h1
          className="font-display font-bold tracking-tight text-white"
          style={{ fontSize: 'clamp(1.85rem, 3.6vw, 2.55rem)', lineHeight: 1.12 }}
        >
          Mini Games
        </h1>
        <p className="mt-2 font-display text-base font-medium tracking-tight text-zinc-300 sm:text-lg">
          Play. Learn. Improve.
        </p>
      </header>

      {/* Dashboard Stats Overview: XP, Daily Streak, Games Played & Accuracy */}
      <XpStreakBanner profile={profile} showOverview />

      {/* 5 Game Cards + Balanced Practice Breakdown Card (3×2 Desktop / 2×3 Tablet / 1-col Mobile) */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {GAME_CARDS.map((card) => {
          const session = sessionMap[card.id];
          const allTime = profile.games[card.id];
          const allTimeAccuracy =
            allTime && allTime.answered > 0
              ? Math.round((allTime.correct / allTime.answered) * 100)
              : null;

          return (
            <article
              key={card.id}
              className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.1] bg-[#0c0d13] transition-[border-color,transform] duration-200 hover:-translate-y-0.5 ${card.hoverBorder}`}
            >
              <div>
                <GameCardMedia config={card} />

                <div className="px-5 pt-3 pb-2 sm:px-6">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-[22px]">
                      {card.title}
                    </h2>
                    {session.answered > 0 ? (
                      <span
                        className={`shrink-0 pt-1 font-mono text-[11px] font-semibold tabular-nums ${card.statAccent}`}
                      >
                        {session.score}/{session.answered}
                      </span>
                    ) : allTimeAccuracy !== null ? (
                      <span
                        className={`shrink-0 pt-1 font-mono text-[11px] font-semibold tabular-nums ${card.statAccent}`}
                      >
                        {allTimeAccuracy}%
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                    {card.description}
                  </p>

                  <p className="mt-3 text-xs font-medium text-zinc-500">
                    {card.meta}
                  </p>
                </div>
              </div>

              <div className="px-5 pt-4 pb-5 sm:px-6 sm:pb-6">
                <button
                  type="button"
                  onClick={() => handleLaunchGame(card.id)}
                  className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 ${card.ctaClass} ${card.focusRing}`}
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Play Now</span>
                </button>
              </div>
            </article>
          );
        })}

        {/* 6th Summary Tile — Keeps desktop 3×2 & tablet 2×3 grids cleanly balanced */}
        <aside
          aria-label="Practice breakdown by game"
          className="flex flex-col justify-between rounded-3xl border border-white/[0.09] bg-[#0c0d13] p-5 sm:p-6"
        >
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] text-zinc-200">
                <BarChart3 className="h-5 w-5" strokeWidth={1.8} />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight text-white">
                  Practice Breakdown
                </h2>
                <p className="text-xs text-zinc-500">All-time accuracy by game</p>
              </div>
            </div>

            <div className="mt-5 space-y-3.5">
              {GAME_CARDS.map((card) => {
                const stats = profile.games[card.id];
                const pct =
                  stats && stats.answered > 0
                    ? Math.round((stats.correct / stats.answered) * 100)
                    : null;

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleLaunchGame(card.id)}
                    className="group/row block w-full rounded-xl px-2 py-1.5 -mx-2 text-left transition-colors hover:bg-white/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-zinc-200 group-hover/row:text-white">
                        {card.title}
                      </span>
                      <span className="flex shrink-0 items-center gap-1 font-mono tabular-nums text-zinc-400">
                        {pct !== null ? (
                          <>
                            <span className="text-zinc-200">{pct}%</span>
                            <span className="text-[11px] text-zinc-500">
                              ({stats.answered})
                            </span>
                          </>
                        ) : (
                          <span className="text-[11px] text-zinc-500">Unplayed</span>
                        )}
                        <ChevronRight className="h-3.5 w-3.5 text-zinc-600 transition-transform group-hover/row:translate-x-0.5 group-hover/row:text-zinc-300" />
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-out ${card.barColor}`}
                        style={{ transform: `scaleX(${(pct ?? 0) / 100})` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-5 text-[11px] leading-relaxed text-zinc-500">
            Progress, XP, and daily streaks save automatically in this browser across all five games.
          </p>
        </aside>
      </div>
    </div>
  );
};
