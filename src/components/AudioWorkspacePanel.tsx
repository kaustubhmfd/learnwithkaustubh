import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { AnalysisRange } from '../audio/analysisEngine';

export interface LoadedAudioState {
  fileName: string;
  buffer: AudioBuffer;
  peaks: number[];
  durationSec: number;
  source: 'upload' | 'recording';
}

interface AudioWorkspacePanelProps {
  audio: LoadedAudioState | null;
  range: AnalysisRange;
  onRangeChange: (range: AnalysisRange) => void;
  onLoadFile: (file: Blob, name: string, source: 'upload' | 'recording') => Promise<void>;
  onClearAudio: () => void;
  isDecoding: boolean;
  isAnalyzing: boolean;
  analysisProgress: number;
  error: string | null;
  onClearError: () => void;
  onAnalyze: () => void;
  analyzeLabel: string;
  hasResult: boolean;
  accent?: 'violet' | 'sky' | 'teal';
  beatMarkers?: number[];
  allowRecording?: boolean;
  compact?: boolean;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const AudioWorkspacePanel: React.FC<AudioWorkspacePanelProps> = ({
  audio,
  range,
  onRangeChange,
  onLoadFile,
  onClearAudio,
  isDecoding,
  isAnalyzing,
  analysisProgress,
  error,
  onClearError,
  onAnalyze,
  analyzeLabel,
  hasResult,
  accent = 'violet',
  beatMarkers,
  allowRecording = true,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartCtxTimeRef = useRef(0);
  const playStartOffsetRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recTimerRef = useRef<number | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.onended = null;
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore already-stopped node
      }
      sourceNodeRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  const stopRecordingStream = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  // Cleanup on unmount or when audio changes
  useEffect(() => {
    return () => {
      stopPlayback();
      stopRecordingStream();
      if (playbackCtxRef.current) {
        void playbackCtxRef.current.close().catch(() => undefined);
        playbackCtxRef.current = null;
      }
    };
  }, [stopPlayback, stopRecordingStream]);

  useEffect(() => {
    stopPlayback();
    setCurrentTime(0);
  }, [audio, stopPlayback]);

  const startPlayback = useCallback(
    (fromSec?: number) => {
      if (!audio) return;
      stopPlayback();

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!playbackCtxRef.current) {
        playbackCtxRef.current = new AudioCtx();
      }
      const ctx = playbackCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();

      const startAt =
        fromSec !== undefined
          ? Math.max(0, Math.min(audio.durationSec - 0.05, fromSec))
          : currentTime >= range.endSec - 0.1 || currentTime < range.startSec
          ? range.startSec
          : currentTime;

      const src = ctx.createBufferSource();
      src.buffer = audio.buffer;
      src.connect(ctx.destination);

      playStartCtxTimeRef.current = ctx.currentTime;
      playStartOffsetRef.current = startAt;
      sourceNodeRef.current = src;
      setIsPlaying(true);

      src.onended = () => {
        if (sourceNodeRef.current === src) {
          stopPlayback();
          setCurrentTime(range.startSec);
        }
      };

      const playDur = Math.max(0.05, audio.durationSec - startAt);
      src.start(0, startAt, playDur);

      const tick = () => {
        if (!playbackCtxRef.current || sourceNodeRef.current !== src) return;
        const elapsed = playbackCtxRef.current.currentTime - playStartCtxTimeRef.current;
        const pos = playStartOffsetRef.current + elapsed;
        setCurrentTime(Math.min(audio.durationSec, pos));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [audio, currentTime, range.endSec, range.startSec, stopPlayback]
  );

  // Draw crisp studio waveform + selected region + beat markers + playhead
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !audio) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(200, Math.round(rect.width));
    const height = Math.max(88, Math.round(rect.height));
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, width, height);

    const dur = Math.max(0.001, audio.durationSec);
    const selStartX = (range.startSec / dur) * width;
    const selEndX = (range.endSec / dur) * width;
    const midY = height / 2;

    // Highlight selected region
    ctx.fillStyle =
      accent === 'teal'
        ? 'rgba(45, 212, 191, 0.08)'
        : accent === 'sky'
        ? 'rgba(56, 189, 248, 0.08)'
        : 'rgba(168, 85, 247, 0.09)';
    ctx.fillRect(selStartX, 0, Math.max(1, selEndX - selStartX), height);

    // Optional beat grid markers
    if (beatMarkers && beatMarkers.length > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      for (const bt of beatMarkers) {
        const bx = (bt / dur) * width;
        if (bx < 0 || bx > width) continue;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx, height);
        ctx.stroke();
      }
    }

    // Center hairline
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    // Gradient bars for selected region
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    if (accent === 'teal') {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.5, '#2dd4bf');
      grad.addColorStop(1, '#a855f7');
    } else if (accent === 'sky') {
      grad.addColorStop(0, '#818cf8');
      grad.addColorStop(0.5, '#38bdf8');
      grad.addColorStop(1, '#2dd4bf');
    } else {
      grad.addColorStop(0, '#a855f7');
      grad.addColorStop(0.55, '#38bdf8');
      grad.addColorStop(1, '#2dd4bf');
    }

    const peaks = audio.peaks;
    const barGap = 2;
    const barStep = width / peaks.length;
    const barWidth = Math.max(1.2, barStep - barGap);

    for (let i = 0; i < peaks.length; i++) {
      const x = i * barStep;
      const inRange = x >= selStartX && x <= selEndX;
      const barH = Math.max(3, peaks[i] * (height * 0.8));
      ctx.fillStyle = inRange ? grad : 'rgba(113, 113, 122, 0.28)';
      ctx.fillRect(x, midY - barH / 2, barWidth, barH);
    }

    // Selection boundary edge lines
    const edgeColor =
      accent === 'teal' ? '#2dd4bf' : accent === 'sky' ? '#38bdf8' : '#a855f7';
    ctx.fillStyle = edgeColor;
    ctx.fillRect(selStartX, 0, 2, height);
    ctx.fillRect(Math.max(0, selEndX - 2), 0, 2, height);

    // Playhead
    const playX = (currentTime / dur) * width;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(playX - 1, 0, 2, height);
  }, [audio, accent, beatMarkers, currentTime, range.endSec, range.startSec]);

  const handleCanvasSeek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!audio || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = frac * audio.durationSec;
    setCurrentTime(targetSec);
    if (isPlaying) startPlayback(targetSec);
  };

  const handleIncomingFile = (file: File | undefined | null) => {
    if (!file) return;
    setLocalError(null);
    onClearError();
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|flac|aac|webm)$/i.test(file.name)) {
      setLocalError('Unsupported file type. Please choose an MP3, WAV, M4A, OGG, or FLAC audio file.');
      return;
    }
    void onLoadFile(file, file.name, 'upload');
  };

  const startMicRecording = async () => {
    setLocalError(null);
    onClearError();
    if (!navigator.mediaDevices?.getUserMedia) {
      setLocalError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        stopRecordingStream();
        setIsRecording(false);
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0) {
          const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          void onLoadFile(blob, `Mic Recording (${stamp})`, 'recording');
        }
      };

      setRecordingSec(0);
      setIsRecording(true);
      recorder.start();
      recTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      stopRecordingStream();
      setIsRecording(false);
      setLocalError(
        'Microphone access was denied or unavailable. Please allow microphone permission and try again.'
      );
    }
  };

  const stopMicRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const displayError = error || localError;
  const isFullTrack = audio ? range.startSec <= 0.1 && range.endSec >= audio.durationSec - 0.1 : true;
  const selectedDuration = Math.max(0, range.endSec - range.startSec);

  const primaryBtnClasses =
    accent === 'teal'
      ? 'bg-gradient-to-r from-sky-500 to-teal-500 text-black hover:brightness-110'
      : accent === 'sky'
      ? 'bg-gradient-to-r from-violet-500 to-sky-400 text-white hover:brightness-110'
      : 'bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:brightness-110';

  return (
    <div className="space-y-4">
      {displayError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
        >
          <span className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{displayError}</span>
          </span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => {
              setLocalError(null);
              onClearError();
            }}
            className="shrink-0 text-rose-300/80 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!audio ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleIncomingFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition-colors ${
            isDragging
              ? 'border-violet-400 bg-violet-500/10'
              : 'border-white/[0.14] bg-[#0b0c12] hover:border-white/[0.24]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
            className="hidden"
            onChange={(e) => {
              handleIncomingFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          {isDecoding ? (
            <div className="flex flex-col items-center gap-3 py-2">
              <Loader2 className="h-7 w-7 animate-spin text-teal-300" />
              <div className="text-sm font-medium text-white">Decoding audio locally…</div>
              <p className="text-xs text-zinc-400">
                Processing directly in your browser — nothing is uploaded externally.
              </p>
            </div>
          ) : isRecording ? (
            <div className="flex flex-col items-center gap-4 py-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-rose-400/50 bg-rose-500/20 text-rose-300">
                <Mic className="h-5 w-5 animate-pulse" />
              </div>
              <div>
                <div className="font-mono text-xl font-semibold tabular-nums text-white">
                  {formatTime(recordingSec)}
                </div>
                <p className="mt-1 text-xs text-zinc-400">
                  Recording from microphone — play or sing clearly for best accuracy.
                </p>
              </div>
              <button
                type="button"
                onClick={stopMicRecording}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-500 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-rose-400"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop &amp; Use Recording
              </button>
            </div>
          ) : (
            <>
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-zinc-200">
                <Upload className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <h3 className="font-display text-base font-semibold text-white">
                Upload audio or record live
              </h3>
              <p className="mt-1 max-w-md text-xs text-zinc-400">
                Supports MP3, WAV, M4A, OGG, and FLAC. All analysis runs locally inside your browser
                using Web Audio DSP.
              </p>

              <div className="mt-5 flex w-full flex-col justify-center gap-2.5 sm:w-auto sm:flex-row">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-white px-5 text-xs font-semibold text-black transition-colors hover:bg-zinc-200"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose Audio File
                </button>
                {allowRecording && (
                  <button
                    type="button"
                    onClick={() => void startMicRecording()}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.04] px-5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] hover:text-white"
                  >
                    <Mic className="h-3.5 w-3.5 text-rose-300" />
                    Record Microphone
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/[0.09] bg-[#0b0c12] p-4 sm:p-5 space-y-4">
          {/* File header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-semibold text-white">
                {audio.fileName}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-zinc-400">
                <span>Duration: {formatTime(audio.durationSec)}</span>
                <span aria-hidden="true">·</span>
                <span>{audio.source === 'recording' ? 'Mic Capture' : 'Uploaded Audio'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Range: {formatTime(range.startSec)} – {formatTime(range.endSec)} (
                  {selectedDuration.toFixed(1)}s)
                </span>
              </div>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 text-xs text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white sm:h-8 sm:w-auto"
              >
                <Upload className="h-3 w-3" />
                Replace
              </button>
              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  onClearAudio();
                }}
                aria-label="Remove audio file"
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 text-xs text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white sm:h-8 sm:w-auto"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
                className="hidden"
                onChange={(e) => {
                  handleIncomingFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Interactive Waveform Canvas */}
          <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#07080c] p-2">
            <canvas
              ref={canvasRef}
              onClick={handleCanvasSeek}
              className="h-24 w-full cursor-pointer sm:h-28"
              aria-label="Audio waveform visualization — click to seek"
            />
          </div>

          {/* Section Range Selector */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-[11px] text-zinc-400">
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span>Section Start</span>
                <span className="text-zinc-200">{formatTime(range.startSec)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, audio.durationSec - 1)}
                step={0.5}
                value={range.startSec}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onRangeChange({
                    startSec: Math.min(v, range.endSec - 1),
                    endSec: range.endSec,
                  });
                }}
                className="h-1.5 w-full cursor-pointer accent-violet-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-zinc-400">
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span>Section End</span>
                <span className="text-zinc-200">{formatTime(range.endSec)}</span>
              </div>
              <input
                type="range"
                min={1}
                max={audio.durationSec}
                step={0.5}
                value={range.endSec}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onRangeChange({
                    startSec: range.startSec,
                    endSec: Math.max(v, range.startSec + 1),
                  });
                }}
                className="h-1.5 w-full cursor-pointer accent-teal-400"
              />
            </label>
          </div>

          {/* Player & Analyze Controls */}
          <div className="flex flex-col gap-2.5 border-t border-white/[0.07] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                <button
                  type="button"
                  onClick={() => (isPlaying ? stopPlayback() : startPlayback())}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3.5 text-xs font-medium text-white transition-colors hover:bg-white/[0.12] sm:w-auto"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopPlayback();
                    setCurrentTime(range.startSec);
                  }}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.02] px-3 text-xs text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white sm:w-auto"
                >
                  <Square className="h-3 w-3" />
                  Stop
                </button>
              </div>
              <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
                <span className="font-mono text-xs tabular-nums text-zinc-400 sm:ml-1">
                  {formatTime(currentTime)} / {formatTime(audio.durationSec)}
                </span>
                {!isFullTrack && (
                  <button
                    type="button"
                    onClick={() => onRangeChange({ startSec: 0, endSec: audio.durationSec })}
                    className="rounded-md border border-white/[0.1] px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                  >
                    Full Track
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onAnalyze}
              className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg px-5 text-xs font-semibold transition-all disabled:opacity-60 sm:w-auto ${primaryBtnClasses}`}
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Analysing… {analysisProgress}%
                </>
              ) : (
                <span>{hasResult ? `Re-analyse (${isFullTrack ? 'Full Track' : 'Section'})` : analyzeLabel}</span>
              )}
            </button>
          </div>

          {isAnalyzing && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 via-sky-400 to-teal-400 transition-all duration-150"
                style={{ width: `${Math.max(4, analysisProgress)}%` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
