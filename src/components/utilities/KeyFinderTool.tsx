import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Info,
  Layers,
  Piano,
} from 'lucide-react';
import {
  AnalysisRange,
  DEFAULT_MAX_ANALYSIS_DURATION_SEC,
  KeyAnalysisResult,
  ScaleSuggestion,
  analyzeMusicalKey,
  formatCharacteristicNote,
  formatKeyName,
  formatPitchName,
} from '../../services/audio/analysisEngine';
import { getScaleById } from '../../theory/scales';
import { NotationMode, PitchClass } from '../../types/theory';
import { AudioWorkspacePanel, LoadedAudioState } from '../piano/AudioWorkspacePanel';

interface KeyFinderToolProps {
  audio: LoadedAudioState | null;
  range: AnalysisRange;
  onRangeChange: (range: AnalysisRange) => void;
  onLoadFile: (file: Blob, name: string, source: 'upload' | 'recording') => Promise<void>;
  onClearAudio: () => void;
  isDecoding: boolean;
  decodeError: string | null;
  onClearDecodeError: () => void;
  result: KeyAnalysisResult | null;
  onResultChange: (res: KeyAnalysisResult | null) => void;
  notation: NotationMode;
  onChangeNotation: (notation: NotationMode) => void;
  onOpenScale: (scaleId: string) => void;
}

const NOTATION_CHOICES: readonly { value: NotationMode; label: string }[] = [
  { value: 'sharp', label: 'Sharp (#)' },
  { value: 'flat', label: 'Flat (♭)' },
  { value: 'both', label: 'Both' },
];

function formatShortTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function confidenceTone(label: 'High' | 'Moderate' | 'Low') {
  if (label === 'High') {
    return {
      text: 'text-emerald-300',
      border: 'border-emerald-500/30',
      bg: 'bg-emerald-500/[0.08]',
      bar: 'from-emerald-500 to-teal-400',
    };
  }
  if (label === 'Moderate') {
    return {
      text: 'text-amber-300',
      border: 'border-amber-500/30',
      bg: 'bg-amber-500/[0.08]',
      bar: 'from-amber-500 to-yellow-400',
    };
  }
  return {
    text: 'text-rose-300',
    border: 'border-rose-500/30',
    bg: 'bg-rose-500/[0.08]',
    bar: 'from-rose-500 to-orange-400',
  };
}

function categoryMeta(category: ScaleSuggestion['category']) {
  if (category === 'primary') {
    return {
      label: 'Primary',
      text: 'text-emerald-300',
      bar: 'from-emerald-500 to-teal-400',
    };
  }
  if (category === 'harmonic') {
    return {
      label: 'Harmonic',
      text: 'text-violet-300',
      bar: 'from-violet-500 to-fuchsia-400',
    };
  }
  if (category === 'modal') {
    return {
      label: 'Modal',
      text: 'text-sky-300',
      bar: 'from-sky-500 to-cyan-400',
    };
  }
  return {
    label: 'Advanced',
    text: 'text-teal-300',
    bar: 'from-teal-500 to-emerald-400',
  };
}

function ordinalDegree(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function toScaleId(rootPc: PitchClass, mode: 'major' | 'minor'): string {
  return `${rootPc}:${mode === 'major' ? 'major' : 'natural_minor'}`;
}

export const KeyFinderTool: React.FC<KeyFinderToolProps> = ({
  audio,
  range,
  onRangeChange,
  onLoadFile,
  onClearAudio,
  isDecoding,
  decodeError,
  onClearDecodeError,
  result,
  onResultChange,
  notation,
  onChangeNotation,
  onOpenScale,
}) => {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [maxDurationSec, setMaxDurationSec] = useState<number>(DEFAULT_MAX_ANALYSIS_DURATION_SEC);
  const runIdRef = useRef(0);
  const audioBufferRef = useRef<AudioBuffer | null>(audio?.buffer ?? null);

  useEffect(() => {
    audioBufferRef.current = audio?.buffer ?? null;
    runIdRef.current++;
    setIsAnalyzing(false);
    setProgress(0);
    setAnalysisError(null);
  }, [audio?.buffer]);

  const handleAnalyze = async () => {
    if (!audio) return;
    const myRunId = ++runIdRef.current;
    const targetBuffer = audio.buffer;
    setAnalysisError(null);
    setIsAnalyzing(true);
    setProgress(4);
    try {
      const res = await analyzeMusicalKey(
        targetBuffer,
        range,
        (p) => {
          if (myRunId === runIdRef.current && audioBufferRef.current === targetBuffer) {
            setProgress(p);
          }
        },
        { maxDurationSec }
      );
      if (myRunId === runIdRef.current && audioBufferRef.current === targetBuffer) {
        onResultChange(res);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (myRunId === runIdRef.current && audioBufferRef.current === targetBuffer) {
        setAnalysisError(
          err instanceof Error ? err.message : 'Unable to analyse musical key for this audio.'
        );
      }
    } finally {
      if (myRunId === runIdRef.current) {
        setIsAnalyzing(false);
      }
    }
  };

  const tone = result ? confidenceTone(result.confidenceLabel) : null;

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header Row aligned with Scale & Chord Dictionaries */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h1
            className="font-display font-bold tracking-tight text-white"
            style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.25rem)', lineHeight: 1.15 }}
          >
            Key Finder
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-zinc-400">
            Detects musical key, relative key, and plausible harmonic, modal, or advanced scales
            directly in your browser.
          </p>
        </div>

        {/* Notation Switch matching ScaleDictionaryView */}
        <div
          role="group"
          aria-label="Key spelling notation"
          className="flex w-full items-center rounded-xl border border-white/[0.09] bg-[#101219] p-1 md:w-auto"
        >
          {NOTATION_CHOICES.map((opt) => {
            const active = notation === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeNotation(opt.value)}
                className={`min-h-[36px] flex-1 rounded-lg px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors md:flex-initial md:min-h-[32px] md:px-3 md:text-xs ${
                  active ? 'bg-white text-black shadow-sm' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Audio Workspace */}
      <AudioWorkspacePanel
        audio={audio}
        range={range}
        onRangeChange={onRangeChange}
        onLoadFile={onLoadFile}
        onClearAudio={() => {
          onResultChange(null);
          setAnalysisError(null);
          onClearAudio();
        }}
        isDecoding={isDecoding}
        isAnalyzing={isAnalyzing}
        analysisProgress={progress}
        error={decodeError || analysisError}
        onClearError={() => {
          onClearDecodeError();
          setAnalysisError(null);
        }}
        onAnalyze={() => void handleAnalyze()}
        analyzeLabel="Analyse Key"
        hasResult={Boolean(result)}
        accent="violet"
        allowRecording
        maxDurationSec={maxDurationSec}
        onMaxDurationChange={setMaxDurationSec}
      />

      {/* Results Panel */}
      {result && tone && (
        <div className="min-w-0 space-y-5">
          {/* Primary Summary Row */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Estimated Key Card */}
            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5 sm:p-6 lg:col-span-7">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-400">Estimated Musical Key</div>
                  <div className="mt-1 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
                    {formatKeyName(result.primary.rootPc, result.primary.mode, notation)}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
                    <span className="font-medium capitalize text-zinc-200">
                      {result.primary.mode} mode
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {result.analyzedDurationSec.toFixed(1)}s analysed
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {result.sectionsAnalyzed ?? result.segmentKeys.length} sections
                    </span>
                    {result.coverageMode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {result.coverageMode === 'full'
                            ? 'Full track'
                            : result.coverageMode === 'sampled'
                            ? 'Multi-section sample'
                            : 'Selected section'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Confidence Readout */}
                <div
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 sm:block sm:w-auto sm:min-w-[132px] sm:text-right ${tone.border} ${tone.bg}`}
                >
                  <div>
                    <div className="text-[11px] font-medium text-zinc-300">Confidence</div>
                    <div className={`text-[11px] font-medium sm:hidden ${tone.text}`}>
                      {result.confidenceLabel} certainty
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono text-2xl font-bold tabular-nums sm:mt-0.5 ${tone.text}`}>
                      {result.confidenceScore}%
                    </div>
                    <div className={`hidden text-[11px] font-medium sm:block ${tone.text}`}>
                      {result.confidenceLabel} certainty
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className={`h-full rounded-full bg-gradient-to-r transition-all duration-300 ${tone.bar}`}
                  style={{ width: `${result.confidenceScore}%` }}
                />
              </div>

              {/* Open Scale Detail Modal CTAs */}
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => onOpenScale(toScaleId(result.primary.rootPc, result.primary.mode))}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 text-xs font-semibold text-white transition-colors hover:bg-violet-400 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
                >
                  <Piano className="h-3.5 w-3.5 shrink-0" />
                  View Piano Keys &amp; Chords
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenScale(
                      toScaleId(result.primary.relativeRootPc, result.primary.relativeMode)
                    )
                  }
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#101219] px-4 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap sm:min-h-[40px] sm:w-auto"
                >
                  <span>
                    Relative{' '}
                    {formatKeyName(
                      result.primary.relativeRootPc,
                      result.primary.relativeMode,
                      notation
                    )}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/[0.07] pt-4 sm:grid-cols-2">
                <div>
                  <div className="text-xs text-zinc-500">
                    Relative {result.primary.relativeMode === 'major' ? 'Major' : 'Minor'}
                  </div>
                  <div className="mt-1 font-display text-lg font-semibold text-zinc-100">
                    {formatKeyName(
                      result.primary.relativeRootPc,
                      result.primary.relativeMode,
                      notation
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Shares the exact same key signature and diatonic notes.
                  </p>
                </div>

                <div>
                  <div className="text-xs text-zinc-500">Strongest Pitch Classes</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-zinc-300">
                    {result.dominantPitchClasses.slice(0, 5).map((item, idx) => (
                      <span
                        key={item.pc}
                        className={
                          idx === 0 ? 'font-bold text-violet-300' : 'text-zinc-200'
                        }
                      >
                        {formatPitchName(item.pc, notation)}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    Ranked by cleaned harmonic chroma energy.
                  </p>
                </div>
              </div>
            </div>

            {/* Alternative Keys Card */}
            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5 lg:col-span-5">
              <div className="text-xs font-semibold text-zinc-200">Possible Alternative Keys</div>
              <p className="mt-1 text-xs text-zinc-500">
                Tap any candidate to inspect its piano keyboard, formula, and chords.
              </p>

              <div className="mt-4 space-y-2.5">
                {result.alternatives.map((alt) => (
                  <button
                    key={`${alt.rootPc}-${alt.mode}`}
                    type="button"
                    onClick={() => onOpenScale(toScaleId(alt.rootPc, alt.mode))}
                    className="group w-full rounded-xl border border-white/[0.07] bg-[#101219] px-3.5 py-2.5 text-left transition-colors hover:border-sky-400/40 hover:bg-sky-500/[0.07]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-display text-sm font-semibold text-white">
                          <span className="truncate">
                            {formatKeyName(alt.rootPc, alt.mode, notation)}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-500 transition-colors group-hover:text-sky-300" />
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          Relative {formatKeyName(alt.relativeRootPc, alt.relativeMode, notation)}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-zinc-300">
                        {alt.confidenceScore}%
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-400/80 to-sky-400/80"
                        style={{ width: `${alt.confidenceScore}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Ambiguity / Modulation / Non-Tonic Intro Notice */}
          {(result.isAmbiguous || result.possibleModulation || result.openingDiffersFromMain) && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div className="min-w-0 space-y-1">
                  <div className="font-display text-sm font-semibold text-amber-100">
                    {result.possibleModulation
                      ? 'Possible Key Ambiguity or Modulation Detected'
                      : result.openingDiffersFromMain && !result.isAmbiguous
                      ? 'Opening Section Differs from Main Key'
                      : 'Ambiguous Key Match'}
                  </div>
                  <ul className="space-y-1 text-xs leading-relaxed text-amber-200/85">
                    {result.ambiguityReasons.map((reason, idx) => (
                      <li key={idx}>· {reason}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Harmonic, Modal & Advanced Scale Possibilities */}
          {result.scaleSuggestions.length > 0 && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5 sm:p-6">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Harmonic, Modal &amp; Advanced Scale Possibilities
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Calculated independently from the detected key against the live scale library.
                  Relative modes share the exact same notes as the key; parallel, borrowed, and
                  chromatic scales alter one or more notes on the same tonic.
                </p>
              </div>

              {result.confidenceLabel === 'Low' && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-amber-200/90">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>
                    Key confidence is low for this recording. Scale suggestions below are calculated
                    from the tentative primary key above — verify against the relative key or a
                    clearer section of the track.
                  </span>
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {result.scaleSuggestions.map((sc) => {
                  const meta = categoryMeta(sc.category);
                  const rootName = formatPitchName(sc.rootPc, notation);
                  const liveScale = getScaleById(sc.scaleId, notation);
                  const formulaTokens = sc.formula ?? liveScale?.formula;
                  const intervalTokens = sc.intervals ?? liveScale?.intervals;
                  const charOffsets =
                    sc.characteristicOffsets && sc.characteristicOffsets.length > 0
                      ? sc.characteristicOffsets
                      : sc.characteristicOffset !== undefined
                      ? [sc.characteristicOffset]
                      : [];
                  const charNoteNames = charOffsets.map((off) =>
                    formatCharacteristicNote(
                      sc.rootPc,
                      off,
                      intervalTokens,
                      formulaTokens,
                      notation
                    )
                  );
                  const parentLabel =
                    sc.parentScaleRootPc !== undefined &&
                    sc.modeDegree !== undefined &&
                    sc.parentScaleName
                      ? `${ordinalDegree(sc.modeDegree)} mode of ${formatPitchName(
                          sc.parentScaleRootPc,
                          notation
                        )} ${sc.parentScaleName}`
                      : null;

                  return (
                    <button
                      key={sc.scaleId}
                      type="button"
                      onClick={() => onOpenScale(sc.scaleId)}
                      className="group flex h-full flex-col rounded-xl border border-white/[0.08] bg-[#101219] p-4 text-left transition-colors hover:border-violet-400/45 hover:bg-white/[0.04]"
                    >
                      <div className="flex w-full items-center justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate">
                          <span className={`font-medium ${meta.text}`}>{meta.label}</span>
                          {sc.compatibilityLabel && (
                            <span className="text-zinc-500"> · {sc.compatibilityLabel}</span>
                          )}
                        </span>
                        <span className="shrink-0 font-mono font-semibold tabular-nums text-zinc-200">
                          {sc.matchScore}%
                        </span>
                      </div>

                      <div className="mt-2 flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-semibold leading-snug text-white">
                          {rootName} {sc.name}
                        </h3>
                        <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500 transition-colors group-hover:text-violet-300" />
                      </div>

                      <div className="mt-1 font-mono text-[11px] tabular-nums text-zinc-400">
                        In-scale energy: {sc.inScaleEnergyPct}%
                      </div>

                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${meta.bar}`}
                          style={{ width: `${sc.matchScore}%` }}
                        />
                      </div>

                      {liveScale && liveScale.notes.length > 0 && (
                        <div className="mt-2.5 space-y-0.5 font-mono text-[11px] leading-snug text-zinc-300">
                          <div className="truncate">{liveScale.notes.join(' · ')}</div>
                          {formulaTokens && formulaTokens.length > 0 && (
                            <div className="truncate text-zinc-500">
                              {formulaTokens.join(' – ')}
                            </div>
                          )}
                        </div>
                      )}

                      {sc.characteristicLabel ? (
                        sc.characteristicDetected ? (
                          <p className="mt-2 text-xs leading-relaxed text-teal-200/90">
                            {sc.characteristicLabel}
                            {charNoteNames.length > 0 ? ` (${charNoteNames.join(', ')})` : ''}{' '}
                            detected in audio.
                          </p>
                        ) : (
                          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                            No strong {sc.characteristicLabel.toLowerCase()}
                            {charNoteNames.length > 0 ? ` (${charNoteNames.join(', ')})` : ''} —{' '}
                            {sc.compatibility === 'chromatic'
                              ? 'chromatic alternative.'
                              : sc.compatibility === 'borrowed'
                              ? 'borrowed alternative.'
                              : sc.compatibility === 'parallel-minor-derived'
                              ? 'parallel minor-derived (not diatonic).'
                              : 'parallel/modal alternative.'}
                          </p>
                        )
                      ) : (
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                          {sc.description}
                        </p>
                      )}

                      {parentLabel && (
                        <div className="mt-1.5 text-[11px] text-zinc-500">{parentLabel}</div>
                      )}

                      <div className="mt-auto inline-flex items-center gap-1.5 pt-3 text-xs font-medium text-violet-300 group-hover:text-violet-200">
                        <Piano className="h-3.5 w-3.5 shrink-0" />
                        Keys, notes &amp; triads
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Segment Stability Timeline */}
          {result.segmentKeys.length >= 2 && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <Layers className="h-3.5 w-3.5 shrink-0 text-teal-300" />
                Section-by-Section Key Check
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Separate time slices help spot modulations, bridge shifts, or ambiguous intros.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {result.segmentKeys.map((seg, i) => {
                  const differs =
                    seg.rootPc !== result.primary.rootPc || seg.mode !== result.primary.mode;
                  return (
                    <button
                      key={`${seg.startSec}-${i}`}
                      type="button"
                      onClick={() => onOpenScale(toScaleId(seg.rootPc, seg.mode))}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        differs
                          ? 'border-amber-500/30 bg-amber-500/[0.06] hover:border-amber-400/50'
                          : 'border-white/[0.08] bg-[#101219] hover:border-white/20'
                      }`}
                    >
                      <div className="font-mono text-[11px] tabular-nums text-zinc-400">
                        {formatShortTime(seg.startSec)} – {formatShortTime(seg.endSec)}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 font-display text-sm font-semibold text-white">
                        <span>{formatKeyName(seg.rootPc, seg.mode, notation)}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Honest Analytical Disclaimer */}
          <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-[#0c0d12] px-4 py-3 text-xs leading-relaxed text-zinc-400">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
            <span>
              Automated key estimation is probabilistic. Natural-minor progressions (such as
              i–VI–III–VII) share the exact same notes as their relative major, so always review the
              relative key alongside jazz, modal, or heavily percussive passages.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
