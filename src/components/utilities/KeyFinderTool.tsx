import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Info,
  KeyRound,
  Layers,
  Piano,
  Sparkles,
} from 'lucide-react';
import {
  AnalysisRange,
  KeyAnalysisResult,
  ScaleSuggestion,
  analyzeMusicalKey,
  formatKeyName,
  formatPitchName,
} from '../../audio/analysisEngine';
import { NotationMode, PitchClass } from '../../theory/types';
import { AudioWorkspacePanel, LoadedAudioState } from '../AudioWorkspacePanel';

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
      bg: 'bg-emerald-500/10',
      bar: 'from-emerald-500 to-teal-400',
    };
  }
  if (label === 'Moderate') {
    return {
      text: 'text-amber-300',
      border: 'border-amber-500/30',
      bg: 'bg-amber-500/10',
      bar: 'from-amber-500 to-yellow-400',
    };
  }
  return {
    text: 'text-rose-300',
    border: 'border-rose-500/30',
    bg: 'bg-rose-500/10',
    bar: 'from-rose-500 to-orange-400',
  };
}

function categoryBadgeStyle(category: ScaleSuggestion['category']) {
  if (category === 'harmonic') {
    return {
      label: 'Harmonic',
      classes: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
      bar: 'from-violet-500 to-fuchsia-400',
    };
  }
  if (category === 'modal') {
    return {
      label: 'Modal',
      classes: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
      bar: 'from-sky-500 to-cyan-400',
    };
  }
  return {
    label: 'Advanced',
    classes: 'border-teal-400/40 bg-teal-500/15 text-teal-200',
    bar: 'from-teal-500 to-emerald-400',
  };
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

  const handleAnalyze = async () => {
    if (!audio) return;
    setAnalysisError(null);
    setIsAnalyzing(true);
    setProgress(4);
    try {
      const res = await analyzeMusicalKey(audio.buffer, range, (p) => setProgress(p));
      onResultChange(res);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to analyse musical key for this audio.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const tone = result ? confidenceTone(result.confidenceLabel) : null;

  return (
    <div className="w-full space-y-6">
      {/* Header Row with Full-Width Mobile Sharp/Flat Toggle */}
      <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="mb-1.5 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-300">
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            Key Finder
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Harmonic Key &amp; Scale Analysis
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            Detect musical key, relative keys, and possible harmonic, modal, or advanced scales
            directly in your browser. Click any result to inspect piano keys and diatonic chords.
          </p>
        </div>

        {/* Sharp / Flat Notation Switch (full-width on mobile) */}
        <div
          role="group"
          aria-label="Key spelling notation"
          className="grid w-full grid-cols-3 gap-1 rounded-xl border border-white/[0.1] bg-[#0b0c12] p-1 sm:w-auto sm:min-w-[240px]"
        >
          {NOTATION_CHOICES.map((opt) => {
            const active = notation === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeNotation(opt.value)}
                className={`h-9 rounded-lg px-2 text-xs font-medium whitespace-nowrap transition-colors sm:h-8 sm:px-3 ${
                  active ? 'bg-violet-500/20 text-white' : 'text-zinc-400 hover:text-zinc-200'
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
      />

      {/* Results Panel */}
      {result && tone && (
        <div className="w-full space-y-5">
          {/* Primary Summary Row */}
          <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Estimated Key Hero Card */}
            <div className="relative w-full overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0c12] p-4 sm:p-6 lg:col-span-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl"
              />
              <div className="relative flex w-full flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Estimated Musical Key
                  </div>
                  <div className="mt-1.5 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
                    {formatKeyName(result.primary.rootPc, result.primary.mode, notation)}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                    <span className="rounded-md border border-white/[0.12] bg-white/[0.05] px-2.5 py-1 font-medium capitalize text-white">
                      {result.primary.mode}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">
                      {result.analyzedDurationSec.toFixed(1)}s analysed · {result.framesAnalyzed}{' '}
                      harmonic frames
                    </span>
                  </div>
                </div>

                {/* Confidence Readout (full-width on mobile) */}
                <div
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 sm:block sm:w-auto sm:min-w-[136px] sm:text-right ${tone.border} ${tone.bg}`}
                >
                  <div>
                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-zinc-300">
                      Confidence
                    </div>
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

              <div className="relative mt-5 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ${tone.bar}`}
                  style={{ width: `${result.confidenceScore}%` }}
                />
              </div>

              {/* Open Scale Detail Modal CTA (full-width on mobile) */}
              <div className="relative mt-4 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => onOpenScale(toScaleId(result.primary.rootPc, result.primary.mode))}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 text-xs font-semibold text-white transition-all hover:brightness-110 sm:w-auto"
                >
                  <Piano className="h-3.5 w-3.5 shrink-0" />
                  <span>View Piano Keys, Scale &amp; Triads</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenScale(
                      toScaleId(result.primary.relativeRootPc, result.primary.relativeMode)
                    )
                  }
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] hover:text-white sm:w-auto"
                >
                  <span>
                    Open Relative{' '}
                    {formatKeyName(
                      result.primary.relativeRootPc,
                      result.primary.relativeMode,
                      notation
                    )}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>

              <div className="relative mt-4 grid w-full grid-cols-1 gap-3 border-t border-white/[0.07] pt-4 sm:grid-cols-2">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Relative {result.primary.relativeMode === 'major' ? 'Major' : 'Minor'}
                  </div>
                  <div className="mt-1 font-display text-lg font-semibold text-zinc-100">
                    {formatKeyName(
                      result.primary.relativeRootPc,
                      result.primary.relativeMode,
                      notation
                    )}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-zinc-400">
                    Shares the exact same key signature and diatonic pitch set.
                  </p>
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                    Strongest Pitch Classes
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {result.dominantPitchClasses.slice(0, 5).map((item, idx) => (
                      <span
                        key={item.pc}
                        className={`inline-flex items-center rounded-md border px-2 py-1 font-mono text-xs font-medium ${
                          idx === 0
                            ? 'border-violet-400/50 bg-violet-500/20 text-white'
                            : 'border-white/[0.1] bg-white/[0.04] text-zinc-200'
                        }`}
                      >
                        {formatPitchName(item.pc, notation)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Alternatives Card (clickable to open Scale Detail Modal) */}
            <div className="w-full rounded-2xl border border-white/[0.09] bg-[#0b0c12] p-4 sm:p-5 lg:col-span-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                Possible Alternative Keys
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Tap any candidate to view its piano notes, formula, triads, and 7th chords.
              </p>

              <div className="mt-4 space-y-2.5">
                {result.alternatives.map((alt) => (
                  <button
                    key={`${alt.rootPc}-${alt.mode}`}
                    type="button"
                    onClick={() => onOpenScale(toScaleId(alt.rootPc, alt.mode))}
                    className="group w-full rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-left transition-colors hover:border-sky-400/40 hover:bg-sky-500/[0.08]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate font-display text-sm font-semibold text-white">
                          <span className="truncate">
                            {formatKeyName(alt.rootPc, alt.mode, notation)}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-500 transition-colors group-hover:text-sky-300" />
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          Rel:{' '}
                          {formatKeyName(alt.relativeRootPc, alt.relativeMode, notation)}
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

          {/* Ambiguity / Modulation Notice */}
          {(result.isAmbiguous || result.possibleModulation) && (
            <div className="w-full rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div className="min-w-0 space-y-1.5">
                  <div className="font-display text-sm font-semibold text-amber-100">
                    {result.possibleModulation
                      ? 'Possible Key Ambiguity or Modulation Detected'
                      : 'Ambiguous Key Match'}
                  </div>
                  <ul className="space-y-1 text-xs text-amber-200/85">
                    {result.ambiguityReasons.map((reason, idx) => (
                      <li key={idx}>• {reason}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Harmonic, Modal & Advanced Scale Possibilities */}
          {result.scaleSuggestions.length > 0 && (
            <div className="w-full rounded-2xl border border-white/[0.09] bg-[#0b0c12] p-4 sm:p-6">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Harmonic, Modal &amp; Advanced Scale Possibilities
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Checks raised/lowered characteristic tones against your audio. Tap any scale to
                    open its keyboard, notes, formula, and derivable triads &amp; 7th chords.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {result.scaleSuggestions.map((sc) => {
                  const badge = categoryBadgeStyle(sc.category);
                  const rootName = formatPitchName(sc.rootPc, notation);
                  const charPitchName =
                    sc.characteristicOffset !== undefined
                      ? formatPitchName(((sc.rootPc + sc.characteristicOffset) % 12) as PitchClass, notation)
                      : null;

                  return (
                    <button
                      key={sc.scaleId}
                      type="button"
                      onClick={() => onOpenScale(sc.scaleId)}
                      className="group flex h-full w-full flex-col rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 text-left transition-all duration-150 hover:border-violet-400/45 hover:bg-white/[0.05]"
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-zinc-200">
                          {sc.matchScore}%
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-semibold leading-snug text-white">
                          {rootName} {sc.name}
                        </h3>
                        <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500 transition-colors group-hover:text-violet-300" />
                      </div>

                      <div className="mt-1.5 text-[11px] font-mono tabular-nums text-zinc-400">
                        In-scale energy: {sc.inScaleEnergyPct}%
                      </div>

                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${badge.bar}`}
                          style={{ width: `${sc.matchScore}%` }}
                        />
                      </div>

                      {sc.characteristicLabel ? (
                        <p className="mt-2.5 text-[11.5px] leading-relaxed text-teal-200/90">
                          {sc.characteristicLabel}
                          {charPitchName ? ` (${charPitchName})` : ''} detected in audio.
                        </p>
                      ) : (
                        <p className="mt-2.5 line-clamp-2 text-[11.5px] leading-relaxed text-zinc-400">
                          {sc.description}
                        </p>
                      )}

                      <div className="mt-auto inline-flex items-center gap-1.5 pt-3 text-[11.5px] font-medium text-violet-300 group-hover:text-violet-200">
                        <Piano className="h-3.5 w-3.5 shrink-0" />
                        <span>Keys, notes &amp; triads</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Segment Stability Timeline (when available) */}
          {result.segmentKeys.length >= 2 && (
            <div className="w-full rounded-2xl border border-white/[0.09] bg-[#0b0c12] p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                <Layers className="h-3.5 w-3.5 shrink-0 text-teal-300" />
                Section-by-Section Key Check
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Separate time slices help spot modulations, bridge shifts, or ambiguous intros. Tap
                any slice to inspect its scale.
              </p>
              <div className="mt-4 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {result.segmentKeys.map((seg, i) => {
                  const differs =
                    seg.rootPc !== result.primary.rootPc || seg.mode !== result.primary.mode;
                  return (
                    <button
                      key={`${seg.startSec}-${i}`}
                      type="button"
                      onClick={() => onOpenScale(toScaleId(seg.rootPc, seg.mode))}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors hover:brightness-110 ${
                        differs
                          ? 'border-amber-500/30 bg-amber-500/[0.06]'
                          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/[0.18]'
                      }`}
                    >
                      <div className="font-mono text-[10.5px] tabular-nums text-zinc-400">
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
          <div className="flex w-full items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-xs text-zinc-400">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
            <span>
              Automated key and scale estimation is probabilistic and can be uncertain on jazz
              harmony, modal tracks, heavy distortion, detuned instruments, or songs that modulate.
              Try selecting a clear chorus or harmonic loop for sharper results.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
