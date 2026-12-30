import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  AudioWaveform,
  Clock,
  KeyRound,
  Music,
} from 'lucide-react';
import {
  AnalysisRange,
  BpmAnalysisResult,
  KeyAnalysisResult,
  TimeSignatureAnalysisResult,
  computeWaveformPeaks,
  decodeAudioFile,
} from '../audio/analysisEngine';
import { metronomeEngine } from '../audio/metronomeEngine';
import { UtilityToolRoute } from '../routing/router';
import { NotationMode } from '../theory/types';
import { LoadedAudioState } from './AudioWorkspacePanel';
import { BpmFinderTool } from './utilities/BpmFinderTool';
import { KeyFinderTool } from './utilities/KeyFinderTool';
import { TimeSignatureFinderTool } from './utilities/TimeSignatureFinderTool';

type UtilityView = UtilityToolRoute;

interface MusicUtilitiesViewProps {
  notation: NotationMode;
  onChangeNotation: (notation: NotationMode) => void;
  onOpenScale: (scaleId: string) => void;
  activeTool?: UtilityToolRoute;
  onSelectTool?: (tool: UtilityToolRoute) => void;
}

const TOOL_CARDS: readonly {
  id: Exclude<UtilityView, 'dashboard'>;
  title: string;
  subtitle: string;
  description: string;
  capabilities: string[];
  accentText: string;
  accentGlow: string;
  accentBorder: string;
  icon: typeof KeyRound;
}[] = [
  {
    id: 'key',
    title: 'Key Finder',
    subtitle: 'Chroma & Harmony',
    description:
      'Estimate musical key, major/minor mode, pitch-class distribution, and relative key relationships from audio files or microphone input.',
    capabilities: [
      'MP3, WAV, M4A, OGG & live mic recording',
      'Sharp / flat notation & relative key lookup',
      'Harmonic, modal & advanced scale detection',
    ],
    accentText: 'text-violet-300',
    accentGlow: 'bg-violet-500/15',
    accentBorder: 'hover:border-violet-400/40',
    icon: KeyRound,
  },
  {
    id: 'bpm',
    title: 'BPM Finder',
    subtitle: 'Tempo & Metronome',
    description:
      'Detect beat positions and BPM via onset autocorrelation with half-time and double-time feels, or lock into a sample-accurate 30–300 BPM metronome.',
    capabilities: [
      'Beat tracking with waveform markers',
      'Primary, half-time & double-time options',
      'Sample-accurate Web Audio metronome',
    ],
    accentText: 'text-sky-300',
    accentGlow: 'bg-sky-500/15',
    accentBorder: 'hover:border-sky-400/40',
    icon: Activity,
  },
  {
    id: 'timesig',
    title: 'Time Signature Finder',
    subtitle: 'Meter & Subdivision',
    description:
      'Analyse recurring accent patterns and duple-vs-triple sub-beats to distinguish simple meters like 3/4 from compound feels like 6/8.',
    capabilities: [
      'Detects 11 standard meters (2/4 to 12/8)',
      'Duple vs triple subdivision check (3/4 vs 6/8)',
      'Confidence score & alternative interpretations',
    ],
    accentText: 'text-teal-300',
    accentGlow: 'bg-teal-500/15',
    accentBorder: 'hover:border-teal-400/40',
    icon: Clock,
  },
];

export const MusicUtilitiesView: React.FC<MusicUtilitiesViewProps> = ({
  notation,
  onChangeNotation,
  onOpenScale,
  activeTool: controlledTool,
  onSelectTool,
}) => {
  const [internalTool, setInternalTool] = useState<UtilityView>('dashboard');
  const activeTool = controlledTool ?? internalTool;

  const selectTool = useCallback(
    (nextTool: UtilityView) => {
      if (onSelectTool) {
        onSelectTool(nextTool);
      } else {
        setInternalTool(nextTool);
      }
    },
    [onSelectTool]
  );

  // Shared loaded audio & analysis cache across all three utilities
  const [audio, setAudio] = useState<LoadedAudioState | null>(null);
  const [range, setRange] = useState<AnalysisRange>({ startSec: 0, endSec: 0 });
  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const [keyResult, setKeyResult] = useState<KeyAnalysisResult | null>(null);
  const [bpmResult, setBpmResult] = useState<BpmAnalysisResult | null>(null);
  const [timeSigResult, setTimeSigResult] = useState<TimeSignatureAnalysisResult | null>(null);

  // Stop metronome when leaving BPM Finder or unmounting module
  useEffect(() => {
    if (activeTool !== 'bpm') {
      metronomeEngine.stop();
    }
  }, [activeTool]);

  useEffect(() => {
    return () => {
      metronomeEngine.stop();
    };
  }, []);

  const handleLoadFile = useCallback(
    async (file: Blob, name: string, source: 'upload' | 'recording') => {
      setDecodeError(null);
      setIsDecoding(true);
      try {
        const buffer = await decodeAudioFile(file);
        const peaks = computeWaveformPeaks(buffer, 360);
        setAudio({
          fileName: name,
          buffer,
          peaks,
          durationSec: buffer.duration,
          source,
        });
        setRange({ startSec: 0, endSec: buffer.duration });
        // Clear previous track results cleanly
        setKeyResult(null);
        setBpmResult(null);
        setTimeSigResult(null);
      } catch (err) {
        setDecodeError(
          err instanceof Error ? err.message : 'Unable to decode this audio file.'
        );
      } finally {
        setIsDecoding(false);
      }
    },
    []
  );

  const handleClearAudio = useCallback(() => {
    setAudio(null);
    setRange({ startSec: 0, endSec: 0 });
    setDecodeError(null);
    setKeyResult(null);
    setBpmResult(null);
    setTimeSigResult(null);
  }, []);

  if (activeTool === 'dashboard') {
    return (
      <div className="space-y-8">
        {/* Dashboard Hero */}
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-[#0b0c12] px-6 py-8 sm:px-8 sm:py-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-violet-600/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -bottom-24 h-64 w-64 rounded-full bg-teal-500/12 blur-3xl"
          />
          <div className="relative max-w-2xl">
            <div className="mb-2 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-300">
              <AudioWaveform className="h-3.5 w-3.5" />
              Music Utilities
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Audio Analysis Studio
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-400 sm:text-[15px]">
              Analyze musical key, tempo, and meter directly inside your browser using local Web
              Audio DSP. Load one track and move seamlessly between all three tools with no API keys
              or external uploads.
            </p>

            {audio && (
              <div className="mt-5 inline-flex max-w-full items-center gap-2.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-xs text-zinc-200">
                <Music className="h-3.5 w-3.5 shrink-0 text-teal-300" />
                <span className="truncate font-medium">Loaded: {audio.fileName}</span>
                <span className="shrink-0 font-mono text-[11px] text-zinc-400">
                  ({Math.floor(audio.durationSec)}s)
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 3 Independent Utility Cards */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {TOOL_CARDS.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  selectTool(tool.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0b0c12] p-6 text-left transition-all duration-200 hover:-translate-y-0.5 ${tool.accentBorder}`}
              >
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-16 -right-16 h-36 w-36 rounded-full opacity-60 blur-2xl transition-opacity group-hover:opacity-100 ${tool.accentGlow}`}
                />

                <div className="relative flex items-center justify-between gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04]">
                    <Icon className={`h-5 w-5 ${tool.accentText}`} strokeWidth={1.8} />
                  </div>
                  <span
                    className={`text-[10.5px] font-semibold uppercase tracking-[0.14em] ${tool.accentText}`}
                  >
                    {tool.subtitle}
                  </span>
                </div>

                <h2 className="relative mt-5 font-display text-xl font-bold text-white">
                  {tool.title}
                </h2>
                <p className="relative mt-2 text-xs leading-relaxed text-zinc-400 sm:text-[13px]">
                  {tool.description}
                </p>

                <ul className="relative mt-5 space-y-1.5 border-t border-white/[0.07] pt-4 text-xs text-zinc-300">
                  {tool.capabilities.map((cap) => (
                    <li key={cap} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-zinc-400"
                      />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>

                <div
                  className={`relative mt-auto inline-flex items-center gap-1.5 pt-6 text-xs font-semibold ${tool.accentText}`}
                >
                  Open {tool.title}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Compact Breadcrumb & Quick Tool Switcher */}
      <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => selectTool('dashboard')}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white sm:h-auto sm:w-auto sm:justify-start sm:py-1.5"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Music Utilities
        </button>

        <div className="grid w-full grid-cols-3 gap-1 rounded-xl border border-white/[0.09] bg-[#0b0c12] p-1 sm:w-auto">
          {(
            [
              { id: 'key', label: 'Key Finder' },
              { id: 'bpm', label: 'BPM Finder' },
              { id: 'timesig', label: 'Time Sig' },
            ] as const
          ).map((item) => {
            const active = activeTool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTool(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTool === 'key' && (
        <KeyFinderTool
          audio={audio}
          range={range}
          onRangeChange={setRange}
          onLoadFile={handleLoadFile}
          onClearAudio={handleClearAudio}
          isDecoding={isDecoding}
          decodeError={decodeError}
          onClearDecodeError={() => setDecodeError(null)}
          result={keyResult}
          onResultChange={setKeyResult}
          notation={notation}
          onChangeNotation={onChangeNotation}
          onOpenScale={onOpenScale}
        />
      )}

      {activeTool === 'bpm' && (
        <BpmFinderTool
          audio={audio}
          range={range}
          onRangeChange={setRange}
          onLoadFile={handleLoadFile}
          onClearAudio={handleClearAudio}
          isDecoding={isDecoding}
          decodeError={decodeError}
          onClearDecodeError={() => setDecodeError(null)}
          result={bpmResult}
          onResultChange={setBpmResult}
        />
      )}

      {activeTool === 'timesig' && (
        <TimeSignatureFinderTool
          audio={audio}
          range={range}
          onRangeChange={setRange}
          onLoadFile={handleLoadFile}
          onClearAudio={handleClearAudio}
          isDecoding={isDecoding}
          decodeError={decodeError}
          onClearDecodeError={() => setDecodeError(null)}
          result={timeSigResult}
          onResultChange={setTimeSigResult}
        />
      )}
    </div>
  );
};
