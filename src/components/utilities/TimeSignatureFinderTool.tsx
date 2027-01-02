import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import {
  AnalysisRange,
  DEFAULT_MAX_ANALYSIS_DURATION_SEC,
  TimeSignatureAnalysisResult,
  analyzeTimeSignature,
} from '../../services/audio/analysisEngine';
import { AudioWorkspacePanel, LoadedAudioState } from '../piano/AudioWorkspacePanel';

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
    return { text: 'text-emerald-300', border: 'border-emerald-500/30', bg: 'bg-emerald-500/[0.08]' };
  }
  if (label === 'Moderate') {
    return { text: 'text-amber-300', border: 'border-amber-500/30', bg: 'bg-amber-500/[0.08]' };
  }
  return { text: 'text-rose-300', border: 'border-rose-500/30', bg: 'bg-rose-500/[0.08]' };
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
      const res = await analyzeTimeSignature(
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
          err instanceof Error
            ? err.message
            : 'Could not analyse time signature for this audio.'
        );
      }
    } finally {
      if (myRunId === runIdRef.current) {
        setIsAnalyzing(false);
      }
    }
  };

  const confStyle = result ? confidenceStyle(result.confidenceLabel) : null;

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header matching Scale & Chord Dictionaries */}
      <div className="min-w-0">
        <h1
          className="font-display font-bold tracking-tight text-white"
          style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.25rem)', lineHeight: 1.15 }}
        >
          Time Signature Finder
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Measures recurring downbeat accents, bar periodicity, and duple-vs-triple sub-beat energy
          to distinguish simple meters like 3/4 from compound feels like 6/8, 9/8, and 12/8.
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
        maxDurationSec={maxDurationSec}
        onMaxDurationChange={setMaxDurationSec}
      />

      {/* Results */}
      {result && confStyle && (
        <div className="min-w-0 space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Primary Estimate */}
            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5 sm:p-6 lg:col-span-7">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-400">Suggested Time Signature</div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-3">
                    <span className="font-mono text-5xl font-bold tracking-tight tabular-nums text-white sm:text-6xl">
                      {result.estimated.spec.label}
                    </span>
                    <span className="text-xs font-semibold capitalize text-teal-300">
                      {result.estimated.spec.feel} meter
                    </span>
                  </div>
                  <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-300">
                    {result.estimated.rationale}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-zinc-500">
                    <span>{result.beatCountAnalyzed} tracked beats</span>
                    {result.barsAnalyzed !== undefined && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{result.barsAnalyzed} bars</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{result.estimatedBpm.toFixed(1)} BPM pulse</span>
                    <span aria-hidden="true">·</span>
                    <span>grouping {result.estimated.spec.groupings.join('+')}</span>
                    {result.sectionAgreementPct !== undefined && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{result.sectionAgreementPct}% section agreement</span>
                      </>
                    )}
                    {result.pickupOrIntroSkipped && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>intro/pickup skipped</span>
                      </>
                    )}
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

                <div
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 sm:block sm:w-auto sm:min-w-[132px] sm:text-right ${confStyle.border} ${confStyle.bg}`}
                >
                  <div>
                    <div className="text-[11px] font-medium text-zinc-300">Confidence</div>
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
            </div>

            {/* Alternative Meter Interpretations */}
            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5 lg:col-span-5">
              <div className="text-xs font-semibold text-zinc-200">Alternative Interpretations</div>
              <p className="mt-1 text-xs text-zinc-500">
                Other plausible meters ranked by accent periodicity and subdivision fit.
              </p>

              <div className="mt-4 space-y-2.5">
                {[result.estimated, ...result.alternatives].map((cand) => {
                  const isPrimary = cand.spec.id === result.estimated.spec.id;
                  return (
                    <div
                      key={cand.spec.id}
                      className={`rounded-xl border px-3.5 py-2.5 ${
                        isPrimary
                          ? 'border-teal-400/50 bg-teal-500/[0.12]'
                          : 'border-white/[0.07] bg-[#101219]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2 text-xs">
                          <span className="font-mono text-sm font-bold text-white">
                            {cand.spec.label}
                          </span>
                          <span className="capitalize text-zinc-400">{cand.spec.feel}</span>
                          {isPrimary && (
                            <span className="text-[11px] font-medium text-teal-300">· Top fit</span>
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

          {result.ambiguityNote && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 text-xs leading-relaxed text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>{result.ambiguityNote}</span>
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-[#0c0d12] px-4 py-3 text-xs leading-relaxed text-zinc-400">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
            <span>
              Time signature is never inferred from BPM alone. Compound meters (6/8, 9/8, 12/8) and
              simple meters (2/4, 3/4, 4/4) are scored independently using both accent periodicity
              and subdivision energy.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
