import React, { useState } from 'react';
import { AlertTriangle, Clock, Info, Scale } from 'lucide-react';
import {
  AnalysisRange,
  TimeSignatureAnalysisResult,
  analyzeTimeSignature,
} from '../../audio/analysisEngine';
import { AudioWorkspacePanel, LoadedAudioState } from '../AudioWorkspacePanel';

interface TimeSignatureFinderToolProps {
  audio: LoadedAudioState | null;
  range: AnalysisRange;
  onRangeChange: (range: AnalysisRange) => void;
  onLoadFile: (file: Blob, name: string, source: 'upload' | 'recording') => Promise<void>;
  onClearAudio: () => void;
  isDecoding: boolean;
  decodeError: string | null;
  onClearDecodeError: () => void;
  result: TimeSignatureAnalysisResult | null;
  onResultChange: (res: TimeSignatureAnalysisResult | null) => void;
}

function confidenceStyle(label: 'High' | 'Moderate' | 'Low') {
  if (label === 'High') {
    return { text: 'text-emerald-300', border: 'border-emerald-500/30', bg: 'bg-emerald-500/10' };
  }
  if (label === 'Moderate') {
    return { text: 'text-amber-300', border: 'border-amber-500/30', bg: 'bg-amber-500/10' };
  }
  return { text: 'text-rose-300', border: 'border-rose-500/30', bg: 'bg-rose-500/10' };
}

export const TimeSignatureFinderTool: React.FC<TimeSignatureFinderToolProps> = ({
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
      const res = await analyzeTimeSignature(audio.buffer, range, (p) => setProgress(p));
      onResultChange(res);
    } catch (err) {
      setAnalysisError(
        err instanceof Error
          ? err.message
          : 'Could not analyse time signature for this audio.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const confStyle = result ? confidenceStyle(result.confidenceLabel) : null;
  const duplePct = result ? Math.round(result.dupleSubdivisionScore * 100) : 50;
  const triplePct = result ? Math.round(result.tripleSubdivisionScore * 100) : 50;

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="w-full">
        <div className="mb-1.5 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-300">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          Time Signature Finder
        </div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Beat Grouping &amp; Meter Analysis
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-zinc-400">
          Measures recurring downbeat accents and duple-vs-triple sub-beat energy to estimate meter
          and distinguish simple feels like 3/4 from compound feels like 6/8.
        </p>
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
        analyzeLabel="Detect Time Signature"
        hasResult={Boolean(result)}
        accent="teal"
        beatMarkers={result?.beatTimesSec}
        allowRecording
      />

      {/* Results */}
      {result && confStyle && (
        <div className="w-full space-y-5">
          {/* Primary Estimate + Subdivision Row */}
          <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="relative w-full overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0c12] p-4 sm:p-6 lg:col-span-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-teal-500/15 blur-3xl"
              />
              <div className="relative flex w-full flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Suggested Time Signature
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
                    <span className="font-mono text-5xl font-bold tracking-tight tabular-nums text-white sm:text-6xl">
                      {result.estimated.spec.label}
                    </span>
                    <span className="rounded-md border border-teal-400/35 bg-teal-500/15 px-2.5 py-1 text-xs font-semibold capitalize text-teal-200">
                      {result.estimated.spec.feel} meter
                    </span>
                  </div>
                  <p className="mt-2.5 max-w-md text-xs text-zinc-300">
                    {result.estimated.rationale}
                  </p>
                  <div className="mt-2 font-mono text-[11px] tabular-nums text-zinc-500">
                    {result.beatCountAnalyzed} tracked beats · {result.estimatedBpm.toFixed(1)} BPM
                    measured pulse · grouping [{result.estimated.spec.groupings.join(' + ')}]
                  </div>
                </div>

                {/* Confidence Readout (full-width on mobile) */}
                <div
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 sm:block sm:w-auto sm:min-w-[132px] sm:text-right ${confStyle.border} ${confStyle.bg}`}
                >
                  <div>
                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-zinc-300">
                      Confidence
                    </div>
                    <div className={`text-[11px] font-medium sm:hidden ${confStyle.text}`}>
                      {result.confidenceLabel} match
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`font-mono text-2xl font-bold tabular-nums sm:mt-0.5 ${confStyle.text}`}
                    >
                      {result.confidenceScore}%
                    </div>
                    <div className={`hidden text-[11px] font-medium sm:block ${confStyle.text}`}>
                      {result.confidenceLabel} match
                    </div>
                  </div>
                </div>
              </div>

              {/* Duple vs Triple Subdivision Breakdown */}
              <div className="relative mt-5 w-full border-t border-white/[0.07] pt-4">
                <div className="mb-2 flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:justify-between">
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                    <Scale className="h-3.5 w-3.5 shrink-0 text-teal-300" />
                    Sub-beat Subdivision Ratio (3/4 vs 6/8 check)
                  </span>
                  <span className="font-mono text-[11px] capitalize text-zinc-400">
                    Detected feel: <strong className="text-white">{result.detectedFeel}</strong>
                  </span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="bg-gradient-to-r from-violet-500 to-sky-400 transition-all duration-500"
                    style={{ width: `${duplePct}%` }}
                  />
                  <div
                    className="bg-gradient-to-r from-teal-400 to-emerald-400 transition-all duration-500"
                    style={{ width: `${triplePct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-zinc-400">
                  <span>Duple (1/2 split): {duplePct}%</span>
                  <span>Triple (1/3, 2/3 split): {triplePct}%</span>
                </div>
              </div>
            </div>

            {/* Alternative Meter Interpretations */}
            <div className="w-full rounded-2xl border border-white/[0.09] bg-[#0b0c12] p-4 sm:p-5 lg:col-span-5">
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                Alternative Interpretations
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Other plausible meters ranked by accent periodicity and subdivision fit.
              </p>

              <div className="mt-4 space-y-2.5">
                {[result.estimated, ...result.alternatives].map((cand) => {
                  const isPrimary = cand.spec.id === result.estimated.spec.id;
                  return (
                    <div
                      key={cand.spec.id}
                      className={`w-full rounded-xl border px-3.5 py-2.5 ${
                        isPrimary
                          ? 'border-teal-400/50 bg-teal-500/15'
                          : 'border-white/[0.07] bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-white">
                            {cand.spec.label}
                          </span>
                          <span className="text-[11px] capitalize text-zinc-400">
                            {cand.spec.feel}
                          </span>
                          {isPrimary && (
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-300">
                              Primary
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-zinc-200">
                          {cand.confidenceScore}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-teal-400"
                          style={{ width: `${cand.confidenceScore}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Ambiguity Warning */}
          {result.ambiguityNote && (
            <div className="flex w-full items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>{result.ambiguityNote}</span>
            </div>
          )}

          <div className="flex w-full items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-xs text-zinc-400">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
            <span>
              Time signature is never inferred from BPM alone. Compound meters (6/8, 9/8, 12/8) and
              simple meters (3/4, 4/4) are evaluated separately using both downbeat accents and
              measured subdivision energy.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
