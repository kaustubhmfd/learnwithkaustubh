import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileAudio,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { decodeAudioFile } from '../../services/audio/analysisEngine';
import {
  ExportFormat,
  convertWavBlobToMp3,
  encodeWavBlob,
  sanitizeBaseFilename,
  triggerBlobDownload,
} from '../../services/audio/audioExporter';
import {
  LocalSeparationProgress,
  checkMp3ExportAvailable,
  separateAudioLocally,
} from '../../services/audio/localDemucsEngine';
import {
  CompareMode,
  StemId,
  StemStudioEngine,
  TrackSettings,
  computeBufferPeaks,
} from '../../services/audio/stemStudioEngine';
import { StemWaveform } from './StemWaveform';

type SeparationMode = 'two_stem' | 'four_stem';

const MAX_UPLOAD_MB = 50;

const STEM_META: Record<
  StemId,
  { label: string; color: string; textClass: string; borderClass: string }
> = {
  original: {
    label: 'Original Mix',
    color: '#e4e4e7',
    textClass: 'text-zinc-100',
    borderClass: 'border-white/[0.09]',
  },
  vocals: {
    label: 'Vocals',
    color: '#a78bfa',
    textClass: 'text-violet-300',
    borderClass: 'border-violet-400/25',
  },
  instrumental: {
    label: 'Instrumental',
    color: '#2dd4bf',
    textClass: 'text-teal-300',
    borderClass: 'border-teal-400/25',
  },
  drums: {
    label: 'Drums',
    color: '#38bdf8',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-400/25',
  },
  bass: {
    label: 'Bass',
    color: '#2dd4bf',
    textClass: 'text-teal-300',
    borderClass: 'border-teal-400/25',
  },
  other: {
    label: 'Other Instruments',
    color: '#fbbf24',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-400/25',
  },
};

interface LaneViewState {
  id: StemId;
  label: string;
  peaks: number[];
  durationSec: number;
  settings: TrackSettings;
  isProcessing: boolean;
  progressPct: number;
}

interface FriendlyProgress {
  pct: number;
  message: string;
  canCancel: boolean;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00.0';
  const totalTenths = Math.floor(sec * 10);
  const mins = Math.floor(totalTenths / 600);
  const remSec = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${mins}:${String(remSec).padStart(2, '0')}.${tenths}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSemitones(st: number): string {
  if (st === 0) return '0 st';
  return `${st > 0 ? '+' : ''}${st} st`;
}

function toFriendlyProgress(progress: LocalSeparationProgress): FriendlyProgress {
  const pct = Math.max(0, Math.min(100, Math.round(progress.pct)));
  switch (progress.phase) {
    case 'checking':
      return { pct, message: 'Preparing your audio...', canCancel: true };
    case 'downloading':
      return { pct, message: 'Preparing audio studio...', canCancel: true };
    case 'initializing':
      return { pct, message: 'Getting ready to separate...', canCancel: true };
    case 'separating': {
      const partMatch = progress.message.match(/segment\s+(\d+)\s+of\s+(\d+)/i);
      const message = partMatch
        ? `Separating vocals and instruments (${partMatch[1]} of ${partMatch[2]})...`
        : 'Separating vocals and instruments...';
      return { pct, message, canCancel: false };
    }
    case 'finalizing':
      return { pct, message: 'Finishing your tracks...', canCancel: false };
    default:
      return { pct, message: 'Processing your audio...', canCancel: false };
  }
}

function toFriendlyError(err: unknown): string {
  if (!(err instanceof Error)) {
    return 'Something went wrong while separating this track. Please try again.';
  }
  const msg = err.message;
  const containsTechnicalTerms =
    /demucs|htdemucs|onnx|webgpu|wasm|webassembly|hugging\s*face|cache|model|memory|gpu|cpu|browser/i.test(
      msg
    );
  if (containsTechnicalTerms) {
    return 'Could not complete separation for this audio file. Please try again or try a shorter track.';
  }
  return msg || 'Something went wrong while separating this track. Please try again.';
}

export const StemSeparatorTool: React.FC = () => {
  const engineRef = useRef<StemStudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new StemStudioEngine();
  }
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [mp3Available, setMp3Available] = useState<boolean>(true);

  // Uploaded file state
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isDecoding, setIsDecoding] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [audioMeta, setAudioMeta] = useState<{
    sampleRate: number;
    channels: number;
    durationSec: number;
    sizeBytes: number;
  } | null>(null);

  // Transport state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [loop, setLoop] = useState(false);
  const [masterVolume, setMasterVolume] = useState(1);
  const [compareMode, setCompareMode] = useState<CompareMode>('original');
  const [previewSoloId, setPreviewSoloId] = useState<StemId | null>(null);

  // Separation state
  const [sepMode, setSepMode] = useState<SeparationMode>('two_stem');
  const [sepProgress, setSepProgress] = useState<FriendlyProgress | null>(null);
  const [sepError, setSepError] = useState<string | null>(null);
  const [isSeparating, setIsSeparating] = useState(false);

  // Global pitch / tempo draft controls
  const [globalPitch, setGlobalPitch] = useState(0);
  const [globalTempo, setGlobalTempo] = useState(100);
  const [isApplyingAll, setIsApplyingAll] = useState(false);
  const [applyAllStatus, setApplyAllStatus] = useState<string | null>(null);

  // Per-track UI state
  const [lanes, setLanes] = useState<LaneViewState[]>([]);
  const [expandedControls, setExpandedControls] = useState<Record<string, boolean>>({});
  const [exportFormat, setExportFormat] = useState<ExportFormat>('wav');
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const hasStems = useMemo(() => lanes.some((l) => l.id !== 'original'), [lanes]);
  const anyStemSolo = useMemo(
    () => lanes.some((l) => l.id !== 'original' && l.settings.solo),
    [lanes]
  );

  // Detect optional MP3 export availability
  useEffect(() => {
    let active = true;
    void checkMp3ExportAvailable().then((mp3) => {
      if (!active) return;
      setMp3Available(mp3);
      if (!mp3) setExportFormat('wav');
    });
    return () => {
      active = false;
    };
  }, []);

  // Wire playback listener and clean up on unmount
  useEffect(() => {
    const engine = engineRef.current!;
    engine.setTimeListener((time, playing) => {
      setCurrentTimeSec(time);
      setIsPlaying(playing);
      setDurationSec(engine.getDuration());
      setPreviewSoloId(engine.getPreviewSoloId());
    });
    return () => {
      abortControllerRef.current?.abort();
      engine.dispose();
    };
  }, []);

  const syncLanesFromEngine = useCallback(() => {
    const engine = engineRef.current!;
    const ids = engine.getTrackIds(true);
    setLanes((prev) => {
      const prevMap = new Map(prev.map((p) => [p.id, p]));
      return ids
        .map((id) => {
          const track = engine.getTrack(id);
          if (!track) return null;
          const old = prevMap.get(id);
          return {
            id,
            label: track.label,
            peaks:
              old && Math.abs(old.durationSec - track.processedBuffer.duration) < 0.01
                ? old.peaks
                : computeBufferPeaks(track.processedBuffer, 320),
            durationSec: track.processedBuffer.duration,
            settings: { ...track.settings },
            isProcessing: old?.isProcessing ?? false,
            progressPct: old?.progressPct ?? 0,
          };
        })
        .filter((x): x is LaneViewState => x !== null);
    });
    setDurationSec(engine.getDuration());
    setCompareMode(engine.getCompareMode());
  }, []);

  const handleFileSelected = useCallback(async (file: File) => {
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setUploadError(`File exceeds the ${MAX_UPLOAD_MB} MB limit.`);
      return;
    }
    if (file.size < 16) {
      setUploadError('This file appears to be empty.');
      return;
    }

    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    setUploadError(null);
    setSepError(null);
    setSepProgress(null);
    setExportError(null);
    setApplyAllStatus(null);
    setIsDecoding(true);

    try {
      const buffer = await decodeAudioFile(file);
      const engine = engineRef.current!;
      engine.setOriginalBuffer(buffer);
      setSourceFile(file);
      setAudioMeta({
        sampleRate: buffer.sampleRate,
        channels: buffer.numberOfChannels,
        durationSec: buffer.duration,
        sizeBytes: file.size,
      });
      setGlobalPitch(0);
      setGlobalTempo(100);
      setMasterVolume(1);
      setExpandedControls({});
      setCurrentTimeSec(0);
      setDurationSec(buffer.duration);
      setLanes([
        {
          id: 'original',
          label: 'Original Mix',
          peaks: computeBufferPeaks(buffer, 320),
          durationSec: buffer.duration,
          settings: {
            volume: 1,
            muted: false,
            solo: false,
            pitchSemitones: 0,
            tempoPct: 100,
          },
          isProcessing: false,
          progressPct: 0,
        },
      ]);
      setCompareMode('original');
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Unable to open this audio file. Try WAV, MP3, FLAC, OGG, or M4A.'
      );
    } finally {
      setIsDecoding(false);
    }
  }, []);

  const handleClearAudio = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    engineRef.current?.stop();
    setSourceFile(null);
    setAudioMeta(null);
    setLanes([]);
    setSepProgress(null);
    setSepError(null);
    setUploadError(null);
    setExportError(null);
    setApplyAllStatus(null);
    setGlobalPitch(0);
    setGlobalTempo(100);
    setCurrentTimeSec(0);
    setDurationSec(0);
    setIsPlaying(false);
    setPreviewSoloId(null);
  }, []);

  const handleSeparate = useCallback(async () => {
    if (!sourceFile || !audioMeta) return;
    const engine = engineRef.current!;
    const origTrack = engine.getTrack('original');
    if (!origTrack) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setSepError(null);
    setIsSeparating(true);
    setSepProgress({
      pct: 2,
      message: 'Preparing your audio...',
      canCancel: true,
    });

    try {
      const ctx = engine.ensureContext();
      const result = await separateAudioLocally({
        audioBuffer: origTrack.originalBuffer,
        mode: sepMode,
        audioCtx: ctx,
        signal: controller.signal,
        onProgress: (p) => {
          setSepProgress(toFriendlyProgress(p));
        },
      });

      engine.setStems(result.stems);
      setSepProgress(null);
      syncLanesFromEngine();
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      setSepProgress(null);
      setSepError(isAbort ? 'Separation cancelled.' : toFriendlyError(err));
    } finally {
      setIsSeparating(false);
      abortControllerRef.current = null;
    }
  }, [audioMeta, sepMode, sourceFile, syncLanesFromEngine]);

  const handlePlayPause = () => {
    const engine = engineRef.current!;
    if (isPlaying) engine.pause();
    else engine.play();
  };

  const handleStop = () => engineRef.current?.stop();

  const handleToggleLoop = () => {
    const next = !loop;
    setLoop(next);
    engineRef.current?.setLoop(next);
  };

  const handleMasterVolume = (val: number) => {
    setMasterVolume(val);
    engineRef.current?.setMasterVolume(val);
  };

  const handleCompareMode = (mode: CompareMode) => {
    engineRef.current?.setCompareMode(mode);
    setCompareMode(engineRef.current!.getCompareMode());
    setPreviewSoloId(null);
  };

  const handleResetToOriginal = () => {
    engineRef.current?.resetAllToOriginal();
    setGlobalPitch(0);
    setGlobalTempo(100);
    setMasterVolume(1);
    setApplyAllStatus(null);
    setExportError(null);
    syncLanesFromEngine();
  };

  const handleApplyToAll = async () => {
    const engine = engineRef.current!;
    if (lanes.length === 0) return;
    setIsApplyingAll(true);
    setExportError(null);
    setApplyAllStatus('Applying pitch and tempo adjustments...');
    try {
      await engine.applyPitchTempoToAll(globalPitch, globalTempo, (label, pct) => {
        setApplyAllStatus(`Processing ${label} · ${pct}%`);
      });
      syncLanesFromEngine();
      setApplyAllStatus(
        globalPitch === 0 && globalTempo === 100
          ? 'Restored original pitch and tempo.'
          : `Applied ${formatSemitones(globalPitch)} pitch and ${globalTempo}% tempo to all tracks.`
      );
    } catch (err) {
      setApplyAllStatus(null);
      setExportError(
        err instanceof Error ? err.message : 'Unable to apply pitch and tempo changes.'
      );
    } finally {
      setIsApplyingAll(false);
    }
  };

  const handleApplySingleTrack = async (id: StemId, pitch: number, tempo: number) => {
    const engine = engineRef.current!;
    setExportError(null);
    setLanes((prev) =>
      prev.map((l) => (l.id === id ? { ...l, isProcessing: true, progressPct: 5 } : l))
    );
    try {
      await engine.applyPitchTempoToTrack(id, pitch, tempo, (pct) => {
        setLanes((prev) =>
          prev.map((l) => (l.id === id ? { ...l, progressPct: pct } : l))
        );
      });
      syncLanesFromEngine();
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Could not apply changes to this track.'
      );
    } finally {
      setLanes((prev) =>
        prev.map((l) => (l.id === id ? { ...l, isProcessing: false, progressPct: 0 } : l))
      );
    }
  };

  const handleUpdateLaneSetting = (
    id: StemId,
    patch: Partial<Pick<TrackSettings, 'volume' | 'muted' | 'solo' | 'pitchSemitones' | 'tempoPct'>>
  ) => {
    engineRef.current?.updateTrackSettings(id, patch);
    setLanes((prev) =>
      prev.map((l) => (l.id === id ? { ...l, settings: { ...l.settings, ...patch } } : l))
    );
    if (patch.solo !== undefined) setPreviewSoloId(engineRef.current!.getPreviewSoloId());
  };

  const handleExport = async (
    target: 'mix' | 'original-raw' | StemId,
    format: ExportFormat
  ) => {
    const engine = engineRef.current!;
    const base = sanitizeBaseFilename(sourceFile?.name || 'track');
    setExportError(null);
    setExportingKey(`${target}:${format}`);

    try {
      let raw = null;
      let suffix: string = target;

      if (target === 'mix') {
        raw = engine.getCombinedMixRawForExport();
        suffix = hasStems ? 'combined_mix' : 'processed';
      } else if (target === 'original-raw') {
        raw = engine.getOriginalRawForExport('original');
        suffix = 'original';
      } else {
        raw = engine.getTrackRawForExport(target);
        suffix = target;
      }

      if (!raw || raw.channels[0].length === 0) {
        throw new Error('No active audio available to export. Check your Mute and Solo settings.');
      }

      const wavBlob = encodeWavBlob(raw);
      const trackInfo =
        target !== 'mix' && target !== 'original-raw' ? engine.getTrack(target) : null;
      const pitchTag =
        trackInfo && trackInfo.settings.pitchSemitones !== 0
          ? `_${trackInfo.settings.pitchSemitones > 0 ? 'p' : 'm'}${Math.abs(trackInfo.settings.pitchSemitones)}st`
          : '';
      const tempoTag =
        trackInfo && trackInfo.settings.tempoPct !== 100
          ? `_${trackInfo.settings.tempoPct}pct`
          : '';
      const outBase = `${base}_${suffix}${pitchTag}${tempoTag}`;

      if (format === 'wav') {
        triggerBlobDownload(wavBlob, `${outBase}.wav`);
      } else {
        const mp3Blob = await convertWavBlobToMp3(wavBlob, outBase);
        triggerBlobDownload(mp3Blob, `${outBase}.mp3`);
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed. Please try again.');
    } finally {
      setExportingKey(null);
    }
  };

  return (
    <div className="min-w-0 w-full space-y-5 overflow-x-clip pb-2 sm:space-y-6">
      {/* Page Header */}
      <div className="border-b border-white/[0.08] pb-5">
        <h1
          className="font-display font-bold tracking-tight text-white [text-wrap:balance]"
          style={{ fontSize: 'clamp(1.5rem, 3.2vw, 2.2rem)', lineHeight: 1.15 }}
        >
          Stem Separator &amp; Audio Studio
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Separate vocals and instruments from your audio effortlessly. Mix tracks in sync, adjust
          pitch or tempo, and download in WAV or MP3.
        </p>
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.webm,.opus"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFileSelected(file);
          e.target.value = '';
        }}
      />

      {!sourceFile ? (
        <div className="space-y-5">
          {/* Upload Dropzone */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload an audio file"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFileSelected(file);
            }}
            className={`flex min-h-[250px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-10 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 sm:min-h-[290px] sm:px-8 sm:py-14 ${
              isDragging
                ? 'border-violet-400/70 bg-violet-500/10'
                : 'border-white/[0.14] bg-[#0c0d12] hover:border-white/30 hover:bg-[#101219]'
            }`}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.1] bg-[#101219]">
              {isDecoding ? (
                <Loader2 className="h-6 w-6 animate-spin text-violet-300" />
              ) : (
                <Upload className="h-6 w-6 text-violet-300" />
              )}
            </div>

            <p className="mt-5 font-display text-lg font-semibold tracking-tight text-white [text-wrap:balance] sm:text-xl">
              {isDecoding ? 'Loading your audio...' : 'Upload an audio file to get started'}
            </p>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
              Drag and drop your song here, or choose a file from your device.
            </p>

            <span className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-violet-500 px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-violet-400">
              {isDecoding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {isDecoding ? 'Loading...' : 'Choose Audio File'}
            </span>

            <p className="mt-4 text-[11px] text-zinc-500 sm:text-xs">
              Supports WAV, MP3, FLAC, OGG, M4A, WebM · Up to {MAX_UPLOAD_MB} MB
            </p>

            {uploadError && (
              <div
                role="alert"
                className="mt-4 flex max-w-md items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}
          </div>

          {/* Clean Feature Highlights (unboxed hairline columns) */}
          <div className="grid grid-cols-1 divide-y divide-white/[0.07] rounded-2xl border border-white/[0.08] bg-[#0c0d12] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-4 sm:p-5">
              <p className="font-display text-sm font-semibold text-white">
                Two- or four-stem split
              </p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Isolate Vocals and Instrumental, or break down Drums, Bass, and Other Instruments.
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="font-display text-sm font-semibold text-white">Synced track mixer</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Play stems together, solo or mute any part, and compare against the original mix.
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="font-display text-sm font-semibold text-white">
                Pitch, tempo &amp; export
              </p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Shift pitch from -12 to +12 semitones, adjust tempo, and download WAV or MP3.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {/* Active Track Bar & Separation Controls */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-4 sm:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              {/* File Info */}
              <div className="flex min-w-0 items-start gap-3 sm:items-center">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#101219]">
                  <FileAudio className="h-5 w-5 text-violet-300" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-semibold text-white sm:text-base">
                    {sourceFile.name}
                  </p>
                  {audioMeta && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                      <span>{formatTime(audioMeta.durationSec)}</span>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span>{(audioMeta.sampleRate / 1000).toFixed(1)} kHz</span>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span>{audioMeta.channels === 1 ? 'Mono' : 'Stereo'}</span>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span>{formatBytes(audioMeta.sizeBytes)}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Mode Toggle + Primary Actions */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <div
                  role="radiogroup"
                  aria-label="Stem separation mode"
                  className="grid w-full grid-cols-2 rounded-xl border border-white/[0.1] bg-[#101219] p-1 sm:inline-flex sm:w-auto"
                >
                  {(
                    [
                      { id: 'two_stem', label: '2 Stems' },
                      { id: 'four_stem', label: '4 Stems' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={sepMode === opt.id}
                      disabled={isSeparating}
                      onClick={() => setSepMode(opt.id)}
                      className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 disabled:opacity-50 sm:min-h-[34px] ${
                        sepMode === opt.id
                          ? 'bg-white text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {isSeparating && sepProgress?.canCancel ? (
                    <button
                      type="button"
                      onClick={() => abortControllerRef.current?.abort()}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 text-xs font-semibold text-rose-200 whitespace-nowrap transition-colors duration-150 hover:bg-rose-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 sm:min-h-[42px] sm:flex-none"
                    >
                      <X className="h-3.5 w-3.5 shrink-0" />
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isSeparating}
                      onClick={() => void handleSeparate()}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 text-xs font-semibold text-white whitespace-nowrap transition-colors duration-150 hover:bg-violet-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[42px] sm:flex-none"
                    >
                      {isSeparating ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      ) : (
                        <Scissors className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {isSeparating ? 'Separating...' : 'Separate Stems'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSeparating}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#101219] px-3.5 text-xs font-medium text-zinc-300 whitespace-nowrap transition-colors duration-150 hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-50 sm:min-h-[42px]"
                  >
                    Replace
                  </button>

                  <button
                    type="button"
                    disabled={isSeparating}
                    onClick={handleClearAudio}
                    aria-label="Remove loaded audio"
                    className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#101219] text-zinc-400 transition-colors duration-150 hover:border-rose-400/40 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 disabled:opacity-50 sm:min-h-[42px] sm:min-w-[42px]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <p className="mt-3 text-xs text-zinc-500">
              {sepMode === 'two_stem'
                ? 'Extracts Vocals and Instrumental as separate tracks.'
                : 'Extracts Vocals, Drums, Bass, and Other Instruments as separate tracks.'}
            </p>

            {/* Upload error when replacing an existing track */}
            {uploadError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-400/25 bg-rose-500/10 p-3.5 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            {/* Live Separation Progress */}
            {isSeparating && sepProgress && (
              <div className="mt-4 space-y-2.5 border-t border-white/[0.07] pt-4" aria-live="polite">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="flex min-w-0 items-center gap-2 text-zinc-200">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-violet-300" />
                    <span className="truncate">{sepProgress.message}</span>
                  </span>
                  <span className="shrink-0 font-mono font-semibold tabular-nums text-violet-300">
                    {sepProgress.pct}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={sepProgress.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]"
                >
                  <div
                    className="h-full origin-left rounded-full bg-violet-400 transition-transform duration-200 ease-out"
                    style={{ transform: `scaleX(${Math.max(0.02, sepProgress.pct / 100)})` }}
                  />
                </div>
              </div>
            )}

            {/* Separation Error */}
            {sepError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-400/25 bg-rose-500/10 p-3.5 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{sepError}</span>
              </div>
            )}
          </section>

          {/* Master Transport Bar */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-4 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              {/* Playback Controls + Time */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePlayPause}
                  aria-label={isPlaying ? 'Pause playback' : 'Start playback'}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform duration-150 hover:scale-[1.03] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleStop}
                  aria-label="Stop and rewind"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#101219] text-zinc-300 transition-colors duration-150 hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:h-10 sm:w-10"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={handleToggleLoop}
                  aria-pressed={loop}
                  aria-label="Toggle loop playback"
                  className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 sm:h-10 ${
                    loop
                      ? 'border-teal-400/45 bg-teal-500/15 text-teal-200'
                      : 'border-white/[0.1] bg-[#101219] text-zinc-400 hover:text-white'
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                  Loop
                </button>

                <div className="ml-auto pl-1 font-mono text-xs tabular-nums text-white sm:ml-0 sm:text-sm">
                  {formatTime(currentTimeSec)}
                  <span className="mx-1.5 text-zinc-600">/</span>
                  <span className="text-zinc-400">{formatTime(durationSec)}</span>
                </div>
              </div>

              {/* Compare Toggle + Volume + Reset */}
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                {hasStems && (
                  <div
                    role="group"
                    aria-label="Compare original and stems mix"
                    className="grid w-full grid-cols-2 rounded-xl border border-white/[0.1] bg-[#101219] p-1 sm:inline-flex sm:w-auto"
                  >
                    <button
                      type="button"
                      onClick={() => handleCompareMode('original')}
                      className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:min-h-[32px] ${
                        compareMode === 'original'
                          ? 'bg-white text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Original
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCompareMode('mix')}
                      className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:min-h-[32px] ${
                        compareMode === 'mix'
                          ? 'bg-white text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Stems Mix
                    </button>
                  </div>
                )}

                <label className="flex w-full min-w-0 items-center gap-2.5 text-xs text-zinc-400 sm:w-auto">
                  <Volume2 className="h-4 w-4 shrink-0 text-zinc-400" />
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.01}
                    value={masterVolume}
                    onChange={(e) => handleMasterVolume(Number(e.target.value))}
                    aria-label="Master output volume"
                    className="h-2 min-w-0 flex-1 cursor-pointer accent-white sm:h-1.5 sm:w-28 sm:flex-none"
                  />
                  <span className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-zinc-300">
                    {Math.round(masterVolume * 100)}%
                  </span>
                </label>

                <button
                  type="button"
                  onClick={handleResetToOriginal}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#101219] px-3.5 text-xs font-medium text-zinc-300 whitespace-nowrap transition-colors duration-150 hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:min-h-[38px] sm:w-auto"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                  Reset to Original
                </button>
              </div>
            </div>
          </section>

          {/* Global Transpose & Tempo */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-[1fr_1fr_auto] xl:items-end">
              <div className="min-w-0 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-zinc-200">
                    Transpose <span className="hidden text-zinc-500 sm:inline">· Pitch Shift</span>
                  </span>
                  <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-violet-300">
                    {formatSemitones(globalPitch)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={globalPitch}
                  onChange={(e) => setGlobalPitch(Number(e.target.value))}
                  aria-label="Global transpose semitones"
                  className="h-2.5 w-full cursor-pointer accent-violet-400 sm:h-2"
                />
                <div className="flex justify-between font-mono text-[10px] tabular-nums text-zinc-500">
                  <span>-12 st</span>
                  <span>0 st</span>
                  <span>+12 st</span>
                </div>
              </div>

              <div className="min-w-0 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-zinc-200">
                    Tempo <span className="hidden text-zinc-500 sm:inline">· Pitch Preserved</span>
                  </span>
                  <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-sky-300">
                    {globalTempo}%
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={200}
                  step={1}
                  value={globalTempo}
                  onChange={(e) => setGlobalTempo(Number(e.target.value))}
                  aria-label="Global tempo percentage"
                  className="h-2.5 w-full cursor-pointer accent-sky-400 sm:h-2"
                />
                <div className="flex justify-between font-mono text-[10px] tabular-nums text-zinc-500">
                  <span>50%</span>
                  <span>100%</span>
                  <span>200%</span>
                </div>
              </div>

              <button
                type="button"
                disabled={isApplyingAll}
                onClick={() => void handleApplyToAll()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-xs font-semibold text-black whitespace-nowrap transition-colors duration-150 hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-60 md:col-span-2 xl:col-span-1 xl:min-h-[42px] xl:w-auto"
              >
                {isApplyingAll && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {hasStems ? 'Apply to All Stems' : 'Apply to Track'}
              </button>
            </div>

            {applyAllStatus && (
              <p className="mt-3.5 border-t border-white/[0.07] pt-3 text-xs text-zinc-300" aria-live="polite">
                {applyAllStatus}
              </p>
            )}
          </section>

          {/* Track Lanes */}
          <section className="space-y-3" aria-label="Audio tracks">
            {lanes.map((lane) => {
              const meta = STEM_META[lane.id];
              const isOriginalLane = lane.id === 'original';
              const isDimmed =
                previewSoloId !== null
                  ? previewSoloId !== lane.id
                  : hasStems && compareMode === 'mix'
                    ? isOriginalLane ||
                      (anyStemSolo ? !lane.settings.solo : lane.settings.muted)
                    : !isOriginalLane || lane.settings.muted;
              const isExpanded = Boolean(expandedControls[lane.id]);
              const isTrackPlaying = isPlaying && previewSoloId === lane.id;

              return (
                <div
                  key={lane.id}
                  className={`min-w-0 rounded-2xl border bg-[#0c0d12] p-3.5 sm:p-4 ${meta.borderClass}`}
                >
                  <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:gap-4">
                    {/* Track Control Rail */}
                    <div className="flex min-w-0 flex-col gap-3 lg:w-[290px] lg:shrink-0 xl:w-[310px]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className={`truncate font-display text-sm font-semibold ${meta.textClass}`}>
                            {lane.label}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-zinc-500">
                            {formatTime(lane.durationSec)} ·{' '}
                            {formatSemitones(lane.settings.pitchSemitones)} ·{' '}
                            {lane.settings.tempoPct}%
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => engineRef.current?.playPreviewTrack(lane.id)}
                            aria-label={isTrackPlaying ? `Pause ${lane.label}` : `Play ${lane.label}`}
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:h-9 sm:w-9 sm:rounded-lg ${
                              isTrackPlaying
                                ? 'border-white bg-white text-black'
                                : 'border-white/[0.1] bg-[#101219] text-zinc-300 hover:border-white/25 hover:text-white'
                            }`}
                          >
                            {isTrackPlaying ? (
                              <Pause className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateLaneSetting(lane.id, { muted: !lane.settings.muted })
                            }
                            aria-pressed={lane.settings.muted}
                            aria-label={`Mute ${lane.label}`}
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-xs font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 sm:h-9 sm:w-9 sm:rounded-lg sm:text-[11px] ${
                              lane.settings.muted
                                ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                                : 'border-white/[0.1] bg-[#101219] text-zinc-400 hover:text-white'
                            }`}
                          >
                            {lane.settings.muted ? <VolumeX className="h-3.5 w-3.5" /> : 'M'}
                          </button>

                          {!isOriginalLane && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateLaneSetting(lane.id, { solo: !lane.settings.solo })
                              }
                              aria-pressed={lane.settings.solo}
                              aria-label={`Solo ${lane.label}`}
                              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-xs font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50 sm:h-9 sm:w-9 sm:rounded-lg sm:text-[11px] ${
                                lane.settings.solo
                                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                                  : 'border-white/[0.1] bg-[#101219] text-zinc-400 hover:text-white'
                              }`}
                            >
                              S
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedControls((prev) => ({
                                ...prev,
                                [lane.id]: !prev[lane.id],
                              }))
                            }
                            aria-expanded={isExpanded}
                            aria-label={`Pitch and tempo settings for ${lane.label}`}
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50 sm:h-9 sm:w-9 sm:rounded-lg ${
                              isExpanded
                                ? 'border-violet-400/45 bg-violet-500/15 text-violet-200'
                                : 'border-white/[0.1] bg-[#101219] text-zinc-400 hover:text-white'
                            }`}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex w-full min-w-0 items-center gap-2.5">
                        <input
                          type="range"
                          min={0}
                          max={1.5}
                          step={0.01}
                          value={lane.settings.volume}
                          onChange={(e) =>
                            handleUpdateLaneSetting(lane.id, { volume: Number(e.target.value) })
                          }
                          aria-label={`${lane.label} volume`}
                          className="h-2 min-w-0 flex-1 cursor-pointer accent-zinc-200 sm:h-1.5"
                        />
                        <span className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-zinc-400">
                          {Math.round(lane.settings.volume * 100)}%
                        </span>
                        <button
                          type="button"
                          disabled={exportingKey === `${lane.id}:${exportFormat}`}
                          onClick={() => void handleExport(lane.id, exportFormat)}
                          aria-label={`Download ${lane.label} as ${exportFormat.toUpperCase()}`}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101219] px-2.5 text-[11px] font-medium text-zinc-300 whitespace-nowrap transition-colors duration-150 hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-50 sm:h-8"
                        >
                          {exportingKey === `${lane.id}:${exportFormat}` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Download className="h-3 w-3" />
                          )}
                          {exportFormat.toUpperCase()}
                        </button>
                      </div>
                    </div>

                    {/* Interactive Waveform */}
                    <div className="min-w-0 flex-1">
                      <StemWaveform
                        peaks={lane.peaks}
                        durationSec={lane.durationSec}
                        currentTimeSec={Math.min(currentTimeSec, lane.durationSec)}
                        accentColor={meta.color}
                        className="h-[56px] sm:h-[64px] lg:h-[68px]"
                        dimmed={isDimmed}
                        label={lane.label}
                        onSeek={(t) => engineRef.current?.seek(t)}
                      />
                    </div>
                  </div>

                  {/* Per-Track Pitch & Tempo Controls */}
                  {isExpanded && (
                    <div className="mt-4 grid grid-cols-1 gap-4 border-t border-white/[0.07] pt-4 md:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex justify-between gap-2 text-xs">
                          <span className="text-zinc-300">{lane.label} Pitch</span>
                          <span className="shrink-0 font-mono tabular-nums text-violet-300">
                            {formatSemitones(lane.settings.pitchSemitones)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={lane.settings.pitchSemitones}
                          onChange={(e) =>
                            handleUpdateLaneSetting(lane.id, {
                              pitchSemitones: Number(e.target.value),
                            })
                          }
                          aria-label={`${lane.label} pitch semitones`}
                          className="h-2 w-full cursor-pointer accent-violet-400 sm:h-1.5"
                        />
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex justify-between gap-2 text-xs">
                          <span className="text-zinc-300">{lane.label} Tempo</span>
                          <span className="shrink-0 font-mono tabular-nums text-sky-300">
                            {lane.settings.tempoPct}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={200}
                          step={1}
                          value={lane.settings.tempoPct}
                          onChange={(e) =>
                            handleUpdateLaneSetting(lane.id, {
                              tempoPct: Number(e.target.value),
                            })
                          }
                          aria-label={`${lane.label} tempo percentage`}
                          className="h-2 w-full cursor-pointer accent-sky-400 sm:h-1.5"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={lane.isProcessing}
                        onClick={() =>
                          void handleApplySingleTrack(
                            lane.id,
                            lane.settings.pitchSemitones,
                            lane.settings.tempoPct
                          )
                        }
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.15] bg-[#101219] px-4 text-xs font-medium text-white whitespace-nowrap transition-colors duration-150 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50 disabled:opacity-50 md:col-span-2 lg:col-span-1 lg:min-h-[38px] lg:w-auto"
                      >
                        {lane.isProcessing ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            {lane.progressPct}%
                          </>
                        ) : (
                          `Apply to ${lane.label}`
                        )}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          {/* Export Audio */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-white sm:text-base">
                  Export Audio
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {mp3Available
                    ? 'Choose WAV or MP3 format for your downloads.'
                    : 'Download your tracks in WAV format.'}
                </p>
              </div>

              <div
                role="radiogroup"
                aria-label="Export file format"
                className={`grid rounded-xl border border-white/[0.1] bg-[#101219] p-1 sm:inline-flex ${
                  mp3Available ? 'w-full grid-cols-2 sm:w-auto' : 'self-start'
                }`}
              >
                {(mp3Available ? (['wav', 'mp3'] as const) : (['wav'] as const)).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    role="radio"
                    aria-checked={exportFormat === fmt}
                    onClick={() => setExportFormat(fmt)}
                    className={`min-h-[36px] rounded-lg px-4 text-xs font-semibold uppercase whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:min-h-[32px] ${
                      exportFormat === fmt
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:flex-wrap">
              <button
                type="button"
                disabled={exportingKey === `mix:${exportFormat}`}
                onClick={() => void handleExport('mix', exportFormat)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-teal-500 px-4 text-xs font-semibold text-black whitespace-nowrap transition-colors duration-150 hover:bg-teal-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 disabled:opacity-50 sm:min-h-[40px]"
              >
                {exportingKey === `mix:${exportFormat}` ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5 shrink-0" />
                )}
                {hasStems ? 'Combined Mix' : 'Processed Track'} ({exportFormat.toUpperCase()})
              </button>

              <button
                type="button"
                disabled={exportingKey === `original-raw:${exportFormat}`}
                onClick={() => void handleExport('original-raw', exportFormat)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#101219] px-4 text-xs font-medium text-zinc-200 whitespace-nowrap transition-colors duration-150 hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-50 sm:min-h-[40px]"
              >
                {exportingKey === `original-raw:${exportFormat}` ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5 shrink-0" />
                )}
                Original ({exportFormat.toUpperCase()})
              </button>

              {lanes
                .filter((l) => l.id !== 'original')
                .map((stem) => (
                  <button
                    key={stem.id}
                    type="button"
                    disabled={exportingKey === `${stem.id}:${exportFormat}`}
                    onClick={() => void handleExport(stem.id, exportFormat)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#101219] px-4 text-xs font-medium text-zinc-200 whitespace-nowrap transition-colors duration-150 hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-50 sm:min-h-[40px]"
                  >
                    {exportingKey === `${stem.id}:${exportFormat}` ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5 shrink-0" />
                    )}
                    {stem.label} ({exportFormat.toUpperCase()})
                  </button>
                ))}
            </div>

            {exportError && (
              <div
                role="alert"
                className="mt-3.5 flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-xs text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{exportError}</span>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
