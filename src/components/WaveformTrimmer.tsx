import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import { formatDuration } from '../services/freeMusicApi';
import {
  getLocalMediaBlob,
  getLocalMediaUrlSync,
  isLocalMediaUrl,
  resolveLocalMediaUrl,
} from '../services/localMedia';
import { Track } from '../types/audio';

const BAR_COUNT = 148;
const MAX_CACHE_ENTRIES = 40;
const waveformCache = new Map<string, { peaks: number[]; duration: number }>();

function buildFallbackPeaks(seed: string, count: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const rand = ((h >>> 0) % 1000) / 1000;
    const env = Math.sin((i / Math.max(1, count - 1)) * Math.PI);
    const wave = 0.25 + 0.45 * env + 0.3 * rand;
    const introDip = i < 6 ? 0.35 + (i / 6) * 0.65 : 1;
    const outroDip = i > count - 7 ? 0.35 + ((count - 1 - i) / 6) * 0.65 : 1;
    out.push(Math.max(0.1, Math.min(0.95, wave * introDip * outroDip)));
  }
  return out;
}

function downsampleBuffer(buffer: AudioBuffer, bars: number): number[] {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const total = ch0.length;
  if (total === 0) return new Array(bars).fill(0.15);

  const blockSize = Math.max(1, Math.floor(total / bars));
  const raw: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < bars; i += 1) {
    const start = i * blockSize;
    const end = Math.min(total, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 48));
    let peak = 0;
    for (let j = start; j < end; j += step) {
      const a = Math.abs(ch0[j] || 0);
      const b = ch1 ? Math.abs(ch1[j] || 0) : 0;
      const v = Math.max(a, b);
      if (v > peak) peak = v;
    }
    if (peak > maxPeak) maxPeak = peak;
    raw.push(peak);
  }

  return raw.map((v) => Math.max(0.08, Math.min(1, v / maxPeak)));
}

function roundHalf(sec: number): number {
  return Math.round(Math.max(0, sec) * 2) / 2;
}

function formatPrecise(sec: number): string {
  const safe = Math.max(0, sec);
  const base = formatDuration(Math.floor(safe));
  const frac = safe % 1;
  return frac >= 0.25 && frac < 0.75 ? `${base}.5` : base;
}

interface WaveformTrimmerProps {
  track: Track;
  duration: number;
  trimStart: number;
  trimEnd: number;
  loop: boolean;
  isMainTrack: boolean;
  mainCurrentTime: number;
  onChangeTrim: (nextStart: number, nextEnd: number) => void;
  onDurationDetected?: (detectedSec: number) => void;
  onPauseMainIfPlaying?: () => void;
  audioNoun?: string;
}

export const WaveformTrimmer: React.FC<WaveformTrimmerProps> = ({
  track,
  duration,
  trimStart,
  trimEnd,
  loop,
  isMainTrack,
  mainCurrentTime,
  onChangeTrim,
  onDurationDetected,
  onPauseMainIfPlaying,
  audioNoun = 'esta canción',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragModeRef = useRef<'start' | 'end' | 'scrub' | null>(null);

  const [peaks, setPeaks] = useState<number[]>(() => buildFallbackPeaks(track.id, BAR_COUNT));
  const [isRealWaveform, setIsRealWaveform] = useState(false);
  const [loadingWaveform, setLoadingWaveform] = useState(false);
  const [decodedDuration, setDecodedDuration] = useState(0);

  // Built-in audition preview player inside editor
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const trimRef = useRef({ trimStart, trimEnd, loop, duration: 0 });
  const effectiveDuration = Math.max(duration || 0, decodedDuration || 0);
  trimRef.current = { trimStart, trimEnd, loop, duration: effectiveDuration };

  const stopAudition = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPreviewing(false);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
        audioRef.current = null;
      }
    };
  }, []);

  // Decode real waveform for local & CORS-accessible direct audio tracks
  useEffect(() => {
    stopAudition();
    setPreviewError(null);
    setDecodedDuration(0);

    const cacheKey = `${track.id}:${track.url}`;
    const cached = waveformCache.get(cacheKey);
    if (cached) {
      setPeaks(cached.peaks);
      setDecodedDuration(cached.duration);
      setIsRealWaveform(true);
      setLoadingWaveform(false);
      onDurationDetected?.(cached.duration);
      return;
    }

    const isLocal = isLocalMediaUrl(track.url) || track.source === 'local';

    if (!isLocal) {
      setPeaks(buildFallbackPeaks(track.id, BAR_COUNT));
      setIsRealWaveform(false);
      setLoadingWaveform(false);
      return;
    }

    let cancelled = false;
    setLoadingWaveform(true);

    const decode = async () => {
      let arrayBuf: ArrayBuffer | null = null;
      try {
        if (isLocal) {
          const blob = await getLocalMediaBlob(track.url);
          if (!blob || blob.size > 28 * 1024 * 1024) return;
          arrayBuf = await blob.arrayBuffer();
        } else {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 7000);
          try {
            const res = await fetch(track.url, { signal: controller.signal });
            if (!res.ok) return;
            const len = Number(res.headers.get('content-length') || 0);
            if (len > 16 * 1024 * 1024) return;
            const blob = await res.blob();
            if (blob.size > 16 * 1024 * 1024) return;
            arrayBuf = await blob.arrayBuffer();
          } finally {
            window.clearTimeout(timer);
          }
        }

        if (cancelled || !arrayBuf) return;
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        try {
          const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
          if (cancelled) return;
          const nextPeaks = downsampleBuffer(decoded, BAR_COUNT);
          const nextDur = decoded.duration;
          if (waveformCache.size >= MAX_CACHE_ENTRIES) {
            const oldest = waveformCache.keys().next().value;
            if (oldest) waveformCache.delete(oldest);
          }
          waveformCache.set(cacheKey, { peaks: nextPeaks, duration: nextDur });
          setPeaks(nextPeaks);
          setDecodedDuration(nextDur);
          setIsRealWaveform(true);
          onDurationDetected?.(nextDur);
        } finally {
          ctx.close().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setPeaks(buildFallbackPeaks(track.id, BAR_COUNT));
          setIsRealWaveform(false);
        }
      } finally {
        if (!cancelled) setLoadingWaveform(false);
      }
    };

    decode();
    return () => {
      cancelled = true;
    };
  }, [track.id, track.url, track.source, onDurationDetected, stopAudition]);

  const canAuditionLocally =
    isLocalMediaUrl(track.url) || track.source === 'local';

  const startAudition = async (mode: 'start' | 'loop-seam') => {
    if (!canAuditionLocally) return;
    setPreviewError(null);
    onPauseMainIfPlaying?.();

    try {
      let playableUrl = track.url;
      if (isLocalMediaUrl(track.url) || track.source === 'local') {
        playableUrl = getLocalMediaUrlSync(track.url) || (await resolveLocalMediaUrl(track.url));
      }

      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.preload = 'auto';
      }
      const audio = audioRef.current;
      if (audio.src !== playableUrl) {
        audio.src = playableUrl;
      }

      const dur = effectiveDuration || audio.duration || 0;
      const startSec = Math.max(0, trimStart);
      const endSec = trimEnd > startSec + 0.5 ? trimEnd : dur;
      const jumpTo =
        mode === 'loop-seam' && endSec > startSec + 1.5
          ? Math.max(startSec, endSec - 3)
          : startSec;

      if (audio.readyState < 1) {
        await new Promise<void>((resolve, reject) => {
          const onMeta = () => {
            audio.removeEventListener('loadedmetadata', onMeta);
            audio.removeEventListener('error', onErr);
            resolve();
          };
          const onErr = () => {
            audio.removeEventListener('loadedmetadata', onMeta);
            audio.removeEventListener('error', onErr);
            reject(new Error('No se pudo cargar el audio para previsualizar.'));
          };
          audio.addEventListener('loadedmetadata', onMeta);
          audio.addEventListener('error', onErr);
          audio.load();
        });
      }

      try {
        audio.currentTime = jumpTo;
      } catch {
        // ignore seek before play
      }
      audio.volume = Math.max(0.1, Math.min(1, track.volume ?? 0.9));
      audio.playbackRate = Math.max(0.5, Math.min(2, track.playbackRate ?? 1));
      await audio.play();
      setIsPreviewing(true);
      setPreviewTime(jumpTo);

      const tick = () => {
        const a = audioRef.current;
        if (!a || a.paused) {
          setIsPreviewing(false);
          return;
        }
        const t = a.currentTime;
        const { trimStart: s, trimEnd: e, loop: lp, duration: d } = trimRef.current;
        const resolvedEnd = e > s + 0.5 ? e : Number.isFinite(a.duration) && a.duration > 0 ? a.duration : d;
        if (resolvedEnd > s + 0.5 && t >= resolvedEnd - 0.06) {
          if (lp || mode === 'loop-seam') {
            a.currentTime = s;
            setPreviewTime(s);
          } else {
            a.pause();
            setPreviewTime(s);
            setIsPreviewing(false);
            return;
          }
        } else {
          setPreviewTime(t);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setPreviewError('No se pudo iniciar la vista previa de recorte.');
      setIsPreviewing(false);
    }
  };

  // Draw crisp responsive waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const width = Math.max(200, container.clientWidth);
    const height = 104;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const accent =
      getComputedStyle(document.documentElement).getPropertyValue('--rfa-accent').trim() ||
      '#D49B4B';
    const accentLight =
      getComputedStyle(document.documentElement).getPropertyValue('--rfa-accent-light').trim() ||
      '#EAB86C';

    const padX = 12;
    const trackW = Math.max(10, width - padX * 2);
    const midY = height / 2;
    const usableDur = effectiveDuration > 0 ? effectiveDuration : 1;
    const safeStart = Math.max(0, Math.min(trimStart, usableDur));
    const safeEnd =
      trimEnd > safeStart + 0.5 ? Math.min(trimEnd, usableDur) : usableDur;

    const startX = padX + (safeStart / usableDur) * trackW;
    const endX = padX + (safeEnd / usableDur) * trackW;

    // Active range subtle background band
    ctx.save();
    ctx.fillStyle = `${accent}24`;
    ctx.fillRect(startX, 12, Math.max(2, endX - startX), height - 24);
    ctx.restore();

    // Waveform bars
    const count = peaks.length;
    const step = trackW / count;
    const barW = Math.max(1.5, step * 0.62);
    const maxBarH = (height - 32) / 2;

    for (let i = 0; i < count; i += 1) {
      const x = padX + i * step + (step - barW) / 2;
      const inside = x + barW >= startX && x <= endX;
      const amp = Math.max(0.08, peaks[i] || 0.1) * maxBarH;
      ctx.fillStyle = inside
        ? isRealWaveform
          ? accent
          : `${accent}AA`
        : 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.roundRect(x, midY - amp, barW, amp * 2, 1.5);
      ctx.fill();
    }

    // Center hairline
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(padX, midY - 0.5, trackW, 1);

    // Loop connector guide lines at top & bottom when loop is enabled
    if (loop && endX - startX > 24) {
      ctx.save();
      ctx.strokeStyle = accentLight;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(startX, 12);
      ctx.lineTo(endX, 12);
      ctx.moveTo(startX, height - 12);
      ctx.lineTo(endX, height - 12);
      ctx.stroke();
      ctx.setLineDash([]);
      // Small return arrow on top-left pointing into start
      ctx.fillStyle = accentLight;
      ctx.beginPath();
      ctx.moveTo(startX + 1, 12);
      ctx.lineTo(startX + 8, 8);
      ctx.lineTo(startX + 8, 16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Trim Start & End handles
    const drawHandle = (x: number, isStart: boolean) => {
      ctx.save();
      ctx.fillStyle = accentLight;
      ctx.fillRect(x - 1.5, 8, 3, height - 16);
      // Rounded grab pill at top/center for easy finger dragging
      ctx.beginPath();
      ctx.roundRect(x - 7, isStart ? 4 : height - 22, 14, 18, 6);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.strokeStyle = '#0D0E11';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Grip lines
      ctx.fillStyle = '#0D0E11';
      ctx.fillRect(x - 2, isStart ? 10 : height - 16, 1.4, 6);
      ctx.fillRect(x + 1, isStart ? 10 : height - 16, 1.4, 6);
      ctx.restore();
    };

    drawHandle(startX, true);
    drawHandle(endX, false);

    // Live Playhead
    const activePlayTime = isPreviewing
      ? previewTime
      : isMainTrack && mainCurrentTime > 0
      ? mainCurrentTime
      : null;

    if (activePlayTime !== null && effectiveDuration > 0) {
      const px = padX + Math.min(1, Math.max(0, activePlayTime / usableDur)) * trackW;
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - 1, 6, 2, height - 12);
      ctx.beginPath();
      ctx.arc(px, midY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, [
    peaks,
    isRealWaveform,
    trimStart,
    trimEnd,
    effectiveDuration,
    loop,
    isPreviewing,
    previewTime,
    isMainTrack,
    mainCurrentTime,
  ]);

  const timeFromClientX = (clientX: number): number => {
    const container = containerRef.current;
    if (!container || effectiveDuration <= 0) return 0;
    const rect = container.getBoundingClientRect();
    const padX = 12;
    const trackW = Math.max(10, rect.width - padX * 2);
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - padX) / trackW));
    return roundHalf(ratio * effectiveDuration);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (effectiveDuration <= 0) return;
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const padX = 12;
    const trackW = Math.max(10, rect.width - padX * 2);
    const x = e.clientX - rect.left;
    const startX = padX + (trimStart / effectiveDuration) * trackW;
    const effectiveEnd = trimEnd > trimStart + 0.5 ? trimEnd : effectiveDuration;
    const endX = padX + (effectiveEnd / effectiveDuration) * trackW;

    const distStart = Math.abs(x - startX);
    const distEnd = Math.abs(x - endX);

    if (distStart <= 28 && distStart <= distEnd) {
      dragModeRef.current = 'start';
    } else if (distEnd <= 28) {
      dragModeRef.current = 'end';
    } else if (isPreviewing && audioRef.current) {
      dragModeRef.current = 'scrub';
      const sec = timeFromClientX(e.clientX);
      audioRef.current.currentTime = sec;
      setPreviewTime(sec);
    } else {
      dragModeRef.current = distStart <= distEnd ? 'start' : 'end';
      const sec = timeFromClientX(e.clientX);
      if (dragModeRef.current === 'start') {
        const maxStart = Math.max(0, effectiveEnd - 1);
        onChangeTrim(Math.min(sec, maxStart), trimEnd);
      } else {
        const nextEnd = sec >= effectiveDuration - 0.6 ? 0 : Math.max(trimStart + 1, sec);
        onChangeTrim(trimStart, nextEnd);
      }
    }

    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const mode = dragModeRef.current;
    if (!mode || effectiveDuration <= 0) return;
    const sec = timeFromClientX(e.clientX);

    if (mode === 'scrub') {
      if (audioRef.current) {
        audioRef.current.currentTime = sec;
      }
      setPreviewTime(sec);
      return;
    }

    const effectiveEnd = trimEnd > trimStart + 0.5 ? trimEnd : effectiveDuration;
    if (mode === 'start') {
      const nextStart = Math.max(0, Math.min(sec, Math.max(0, effectiveEnd - 1)));
      onChangeTrim(nextStart, trimEnd);
    } else {
      const nextEnd = sec >= effectiveDuration - 0.6 ? 0 : Math.max(trimStart + 1, sec);
      onChangeTrim(trimStart, nextEnd);
    }
  };

  const handlePointerUp = () => {
    dragModeRef.current = null;
  };

  const effectiveEndDisplay =
    trimEnd > trimStart + 0.5 ? trimEnd : effectiveDuration;
  const clipLength =
    effectiveDuration > 0 ? Math.max(0, effectiveEndDisplay - trimStart) : 0;

  return (
    <div className="rounded-2xl border border-white/10 bg-canvas p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-semibold text-[#F2F0EB] inline-flex items-center gap-1.5">
          {loop && <Repeat className="w-3.5 h-3.5 text-accent-light" />}
          <span>Ondas: principio, final y bucle</span>
        </span>
        <span className="text-[11px] font-mono-tabular text-accent-light">
          {effectiveDuration > 0
            ? `${formatPrecise(trimStart)} → ${formatPrecise(effectiveEndDisplay)} (${formatPrecise(clipLength)})`
            : `${formatPrecise(trimStart)} → Final`}
        </span>
      </div>

      {/* Interactive waveform surface */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative rounded-xl border border-white/10 bg-surface/80 overflow-hidden select-none ${
          effectiveDuration > 0 ? 'touch-none cursor-ew-resize' : 'opacity-75'
        }`}
      >
        <canvas ref={canvasRef} className="block w-full h-[104px]" />
        {loadingWaveform && (
          <div className="absolute inset-0 bg-canvas/55 flex items-center justify-center gap-2 text-[11px] text-[#D6D2C8]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-light" />
            <span>Analizando ondas...</span>
          </div>
        )}
      </div>

      {!isRealWaveform && !loadingWaveform && (
        <p className="text-[11px] text-[#8C887E] leading-snug">
          Onda aproximada (descarga {audioNoun} en modo ligero offline para ver la onda real y
          probar el bucle exacto aquí).
        </p>
      )}

      {previewError && (
        <p className="text-[11px] text-rose-300">{previewError}</p>
      )}

      {/* Precision nudge buttons */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#9C988E]">
            <span>Inicio</span>
            {isMainTrack && (
              <button
                type="button"
                onClick={() => {
                  const s = roundHalf(mainCurrentTime);
                  const maxS =
                    effectiveDuration > 1
                      ? Math.max(0, (trimEnd > 0 ? trimEnd : effectiveDuration) - 1)
                      : s;
                  onChangeTrim(Math.min(s, maxS), trimEnd);
                }}
                className="text-accent-light hover:underline"
              >
                Usar {formatDuration(mainCurrentTime)}
              </button>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChangeTrim(roundHalf(Math.max(0, trimStart - 0.5)), trimEnd)}
              aria-label="Restar 0.5s al inicio"
              className="min-w-[38px] min-h-[38px] rounded-xl bg-elevated border border-white/10 flex items-center justify-center text-[#D6D2C8]"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <div className="flex-1 min-h-[38px] rounded-xl bg-surface border border-white/10 flex items-center justify-center text-xs font-mono-tabular text-[#F2F0EB]">
              {formatPrecise(trimStart)}
            </div>
            <button
              type="button"
              onClick={() => {
                const maxStart =
                  effectiveDuration > 1
                    ? Math.max(0, (trimEnd > 0 ? trimEnd : effectiveDuration) - 1)
                    : 36000;
                onChangeTrim(roundHalf(Math.min(maxStart, trimStart + 0.5)), trimEnd);
              }}
              aria-label="Sumar 0.5s al inicio"
              className="min-w-[38px] min-h-[38px] rounded-xl bg-elevated border border-white/10 flex items-center justify-center text-[#D6D2C8]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#9C988E]">
            <span>Final</span>
            {isMainTrack ? (
              <button
                type="button"
                onClick={() => {
                  const next = Math.max(trimStart + 1, roundHalf(mainCurrentTime));
                  onChangeTrim(trimStart, next);
                }}
                className="text-accent-light hover:underline"
              >
                Usar {formatDuration(mainCurrentTime)}
              </button>
            ) : (
              trimEnd > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeTrim(trimStart, 0)}
                  className="text-[#9C988E] hover:text-[#F2F0EB]"
                >
                  Todo
                </button>
              )
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const base = trimEnd > 0 ? trimEnd : effectiveDuration;
                if (base <= 0) return;
                onChangeTrim(trimStart, roundHalf(Math.max(trimStart + 1, base - 0.5)));
              }}
              aria-label="Restar 0.5s al final"
              className="min-w-[38px] min-h-[38px] rounded-xl bg-elevated border border-white/10 flex items-center justify-center text-[#D6D2C8]"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <div className="flex-1 min-h-[38px] rounded-xl bg-surface border border-white/10 flex items-center justify-center text-xs font-mono-tabular text-[#F2F0EB]">
              {trimEnd > 0 ? formatPrecise(trimEnd) : effectiveDuration > 0 ? formatPrecise(effectiveDuration) : 'Fin'}
            </div>
            <button
              type="button"
              onClick={() => {
                if (trimEnd <= 0) return;
                const next = roundHalf(trimEnd + 0.5);
                if (effectiveDuration > 0 && next >= effectiveDuration - 0.4) {
                  onChangeTrim(trimStart, 0);
                } else {
                  onChangeTrim(trimStart, next);
                }
              }}
              aria-label="Sumar 0.5s al final"
              className="min-w-[38px] min-h-[38px] rounded-xl bg-elevated border border-white/10 flex items-center justify-center text-[#D6D2C8]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Preview / Loop test controls */}
      <div className="flex items-center gap-2 flex-wrap">
        {canAuditionLocally && (
          <>
            <button
              type="button"
              onClick={() => (isPreviewing ? stopAudition() : startAudition('start'))}
              className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                isPreviewing
                  ? 'border-accent bg-accent/15 text-accent-light'
                  : 'border-white/12 bg-elevated text-[#F2F0EB] hover:border-accent/50'
              }`}
            >
              {isPreviewing ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Detener</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current text-accent-light" />
                  <span>Probar tramo</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => startAudition('loop-seam')}
              className="min-h-[38px] px-3 rounded-xl border border-white/12 bg-elevated text-xs font-medium text-[#D6D2C8] hover:text-accent-light hover:border-accent/50 inline-flex items-center gap-1.5 transition"
            >
              <Repeat className="w-3.5 h-3.5 text-accent-light" />
              <span>Probar bucle (3s → inicio)</span>
            </button>
          </>
        )}

        {(trimStart > 0 || trimEnd > 0) && (
          <button
            type="button"
            onClick={() => onChangeTrim(0, 0)}
            className="min-h-[38px] px-3 rounded-xl border border-white/10 bg-elevated text-xs font-medium text-[#C7C2B6] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Sin recorte</span>
          </button>
        )}
      </div>
    </div>
  );
};
