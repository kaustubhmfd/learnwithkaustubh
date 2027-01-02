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
import { AnalysisRange } from '../../services/audio/analysisEngine';

export interface LoadedAudioState {
  fileName: string;
  buffer: AudioBuffer;
  peaks: number[];
  durationSec: number;
  source: 'upload' | 'recording';
  previewUrl?: string;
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
  maxDurationSec?: number;
  onMaxDurationChange?: (sec: number) => void;
}

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
] as const;

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  for (const mime of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore browser quirks on isTypeSupported
    }
  }
  return undefined;
}

function extensionForMime(mime: string): string {
  const lower = mime.toLowerCase();
  if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'm4a';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('wav')) return 'wav';
  return 'webm';
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function describeMicError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission was denied. Allow microphone access in your browser site settings and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was detected on this device. Connect a microphone or upload an audio file instead.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone is currently unavailable or in use by another app or browser tab. Close the other app and try again.';
  }
  if (name === 'SecurityError') {
    return 'Microphone recording requires a secure connection (HTTPS or localhost).';
  }
  if (name === 'AbortError') {
    return 'Microphone recording was interrupted before it finished. Please try again.';
  }
  return msg
    ? `Could not access microphone: ${msg}`
    : 'Unable to start microphone recording. Check your microphone settings or upload an audio file.';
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
  maxDurationSec,
  onMaxDurationChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartCtxTimeRef = useRef(0);
  const playStartOffsetRef = useRef(0);

  // Microphone recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recElapsedMsRef = useRef(0);
  const recLastTickRef = useRef(0);
  const isCancellingRef = useRef(false);
  const isMountedRef = useRef(true);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const deviceChangeHandlerRef = useRef<(() => void) | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [canPause, setCanPause] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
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
    if (isMountedRef.current) setIsPlaying(false);
  }, []);

  const stopMicMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (meterCtxRef.current) {
      void meterCtxRef.current.close().catch(() => undefined);
      meterCtxRef.current = null;
    }
    if (isMountedRef.current) setMicLevel(0);
  }, []);

  const releaseMediaResources = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    stopMicMeter();
    if (deviceChangeHandlerRef.current && navigator.mediaDevices?.removeEventListener) {
      navigator.mediaDevices.removeEventListener('devicechange', deviceChangeHandlerRef.current);
      deviceChangeHandlerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      mediaStreamRef.current = null;
    }
  }, [stopMicMeter]);

  // Cleanup everything on unmount (prevents leaked tracks or post-unmount callbacks)
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      isCancellingRef.current = true;
      stopPlayback();
      const rec = mediaRecorderRef.current;
      if (rec) {
        rec.ondataavailable = null;
        rec.onstop = null;
        rec.onerror = null;
        if (rec.state !== 'inactive') {
          try {
            rec.stop();
          } catch {
            // Ignore already-stopped recorder
          }
        }
        mediaRecorderRef.current = null;
      }
      releaseMediaResources();
      if (playbackCtxRef.current) {
        void playbackCtxRef.current.close().catch(() => undefined);
        playbackCtxRef.current = null;
      }
    };
  }, [releaseMediaResources, stopPlayback]);

  useEffect(() => {
    stopPlayback();
    setCurrentTime(0);
  }, [audio, stopPlayback]);

  const startPlayback = useCallback(
    (fromSec?: number) => {
      if (!audio || isRecording) return;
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
          if (isMountedRef.current) setCurrentTime(range.startSec);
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
    [audio, currentTime, isRecording, range.endSec, range.startSec, stopPlayback]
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

  const startMicMeter = (stream: MediaStream) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      meterCtxRef.current = ctx;
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!meterCtxRef.current || !isMountedRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / data.length);
        setMicLevel(Math.min(1, rms * 3.8));
        meterRafRef.current = requestAnimationFrame(tick);
      };
      meterRafRef.current = requestAnimationFrame(tick);
    } catch {
      // Live meter is optional; recording proceeds normally if blocked
    }
  };

  const startMicRecording = async () => {
    setLocalError(null);
    onClearError();
    stopPlayback();

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setLocalError('Microphone recording requires HTTPS or localhost. Open this site over HTTPS or upload an audio file.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setLocalError('Your browser does not support microphone capture. Try Chrome, Edge, Firefox, or Safari, or upload an audio file.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setLocalError('MediaRecorder is unavailable in this browser. Upload an audio file to analyse it instead.');
      return;
    }

    // Ensure any previous session is completely torn down
    isCancellingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    releaseMediaResources();
    isCancellingRef.current = false;

    let stream: MediaStream;
    try {
      // Disable voice DSP filters (echo cancellation, AGC, noise suppression) so musical
      // harmonics and drum transients are captured cleanly for Key/BPM/Time Signature DSP.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch (firstErr) {
      const name = firstErr instanceof Error ? firstErr.name : '';
      if (name === 'OverconstrainedError' || name === 'TypeError') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (fallbackErr) {
          releaseMediaResources();
          if (isMountedRef.current) setLocalError(describeMicError(fallbackErr));
          return;
        }
      } else {
        releaseMediaResources();
        if (isMountedRef.current) setLocalError(describeMicError(firstErr));
        return;
      }
    }

    if (!isMountedRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    mediaStreamRef.current = stream;
    chunksRef.current = [];

    const selectedMime = pickSupportedMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = selectedMime
        ? new MediaRecorder(stream, { mimeType: selectedMime })
        : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch (err) {
        releaseMediaResources();
        setLocalError(describeMicError(err));
        return;
      }
    }

    mediaRecorderRef.current = recorder;
    setCanPause(typeof recorder.pause === 'function' && typeof recorder.resume === 'function');

    // Monitor unexpected track termination (e.g. mic unplugged or revoked mid-take)
    stream.getAudioTracks().forEach((track) => {
      track.onended = () => {
        if (mediaRecorderRef.current === recorder && recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // Ignore
          }
        }
        if (isMountedRef.current) {
          setLocalError('Microphone disconnected during recording. Check your input device if audio looks truncated.');
        }
      };
    });

    if (navigator.mediaDevices.addEventListener) {
      const onDeviceChange = () => {
        const activeTracks = mediaStreamRef.current?.getAudioTracks() ?? [];
        if (activeTracks.length > 0 && activeTracks.every((t) => t.readyState === 'ended')) {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            try {
              mediaRecorderRef.current.stop();
            } catch {
              // Ignore
            }
          }
        }
      };
      deviceChangeHandlerRef.current = onDeviceChange;
      navigator.mediaDevices.addEventListener('devicechange', onDeviceChange);
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onerror = (ev) => {
      const recErr = (ev as Event & { error?: Error }).error;
      isCancellingRef.current = true;
      releaseMediaResources();
      mediaRecorderRef.current = null;
      if (isMountedRef.current) {
        setIsRecording(false);
        setIsPaused(false);
        setLocalError(
          recErr?.message
            ? `Recording error: ${recErr.message}`
            : 'Recording stopped unexpectedly. Please try again.'
        );
      }
    };

    recorder.onstop = () => {
      const cancelled = isCancellingRef.current;
      const recordedChunks = chunksRef.current;
      const resolvedMime = recorder.mimeType || selectedMime || 'audio/webm';
      const elapsedSec = recElapsedMsRef.current / 1000;

      chunksRef.current = [];
      mediaRecorderRef.current = null;
      releaseMediaResources();

      if (!isMountedRef.current) return;
      setIsRecording(false);
      setIsPaused(false);

      if (cancelled) return;

      if (recordedChunks.length === 0) {
        setLocalError(
          'No audio data was captured from the microphone. Confirm your input device is active and unmuted, then try again.'
        );
        return;
      }

      const blob = new Blob(recordedChunks, { type: resolvedMime });
      if (blob.size < 256 || elapsedSec < 0.8) {
        setLocalError(
          'Recording was too short to analyse. Record at least 2–3 seconds of clear music (6–8 seconds recommended for BPM and time signature).'
        );
        return;
      }

      const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const ext = extensionForMime(resolvedMime);
      void onLoadFile(blob, `Mic Recording (${stamp}).${ext}`, 'recording');
    };

    recElapsedMsRef.current = 0;
    recLastTickRef.current = performance.now();
    setRecordingSec(0);
    setIsPaused(false);
    setIsRecording(true);
    startMicMeter(stream);

    try {
      // Request periodic chunks every 250ms so browsers reliably flush audio data before stop
      recorder.start(250);
    } catch (err) {
      releaseMediaResources();
      mediaRecorderRef.current = null;
      setIsRecording(false);
      setLocalError(describeMicError(err));
      return;
    }

    recTimerRef.current = window.setInterval(() => {
      const now = performance.now();
      const delta = now - recLastTickRef.current;
      recLastTickRef.current = now;
      if (mediaRecorderRef.current?.state === 'recording') {
        recElapsedMsRef.current += delta;
        setRecordingSec(recElapsedMsRef.current / 1000);
      }
    }, 100);
  };

  const togglePauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || !canPause) return;
    try {
      if (rec.state === 'recording') {
        rec.pause();
        setIsPaused(true);
      } else if (rec.state === 'paused') {
        recLastTickRef.current = performance.now();
        rec.resume();
        setIsPaused(false);
      }
    } catch {
      // Ignore unsupported pause transitions
    }
  };

  const stopMicRecording = () => {
    isCancellingRef.current = false;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        releaseMediaResources();
        setIsRecording(false);
        setIsPaused(false);
      }
    }
  };

  const cancelMicRecording = () => {
    isCancellingRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        releaseMediaResources();
        setIsRecording(false);
        setIsPaused(false);
      }
    } else {
      releaseMediaResources();
      setIsRecording(false);
      setIsPaused(false);
    }
  };

  const displayError = error || localError;
  const isFullTrack = audio ? range.startSec <= 0.1 && range.endSec >= audio.durationSec - 0.1 : true;
  const selectedDuration = Math.max(0, range.endSec - range.startSec);

  const primaryBtnClasses =
    accent === 'teal'
      ? 'bg-teal-400 text-[#050608] hover:bg-teal-300'
      : accent === 'sky'
      ? 'bg-sky-400 text-[#050608] hover:bg-sky-300'
      : 'bg-violet-500 text-white hover:bg-violet-400';

  const recordingCard = (
    <div className="flex w-full flex-col items-center gap-4 rounded-2xl border border-rose-500/35 bg-[#0c0d12] px-5 py-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-rose-400/40 bg-rose-500/15 text-rose-300">
        <Mic className="h-5 w-5" />
      </div>

      <div className="space-y-1">
        <div className="font-mono text-2xl font-bold tabular-nums text-white">
          {formatTime(recordingSec)}
        </div>
        <div className="text-xs font-medium text-rose-200">
          {isPaused ? 'Recording paused' : 'Listening from microphone…'}
        </div>
        <p className="mx-auto max-w-md text-xs text-zinc-400">
          Play chords or rhythm clearly for at least 6–8 seconds for stronger accuracy.
        </p>
      </div>

      {/* Live microphone input level meter */}
      <div className="w-full max-w-xs space-y-1.5">
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className={`h-full rounded-full transition-transform duration-75 ${
              isPaused ? 'bg-zinc-500' : 'bg-gradient-to-r from-teal-400 via-sky-400 to-rose-400'
            }`}
            style={{
              width: '100%',
              transformOrigin: 'left center',
              transform: `scaleX(${isPaused ? 0.02 : Math.max(0.02, micLevel)})`,
            }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] text-zinc-500">
          <span>Input level</span>
          <span className="tabular-nums">{isPaused ? 'Paused' : `${Math.round(micLevel * 100)}%`}</span>
        </div>
      </div>

      <div className="flex w-full max-w-md flex-col justify-center gap-2 sm:flex-row">
        {canPause && (
          <button
            type="button"
            onClick={togglePauseRecording}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#101219] px-4 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white sm:min-h-[40px]"
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {isPaused ? 'Resume' : 'Pause'}
          </button>
        )}
        <button
          type="button"
          onClick={stopMicRecording}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-rose-500 px-5 text-xs font-semibold text-white transition-colors hover:bg-rose-400 sm:min-h-[40px]"
        >
          <Square className="h-3.5 w-3.5 fill-current" />
          Stop &amp; Use Recording
        </button>
        <button
          type="button"
          onClick={cancelMicRecording}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white sm:min-h-[40px]"
        >
          Cancel
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {displayError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] px-4 py-3 text-xs leading-relaxed text-rose-100"
        >
          <span className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <span>{displayError}</span>
          </span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => {
              setLocalError(null);
              onClearError();
            }}
            className="shrink-0 rounded-md p-0.5 text-rose-300/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm"
        className="hidden"
        onChange={(e) => {
          handleIncomingFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {isRecording ? (
        recordingCard
      ) : !audio ? (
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
          className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-10 text-center transition-colors ${
            isDragging
              ? 'border-teal-400/60 bg-teal-500/[0.07]'
              : 'border-white/[0.14] bg-[#0c0d12] hover:border-white/[0.24]'
          }`}
        >
          {isDecoding ? (
            <div className="flex flex-col items-center gap-3 py-2">
              <Loader2 className="h-7 w-7 animate-spin text-teal-300" />
              <div className="text-sm font-semibold text-white">Decoding audio locally…</div>
              <p className="text-xs text-zinc-400">
                Processing directly in your browser — nothing is uploaded externally.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.1] bg-[#101219] text-zinc-200">
                <Upload className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <h3 className="font-display text-base font-semibold text-white">
                Upload audio or record live
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-zinc-400">
                Drop MP3, WAV, M4A, OGG, FLAC, or WebM here. Analysis runs locally in your browser
                with zero external uploads.
              </p>

              <div className="mt-5 flex w-full max-w-sm flex-col justify-center gap-2.5 sm:max-w-none sm:w-auto sm:flex-row">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-5 text-xs font-semibold text-black transition-colors hover:bg-zinc-200 whitespace-nowrap sm:min-h-[40px]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose Audio File
                </button>
                {allowRecording && (
                  <button
                    type="button"
                    onClick={() => void startMicRecording()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-[#101219] px-5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-white/[0.06] hover:text-white whitespace-nowrap sm:min-h-[40px]"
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
        <div className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0c0d12] p-4 sm:p-5">
          {/* File header */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-semibold text-white">
                {audio.fileName}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                <span>{formatTime(audio.durationSec)}</span>
                <span aria-hidden="true">·</span>
                <span>{audio.source === 'recording' ? 'Microphone' : 'Audio file'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Selection {formatTime(range.startSec)}–{formatTime(range.endSec)} (
                  {selectedDuration.toFixed(1)}s)
                </span>
              </div>
            </div>

            <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:items-center">
              {allowRecording && (
                <button
                  type="button"
                  onClick={() => void startMicRecording()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#101219] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-white whitespace-nowrap sm:min-h-[36px] sm:w-auto sm:px-3"
                >
                  <Mic className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                  Record
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#101219] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap sm:min-h-[36px] sm:w-auto sm:px-3"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" />
                Replace
              </button>
              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  onClearAudio();
                }}
                aria-label="Remove audio file"
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.02] px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap sm:min-h-[36px] sm:w-auto sm:px-3"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                Clear
              </button>
            </div>
          </div>

          {/* Interactive Waveform Canvas */}
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#08090e] p-2">
            <canvas
              ref={canvasRef}
              onClick={handleCanvasSeek}
              className="h-24 w-full cursor-pointer sm:h-28"
              aria-label="Audio waveform visualization — click to seek"
            />
          </div>

          {/* Section Range Selector */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-[11px] text-zinc-400">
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
                    startSec: Math.min(v, Math.max(0, range.endSec - 1)),
                    endSec: range.endSec,
                  });
                }}
                className="h-1.5 w-full cursor-pointer accent-violet-400"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-[11px] text-zinc-400">
              <div className="flex items-center justify-between font-mono tabular-nums">
                <span>Section End</span>
                <span className="text-zinc-200">{formatTime(range.endSec)}</span>
              </div>
              <input
                type="range"
                min={Math.min(1, audio.durationSec)}
                max={audio.durationSec}
                step={0.5}
                value={range.endSec}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onRangeChange({
                    startSec: range.startSec,
                    endSec: Math.max(v, Math.min(audio.durationSec, range.startSec + 1)),
                  });
                }}
                className="h-1.5 w-full cursor-pointer accent-teal-400"
              />
            </label>
          </div>

          {/* Optional Analysis Coverage Window */}
          {onMaxDurationChange && maxDurationSec !== undefined && isFullTrack && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#08090e] px-3 py-2 text-[11px] text-zinc-400">
              <span>Analysis coverage</span>
              <select
                aria-label="Analysis coverage duration"
                value={maxDurationSec}
                onChange={(e) => onMaxDurationChange(Number(e.target.value))}
                className="rounded-lg border border-white/[0.1] bg-[#101219] px-2.5 py-1 text-[11px] font-medium text-zinc-200 focus:border-teal-400 focus:outline-none"
              >
                <option value={300}>Full Track (up to 5 min, multi-section if longer)</option>
                <option value={0}>Entire Track (no cap)</option>
                <option value={180}>Sample up to 3 min across song</option>
                <option value={90}>Sample up to 90 sec across song</option>
              </select>
            </div>
          )}

          {/* Player & Analyze Controls */}
          <div className="flex flex-col gap-3 border-t border-white/[0.07] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                <button
                  type="button"
                  onClick={() => (isPlaying ? stopPlayback() : startPlayback())}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#101219] px-3.5 text-xs font-medium text-white transition-colors hover:border-white/25 hover:bg-white/[0.08] whitespace-nowrap sm:min-h-[40px] sm:w-auto"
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
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.02] px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap sm:min-h-[40px] sm:w-auto"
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
                    className="rounded-lg border border-white/[0.1] px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.08] hover:text-white whitespace-nowrap"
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
              className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-5 text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap sm:min-h-[40px] sm:w-auto ${primaryBtnClasses}`}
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
