import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Keyboard,
  XCircle,
} from 'lucide-react';
import { PianoKeyboard } from '../../components/piano/PianoKeyboard';
import { instrumentEngine } from '../../services/audio/instrumentEngine';
import { pianoEngine } from '../../services/audio/pianoEngine';
import { KeyHighlight, PitchClass } from '../../types/theory';
import {
  FIND_THE_KEY_TIME_LIMIT_SEC,
  FindKeyQuestion,
  StoredGameProgress,
  createFindKeyQuestion,
  isEnharmonicMatch,
  readIsolatedProgress,
  writeIsolatedProgress,
} from './gameLogic';
import { GameShell } from './GameShell';
import {
  MiniGamesProfile,
  formatXp,
  recordMiniGameAnswer,
} from './xpStreakStore';

interface FindTheKeyGameProps {
  sessionId: string;
  profile: MiniGamesProfile;
  lastXpDelta?: number | null;
  onBack: () => void;
  onProgressChange?: (progress: StoredGameProgress) => void;
  onProfileUpdate: (profile: MiniGamesProfile, xpDelta: number) => void;
}

type AnswerStatus = 'idle' | 'correct' | 'wrong' | 'timeout';

export const FindTheKeyGame: React.FC<FindTheKeyGameProps> = ({
  sessionId,
  profile,
  lastXpDelta = null,
  onBack,
  onProgressChange,
  onProfileUpdate,
}) => {
  const [progress, setProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('find-the-key', sessionId)
  );
  const [question, setQuestion] = useState<FindKeyQuestion>(() => createFindKeyQuestion(1, null));
  const [selectedMidi, setSelectedMidi] = useState<number | null>(null);
  const [status, setStatus] = useState<AnswerStatus>('idle');
  const [remainingMs, setRemainingMs] = useState(FIND_THE_KEY_TIME_LIMIT_SEC * 1000);
  const [roundXpDelta, setRoundXpDelta] = useState<number | null>(null);

  const mountedRef = useRef(true);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const deadlineRef = useRef<number>(Date.now() + FIND_THE_KEY_TIME_LIMIT_SEC * 1000);
  const runNonceRef = useRef(0);
  const answeredTokenRef = useRef<string | null>(null);
  const currentQuestionRef = useRef<FindKeyQuestion>(question);
  currentQuestionRef.current = question;
  const progressRef = useRef<StoredGameProgress>(progress);
  progressRef.current = progress;

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const updateProgress = useCallback(
    (next: StoredGameProgress) => {
      progressRef.current = next;
      setProgress(next);
      writeIsolatedProgress('find-the-key', sessionId, next);
      onProgressChange?.(next);
    },
    [onProgressChange, sessionId]
  );

  const finalizeRound = useCallback(
    (outcome: 'correct' | 'wrong' | 'timeout', pickedMidi: number | null) => {
      const q = currentQuestionRef.current;
      const token = `${runNonceRef.current}-${q.roundId}`;
      if (answeredTokenRef.current === token) return;
      answeredTokenRef.current = token;

      const isCorrect = outcome === 'correct';
      const prev = progressRef.current;
      const nextStreak = isCorrect ? prev.streak + 1 : 0;
      const nextProgress: StoredGameProgress = {
        score: isCorrect ? prev.score + 1 : prev.score,
        answered: prev.answered + 1,
        streak: nextStreak,
        bestStreak: Math.max(prev.bestStreak, nextStreak),
      };
      updateProgress(nextProgress);

      const xpResult = recordMiniGameAnswer({
        gameId: 'find-the-key',
        isCorrect,
        roundStreak: nextStreak,
      });

      setSelectedMidi(pickedMidi);
      setRoundXpDelta(xpResult.xpDelta);
      setStatus(outcome);
      onProfileUpdate(xpResult.profile, xpResult.xpDelta);
    },
    [onProfileUpdate, updateProgress]
  );

  const advanceToNextQuestion = useCallback(() => {
    clearAutoAdvance();
    instrumentEngine.stopAll();
    const prev = currentQuestionRef.current;
    const nextQ = createFindKeyQuestion(prev.roundId + 1, {
      targetPc: prev.targetPc,
      spelling: prev.spelling,
    });
    answeredTokenRef.current = null;
    setRoundXpDelta(null);
    setSelectedMidi(null);
    setStatus('idle');
    setQuestion(nextQ);
    deadlineRef.current = Date.now() + FIND_THE_KEY_TIME_LIMIT_SEC * 1000;
    setRemainingMs(FIND_THE_KEY_TIME_LIMIT_SEC * 1000);
  }, [clearAutoAdvance]);

  useEffect(() => {
    mountedRef.current = true;
    pianoEngine.preload();
    return () => {
      mountedRef.current = false;
      clearAutoAdvance();
      instrumentEngine.stopAll();
    };
  }, [clearAutoAdvance]);

  // Countdown timer driven by real wall-clock deadline so tab throttling never skews time
  useEffect(() => {
    if (status !== 'idle') return;
    const intervalId = window.setInterval(() => {
      const left = Math.max(0, deadlineRef.current - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(intervalId);
        if (mountedRef.current) {
          finalizeRound('timeout', null);
        }
      }
    }, 100);
    return () => window.clearInterval(intervalId);
  }, [finalizeRound, question.roundId, status]);

  const handleKeyPress = useCallback(
    (midi: number, pc: PitchClass) => {
      pianoEngine.playNote(midi, 0.74, 0.85);
      if (status !== 'idle') return;
      const q = currentQuestionRef.current;
      const correct = isEnharmonicMatch(pc, q.targetPc);
      finalizeRound(correct ? 'correct' : 'wrong', midi);

      if (correct) {
        clearAutoAdvance();
        autoAdvanceTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current) {
            advanceToNextQuestion();
          }
        }, 1050);
      }
    },
    [advanceToNextQuestion, clearAutoAdvance, finalizeRound, status]
  );

  const handleRestart = () => {
    clearAutoAdvance();
    instrumentEngine.stopAll();
    runNonceRef.current += 1;
    answeredTokenRef.current = null;
    setRoundXpDelta(null);
    setSelectedMidi(null);
    updateProgress({ score: 0, answered: 0, streak: 0, bestStreak: 0 });
    const freshQ = createFindKeyQuestion(1, {
      targetPc: question.targetPc,
      spelling: question.spelling,
    });
    setQuestion(freshQ);
    setStatus('idle');
    deadlineRef.current = Date.now() + FIND_THE_KEY_TIME_LIMIT_SEC * 1000;
    setRemainingMs(FIND_THE_KEY_TIME_LIMIT_SEC * 1000);
  };

  const revealed = status !== 'idle';
  const remainingSec = Math.ceil(remainingMs / 1000);
  const timerPct = Math.max(0, Math.min(100, (remainingMs / (FIND_THE_KEY_TIME_LIMIT_SEC * 1000)) * 100));

  const highlights = useMemo<KeyHighlight[]>(() => {
    if (!revealed) return [];
    const targetMidi = 60 + question.targetPc;
    const list: KeyHighlight[] = [
      {
        midi: targetMidi,
        role: 'scale',
        label: question.spelling,
      },
    ];
    if (selectedMidi !== null && selectedMidi !== targetMidi && status === 'wrong') {
      list.push({
        midi: selectedMidi,
        role: 'selected',
      });
    }
    return list;
  }, [question.spelling, question.targetPc, revealed, selectedMidi, status]);

  const timerColor =
    remainingSec <= 2
      ? 'bg-rose-500'
      : remainingSec <= 4
      ? 'bg-amber-400'
      : 'bg-gradient-to-r from-amber-400 to-orange-500';

  const enharmonicNote =
    question.spelling !== question.canonicalName
      ? `${question.spelling} = ${question.canonicalName}`
      : null;

  return (
    <GameShell
      title="Find the Key"
      subtitle="Click the matching piano key before time runs out — sharps, flats & enharmonics included."
      accent="amber"
      icon={<Keyboard className="h-5 w-5" strokeWidth={1.9} />}
      profile={profile}
      lastXpDelta={roundXpDelta ?? lastXpDelta}
      progress={progress}
      questionNumber={question.roundId}
      footerNote="All 12 pitch classes · Sharps, flats & enharmonics (E#, Fb, B#, Cb)"
      onBack={() => {
        clearAutoAdvance();
        instrumentEngine.stopAll();
        onBack();
      }}
      onRestart={handleRestart}
    >
      {/* Target Note + Countdown Timer */}
      <div
        key={question.roundId}
        className="lwk-question-enter relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0d14] px-5 py-6 text-center sm:px-8 sm:py-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(55% 80% at 50% 0%, rgba(245, 158, 11, 0.16), transparent 70%)',
          }}
        />
        <div className="relative flex flex-col items-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
            <Clock
              className={`h-3.5 w-3.5 ${
                remainingSec <= 2 ? 'text-rose-400' : remainingSec <= 4 ? 'text-amber-300' : 'text-zinc-400'
              }`}
            />
            <span className="font-mono tabular-nums">
              {revealed ? 'Timer paused' : `${remainingSec}s left`}
            </span>
          </div>

          {/* Timer Progress Bar */}
          <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-100 ease-linear ${timerColor}`}
              style={{
                transform: `scaleX(${(revealed ? (status === 'timeout' ? 0 : timerPct) : timerPct) / 100})`,
              }}
            />
          </div>

          <p className="mt-4 text-xs font-medium uppercase tracking-wider text-zinc-400">
            Find this key on the piano
          </p>
          <div
            className={`mt-1 font-display text-5xl font-bold tracking-tight sm:text-6xl ${
              status === 'correct'
                ? 'lwk-success-pop text-emerald-300'
                : status === 'wrong' || status === 'timeout'
                ? 'lwk-wrong-shake text-rose-300'
                : 'text-white'
            }`}
          >
            {question.spelling}
          </div>
        </div>
      </div>

      {/* Virtual Piano Keyboard (1 clean unmarked octave C4–B4) */}
      <PianoKeyboard
        minMidi={60}
        maxMidi={71}
        notation="sharp"
        showControls={false}
        showLabels={false}
        hideCLabel
        fitMobile
        enableComputerKeyboard={false}
        height="lg"
        silent
        highlights={highlights}
        autoScrollToHighlight={false}
        onNotePress={handleKeyPress}
      />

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
                  ? `Spot on! You found ${question.spelling} (+1 XP)`
                  : status === 'timeout'
                  ? `Time’s up! That was ${question.spelling} · ${
                      roundXpDelta !== null && roundXpDelta < 0
                        ? `${formatXp(roundXpDelta)} XP`
                        : '0 XP'
                    }`
                  : `Not quite — ${question.spelling} is highlighted above · ${
                      roundXpDelta !== null && roundXpDelta < 0
                        ? `${formatXp(roundXpDelta)} XP`
                        : '0 XP'
                    }`}
              </p>
              <p className="mt-0.5 text-xs text-zinc-300">
                {status === 'correct'
                  ? `${enharmonicNote ? `${enharmonicNote} · ` : ''}Next note coming up…`
                  : `${enharmonicNote ? `Enharmonic: ${enharmonicNote} · ` : ''}Click the highlighted key to hear it, then continue.`}
              </p>
            </div>
          </div>

          {status !== 'correct' && (
            <button
              type="button"
              onClick={advanceToNextQuestion}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#060608] transition-all hover:bg-zinc-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              <span>Next Note</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </GameShell>
  );
};
