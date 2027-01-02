import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Ear,
  Play,
  XCircle,
} from 'lucide-react';
import { instrumentEngine } from '../../services/audio/instrumentEngine';
import { pianoEngine } from '../../services/audio/pianoEngine';
import {
  MajorMinorQuestion,
  RootCycleBag,
  StoredGameProgress,
  TriadQuality,
  createMajorMinorQuestion,
  createRootCycleBag,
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

interface MajorOrMinorGameProps {
  sessionId: string;
  profile: MiniGamesProfile;
  lastXpDelta?: number | null;
  autoStartAudio?: boolean;
  onBack: () => void;
  onProgressChange?: (progress: StoredGameProgress) => void;
  onProfileUpdate: (profile: MiniGamesProfile, xpDelta: number) => void;
}

type AnswerStatus = 'idle' | 'correct' | 'wrong';

export const MajorOrMinorGame: React.FC<MajorOrMinorGameProps> = ({
  sessionId,
  profile,
  lastXpDelta = null,
  autoStartAudio = true,
  onBack,
  onProgressChange,
  onProfileUpdate,
}) => {
  const [progress, setProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('major-or-minor', sessionId)
  );
  const rootBagRef = useRef<RootCycleBag>(createRootCycleBag());
  const [question, setQuestion] = useState<MajorMinorQuestion>(() =>
    createMajorMinorQuestion(1, null, rootBagRef.current)
  );
  const [selectedQuality, setSelectedQuality] = useState<TriadQuality | null>(null);
  const [status, setStatus] = useState<AnswerStatus>('idle');
  const [isPlaying, setIsPlaying] = useState(false);
  const [roundXpDelta, setRoundXpDelta] = useState<number | null>(null);

  const mountedRef = useRef(true);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const runNonceRef = useRef(0);
  const answeredTokenRef = useRef<string | null>(null);
  const currentQuestionRef = useRef<MajorMinorQuestion>(question);
  currentQuestionRef.current = question;

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const playTargetChord = useCallback((midiNotes: number[]) => {
    instrumentEngine.stopAll();
    setIsPlaying(true);
    pianoEngine.playChord(midiNotes, {
      velocity: 0.74,
      durationSec: 1.75,
      strumMs: 0,
      onComplete: () => {
        if (mountedRef.current) setIsPlaying(false);
      },
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    pianoEngine.preload();

    if (autoStartAudio) {
      playTargetChord(currentQuestionRef.current.midiNotes);
    }

    return () => {
      mountedRef.current = false;
      clearAutoAdvance();
      instrumentEngine.stopAll();
    };
  }, [autoStartAudio, clearAutoAdvance, playTargetChord]);

  const updateProgress = useCallback(
    (next: StoredGameProgress) => {
      setProgress(next);
      writeIsolatedProgress('major-or-minor', sessionId, next);
      onProgressChange?.(next);
    },
    [onProgressChange, sessionId]
  );

  const advanceToNextQuestion = useCallback(() => {
    clearAutoAdvance();
    instrumentEngine.stopAll();
    const prev = currentQuestionRef.current;
    const nextQ = createMajorMinorQuestion(
      prev.roundId + 1,
      { rootPc: prev.rootPc, quality: prev.quality },
      rootBagRef.current
    );
    answeredTokenRef.current = null;
    setRoundXpDelta(null);
    setQuestion(nextQ);
    setSelectedQuality(null);
    setStatus('idle');
    playTargetChord(nextQ.midiNotes);
  }, [clearAutoAdvance, playTargetChord]);

  const handleSelectQuality = (choice: TriadQuality) => {
    const token = `${runNonceRef.current}-${question.roundId}`;
    if (status !== 'idle' || answeredTokenRef.current === token) return;
    answeredTokenRef.current = token;
    setSelectedQuality(choice);

    const isCorrect = choice === question.quality;
    const nextStreak = isCorrect ? progress.streak + 1 : 0;
    const nextProgress: StoredGameProgress = {
      score: isCorrect ? progress.score + 1 : progress.score,
      answered: progress.answered + 1,
      streak: nextStreak,
      bestStreak: Math.max(progress.bestStreak, nextStreak),
    };
    updateProgress(nextProgress);

    const xpResult = recordMiniGameAnswer({
      gameId: 'major-or-minor',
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
      }, 1200);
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
    updateProgress({ score: 0, answered: 0, streak: 0, bestStreak: 0 });
    const freshQ = createMajorMinorQuestion(
      1,
      { rootPc: question.rootPc, quality: question.quality },
      rootBagRef.current
    );
    setQuestion(freshQ);
    setSelectedQuality(null);
    setStatus('idle');
    playTargetChord(freshQ.midiNotes);
  };

  const revealed = status !== 'idle';

  return (
    <GameShell
      title="Major or Minor?"
      subtitle="Listen to the piano chord and identify its quality across all 12 keys."
      accent="sky"
      icon={<Ear className="h-5 w-5" strokeWidth={1.9} />}
      profile={profile}
      lastXpDelta={roundXpDelta ?? lastXpDelta}
      progress={progress}
      questionNumber={question.roundId}
      footerNote="All 12 keys · Major & Minor triads · Grand Piano Audio"
      onBack={() => {
        clearAutoAdvance();
        instrumentEngine.stopAll();
        onBack();
      }}
      onRestart={handleRestart}
    >
      {/* Audio Listening Stage + Major/Minor Options */}
      <div key={question.roundId} className="space-y-5 lwk-question-enter">
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0d14] px-5 py-8 text-center sm:px-8 sm:py-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(55% 80% at 50% 0%, rgba(56, 189, 248, 0.18), transparent 70%)',
            }}
          />
          <div className="relative flex flex-col items-center">
            <SoundWaveIndicator active={isPlaying} accent="sky" />

            <p className="mt-4 text-sm font-medium text-zinc-200">
              {isPlaying
                ? 'Listen to the chord…'
                : revealed
                ? `${question.chordLabel} (${question.noteNames.join(' – ')})`
                : 'Was that a Major or Minor chord?'}
            </p>

            <button
              type="button"
              onClick={() => playTargetChord(question.midiNotes)}
              className="mt-5 inline-flex min-h-[48px] min-w-[188px] items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-950/50 transition-all hover:from-sky-500 hover:to-indigo-500 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
            >
              {isPlaying ? (
                <>
                  <SoundWaveIndicator active accent="sky" size="sm" />
                  <span>Replay Sound</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>{revealed ? 'Hear Chord Again' : 'Replay Sound'}</span>
                </>
              )}
            </button>
          </div>
        </div>

      {/* Exactly Two Options: Major and Minor */}
      <div
        role="group"
        aria-label="Chord quality options"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
      >
        {(['major', 'minor'] as const).map((quality) => {
          const isSelected = selectedQuality === quality;
          const isCorrectOption = question.quality === quality;
          const label = quality === 'major' ? 'Major' : 'Minor';

          let cardClass =
            'border-white/[0.1] bg-[#0e1017] text-white hover:border-sky-400/55 hover:bg-[#141a26] active:scale-[0.99]';

          if (status === 'correct') {
            if (isCorrectOption) {
              cardClass =
                'lwk-success-pop border-emerald-400/80 bg-emerald-500/[0.14] text-emerald-50 shadow-[0_0_24px_-8px_rgba(16,185,129,0.55)]';
            } else {
              cardClass = 'border-white/[0.05] bg-[#0b0c11] text-zinc-500 opacity-55';
            }
          } else if (status === 'wrong') {
            if (isCorrectOption) {
              cardClass = 'border-emerald-400/75 bg-emerald-500/[0.14] text-emerald-50';
            } else if (isSelected) {
              cardClass = 'lwk-wrong-shake border-rose-400/75 bg-rose-500/[0.14] text-rose-50';
            } else {
              cardClass = 'border-white/[0.05] bg-[#0b0c11] text-zinc-500 opacity-55';
            }
          }

          return (
            <button
              key={`${question.roundId}-${quality}`}
              type="button"
              disabled={revealed}
              onClick={() => handleSelectQuality(quality)}
              className={`flex min-h-[84px] w-full items-center justify-between gap-3 rounded-2xl border px-6 py-4 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 disabled:cursor-default ${cardClass}`}
            >
              <span className="font-display text-2xl font-bold tracking-tight">{label}</span>
              {revealed && isCorrectOption && (
                <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
              )}
              {status === 'wrong' && isSelected && !isCorrectOption && (
                <XCircle className="h-6 w-6 shrink-0 text-rose-400" />
              )}
            </button>
          );
        })}
      </div>

      </div>

      {/* Feedback Banner */}
      {revealed && (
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
                  ? `Correct! That was ${question.chordLabel} (+1 XP)`
                  : `Not quite — that was ${question.chordLabel} · ${
                      roundXpDelta !== null && roundXpDelta < 0
                        ? `${formatXp(roundXpDelta)} XP`
                        : '0 XP'
                    }`}
              </p>
              <p className="mt-0.5 text-xs text-zinc-300">
                {status === 'correct'
                  ? `Notes: ${question.noteNames.join(' – ')} · Next chord coming up…`
                  : `Notes: ${question.noteNames.join(' – ')} · Formula: ${
                      question.quality === 'major' ? '1 – 3 – 5' : '1 – b3 – 5'
                    }`}
              </p>
            </div>
          </div>

          {status === 'wrong' && (
            <button
              type="button"
              onClick={advanceToNextQuestion}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#060608] transition-all hover:bg-zinc-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              <span>Next Chord</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </GameShell>
  );
};
