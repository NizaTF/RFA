import React, { useRef } from 'react';
import { ListEnd, Loader2, Pause, Play, SkipForward, X } from 'lucide-react';
import { CrossfadeStatus, PreloadedTrackState, Track } from '../types/audio';

interface MiniPlayerProps {
  currentTrack: Track;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  crossfadeStatus: CrossfadeStatus;
  preloadedTrack?: PreloadedTrackState | null;
  onPlayPreloaded?: () => void;
  onClearPreloaded?: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev?: () => void;
  onExpand: () => void;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({
  currentTrack,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  crossfadeStatus,
  preloadedTrack = null,
  onPlayPreloaded,
  onClearPreloaded,
  onTogglePlay,
  onNext,
  onPrev,
  onExpand,
}) => {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;

    if (dy < -42 && Math.abs(dy) > Math.abs(dx)) {
      onExpand();
    } else if (dx < -48 && Math.abs(dx) > Math.abs(dy)) {
      onNext();
    } else if (dx > 48 && Math.abs(dx) > Math.abs(dy) && onPrev) {
      onPrev();
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative bg-surface/95 backdrop-blur-md border-t border-white/10"
    >
      {/* Compact preloaded track strip on mobile */}
      {preloadedTrack && (
        <div
          className={`flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/8 text-[11px] ${
            preloadedTrack.status === 'ready'
              ? 'bg-emerald-500/15 text-emerald-100'
              : preloadedTrack.status === 'error'
              ? 'bg-rose-500/15 text-rose-100'
              : 'bg-accent/15 text-accent-light'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            {preloadedTrack.status === 'loading' ? (
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
            ) : (
              <ListEnd className="w-3 h-3 shrink-0" />
            )}
            <span className="truncate">
              {preloadedTrack.status === 'ready' ? 'Lista: ' : 'Precargando: '}
              {preloadedTrack.track.title}
            </span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {onPlayPreloaded && preloadedTrack.status !== 'error' && (
              <button
                type="button"
                onClick={onPlayPreloaded}
                className="px-2.5 py-1 rounded-md bg-accent text-accent-contrast font-semibold inline-flex items-center gap-1"
              >
                <Play className="w-2.5 h-2.5 fill-current" />
                <span>Lanzar</span>
              </button>
            )}
            {onClearPreloaded && (
              <button
                type="button"
                onClick={onClearPreloaded}
                aria-label="Descartar precarga"
                className="p-1 opacity-75 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Hairline progress indicator */}
      <div className="h-0.5 w-full bg-white/8 overflow-hidden">
        <div
          className="h-full bg-accent transition-all duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 px-3 h-[52px]">
        <button
          type="button"
          onClick={onExpand}
          className="flex-1 min-w-0 text-left py-1 pr-2"
        >
          <div className="text-xs font-semibold text-[#EDF1F5] truncate">
            {currentTrack.title}
          </div>
          <div className="text-[11px] text-[#8B95A6] truncate">
            {crossfadeStatus.active
              ? crossfadeStatus.phase === 'loading'
                ? `Cargando ${crossfadeStatus.toTitle || 'siguiente'}...`
                : `Fundido (${crossfadeStatus.durationSec}s)...`
              : currentTrack.artist}
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-accent-light hover:bg-white/[0.06]"
          >
            {isBuffering ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Siguiente"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#D1DAE6] hover:bg-white/[0.06]"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
