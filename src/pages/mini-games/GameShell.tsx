import React from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { StoredGameProgress } from './gameLogic';
import { XpStreakBanner } from './XpStreakBanner';
import { MiniGamesProfile } from './xpStreakStore';

export type GameAccent = 'violet' | 'teal' | 'sky' | 'amber' | 'emerald';

interface GameShellProps {
  title: string;
  subtitle: string;
  accent: GameAccent;
  icon: React.ReactNode;
  profile: MiniGamesProfile;
  lastXpDelta: number | null;
  progress: StoredGameProgress;
  questionNumber: number;
  footerNote: string;
  onBack: () => void;
  onRestart: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}

const ACCENT_STYLES: Record<
  GameAccent,
  {
    iconBox: string;
    scoreLabel: string;
    metricBorder: string;
    restartHover: string;
    focusRing: string;
    glow: string;
  }
> = {
  violet: {
    iconBox: 'border-violet-400/30 bg-violet-500/[0.12] text-violet-300',
    scoreLabel: 'text-violet-300',
    metricBorder: 'border-violet-400/25 bg-violet-500/[0.07]',
    restartHover: 'hover:border-violet-400/45 hover:bg-violet-500/10',
    focusRing: 'focus-visible:ring-violet-400/75',
    glow: 'radial-gradient(50% 100% at 0% 0%, rgba(139, 92, 246, 0.14), transparent 70%)',
  },
  teal: {
    iconBox: 'border-teal-400/30 bg-teal-500/[0.12] text-teal-300',
    scoreLabel: 'text-teal-300',
    metricBorder: 'border-teal-400/25 bg-teal-500/[0.07]',
    restartHover: 'hover:border-teal-400/45 hover:bg-teal-500/10',
    focusRing: 'focus-visible:ring-teal-400/75',
    glow: 'radial-gradient(50% 100% at 0% 0%, rgba(20, 184, 166, 0.14), transparent 70%)',
  },
  sky: {
    iconBox: 'border-sky-400/30 bg-sky-500/[0.12] text-sky-300',
    scoreLabel: 'text-sky-300',
    metricBorder: 'border-sky-400/25 bg-sky-500/[0.07]',
    restartHover: 'hover:border-sky-400/45 hover:bg-sky-500/10',
    focusRing: 'focus-visible:ring-sky-400/75',
    glow: 'radial-gradient(50% 100% at 0% 0%, rgba(56, 189, 248, 0.14), transparent 70%)',
  },
  amber: {
    iconBox: 'border-amber-400/30 bg-amber-500/[0.12] text-amber-300',
    scoreLabel: 'text-amber-300',
    metricBorder: 'border-amber-400/25 bg-amber-500/[0.07]',
    restartHover: 'hover:border-amber-400/45 hover:bg-amber-500/10',
    focusRing: 'focus-visible:ring-amber-400/75',
    glow: 'radial-gradient(50% 100% at 0% 0%, rgba(245, 158, 11, 0.13), transparent 70%)',
  },
  emerald: {
    iconBox: 'border-emerald-400/30 bg-emerald-500/[0.12] text-emerald-300',
    scoreLabel: 'text-emerald-300',
    metricBorder: 'border-emerald-400/25 bg-emerald-500/[0.07]',
    restartHover: 'hover:border-emerald-400/45 hover:bg-emerald-500/10',
    focusRing: 'focus-visible:ring-emerald-400/75',
    glow: 'radial-gradient(50% 100% at 0% 0%, rgba(16, 185, 129, 0.13), transparent 70%)',
  },
};

export const GameShell: React.FC<GameShellProps> = ({
  title,
  subtitle,
  accent,
  icon,
  profile,
  lastXpDelta,
  progress,
  questionNumber,
  footerNote,
  onBack,
  onRestart,
  maxWidthClass = 'max-w-3xl',
  children,
}) => {
  const styles = ACCENT_STYLES[accent];
  const accuracy =
    progress.answered > 0 ? Math.round((progress.score / progress.answered) * 100) : null;

  return (
    <div className={`mx-auto w-full ${maxWidthClass} space-y-5 sm:space-y-6`}>
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.1] bg-[#0d0f16] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.24] hover:bg-white/[0.06] hover:text-white active:scale-[0.98] focus:outline-none focus-visible:ring-2 ${styles.focusRing}`}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Mini Games</span>
        </button>

        <button
          type="button"
          onClick={onRestart}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.1] bg-[#0d0f16] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:text-white active:scale-[0.98] focus:outline-none focus-visible:ring-2 ${styles.restartHover} ${styles.focusRing}`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Restart</span>
        </button>
      </div>

      {/* Universal XP & Daily Streak Bar */}
      <XpStreakBanner profile={profile} lastXpDelta={lastXpDelta} compact />

      {/* Game Header + Compact Tabular Metrics */}
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0c0d13] p-4 sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: styles.glow }}
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div
              className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${styles.iconBox}`}
            >
              {icon}
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-[26px]">
                {title}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:flex sm:shrink-0 sm:items-center sm:gap-2.5">
            <div className={`rounded-xl border px-3 py-2 text-center ${styles.metricBorder}`}>
              <div className={`text-[10px] font-medium uppercase tracking-wider ${styles.scoreLabel}`}>
                Score
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-white">
                {progress.score}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-center">
              <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                Question
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-white">
                #{questionNumber}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-center">
              <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                {accuracy !== null ? 'Accuracy' : 'Streak'}
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-white">
                {accuracy !== null ? `${accuracy}%` : progress.streak}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Stage */}
      {children}

      {/* Quiet Session Metadata Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-zinc-500">
        <span>
          Session streak:{' '}
          <strong className="font-mono tabular-nums text-zinc-300">{progress.streak}</strong>
          {progress.bestStreak > 0 && (
            <>
              {' '}· Best:{' '}
              <strong className="font-mono tabular-nums text-zinc-300">{progress.bestStreak}</strong>
            </>
          )}
        </span>
        <span>{footerNote}</span>
      </div>
    </div>
  );
};
