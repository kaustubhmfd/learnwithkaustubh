import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Clock,
  KeyRound,
  Music,
  Scissors,
} from 'lucide-react';
import {
  AnalysisRange,
  BpmAnalysisResult,
  KeyAnalysisResult,
  TimeSignatureAnalysisResult,
  cancelPendingAnalyses,
  computeWaveformPeaks,
  decodeAudioFile,
} from '../services/audio/analysisEngine';
import { metronomeEngine } from '../services/audio/metronomeEngine';
import { UtilityToolRoute } from '../routing/router';
import { NotationMode } from '../types/theory';
import { LoadedAudioState } from '../components/piano/AudioWorkspacePanel';
import { BpmFinderTool } from '../components/utilities/BpmFinderTool';
import { KeyFinderTool } from '../components/utilities/KeyFinderTool';
import { TimeSignatureFinderTool } from '../components/utilities/TimeSignatureFinderTool';
import { StemSeparatorTool } from '../components/utilities/StemSeparatorTool';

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
  description: string;
  capabilities: string[];
  accentText: string;
  accentHoverBorder: string;
  icon: typeof KeyRound;
}[] = [
  {
    id: 'key',
    title: 'Key Finder',
    description:
      'Estimate musical key, major/minor mode, pitch-class distribution, and relative key relationships from audio files or microphone input.',
    capabilities: [
      'Automatic tuning check & harmonic peak analysis',
      'Bass-weighted tonic & relative key lookup',
      'Harmonic, modal & advanced scale suggestions',
    ],
    accentText: 'text-violet-300',
    accentHoverBorder: 'hover:border-violet-400/45',
    icon: KeyRound,
  },
  {
    id: 'bpm',
    title: 'BPM Finder',
    description:
      'Detect beat positions and BPM via onset autocorrelation with half-time and double-time feels, plus a sample-accurate 30–300 BPM metronome.',
    capabilities: [
      'Beat tracking with waveform markers',
      'Primary, half-time & double-time options',
      'Sample-accurate Web Audio metronome',
    ],
    accentText: 'text-sky-300',
    accentHoverBorder: 'hover:border-sky-400/45',
    icon: Activity,
  },
  {
    id: 'timesig',
    title: 'Time Signature Finder',
    description:
      'Analyse recurring accent patterns and duple-vs-triple sub-beats to distinguish simple meters like 3/4 from compound feels like 6/8.',
    capabilities: [
      'Evaluates 11 standard meters (2/4 to 12/8)',
      'Compound pulse check (6/8, 9/8, 12/8 vs 3/4)',
      'Measured bar accents & honest alternatives',
    ],
    accentText: 'text-teal-300',
    accentHoverBorder: 'hover:border-teal-400/45',
    icon: Clock,
  },
  {
    id: 'stems',
    title: 'Stem Separator & Audio Studio',
    description:
      'Separate vocals and instruments from your audio effortlessly, play tracks in sync, adjust pitch or tempo independently, and export in WAV or MP3.',
    capabilities: [
      'Two-stem & four-stem separation',
      'Pitch shift (-12 to +12 st) & tempo (50% to 200%)',
      'Per-track Mute/Solo mixer & WAV/MP3 export',
    ],
    accentText: 'text-amber-300',
    accentHoverBorder: 'hover:border-amber-400/45',
    icon: Scissors,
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

  const loadGenRef = useRef(0);

  // Stop metronome when leaving BPM Finder or unmounting module
  useEffect(() => {
    if (activeTool !== 'bpm') {
      metronomeEngine.stop();
    }
  }, [activeTool]);

  useEffect(() => {
    return () => {
      metronomeEngine.stop();
      cancelPendingAnalyses();
    };
  }, []);

  const handleLoadFile = useCallback(
    async (file: Blob, name: string, source: 'upload' | 'recording') => {
      const gen = ++loadGenRef.current;
      // Immediately cancel any in-flight analysis so stale results can NEVER
      // overwrite the newly uploaded track.
      cancelPendingAnalyses();
      setDecodeError(null);
      setIsDecoding(true);
      setKeyResult(null);
      setBpmResult(null);
      setTimeSigResult(null);
      try {
        const buffer = await decodeAudioFile(file);
        if (gen !== loadGenRef.current) return;
        const peaks = computeWaveformPeaks(buffer, 360);
        setAudio({
          fileName: name,
          buffer,
          peaks,
          durationSec: buffer.duration,
          source,
        });
        setRange({ startSec: 0, endSec: buffer.duration });
      } catch (err) {
        if (gen !== loadGenRef.current) return;
        setDecodeError(
          err instanceof Error ? err.message : 'Unable to decode this audio file.'
        );
      } finally {
        if (gen === loadGenRef.current) {
          setIsDecoding(false);
        }
      }
    },
    []
  );

  const handleClearAudio = useCallback(() => {
    loadGenRef.current++;
    cancelPendingAnalyses();
    setAudio(null);
    setRange({ startSec: 0, endSec: 0 });
    setIsDecoding(false);
    setDecodeError(null);
    setKeyResult(null);
    setBpmResult(null);
    setTimeSigResult(null);
  }, []);

  if (activeTool === 'dashboard') {
    return (
      <div className="min-w-0 space-y-5 sm:space-y-6">
        {/* Header aligned with Chord Dictionary & Scale Dictionary */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1
              className="font-display font-bold tracking-tight text-white"
              style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.25rem)', lineHeight: 1.15 }}
            >
              Music Utilities
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-zinc-400">
              Analyse musical key, tempo, and meter locally inside your browser, or open the Stem
              Separator &amp; Audio Studio for multi-track playback, pitch/tempo shifting, and export.
            </p>
          </div>

          {audio && (
            <div className="flex max-w-full items-center gap-2 rounded-xl border border-white/[0.09] bg-[#101219] px-3.5 py-2 text-xs text-zinc-200 md:shrink-0">
              <Music className="h-3.5 w-3.5 shrink-0 text-teal-300" />
              <span className="truncate font-medium">{audio.fileName}</span>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                {Math.floor(audio.durationSec)}s
              </span>
            </div>
          )}
        </div>

        {/* 4 Independent Equal-Height Utility Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                className={`group flex h-full flex-col rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-5 text-left transition-colors hover:bg-[#101219] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 sm:p-6 ${tool.accentHoverBorder}`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-[#101219]">
                  <Icon className={`h-5 w-5 ${tool.accentText}`} strokeWidth={1.8} />
                </div>

                <h2 className="mt-4 font-display text-lg font-bold tracking-tight text-white sm:text-xl">
                  {tool.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-[13px]">
                  {tool.description}
                </p>

                <ul className="mt-4 space-y-1.5 border-t border-white/[0.07] pt-4 text-xs text-zinc-300">
                  {tool.capabilities.map((cap) => (
                    <li key={cap} className="leading-relaxed">
                      <span className="mr-2 text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                      {cap}
                    </li>
                  ))}
                </ul>

                <div
                  className={`mt-auto inline-flex items-center gap-1.5 pt-5 text-xs font-semibold ${tool.accentText}`}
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
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Compact Breadcrumb & Quick Tool Switcher */}
      <div className="flex flex-col gap-2.5 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => selectTool('dashboard')}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#101219] px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap sm:min-h-[38px] sm:w-auto sm:justify-start"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          All Music Utilities
        </button>

        <div
          role="tablist"
          aria-label="Switch music utility"
          className="grid w-full grid-cols-2 gap-1 rounded-xl border border-white/[0.09] bg-[#101219] p-1 sm:w-auto sm:grid-cols-4"
        >
          {(
            [
              { id: 'key', label: 'Key Finder' },
              { id: 'bpm', label: 'BPM Finder' },
              { id: 'timesig', label: 'Time Sig' },
              { id: 'stems', label: 'Stem Studio' },
            ] as const
          ).map((item) => {
            const active = activeTool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectTool(item.id)}
                className={`min-h-[36px] rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px] sm:px-3.5 ${
                  active ? 'bg-white text-black shadow-sm' : 'text-zinc-400 hover:text-white'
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

      {activeTool === 'stems' && <StemSeparatorTool />}
    </div>
  );
};
