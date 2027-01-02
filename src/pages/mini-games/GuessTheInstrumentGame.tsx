import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  CheckCircle2,
  Loader2,
  Play,
  XCircle,
} from 'lucide-react';
import {
  INSTRUMENT_MAP,
  InstrumentId,
  instrumentEngine,
} from '../../services/audio/instrumentEngine';
import {
  BalancedPositionBag,
  InstrumentQuestion,
  StoredGameProgress,
  createBalancedPositionBag,
  createInstrumentQuestion,
  readIsolatedProgress,
  writeIsolatedProgress,
} from './gameLogic';
import { GameShell } from './GameShell';
import { SoundWaveIndicator } from './SoundWaveIndicator';
import {
  MiniGamesProfile,
  formatXp,
  recordMiniGameAnswer,
} from './xpStreakStore';

interface GuessTheInstrumentGameProps {
  sessionId: string;
  profile: MiniGamesProfile;
  lastXpDelta?: number | null;
  autoStartAudio?: boolean;
  onBack: () => void;
  onProgressChange?: (progress: StoredGameProgress) => void;
  onProfileUpdate: (profile: MiniGamesProfile, xpDelta: number) => void;
}

type AnswerStatus = 'idle' | 'correct' | 'wrong';

export const GuessTheInstrumentGame: React.FC<GuessTheInstrumentGameProps> = ({
  sessionId,
  profile,
  lastXpDelta = null,
  autoStartAudio = true,
  onBack,
  onProgressChange,
  onProfileUpdate,
}) => {
  const [progress, setProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('guess-instrument', sessionId)
  );
  const positionBagRef = useRef<BalancedPositionBag>(createBalancedPositionBag());
  const [question, setQuestion] = useState<InstrumentQuestion>(() =>
    createInstrumentQuestion(1, null, { positionBag: positionBagRef.current })
  );
  const [selectedId, setSelectedId] = useState<InstrumentId | null>(null);
  const [status, setStatus] = useState<AnswerStatus>('idle');
  const [audioState, setAudioState] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [roundXpDelta, setRoundXpDelta] = useState<number | null>(null);

  const mountedRef = useRef(true);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const runNonceRef = useRef(0);
  const answeredTokenRef = useRef<string | null>(null);
  const currentQuestionRef = useRef<InstrumentQuestion>(question);
  currentQuestionRef.current = question;

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const playInstrument = useCallback(async (id: InstrumentId, sampleUrl: string) => {
    setAudioError(null);
    const result = await instrumentEngine.playInstrumentSample(id, sampleUrl, {
      onLoadStart: () => {
        if (mountedRef.current) setAudioState('loading');
      },
      onPlaying: () => {
        if (mountedRef.current) setAudioState('playing');
      },
      onDone: () => {
        if (mountedRef.current) setAudioState('idle');
      },
    });
    if (!mountedRef.current) return;
    if (result === 'error') {
      setAudioState('error');
      setAudioError('Could not load this audio sample. Check your connection and tap Replay Sound.');
    }
  }, []);

  // Load strictly on demand (never preload the entire 2,008-file repository into memory)
  useEffect(() => {
    mountedRef.current = true;
    instrumentEngine.preloadSample(currentQuestionRef.current.sampleUrl);

    if (autoStartAudio) {
      void playInstrument(currentQuestionRef.current.correctId, currentQuestionRef.current.sampleUrl);
    }

    return () => {
      mountedRef.current = false;
      clearAutoAdvance();
      instrumentEngine.stopAll();
    };
  }, [autoStartAudio, clearAutoAdvance, playInstrument]);

  const updateProgress = useCallback(
    (next: StoredGameProgress) => {
      setProgress(next);
      writeIsolatedProgress('guess-instrument', sessionId, next);
      onProgressChange?.(next);
    },
    [onProgressChange, sessionId]
  );

  const advanceToNextQuestion = useCallback(() => {
    clearAutoAdvance();
    instrumentEngine.stopAll();
    const prev = currentQuestionRef.current;
    const nextQ = createInstrumentQuestion(prev.roundId + 1, prev.correctId, {
      previousSampleUrl: prev.sampleUrl,
      positionBag: positionBagRef.current,
    });
    answeredTokenRef.current = null;
    setRoundXpDelta(null);
    setQuestion(nextQ);
    setSelectedId(null);
    setStatus('idle');
    void playInstrument(nextQ.correctId, nextQ.sampleUrl);
  }, [clearAutoAdvance, playInstrument]);

  const handleSelectOption = (optionId: InstrumentId) => {
    const token = `${runNonceRef.current}-${question.roundId}`;
    if (status !== 'idle' || answeredTokenRef.current === token) return;
    answeredTokenRef.current = token;
    setSelectedId(optionId);

    const isCorrect = optionId === question.correctId;
    const nextStreak = isCorrect ? progress.streak + 1 : 0;
    const nextProgress: StoredGameProgress = {
      score: isCorrect ? progress.score + 1 : progress.score,
      answered: progress.answered + 1,
      streak: nextStreak,
      bestStreak: Math.max(progress.bestStreak, nextStreak),
    };
    updateProgress(nextProgress);

    const xpResult = recordMiniGameAnswer({
      gameId: 'guess-instrument',
      isCorrect,
      roundStreak: nextStreak,
    });
    setRoundXpDelta(xpResult.xpDelta);
    onProfileUpdate(xpResult.profile, xpResult.xpDelta);

    if (isCorrect) {
      setStatus('correct');
      clearAutoAdvance();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          advanceToNextQuestion();
        }
      }, 1150);
    } else {
      setStatus('wrong');
    }
  };

  const handleRestart = () => {
    clearAutoAdvance();
    instrumentEngine.stopAll();
    runNonceRef.current += 1;
    answeredTokenRef.current = null;
    setRoundXpDelta(null);
    const freshProgress: StoredGameProgress = {
      score: 0,
      answered: 0,
      streak: 0,
      bestStreak: 0,
    };
    updateProgress(freshProgress);
    const freshQ = createInstrumentQuestion(1, question.correctId, {
      previousSampleUrl: question.sampleUrl,
      positionBag: positionBagRef.current,
    });
    setQuestion(freshQ);
    setSelectedId(null);
    setStatus('idle');
    void playInstrument(freshQ.correctId, freshQ.sampleUrl);
  };

  const correctInstrument = INSTRUMENT_MAP[question.correctId];

  return (
    <GameShell
      title="Guess the Instrument"
      subtitle="Listen closely and pick which of the 4 instruments you hear."
      accent="violet"
      icon={<AudioLines className="h-5 w-5" strokeWidth={1.9} />}
      profile={profile}
      lastXpDelta={roundXpDelta ?? lastXpDelta}
      progress={progress}
      questionNumber={question.roundId}
      footerNote="19 Instruments · 2,008-Sample Library · On-Demand Playback"
      onBack={() => {
        clearAutoAdvance();
        instrumentEngine.stopAll();
        onBack();
      }}
      onRestart={handleRestart}
    >
      {/* Audio Listening Stage + Answer Grid */}
      <div key={question.roundId} className="space-y-5 lwk-question-enter">
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0d14] px-5 py-7 text-center sm:px-8 sm:py-9">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(55% 80% at 50% 0%, rgba(139, 92, 246, 0.18), transparent 70%)',
            }}
          />
          <div className="relative flex flex-col items-center">
            <SoundWaveIndicator active={audioState === 'playing'} accent="violet" />

            <p className="mt-4 text-sm font-medium text-zinc-200">
              {audioState === 'loading'
                ? 'Loading instrument sound…'
                : audioState === 'playing'
                ? 'Listen carefully to the instrument…'
                : status === 'idle'
                ? 'Which instrument played that sound?'
                : `Instrument: ${correctInstrument.name}`}
            </p>

            <button
              type="button"
              onClick={() => void playInstrument(question.correctId, question.sampleUrl)}
              disabled={audioState === 'loading'}
              className="mt-5 inline-flex min-h-[48px] min-w-[188px] items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 transition-all hover:from-violet-500 hover:to-blue-500 active:scale-[0.98] disabled:opacity-65 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
            >
              {audioState === 'loading' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading…</span>
                </>
              ) : audioState === 'playing' ? (
                <>
                  <SoundWaveIndicator active accent="violet" size="sm" />
                  <span>Replay Sound</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>{status === 'idle' ? 'Replay Sound' : 'Hear It Again'}</span>
                </>
              )}
            </button>

            {audioError && (
              <p
                role="alert"
                className="mt-3 max-w-md rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
              >
                {audioError}
              </p>
            )}
          </div>
        </div>

      {/* Exactly 4 Answer Options */}
      <div
        role="group"
        aria-label="Instrument answer options"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {question.options.map((optId, idx) => {
          const inst = INSTRUMENT_MAP[optId];
          const isSelected = selectedId === optId;
          const isCorrectOption = optId === question.correctId;

          let cardClass =
            'border-white/[0.1] bg-[#0e1017] text-white hover:border-violet-400/55 hover:bg-[#151824] active:scale-[0.99]';
          let badgeClass = 'border-white/[0.12] bg-white/[0.04] text-zinc-400';

          if (status === 'correct') {
            if (isCorrectOption) {
              cardClass =
                'lwk-success-pop border-emerald-400/75 bg-emerald-500/[0.14] text-emerald-50 shadow-[0_0_24px_-8px_rgba(16,185,129,0.55)]';
              badgeClass = 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200';
            } else {
              cardClass = 'border-white/[0.05] bg-[#0b0c11] text-zinc-500 opacity-60';
              badgeClass = 'border-white/[0.06] bg-white/[0.02] text-zinc-600';
            }
          } else if (status === 'wrong') {
            if (isCorrectOption) {
              cardClass =
                'border-emerald-400/70 bg-emerald-500/[0.14] text-emerald-50';
              badgeClass = 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200';
            } else if (isSelected) {
              cardClass = 'lwk-wrong-shake border-rose-400/75 bg-rose-500/[0.14] text-rose-50';
              badgeClass = 'border-rose-400/50 bg-rose-500/20 text-rose-200';
            } else {
              cardClass = 'border-white/[0.05] bg-[#0b0c11] text-zinc-500 opacity-60';
              badgeClass = 'border-white/[0.06] bg-white/[0.02] text-zinc-600';
            }
          }

          return (
            <button
              key={`${question.roundId}-${optId}`}
              type="button"
              disabled={status !== 'idle'}
              onClick={() => handleSelectOption(optId)}
              className={`flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/80 disabled:cursor-default ${cardClass}`}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-bold ${badgeClass}`}
                >
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="truncate font-display text-lg font-semibold tracking-tight">
                  {inst.name}
                </span>
              </div>

              {status !== 'idle' && isCorrectOption && (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              )}
              {status === 'wrong' && isSelected && !isCorrectOption && (
                <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
              )}
            </button>
          );
        })}
      </div>

      </div>

      {/* Feedback Banner */}
      {status !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
            status === 'correct'
              ? 'lwk-feedback-enter lwk-success-pop border-emerald-400/40 bg-emerald-500/[0.09]'
              : 'lwk-feedback-enter lwk-wrong-shake border-rose-400/40 bg-rose-500/[0.09]'
          }`}
        >
          <div className="flex items-start gap-3">
            {status === 'correct' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            )}
            <div className="min-w-0">
              <p className="font-display text-base font-semibold text-white">
                {status === 'correct'
                  ? `Correct! That was the ${correctInstrument.name} (+1 XP)`
                  : `Not quite — that was the ${correctInstrument.name} (${
                      roundXpDelta !== null && roundXpDelta < 0
                        ? `${formatXp(roundXpDelta)} XP`
                        : '0 XP'
                    })`}
              </p>
              <p className="mt-0.5 text-xs text-zinc-300">
                {status === 'correct'
                  ? 'Loading the next instrument automatically…'
                  : `${correctInstrument.family} · ${correctInstrument.shortHint}`}
              </p>
            </div>
          </div>

          {status === 'wrong' && (
            <button
              type="button"
              onClick={advanceToNextQuestion}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#060608] transition-all hover:bg-zinc-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              <span>Next Question</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </GameShell>
  );
};
