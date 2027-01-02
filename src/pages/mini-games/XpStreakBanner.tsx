import React, { useEffect, useRef, useState } from 'react';
import { Flame, Sparkles, Target, Trophy } from 'lucide-react';
import {
  MiniGameId,
  MiniGamesProfile,
  formatXp,
  getEffectiveStreakInfo,
} from './xpStreakStore';

interface XpStreakBannerProps {
  profile: MiniGamesProfile;
  lastXpDelta?: number | null;
  compact?: boolean;
  showOverview?: boolean;
}

const ALL_GAME_IDS: MiniGameId[] = [
  'guess-instrument',
  'guess-note',
  'major-or-minor',
  'find-the-key',
  'build-the-chord',
];

export function computeProfileTotals(profile: MiniGamesProfile): {
  totalPlayed: number;
  totalCorrect: number;
  accuracy: number | null;
} {
  let totalPlayed = 0;
  let totalCorrect = 0;
  for (const id of ALL_GAME_IDS) {
    const g = profile.games[id];
    if (g) {
      totalPlayed += g.answered;
      totalCorrect += g.correct;
    }
  }
  const accuracy = totalPlayed > 0 ? Math.round((totalCorrect / totalPlayed) * 100) : null;
  return { totalPlayed, totalCorrect, accuracy };
}

export const XpStreakBanner: React.FC<XpStreakBannerProps> = ({
  profile,
  lastXpDelta = null,
  compact = false,
  showOverview = false,
}) => {
  const { displayStreak, playedToday, statusMessage } = getEffectiveStreakInfo(profile);
  const { totalPlayed, totalCorrect, accuracy } = computeProfileTotals(profile);
  const dayLabel = displayStreak === 1 ? 'day' : 'days';

  const prevXpRef = useRef(profile.xp);
  const [xpPopKey, setXpPopKey] = useState(0);

  useEffect(() => {
    if (profile.xp !== prevXpRef.current) {
      prevXpRef.current = profile.xp;
      setXpPopKey((k) => k + 1);
    }
  }, [profile.xp]);

  const deltaLabel =
    lastXpDelta === null
      ? null
      : lastXpDelta > 0
      ? `+${formatXp(lastXpDelta)} XP`
      : lastXpDelta < 0
      ? `${formatXp(lastXpDelta)} XP`
      : '0 XP';

  const flameActive = playedToday && displayStreak > 0;
  const flameWaiting = !playedToday && displayStreak > 0;

  if (showOverview) {
    return (
      <section
        role="region"
        aria-label="Mini Games progress overview"
        className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0c0d13]"
      >
        <div className="grid grid-cols-2 divide-y divide-white/[0.07] lg:grid-cols-4 lg:divide-y-0 lg:divide-x">
          {/* Total XP */}
          <div className="relative p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/[0.12] text-violet-300">
                <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.9} />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Total XP
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-baseline gap-2">
              <span
                key={xpPopKey}
                className={`font-mono text-2xl font-bold tabular-nums text-white sm:text-[28px] ${
                  xpPopKey > 0 ? 'lwk-xp-pop' : ''
                }`}
              >
                {formatXp(profile.xp)}
              </span>
              <span className="text-xs font-medium text-violet-300">XP</span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              +1 correct · −0.25 wrong
            </p>
          </div>

          {/* Daily Streak */}
          <div className="relative border-l border-white/[0.07] p-4 sm:p-5 lg:border-l-0">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors duration-200 ${
                  flameActive
                    ? 'border-amber-400/45 bg-amber-500/[0.16] text-amber-300 shadow-[0_0_20px_-6px_rgba(245,158,11,0.55)]'
                    : flameWaiting
                    ? 'border-amber-400/25 bg-amber-500/[0.08] text-amber-200'
                    : 'border-white/[0.1] bg-white/[0.04] text-zinc-400'
                }`}
              >
                <Flame
                  className={`h-[18px] w-[18px] ${
                    flameActive ? 'lwk-arcade-flame fill-amber-400/35' : ''
                  }`}
                  strokeWidth={1.9}
                />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Daily Streak
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
              <span className="font-mono text-2xl font-bold tabular-nums text-white sm:text-[28px]">
                {displayStreak}
              </span>
              <span className="text-xs font-medium text-zinc-300">{dayLabel}</span>
            </div>
            <p className="mt-1 truncate text-[11px] text-zinc-500" title={statusMessage}>
              {profile.bestDailyStreak > 0
                ? `Best: ${profile.bestDailyStreak} ${profile.bestDailyStreak === 1 ? 'day' : 'days'} · ${
                    flameActive ? 'Active today' : 'Play to keep it'
                  }`
                : statusMessage}
            </p>
          </div>

          {/* Total Games Played */}
          <div className="relative p-4 sm:p-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/[0.12] text-sky-300">
                <Trophy className="h-[18px] w-[18px]" strokeWidth={1.9} />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Games Played
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
              <span className="font-mono text-2xl font-bold tabular-nums text-white sm:text-[28px]">
                {totalPlayed}
              </span>
              <span className="text-xs font-medium text-zinc-400">
                {totalPlayed === 1 ? 'round' : 'rounds'}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              {totalPlayed > 0
                ? `${totalCorrect} correct answers overall`
                : 'Start any game to build stats'}
            </p>
          </div>

          {/* Correct & Accuracy */}
          <div className="relative border-l border-white/[0.07] p-4 sm:p-5 lg:border-l-0">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/[0.12] text-emerald-300">
                <Target className="h-[18px] w-[18px]" strokeWidth={1.9} />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Accuracy
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-baseline gap-2">
              <span className="font-mono text-2xl font-bold tabular-nums text-white sm:text-[28px]">
                {accuracy !== null ? `${accuracy}%` : '—'}
              </span>
              {totalPlayed > 0 && (
                <span className="font-mono text-xs tabular-nums text-zinc-400">
                  {totalCorrect}/{totalPlayed}
                </span>
              )}
            </div>
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]"
              role="progressbar"
              aria-valuenow={accuracy ?? 0}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Overall accuracy"
            >
              <div
                className="h-full w-full origin-left rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-400 transition-transform duration-500 ease-out"
                style={{ transform: `scaleX(${(accuracy ?? 0) / 100})` }}
              />
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div
      role="region"
      aria-label="Universal XP and Daily Streak"
      className={`rounded-2xl border border-white/[0.09] bg-[#0c0d13] ${
        compact ? 'px-4 py-3 sm:px-5' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        {/* Universal XP */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/[0.12] text-violet-300">
            <Sparkles className="h-5 w-5" strokeWidth={1.9} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5">
              <span
                key={xpPopKey}
                className={`font-mono text-xl font-bold tabular-nums text-white sm:text-2xl ${
                  xpPopKey > 0 ? 'lwk-xp-pop' : ''
                }`}
              >
                {formatXp(profile.xp)} XP
              </span>
              {deltaLabel && (
                <span
                  key={`${xpPopKey}-${deltaLabel}`}
                  className={`lwk-xp-float font-mono text-xs font-semibold tabular-nums ${
                    (lastXpDelta ?? 0) > 0
                      ? 'text-emerald-400'
                      : (lastXpDelta ?? 0) < 0
                      ? 'text-rose-400'
                      : 'text-zinc-400'
                  }`}
                >
                  {deltaLabel}
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-400">
              Shared XP · +1 correct, −0.25 wrong
            </p>
          </div>
        </div>

        {/* Divider */}
        <div className="h-px w-full bg-white/[0.07] sm:h-10 sm:w-px" aria-hidden="true" />

        {/* Daily Streak */}
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors duration-200 ${
              flameActive
                ? 'border-amber-400/45 bg-amber-500/[0.16] text-amber-300 shadow-[0_0_20px_-6px_rgba(245,158,11,0.55)]'
                : flameWaiting
                ? 'border-amber-400/25 bg-amber-500/[0.08] text-amber-200'
                : 'border-white/[0.1] bg-white/[0.04] text-zinc-400'
            }`}
          >
            <Flame
              className={`h-5 w-5 ${
                flameActive ? 'lwk-arcade-flame fill-amber-400/35' : ''
              }`}
              strokeWidth={1.9}
            />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-mono text-xl font-bold tabular-nums text-white sm:text-2xl">
                {displayStreak}
              </span>
              <span className="text-xs font-medium text-zinc-300">
                {dayLabel} streak
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">{statusMessage}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
