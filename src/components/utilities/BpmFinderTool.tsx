import React, { useEffect, useRef, useState } from 'react';
import {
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
  DEFAULT_MAX_ANALYSIS_DURATION_SEC,
  analyzeBpm,
} from '../../services/audio/analysisEngine';
import { metronomeEngine } from '../../services/audio/metronomeEngine';
import { AudioWorkspacePanel, LoadedAudioState } from '../piano/AudioWorkspacePanel';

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
    return { text: 'text-emerald-300', border: 'border-emerald-500/30', bg: 'bg-emerald-500/[0.08]' };
  }
  if (label === 'Moderate') {
    return { text: 'text-amber-300', border: 'border-amber-500/30', bg: 'bg-amber-500/[0.08]' };
  }
  return { text: 'text-rose-300', border: 'border-rose-500/30', bg: 'bg-rose-500/[0.08]' };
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
  const [maxDurationSec, setMaxDurationSec] = useState<number>(DEFAULT_MAX_ANALYSIS_DURATION_SEC);

  // Manual BPM & Metronome state
  const [manualBpm, setManualBpm] = useState(120);
  const [bpmInputText, setBpmInputText] = useState('120');
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [volume, setVolume] = useState(0.75);
  const [metroRunning, setMetroRunning] = useState(false);
  const [activeBeatIndex, setActiveBeatIndex] = useState<number | null>(null);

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

  const runIdRef = useRef(0);
  const audioBufferRef = useRef<AudioBuffer | null>(audio?.buffer ?? null);

  useEffect(() => {
    audioBufferRef.current = audio?.buffer ?? null;
    runIdRef.current++;
    setSelectedCandidateBpm(null);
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
      const res = await analyzeBpm(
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
        setSelectedCandidateBpm(res.roundedBpm);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (myRunId === runIdRef.current && audioBufferRef.current === targetBuffer) {
        setAnalysisError(
          err instanceof Error ? err.message : 'Could not detect tempo for this audio.'
        );
      }
    } finally {
      if (myRunId === runIdRef.current) {
        setIsAnalyzing(false);
      }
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
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header matching Scale & Chord Dictionaries */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h1
            className="font-display font-bold tracking-tight text-white"
            style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.25rem)', lineHeight: 1.15 }}
          >
            BPM Finder
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-zinc-400">
            Detect beat positions and tempo from audio files or microphone capture with half-time
            and double-time options, or lock in with a sample-accurate 30–300 BPM metronome.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="BPM Finder modes"
          className="grid w-full grid-cols-2 gap-1 rounded-xl border border-white/[0.09] bg-[#101219] p-1 md:w-auto"
        >
          {(
            [
              { id: 'detect', label: 'Audio Detection', icon: AudioWaveform },
              { id: 'metronome', label: 'Metronome', icon: SlidersHorizontal },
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
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors md:min-h-[32px] md:px-3.5 ${
                  active ? 'bg-white text-black shadow-sm' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* A. Audio Detection */}
      {activeTab === 'detect' && (
        <div className="min-w-0 space-y-5">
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
            maxDurationSec={maxDurationSec}
            onMaxDurationChange={setMaxDurationSec}
          />

          {result && confStyle && displayedBpm !== null && (
            <div className="min-w-0 space-y-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Main BPM Readout */}
                <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5 sm:p-6 lg:col-span-7">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-400">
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
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs tabular-nums text-zinc-400">
                        <span>Raw {result.estimatedBpm.toFixed(1)} BPM</span>
                        <span aria-hidden="true">·</span>
                        <span>{result.beatTimesSec.length} tracked beats</span>
                        {result.beatConsistency !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{Math.round(result.beatConsistency * 100)}% steady</span>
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

                  <div className="mt-5 flex flex-col gap-2.5 border-t border-white/[0.07] pt-4 sm:flex-row sm:flex-wrap sm:items-center">
                    <button
                      type="button"
                      onClick={() => sendToMetronome(displayedBpm)}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-400 px-4 text-xs font-semibold text-[#050608] transition-colors hover:bg-sky-300 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
                    >
                      <Play className="h-3.5 w-3.5 shrink-0" />
                      Send {displayedBpm} BPM to Metronome
                    </button>
                    {selectedCandidateBpm !== result.roundedBpm && (
                      <button
                        type="button"
                        onClick={() => setSelectedCandidateBpm(result.roundedBpm)}
                        className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/[0.12] bg-[#101219] px-3.5 text-xs font-medium text-zinc-200 hover:border-white/25 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
                      >
                        Reset to Primary ({result.roundedBpm})
                      </button>
                    )}
                  </div>
                </div>

                {/* Primary / Half-Time / Double-Time */}
                <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5 lg:col-span-5">
                  <div className="text-xs font-semibold text-zinc-200">Tempo Interpretations</div>
                  <p className="mt-1 text-xs text-zinc-500">
                    Switch between the primary estimate, half-time, and double-time feel.
                  </p>

                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCandidateBpm(result.roundedBpm)}
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        displayedBpm === result.roundedBpm
                          ? 'border-sky-400/50 bg-sky-500/15 text-white'
                          : 'border-white/[0.08] bg-[#101219] text-zinc-300 hover:border-white/20'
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
                          className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                            active
                              ? 'border-sky-400/50 bg-sky-500/15 text-white'
                              : 'border-white/[0.08] bg-[#101219] text-zinc-300 hover:border-white/20'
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

              {result.tempoStabilityNote && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 text-xs leading-relaxed text-amber-100">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>{result.tempoStabilityNote}</span>
                </div>
              )}

              {result.tempoChangeDetected &&
                result.segmentTempos &&
                result.segmentTempos.length >= 2 && (
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5">
                    <div className="text-xs font-semibold text-zinc-200">
                      Section-by-Section Tempo Check
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      Local tempo estimates across overlapping sections highlight sustained shifts.
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                      {result.segmentTempos.slice(0, 12).map((seg, i) => {
                        const fmt = (sec: number) => {
                          const s = Math.max(0, Math.floor(sec));
                          return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
                        };
                        const differs = Math.abs(seg.bpm - result.estimatedBpm) / Math.max(1, result.estimatedBpm) > 0.08;
                        return (
                          <div
                            key={`${seg.startSec}-${i}`}
                            className={`rounded-xl border px-3 py-2 ${
                              differs
                                ? 'border-amber-500/30 bg-amber-500/[0.06]'
                                : 'border-white/[0.08] bg-[#101219]'
                            }`}
                          >
                            <div className="font-mono text-[11px] tabular-nums text-zinc-400">
                              {fmt(seg.startSec)} – {fmt(seg.endSec)}
                            </div>
                            <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-white">
                              {seg.bpm.toFixed(1)} BPM
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {result.isLowConfidence && !result.tempoStabilityNote && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 text-xs leading-relaxed text-amber-100">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    Low rhythmic periodicity detected. Tracks with rubato, ambient pads, or tempo
                    changes can produce ambiguous BPM estimates — select a steady rhythmic section.
                  </span>
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-[#0c0d12] px-4 py-3 text-xs leading-relaxed text-zinc-400">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                <span>
                  Very slow (under 75 BPM) and very fast (over 150 BPM) rhythms can naturally feel
                  like half-time or double-time. Use the interpretation buttons above to compare.
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* B. Manual BPM & Metronome */}
      {activeTab === 'metronome' && (
        <div className="min-w-0 space-y-6 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5 sm:p-6">
          <div className="flex flex-col gap-4 border-b border-white/[0.07] pb-6 md:flex-row md:items-center md:justify-between">
            <div className="text-center md:text-left">
              <div className="text-xs font-medium text-zinc-400">Manual Tempo (30–300 BPM)</div>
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
                  className="h-14 w-full max-w-[148px] rounded-xl border border-white/[0.12] bg-[#08090e] px-3 py-2 text-center font-mono text-3xl font-bold tabular-nums text-white focus:border-sky-400 focus:outline-none md:w-28"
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
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-0.5 rounded-xl border border-white/[0.1] bg-[#101219] px-2.5 font-mono text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white md:min-h-[40px] md:w-auto md:min-w-[52px]"
                >
                  {delta < 0 ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                  {Math.abs(delta)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleMetronome}
              className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-7 text-sm font-semibold transition-colors whitespace-nowrap md:w-auto ${
                metroRunning
                  ? 'bg-rose-500 text-white hover:bg-rose-400'
                  : 'bg-sky-400 text-[#050608] hover:bg-sky-300'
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
          <div>
            <div className="mb-2 flex items-center justify-between font-mono text-[11px] tabular-nums text-zinc-500">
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

          {/* Visual Beat Indicator */}
          <div>
            <div className="mb-2.5 text-xs font-medium text-zinc-400">Visual Beat Pulse</div>
            <div
              className={`grid gap-2 ${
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
                    className={`flex h-14 flex-col items-center justify-center rounded-xl border transition-colors duration-75 sm:h-16 ${
                      isActive
                        ? isAccent
                          ? 'border-violet-300 bg-violet-500/35 text-white'
                          : 'border-sky-300 bg-sky-500/30 text-white'
                        : isAccent
                        ? 'border-violet-400/30 bg-violet-500/[0.07] text-violet-200'
                        : 'border-white/[0.08] bg-[#101219] text-zinc-500'
                    }`}
                  >
                    <span className="font-mono text-base font-bold tabular-nums">{idx + 1}</span>
                    <span className="text-[10px] text-zinc-400">
                      {isAccent ? 'Accent' : 'Beat'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Beats per Bar & Volume */}
          <div className="grid grid-cols-1 gap-5 border-t border-white/[0.07] pt-5 md:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium text-zinc-400">Beats per Bar</div>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                {BEATS_PER_BAR_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setBeatsPerBar(n)}
                    className={`min-h-[40px] rounded-xl border font-mono text-xs font-semibold transition-colors sm:min-h-[36px] ${
                      beatsPerBar === n
                        ? 'border-sky-400/60 bg-sky-500/20 text-white'
                        : 'border-white/[0.09] bg-[#101219] text-zinc-400 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-400">
                  <Volume2 className="h-3.5 w-3.5 text-sky-300" />
                  Click Volume
                </span>
                <span className="font-mono tabular-nums text-zinc-300">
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
