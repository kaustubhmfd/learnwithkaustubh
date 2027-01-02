import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eraser,
  Layers,
  Play,
  XCircle,
} from 'lucide-react';
import { PianoKeyboard } from '../../components/piano/PianoKeyboard';
import { instrumentEngine } from '../../services/audio/instrumentEngine';
import { pianoEngine } from '../../services/audio/pianoEngine';
import { BOTH_NAMES, midiToOctave } from '../../theory/notes';
import { KeyHighlight } from '../../types/theory';
import {
  BuildChordQuestion,
  ChordCheckResult,
  RootCycleBag,
  StoredGameProgress,
  createBuildChordQuestion,
  createRootCycleBag,
  readIsolatedProgress,
  verifyChordInversionSelection,
  writeIsolatedProgress,
} from './gameLogic';
import { GameShell } from './GameShell';
import { SoundWaveIndicator } from './SoundWaveIndicator';
import {
  MiniGamesProfile,
  formatXp,
  recordMiniGameAnswer,
} from './xpStreakStore';

interface BuildTheChordGameProps {
  sessionId: string;
  profile: MiniGamesProfile;
  lastXpDelta?: number | null;
  autoStartAudio?: boolean;
  onBack: () => void;
  onProgressChange?: (progress: StoredGameProgress) => void;
  onProfileUpdate: (profile: MiniGamesProfile, xpDelta: number) => void;
}

type AnswerStatus = 'idle' | 'correct' | 'wrong';

export const BuildTheChordGame: React.FC<BuildTheChordGameProps> = ({
  sessionId,
  profile,
  lastXpDelta = null,
  autoStartAudio = true,
  onBack,
  onProgressChange,
  onProfileUpdate,
}) => {
  const [progress, setProgress] = useState<StoredGameProgress>(() =>
    readIsolatedProgress('build-the-chord', sessionId)
  );
  const rootBagRef = useRef<RootCycleBag>(createRootCycleBag());
  const [question, setQuestion] = useState<BuildChordQuestion>(() =>
    createBuildChordQuestion(1, null, rootBagRef.current)
  );
  const [selectedMidis, setSelectedMidis] = useState<number[]>([]);
  const [status, setStatus] = useState<AnswerStatus>('idle');
  const [checkResult, setCheckResult] = useState<ChordCheckResult | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [roundXpDelta, setRoundXpDelta] = useState<number | null>(null);

  const mountedRef = useRef(true);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const runNonceRef = useRef(0);
  const answeredTokenRef = useRef<string | null>(null);
  const currentQuestionRef = useRef<BuildChordQuestion>(question);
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
      writeIsolatedProgress('build-the-chord', sessionId, next);
      onProgressChange?.(next);
    },
    [onProgressChange, sessionId]
  );

  const handleToggleKey = useCallback(
    (midi: number) => {
      if (status !== 'idle') return;
      setSelectedMidis((prev) =>
        prev.includes(midi) ? prev.filter((m) => m !== midi) : [...prev, midi].sort((a, b) => a - b)
      );
    },
    [status]
  );

  const advanceToNextQuestion = useCallback(() => {
    clearAutoAdvance();
    instrumentEngine.stopAll();
    const prev = currentQuestionRef.current;
    const prevKey = `${prev.chordName}|${prev.inversion.id}`;
    const nextQ = createBuildChordQuestion(prev.roundId + 1, prevKey, rootBagRef.current);
    answeredTokenRef.current = null;
    setRoundXpDelta(null);
    setCheckResult(null);
    setSelectedMidis([]);
    setStatus('idle');
    setQuestion(nextQ);
    playTargetChord(nextQ.midiNotes);
  }, [clearAutoAdvance, playTargetChord]);

  const handleSubmit = () => {
    const token = `${runNonceRef.current}-${question.roundId}`;
    if (status !== 'idle' || selectedMidis.length === 0 || answeredTokenRef.current === token) {
      return;
    }
    answeredTokenRef.current = token;

    const result = verifyChordInversionSelection(selectedMidis, question);
    setCheckResult(result);

    const nextStreak = result.isCorrect ? progress.streak + 1 : 0;
    const nextProgress: StoredGameProgress = {
      score: result.isCorrect ? progress.score + 1 : progress.score,
      answered: progress.answered + 1,
      streak: nextStreak,
      bestStreak: Math.max(progress.bestStreak, nextStreak),
    };
    updateProgress(nextProgress);

    const xpResult = recordMiniGameAnswer({
      gameId: 'build-the-chord',
      isCorrect: result.isCorrect,
      roundStreak: nextStreak,
    });
    setRoundXpDelta(xpResult.xpDelta);
    onProfileUpdate(xpResult.profile, xpResult.xpDelta);

    if (result.isCorrect) {
      setStatus('correct');
      clearAutoAdvance();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          advanceToNextQuestion();
        }
      }, 1500);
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
    setCheckResult(null);
    setSelectedMidis([]);
    updateProgress({ score: 0, answered: 0, streak: 0, bestStreak: 0 });
    const prevKey = `${question.chordName}|${question.inversion.id}`;
    const freshQ = createBuildChordQuestion(1, prevKey, rootBagRef.current);
    setQuestion(freshQ);
    setStatus('idle');
    playTargetChord(freshQ.midiNotes);
  };

  const revealed = status !== 'idle';

  const highlights = useMemo<KeyHighlight[]>(() => {
    if (!revealed) {
      return selectedMidis.map((midi) => ({
        midi,
        role: 'selected',
      }));
    }
    return question.midiNotes.map((midi, idx) => ({
      midi,
      // Highlight the root note clearly in purple so students see how it rotates across inversions
      role: question.orderedDegrees[idx] === '1' ? 'root' : 'chord',
      label: question.noteNames[idx],
    }));
  }, [question.midiNotes, question.noteNames, question.orderedDegrees, revealed, selectedMidis]);

  const wrongDetail = useMemo(() => {
    if (!checkResult || checkResult.isCorrect) return '';
    if (checkResult.reason === 'wrong_inversion') {
      const played = checkResult.detectedInversionName
        ? `You played ${checkResult.detectedInversionName}`
        : 'Those notes were in a different voicing order';
      return `Right notes, wrong inversion! ${played} instead of ${question.inversion.name} (${question.orderFormulaLabel}).`;
    }
    if (checkResult.reason === 'open_voicing') {
      return `Right inversion order, but keep all 3 notes close together within one octave (${question.orderFormulaLabel}).`;
    }
    if (checkResult.reason === 'too_many') {
      return 'Select exactly 3 keys (no extra or doubled notes).';
    }
    if (checkResult.reason === 'incomplete') {
      return 'Select all 3 notes of the triad in order from lowest to highest.';
    }
    const parts: string[] = [];
    if (checkResult.missingPcs.length > 0) {
      parts.push(`Missing: ${checkResult.missingPcs.map((pc) => BOTH_NAMES[pc]).join(', ')}`);
    }
    if (checkResult.extraPcs.length > 0) {
      parts.push(`Extra: ${checkResult.extraPcs.map((pc) => BOTH_NAMES[pc]).join(', ')}`);
    }
    return parts.join(' · ');
  }, [checkResult, question.inversion.name, question.orderFormulaLabel]);

  const targetVoicingWithOctaves = useMemo(
    () =>
      question.midiNotes
        .map((m, idx) => `${question.noteNames[idx]}${midiToOctave(m)}`)
        .join(' – '),
    [question.midiNotes, question.noteNames]
  );

  const selectedCountText =
    selectedMidis.length === 0
      ? 'Select 3 keys from lowest to highest'
      : `${selectedMidis.length} / 3 key${selectedMidis.length === 1 ? '' : 's'} selected`;

  return (
    <GameShell
      title="Build the Chord"
      subtitle="Build the Major or Minor triad in the exact inversion shown (enharmonic keys accepted)."
      accent="emerald"
      icon={<Layers className="h-5 w-5" strokeWidth={1.9} />}
      profile={profile}
      lastXpDelta={roundXpDelta ?? lastXpDelta}
      progress={progress}
      questionNumber={question.roundId}
      footerNote="Major & Minor Triads · Root, 1st & 2nd Inversions"
      maxWidthClass="max-w-4xl"
      onBack={() => {
        clearAutoAdvance();
        instrumentEngine.stopAll();
        onBack();
      }}
      onRestart={handleRestart}
    >
      {/* Target Chord & Inversion Card */}
      <div
        key={question.roundId}
        className="lwk-question-enter relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0d14] px-5 py-6 text-center sm:px-8 sm:py-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(55% 80% at 50% 0%, rgba(16, 185, 129, 0.16), transparent 70%)',
          }}
        />
        <div className="relative flex flex-col items-center">
          <SoundWaveIndicator active={isPlaying} accent="emerald" />

          <p className="mt-3 text-xs font-semibold tracking-wide text-emerald-300">
            {question.inversion.name}
            <span className="mx-2 text-emerald-400/50">·</span>
            <span className="font-mono">{question.orderFormulaLabel}</span>
          </p>

          <div
            className={`mt-1.5 font-display text-4xl font-bold tracking-tight sm:text-5xl ${
              status === 'correct'
                ? 'lwk-success-pop text-emerald-300'
                : status === 'wrong'
                ? 'lwk-wrong-shake text-rose-300'
                : 'text-white'
            }`}
          >
            {question.chordName}
          </div>

          <p className="mt-2 font-mono text-xs text-zinc-400">
            {revealed
              ? `${question.noteNames.join(' – ')} (${targetVoicingWithOctaves})`
              : selectedCountText}
          </p>

          <button
            type="button"
            onClick={() => playTargetChord(question.midiNotes)}
            className="mt-4 inline-flex min-h-[46px] min-w-[172px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-950/50 transition-all hover:from-emerald-500 hover:to-teal-500 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            {isPlaying ? (
              <>
                <SoundWaveIndicator active accent="emerald" size="sm" />
                <span>Playing…</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                <span>Play Chord</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Multi-Select Virtual Piano Keyboard (C3–G5 so every triad & inversion fits comfortably) */}
      <PianoKeyboard
        minMidi={48}
        maxMidi={79}
        notation={question.rootName.includes('b') ? 'flat' : 'sharp'}
        showControls={false}
        showLabels={false}
        enableComputerKeyboard={false}
        selectionMode
        height="md"
        velocity={0.74}
        highlights={highlights}
        autoScrollToHighlight={revealed}
        onNotePress={handleToggleKey}
      />

      {/* Action Buttons */}
      {!revealed && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={selectedMidis.length === 0}
            onClick={() => setSelectedMidis([])}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#0e1017] px-5 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/[0.25] hover:bg-white/[0.06] hover:text-white disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <Eraser className="h-4 w-4" />
            <span>Clear Selection</span>
          </button>

          <button
            type="button"
            disabled={selectedMidis.length === 0}
            onClick={handleSubmit}
            className="inline-flex min-h-[46px] min-w-[180px] items-center justify-center gap-2 rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-[#060608] transition-colors hover:bg-zinc-200 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <Check className="h-4 w-4" />
            <span>Submit Answer</span>
          </button>
        </div>
      )}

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
                  ? `Correct! ${question.chordName} — ${question.inversion.name} (+1 XP)`
                  : `Not quite — ${question.chordName} (${question.inversion.name}) is ${question.noteNames.join(' – ')} · ${
                      roundXpDelta !== null && roundXpDelta < 0
                        ? `${formatXp(roundXpDelta)} XP`
                        : '0 XP'
                    }`}
              </p>
              <p className="mt-0.5 text-xs text-zinc-300">
                {status === 'correct'
                  ? `${question.orderFormulaLabel} (${targetVoicingWithOctaves}) · Next chord coming up…`
                  : `${wrongDetail} · Correct keys highlighted above (purple = root).`}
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
