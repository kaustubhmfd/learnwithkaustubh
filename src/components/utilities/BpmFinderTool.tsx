import React, { useEffect, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  Info,
  Minus,
  Play,
  Plus,
  SlidersHorizontal,
  Square,
  Volume2,
} from 'lucide-react';
import {
  AnalysisRange,
  BpmAnalysisResult,
  analyzeBpm,
} from '../../audio/analysisEngine';
import { metronomeEngine } from '../../audio/metronomeEngine';
import { AudioWorkspacePanel, LoadedAudioState } from '../AudioWorkspacePanel';

type BpmTab = 'detect' | 'metronome';

interface BpmFinderToolProps {
  audio: LoadedAudioState | null;
  range: AnalysisRange;
  onRangeChange: (range: AnalysisRange) => void;
  onLoadFile: (file: Blob, name: string, source: 'upload' | 'recording') => Promise<void>;
  onClearAudio: () => void;
  isDecoding: boolean;
  decodeError: string | null;
  onClearDecodeError: () => void;
  result: BpmAnalysisResult | null;
  onResultChange: (res: BpmAnalysisResult | null) => void;
}

const BEATS_PER_BAR_OPTIONS = [2, 3, 4, 5, 6, 7, 9, 12];

function clampBpm(v: number): number {
  if (!Number.isFinite(v)) return 120;
  return Math.max(30, Math.min(300, Math.round(v)));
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

export const BpmFinderTool: React.FC<BpmFinderToolProps> = ({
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
  const [activeTab, setActiveTab] = useState<BpmTab>('detect');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [selectedCandidateBpm, setSelectedCandidateBpm] = useState<number | null>(null);

  // Manual BPM & Metronome state
  const [manualBpm, setManualBpm] = useState(120);
  const [bpmInputText, setBpmInputText] = useState('120');
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [volume, setVolume] = useState(0.75);
  const [metroRunning, setMetroRunning] = useState(false);
  const [activeBeatIndex, setActiveBeatIndex] = useState<number | null>(null);

  // Stop metronome on unmount or when leaving metronome tab
  useEffect(() => {
    return () => {
      metronomeEngine.stop();
    };
  }, []);

  useEffect(() => {
    if (activeTab !== 'metronome' && metroRunning) {
      metronomeEngine.stop();
      setMetroRunning(false);
      setActiveBeatIndex(null);
    }
  }, [activeTab, metroRunning]);

  useEffect(() => {
    metronomeEngine.setBpm(manualBpm);
    setBpmInputText(String(manualBpm));
  }, [manualBpm]);

  useEffect(() => {
    metronomeEngine.setBeatsPerBar(beatsPerBar);
  }, [beatsPerBar]);

  useEffect(() => {
    metronomeEngine.setVolume(volume);
  }, [volume]);

  const handleAnalyze = async () => {
    if (!audio) return;
    setAnalysisError(null);
    setIsAnalyzing(true);
    setProgress(4);
    try {
      const res = await analyzeBpm(audio.buffer, range, (p) => setProgress(p));
      onResultChange(res);
      setSelectedCandidateBpm(res.roundedBpm);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Could not detect tempo for this audio.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const sendToMetronome = (bpm: number) => {
    const next = clampBpm(bpm);
    setManualBpm(next);
    setActiveTab('metronome');
  };

  const toggleMetronome = () => {
    if (metroRunning) {
      metronomeEngine.stop();
      setMetroRunning(false);
      setActiveBeatIndex(null);
    } else {
      setMetroRunning(true);
      metronomeEngine.start(manualBpm, {
        beatsPerBar,
        volume,
        onBeat: (beatIdx) => {
          setActiveBeatIndex(beatIdx);
        },
      });
    }
  };

  const displayedBpm =
    result !== null ? selectedCandidateBpm ?? result.roundedBpm : null;
  const confStyle = result ? confidenceStyle(result.confidenceLabel) : null;

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="w-full">
        <div className="mb-1.5 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-300">
          <Activity className="h-3.5 w-3.5 shrink-0" />
          BPM Finder
        </div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Tempo Detection &amp; Metronome
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-zinc-400">
          Detect beat positions and tempo from uploaded or recorded audio with primary, half-time,
          and double-time options, or practice with an accurate 30–300 BPM metronome.
        </p>
      </div>

      {/* Mode Toggle (full-width 2-col on mobile) */}
      <div
        role="tablist"
        aria-label="BPM Finder modes"
        className="grid w-full grid-cols-2 gap-1 rounded-xl border border-white/[0.1] bg-[#0b0c12] p-1 sm:inline-grid sm:w-auto"
      >
        {(
          [
            { id: 'detect', label: 'Audio Detection', icon: AudioWaveform },
            { id: 'metronome', label: 'Manual & Metronome', icon: SlidersHorizontal },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap transition-colors sm:px-4 sm:gap-2 ${
                active ? 'bg-sky-500/20 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-sky-300' : 'text-zinc-500'}`} />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* A. Audio Detection */}
      {activeTab === 'detect' && (
        <div className="w-full space-y-5">
          <AudioWorkspacePanel
            audio={audio}
            range={range}
            onRangeChange={onRangeChange}
            onLoadFile={onLoadFile}
            onClearAudio={() => {
              onResultChange(null);
              setSelectedCandidateBpm(null);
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
            analyzeLabel="Detect BPM"
            hasResult={Boolean(result)}
            accent="sky"
            beatMarkers={result?.beatTimesSec}
            allowRecording
          />

          {result && confStyle && displayedBpm !== null && (
            <div className="w-full space-y-4">
              <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Main BPM Readout */}
                <div className="relative w-full overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0b0c12] p-4 sm:p-6 lg:col-span-7">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-sky-500/15 blur-3xl"
                  />
                  <div className="relative flex w-full flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        {selectedCandidateBpm && selectedCandidateBpm !== result.roundedBpm
                          ? 'Selected Tempo Interpretation'
                          : 'Estimated Tempo'}
                      </div>
                      <div className="mt-1 flex items-baseline gap-2.5">
                        <span className="font-mono text-5xl font-bold tracking-tight tabular-nums text-white sm:text-6xl">
                          {displayedBpm}
                        </span>
                        <span className="font-display text-lg font-semibold text-sky-300">BPM</span>
                      </div>
                      <div className="mt-2 font-mono text-xs tabular-nums text-zinc-400">
                        Raw estimate: {result.estimatedBpm.toFixed(1)} BPM · {result.onsetCount}{' '}
                        onsets · {result.beatTimesSec.length} tracked beats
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
                          {result.confidenceLabel} periodicity
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={`font-mono text-2xl font-bold tabular-nums sm:mt-0.5 ${confStyle.text}`}
                        >
                          {result.confidenceScore}%
                        </div>
                        <div className={`hidden text-[11px] font-medium sm:block ${confStyle.text}`}>
                          {result.confidenceLabel} periodicity
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="relative mt-5 flex w-full flex-col gap-2.5 border-t border-white/[0.07] pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                    <button
                      type="button"
                      onClick={() => sendToMetronome(displayedBpm)}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-sky-400 px-4 text-xs font-semibold text-white transition-all hover:brightness-110 sm:h-9 sm:w-auto"
                    >
                      <Play className="h-3.5 w-3.5 shrink-0" />
                      Send {displayedBpm} BPM to Metronome
                    </button>
                    {selectedCandidateBpm !== result.roundedBpm && (
                      <button
                        type="button"
                        onClick={() => setSelectedCandidateBpm(result.roundedBpm)}
                        className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 text-xs text-zinc-200 hover:bg-white/[0.09] sm:h-9 sm:w-auto"
                      >
                        Reset to Primary ({result.roundedBpm})
                      </button>
                    )}
                  </div>
                </div>

                {/* Primary / Half-Time / Double-Time only */}
                <div className="w-full rounded-2xl border border-white/[0.09] bg-[#0b0c12] p-4 sm:p-5 lg:col-span-5">
                  <div className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Tempo Interpretations
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    Switch between the primary estimate, half-time, and double-time feel.
                  </p>

                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCandidateBpm(result.roundedBpm)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                        displayedBpm === result.roundedBpm
                          ? 'border-sky-400/50 bg-sky-500/15 text-white'
                          : 'border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="text-xs font-semibold">Primary</span>
                      <span className="font-mono text-sm font-bold tabular-nums">
                        {result.roundedBpm} BPM
                      </span>
                    </button>

                    {result.alternatives.map((alt) => {
                      const active = displayedBpm === alt.bpm;
                      return (
                        <button
                          key={`${alt.label}-${alt.bpm}`}
                          type="button"
                          onClick={() => setSelectedCandidateBpm(alt.bpm)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                            active
                              ? 'border-sky-400/50 bg-sky-500/15 text-white'
                              : 'border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="text-xs font-medium">{alt.label}</span>
                          <span className="font-mono text-sm font-bold tabular-nums">
                            {alt.bpm} BPM
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {result.isLowConfidence && (
                <div className="flex w-full items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 text-xs text-amber-200">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    Low rhythmic periodicity detected. Tracks with rubato, ambient pads, or tempo
                    changes can produce ambiguous BPM estimates — try selecting a steady rhythmic
                    section.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* B. Manual BPM & Metronome */}
      {activeTab === 'metronome' && (
        <div className="w-full space-y-6 rounded-2xl border border-white/[0.09] bg-[#0b0c12] p-4 sm:p-7">
          {/* Tempo Display + Direct Controls */}
          <div className="flex w-full flex-col gap-4 border-b border-white/[0.07] pb-6 md:flex-row md:items-center md:justify-between">
            <div className="w-full text-center md:w-auto md:text-left">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                Manual Tempo (30–300 BPM)
              </div>
              <div className="mt-2 flex items-center justify-center gap-2.5 md:justify-start">
                <input
                  type="number"
                  aria-label="Manual BPM numeric input"
                  min={30}
                  max={300}
                  value={bpmInputText}
                  onChange={(e) => {
                    const txt = e.target.value;
                    setBpmInputText(txt);
                    const n = Number(txt);
                    if (Number.isFinite(n) && n >= 30 && n <= 300) {
                      setManualBpm(Math.round(n));
                    }
                  }}
                  onBlur={() => setManualBpm(clampBpm(Number(bpmInputText)))}
                  className="h-14 w-full max-w-[160px] rounded-xl border border-white/[0.14] bg-[#07080d] px-3 py-2 text-center font-mono text-3xl font-bold tabular-nums text-white focus:border-sky-400 focus:outline-none md:w-28"
                />
                <span className="font-display text-lg font-semibold text-sky-300">BPM</span>
              </div>
            </div>

            <div className="grid w-full grid-cols-4 gap-2 md:flex md:w-auto md:items-center">
              {[-5, -1, 1, 5].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => setManualBpm((b) => clampBpm(b + delta))}
                  className="inline-flex h-10 w-full items-center justify-center gap-0.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 font-mono text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.1] hover:text-white md:h-9 md:w-auto md:min-w-[48px]"
                >
                  {delta < 0 ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                  {Math.abs(delta)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleMetronome}
              className={`inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl px-7 text-sm font-semibold transition-all md:w-auto ${
                metroRunning
                  ? 'bg-rose-500 text-white hover:bg-rose-400'
                  : 'bg-gradient-to-r from-violet-500 to-sky-400 text-white hover:brightness-110'
              }`}
            >
              {metroRunning ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  Stop Metronome
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  Start Metronome
                </>
              )}
            </button>
          </div>

          {/* BPM Range Slider */}
          <div className="w-full">
            <div className="mb-2 flex items-center justify-between font-mono text-[10.5px] tabular-nums text-zinc-500 sm:text-[11px]">
              <span>30 BPM</span>
              <span>120 BPM</span>
              <span>300 BPM</span>
            </div>
            <input
              type="range"
              aria-label="Metronome BPM slider"
              min={30}
              max={300}
              step={1}
              value={manualBpm}
              onChange={(e) => setManualBpm(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-sky-400"
            />
          </div>

          {/* Visual Beat Indicator (wraps cleanly on narrow mobile) */}
          <div className="w-full">
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
              Visual Beat Pulse
            </div>
            <div
              className={`grid w-full gap-2 ${
                beatsPerBar <= 4
                  ? 'grid-cols-4'
                  : beatsPerBar <= 6
                  ? 'grid-cols-3 sm:grid-cols-6'
                  : beatsPerBar <= 9
                  ? 'grid-cols-3 sm:grid-cols-9'
                  : 'grid-cols-4 sm:grid-cols-6 md:grid-cols-12'
              }`}
            >
              {Array.from({ length: beatsPerBar }).map((_, idx) => {
                const isActive = metroRunning && activeBeatIndex === idx;
                const isAccent = idx === 0;
                return (
                  <div
                    key={idx}
                    className={`flex h-14 flex-col items-center justify-center rounded-xl border transition-all duration-75 sm:h-16 ${
                      isActive
                        ? isAccent
                          ? 'scale-[1.03] border-violet-300 bg-violet-500/35 text-white shadow-[0_0_24px_rgba(139,92,246,0.45)]'
                          : 'scale-[1.03] border-sky-300 bg-sky-500/30 text-white shadow-[0_0_20px_rgba(56,189,248,0.4)]'
                        : isAccent
                        ? 'border-violet-400/30 bg-violet-500/[0.08] text-violet-200'
                        : 'border-white/[0.08] bg-white/[0.025] text-zinc-500'
                    }`}
                  >
                    <span className="font-mono text-base font-bold tabular-nums">{idx + 1}</span>
                    <span className="text-[9.5px] uppercase tracking-wider">
                      {isAccent ? 'Strong' : 'Beat'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Beats per Bar & Volume */}
          <div className="grid w-full grid-cols-1 gap-5 border-t border-white/[0.07] pt-5 md:grid-cols-2">
            <div className="w-full">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                Beats per Bar
              </div>
              <div className="grid w-full grid-cols-4 gap-1.5 sm:grid-cols-8">
                {BEATS_PER_BAR_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setBeatsPerBar(n)}
                    className={`h-10 w-full rounded-lg border font-mono text-xs font-semibold transition-colors sm:h-9 ${
                      beatsPerBar === n
                        ? 'border-sky-400/60 bg-sky-500/20 text-white'
                        : 'border-white/[0.09] bg-white/[0.03] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  <Volume2 className="h-3.5 w-3.5 text-sky-300" />
                  Click Volume
                </span>
                <span className="font-mono text-[11px] tabular-nums text-zinc-300">
                  {Math.round(volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Metronome volume"
                min={0}
                max={1}
                step={0.02}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-sky-400"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
