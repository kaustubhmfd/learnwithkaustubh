import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Music,
  Play,
  XCircle,
} from 'lucide-react';
import { instrumentEngine } from '../../services/audio/instrumentEngine';
import { pianoEngine } from '../../services/audio/pianoEngine';
import {
  MIDDLE_OCTAVE_NOTES,
  NoteQuestion,
  StoredGameProgress,
  createNoteQuestion,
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

interface GuessTheNoteGameProps {
  sessionId: string;
  profile: MiniGamesProfile;
  lastXpDelta?: number | null;
  autoStartAudio?: boolean;
  onBack: () => void;
  onProgressChange?: (progress: StoredGameProgress) => void;
  onProfileUpdate: (profile: MiniGamesProfile, xpDelta: number) => void;
}

type AnswerStatus = 'idle' | 'correct' | 'wrong';

const WHITE_NOTES = MIDDLE_OCTAVE_NOTES.filter((n) => !n.isBlack);
const BLACK_KEY_POSITIONS: Readonly<Record<number, number>> = {
  61: 1, // C# between C(0) and D(1)
  63: 2, // D# between D(1) and E(2)
  66: 4, // F# between F(3) and G(4)
  68: 5, // G# between G(4) and A(5)
  70: 6, // A# between A(5) and B(6)
};

export const GuessTheNoteGame: React.FC<GuessTheNoteGameProps> = ({
  sessionId,
  profile,
  lastXpDelta = null,
  autoStartAudio = true,
  onBack,
  onProgressChange,
  onProfileUpdate,
}) => {
  const [progress, setProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('guess-note', sessionId)
  );
  const [question, setQuestion] = useState<NoteQuestion>(() => createNoteQuestion(1, null));
  const [selectedMidi, setSelectedMidi] = useState<number | null>(null);
  const [status, setStatus] = useState<AnswerStatus>('idle');
  const [isPlaying, setIsPlaying] = useState(false);
  const [roundXpDelta, setRoundXpDelta] = useState<number | null>(null);

  const mountedRef = useRef(true);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const runNonceRef = useRef(0);
  const answeredTokenRef = useRef<string | null>(null);
  const currentQuestionRef = useRef<NoteQuestion>(question);
  currentQuestionRef.current = question;

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const playTargetNote = useCallback((midi: number) => {
    setIsPlaying(true);
    instrumentEngine.playSinglePianoNote(midi, {
      durationSec: 1.45,
      velocity: 0.74,
      onDone: () => {
        if (mountedRef.current) setIsPlaying(false);
      },
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    pianoEngine.preload();

    if (autoStartAudio) {
      playTargetNote(currentQuestionRef.current.correctMidi);
    }

    return () => {
      mountedRef.current = false;
      clearAutoAdvance();
      instrumentEngine.stopAll();
    };
  }, [autoStartAudio, clearAutoAdvance, playTargetNote]);

  const updateProgress = useCallback(
    (next: StoredGameProgress) => {
      setProgress(next);
      writeIsolatedProgress('guess-note', sessionId, next);
      onProgressChange?.(next);
    },
    [onProgressChange, sessionId]
  );

  const advanceToNextQuestion = useCallback(() => {
    clearAutoAdvance();
    instrumentEngine.stopAll();
    const prev = currentQuestionRef.current;
    const nextQ = createNoteQuestion(prev.roundId + 1, prev.correctMidi);
    answeredTokenRef.current = null;
    setRoundXpDelta(null);
    setQuestion(nextQ);
    setSelectedMidi(null);
    setStatus('idle');
    playTargetNote(nextQ.correctMidi);
  }, [clearAutoAdvance, playTargetNote]);

  const handleSelectNote = (midi: number) => {
    const token = `${runNonceRef.current}-${question.roundId}`;
    if (status !== 'idle' || answeredTokenRef.current === token) return;
    answeredTokenRef.current = token;
    setSelectedMidi(midi);

    const isCorrect = midi === question.correctMidi;
    const nextStreak = isCorrect ? progress.streak + 1 : 0;
    const nextProgress: StoredGameProgress = {
      score: isCorrect ? progress.score + 1 : progress.score,
      answered: progress.answered + 1,
      streak: nextStreak,
      bestStreak: Math.max(progress.bestStreak, nextStreak),
    };
    updateProgress(nextProgress);

    const xpResult = recordMiniGameAnswer({
      gameId: 'guess-note',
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
    const freshQ = createNoteQuestion(1, question.correctMidi);
    setQuestion(freshQ);
    setSelectedMidi(null);
    setStatus('idle');
    playTargetNote(freshQ.correctMidi);
  };

  const revealed = status !== 'idle';

  return (
    <GameShell
      title="Guess the Note"
      subtitle="Identify the middle-octave piano note (C4 to B4) from all 12 chromatic notes."
      accent="teal"
      icon={<Music className="h-5 w-5" strokeWidth={1.9} />}
      profile={profile}
      lastXpDelta={roundXpDelta ?? lastXpDelta}
      progress={progress}
      questionNumber={question.roundId}
      footerNote="Range: Middle Octave (C4 to B4) · Grand Piano Audio"
      onBack={() => {
        clearAutoAdvance();
        instrumentEngine.stopAll();
        onBack();
      }}
      onRestart={handleRestart}
    >
      {/* Audio Stage + Neutral Octave Visual + Answer Grid */}
      <div key={question.roundId} className="space-y-5 lwk-question-enter">
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0d14] px-4 py-6 text-center sm:px-8 sm:py-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(55% 80% at 50% 0%, rgba(20, 184, 166, 0.18), transparent 70%)',
            }}
          />
          <div className="relative flex flex-col items-center">
            <SoundWaveIndicator active={isPlaying} accent="teal" />

            <p className="mt-3 text-sm font-medium text-zinc-200">
              {isPlaying
                ? 'Listen to the piano note…'
                : revealed
                ? `Correct note: ${question.correctLabel}4`
                : 'Which note from C4 to B4 was played?'}
            </p>

            <button
              type="button"
              onClick={() => playTargetNote(question.correctMidi)}
              className="mt-4 inline-flex min-h-[48px] min-w-[180px] items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-teal-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-teal-950/50 transition-all hover:from-blue-500 hover:to-teal-400 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
            >
              {isPlaying ? (
                <>
                  <SoundWaveIndicator active accent="teal" size="sm" />
                  <span>Replay Note</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>{revealed ? 'Hear Note Again' : 'Replay Note'}</span>
                </>
              )}
            </button>

          {/* Reference C4–B4 keyboard visual: strictly neutral before submission, reveals answer after */}
          <div
            aria-label={
              revealed
                ? `Middle octave piano highlighting ${question.correctLabel}`
                : 'Middle octave piano reference (unmarked until you answer)'
            }
            className="mt-6 w-full max-w-md rounded-xl border border-white/[0.1] bg-[#06070b] p-2"
          >
            <div className="relative h-24 w-full select-none sm:h-28">
              <div className="flex h-full w-full gap-[2px]">
                {WHITE_NOTES.map((note) => {
                  const isCorrectKey = revealed && note.midi === question.correctMidi;
                  const isWrongPick =
                    status === 'wrong' && selectedMidi === note.midi && !isCorrectKey;

                  let bgClass = 'bg-gradient-to-b from-zinc-200 via-white to-zinc-300 text-zinc-700';
                  if (isCorrectKey) {
                    bgClass = 'bg-gradient-to-b from-emerald-300 to-teal-500 text-emerald-950 font-bold';
                  } else if (isWrongPick) {
                    bgClass = 'bg-gradient-to-b from-rose-300 to-rose-500 text-rose-950 font-bold';
                  }

                  return (
                    <div
                      key={note.midi}
                      className={`flex h-full flex-1 flex-col items-center justify-end rounded-b-[5px] pb-1.5 transition-colors duration-200 ${bgClass}`}
                    >
                      <span className="font-mono text-[10px] font-semibold">
                        {isCorrectKey || isWrongPick ? note.label : ''}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Black Keys */}
              {MIDDLE_OCTAVE_NOTES.filter((n) => n.isBlack).map((note) => {
                const boundaryIdx = BLACK_KEY_POSITIONS[note.midi];
                const leftPct = (boundaryIdx / WHITE_NOTES.length) * 100;
                const isCorrectKey = revealed && note.midi === question.correctMidi;
                const isWrongPick =
                  status === 'wrong' && selectedMidi === note.midi && !isCorrectKey;

                let bgClass =
                  'bg-gradient-to-b from-zinc-700 via-zinc-900 to-black border-black text-zinc-300';
                if (isCorrectKey) {
                  bgClass =
                    'bg-gradient-to-b from-emerald-300 to-teal-500 border-emerald-200 text-emerald-950 font-bold';
                } else if (isWrongPick) {
                  bgClass =
                    'bg-gradient-to-b from-rose-300 to-rose-500 border-rose-200 text-rose-950 font-bold';
                }

                return (
                  <div
                    key={note.midi}
                    style={{
                      left: `${leftPct}%`,
                      width: `${(0.62 / WHITE_NOTES.length) * 100}%`,
                      transform: 'translateX(-50%)',
                    }}
                    className={`pointer-events-none absolute top-0 z-10 flex h-[60%] flex-col items-center justify-end rounded-b-[4px] border pb-1 transition-colors duration-200 ${bgClass}`}
                  >
                    <span className="font-mono text-[9px] font-semibold">
                      {isCorrectKey || isWrongPick ? note.label : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Exactly 12 Standard Chromatic Note Options */}
      <div
        role="group"
        aria-label="Note answer options"
        className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 sm:gap-3"
      >
        {MIDDLE_OCTAVE_NOTES.map((note) => {
          const isSelected = selectedMidi === note.midi;
          const isCorrectOption = note.midi === question.correctMidi;

          let btnClass = note.isBlack
            ? 'border-white/[0.12] bg-[#0a0c12] text-zinc-100 hover:border-teal-400/55 hover:bg-[#131a24] active:scale-[0.97]'
            : 'border-white/[0.1] bg-[#12141e] text-white hover:border-teal-400/55 hover:bg-[#18202c] active:scale-[0.97]';

          if (status === 'correct') {
            if (isCorrectOption) {
              btnClass =
                'lwk-success-pop border-emerald-400/80 bg-emerald-500/20 text-emerald-50 shadow-[0_0_20px_-6px_rgba(16,185,129,0.6)]';
            } else {
              btnClass = 'border-white/[0.05] bg-[#0b0c11] text-zinc-600 opacity-55';
            }
          } else if (status === 'wrong') {
            if (isCorrectOption) {
              btnClass = 'border-emerald-400/80 bg-emerald-500/20 text-emerald-50';
            } else if (isSelected) {
              btnClass = 'lwk-wrong-shake border-rose-400/80 bg-rose-500/20 text-rose-50';
            } else {
              btnClass = 'border-white/[0.05] bg-[#0b0c11] text-zinc-600 opacity-55';
            }
          }

          return (
            <button
              key={`${question.roundId}-${note.midi}`}
              type="button"
              disabled={revealed}
              onClick={() => handleSelectNote(note.midi)}
              className={`flex min-h-[54px] items-center justify-center rounded-xl border font-mono text-base font-bold tracking-tight transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/80 disabled:cursor-default sm:min-h-[58px] sm:text-lg ${btnClass}`}
            >
              {note.label}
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
                  ? `Correct! That note was ${question.correctLabel} (+1 XP)`
                  : `Not quite — that note was ${question.correctLabel} (${question.correctLabel}4) · ${
                      roundXpDelta !== null && roundXpDelta < 0
                        ? `${formatXp(roundXpDelta)} XP`
                        : '0 XP'
                    }`}
              </p>
              <p className="mt-0.5 text-xs text-zinc-300">
                {status === 'correct'
                  ? 'Playing the next random note automatically…'
                  : 'See the highlighted key above, replay if you like, then continue.'}
              </p>
            </div>
          </div>

          {status === 'wrong' && (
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
