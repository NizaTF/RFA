import React, { useEffect, useState } from 'react';
import {
  ImageOff,
  Play,
  Repeat,
  Save,
  Volume2,
  X,
} from 'lucide-react';
import { FolderIconName, Track } from '../types/audio';
import { FolderIcon } from './FolderIcon';
import { FolderIconGallery } from './FolderIconGallery';
import { WaveformTrimmer } from './WaveformTrimmer';

const SPEED_OPTIONS = [0.75, 0.9, 1, 1.1, 1.25, 1.5];

interface TrackEditorModalProps {
  track: Track | null;
  isCurrentTrack: boolean;
  currentTime: number;
  currentDuration: number;
  onClose: () => void;
  onSave: (trackId: string, patch: Partial<Track>) => void;
  onPreviewFrom?: (track: Track, startSeconds: number) => void;
  onPauseMainIfPlaying?: () => void;
}

export const TrackEditorModal: React.FC<TrackEditorModalProps> = ({
  track,
  isCurrentTrack,
  currentTime,
  currentDuration,
  onClose,
  onSave,
  onPreviewFrom,
  onPauseMainIfPlaying,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [notes, setNotes] = useState('');
  const [icon, setIcon] = useState<FolderIconName>('music');
  const [useCustomIcon, setUseCustomIcon] = useState(false);
  const [clearArtwork, setClearArtwork] = useState(false);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [loop, setLoop] = useState(false);
  const [volumePct, setVolumePct] = useState(100);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [detectedDuration, setDetectedDuration] = useState(0);

  const effectiveDuration = Math.max(
    track?.duration || 0,
    detectedDuration,
    isCurrentTrack ? currentDuration : 0
  );

  useEffect(() => {
    if (!track) return;
    setTitle(track.title);
    setArtist(track.artist);
    setNotes(track.notes || '');
    setIcon(track.icon || 'music');
    setUseCustomIcon(Boolean(track.icon));
    setClearArtwork(false);
    setTrimStart(
      typeof track.trimStart === 'number' ? Math.max(0, Math.round(track.trimStart * 2) / 2) : 0
    );
    setTrimEnd(
      typeof track.trimEnd === 'number' ? Math.max(0, Math.round(track.trimEnd * 2) / 2) : 0
    );
    setLoop(Boolean(track.loop));
    setVolumePct(
      typeof track.volume === 'number' ? Math.round(Math.max(0, Math.min(1.5, track.volume)) * 100) : 100
    );
    setPlaybackRate(typeof track.playbackRate === 'number' ? track.playbackRate : 1);
    setShowIconPicker(false);
    setDetectedDuration(0);
  }, [track]);

  if (!track) return null;

  const maxTrim = effectiveDuration > 0 ? effectiveDuration : 36000;
  const clampedStart = Math.max(0, Math.min(trimStart, maxTrim > 1 ? maxTrim - 1 : 0));
  const clampedEnd = trimEnd > 0 ? Math.max(clampedStart + 0.5, Math.min(trimEnd, maxTrim)) : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const patch: Partial<Track> = {
      title: title.trim() || track.title,
      artist: artist.trim() || track.artist,
      notes: notes.trim() || undefined,
      icon: useCustomIcon ? icon : undefined,
      artworkUrl: clearArtwork ? undefined : track.artworkUrl,
      duration: detectedDuration > 0 && !track.duration ? Math.round(detectedDuration) : track.duration,
      trimStart: clampedStart > 0 ? clampedStart : undefined,
      trimEnd: clampedEnd > clampedStart ? clampedEnd : undefined,
      loop,
      volume: volumePct !== 100 ? Math.round(volumePct) / 100 : undefined,
      playbackRate: playbackRate !== 1 ? playbackRate : undefined,
    };
    onSave(track.id, patch);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-white/12 bg-surface p-5 pb-safe shadow-2xl max-h-[92dvh] overflow-y-auto space-y-4"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-elevated border border-accent/35 text-accent-light flex items-center justify-center shrink-0 overflow-hidden">
              {!clearArtwork && track.artworkUrl && !useCustomIcon ? (
                <img
                  src={track.artworkUrl}
                  alt={track.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <FolderIcon name={icon} className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-lg font-semibold text-[#F2F0EB] truncate">
                Editar canción
              </h3>
              <p className="text-[11px] text-[#9C988E] truncate">
                Recorte, bucle, velocidad, volumen e icono
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#9C988E] hover:text-[#F2F0EB]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Name & Author */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[#9C988E] mb-1">Nombre</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-canvas border border-white/15 text-sm text-[#F2F0EB] focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-xs text-[#9C988E] mb-1">Autor / Origen</label>
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-canvas border border-white/15 text-sm text-[#F2F0EB] focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        {/* Scene Notes */}
        <div>
          <label className="block text-xs text-[#9C988E] mb-1">
            Nota de escena (opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ej. Poner cuando entra el villano o al abrir la cripta"
            className="w-full min-h-[44px] px-3 rounded-xl bg-canvas border border-white/15 text-sm text-[#F2F0EB] placeholder:text-[#6E6A63] focus:outline-none focus:border-accent"
          />
        </div>

        {/* Visual Waveform Trim & Loop Editor */}
        <WaveformTrimmer
          track={track}
          duration={effectiveDuration}
          trimStart={clampedStart}
          trimEnd={clampedEnd}
          loop={loop}
          isMainTrack={isCurrentTrack}
          mainCurrentTime={currentTime}
          onChangeTrim={(nextStart, nextEnd) => {
            setTrimStart(nextStart);
            setTrimEnd(nextEnd);
          }}
          onDurationDetected={setDetectedDuration}
          onPauseMainIfPlaying={onPauseMainIfPlaying}
        />

        {onPreviewFrom && (
          <button
            type="button"
            onClick={() => onPreviewFrom(track, clampedStart)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-elevated border border-white/10 text-xs font-medium text-[#F2F0EB] hover:border-accent/50 inline-flex items-center justify-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 fill-current text-accent-light" />
            <span>Reproducir en el deck principal desde el inicio del recorte</span>
          </button>
        )}

        {/* Loop + Volume + Speed */}
        <div className="rounded-2xl border border-white/10 bg-canvas p-3.5 space-y-3.5">
          <button
            type="button"
            onClick={() => setLoop((v) => !v)}
            className={`w-full min-h-[44px] px-3.5 rounded-xl border flex items-center justify-between transition ${
              loop
                ? 'border-accent/50 bg-accent/15 text-accent-light'
                : 'border-white/10 bg-surface text-[#D6D2C8]'
            }`}
          >
            <span className="text-xs font-semibold inline-flex items-center gap-2">
              <Repeat className="w-4 h-4" />
              <span>Bucle individual (repetir este tramo)</span>
            </span>
            <span className="text-[11px] font-semibold">
              {loop ? 'Activo' : 'No'}
            </span>
          </button>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#C7C2B6] inline-flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-accent-light" />
                Volumen individual
              </span>
              <span className="font-mono-tabular text-accent-light">{volumePct}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={150}
              step={5}
              value={volumePct}
              onChange={(e) => setVolumePct(Number(e.target.value))}
              className="audio-slider w-full h-6"
              style={{
                background: `linear-gradient(to right, var(--rfa-accent) ${((volumePct - 10) / 140) * 100}%, rgba(255,255,255,0.14) ${((volumePct - 10) / 140) * 100}%)`,
                backgroundSize: '100% 6px',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
              }}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#C7C2B6]">Velocidad</span>
              <span className="font-mono-tabular text-accent-light">{playbackRate}x</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  className={`min-h-[38px] rounded-xl text-[11px] font-mono-tabular font-semibold border transition ${
                    playbackRate === rate
                      ? 'bg-accent text-accent-contrast border-accent'
                      : 'bg-surface border-white/10 text-[#C7C2B6]'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Custom Icon Picker */}
        <div className="rounded-2xl border border-white/10 bg-canvas p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const next = !useCustomIcon;
                setUseCustomIcon(next);
                if (next) setShowIconPicker(true);
              }}
              className="min-h-[40px] px-3 rounded-xl border border-white/10 bg-surface text-xs font-medium text-[#F2F0EB] inline-flex items-center gap-2"
            >
              <FolderIcon name={icon} className="w-4 h-4 text-accent-light" />
              <span>{useCustomIcon ? 'Icono personalizado activo' : 'Usar icono personalizado'}</span>
            </button>

            <div className="flex items-center gap-2">
              {useCustomIcon && (
                <button
                  type="button"
                  onClick={() => setShowIconPicker((v) => !v)}
                  className="text-xs text-accent-light hover:underline"
                >
                  {showIconPicker ? 'Ocultar galería' : 'Cambiar icono'}
                </button>
              )}
              {track.artworkUrl && !clearArtwork && (
                <button
                  type="button"
                  onClick={() => {
                    setClearArtwork(true);
                    setUseCustomIcon(true);
                  }}
                  className="text-xs text-[#9C988E] hover:text-rose-300 inline-flex items-center gap-1"
                >
                  <ImageOff className="w-3.5 h-3.5" />
                  <span>Quitar portada</span>
                </button>
              )}
            </div>
          </div>

          {useCustomIcon && showIconPicker && (
            <FolderIconGallery
              value={icon}
              onChange={(nextIcon) => {
                setIcon(nextIcon);
                setUseCustomIcon(true);
              }}
            />
          )}
        </div>

        {/* Submit */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-xl border border-white/12 bg-elevated text-sm font-medium text-[#D6D2C8]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[48px] rounded-xl bg-accent text-accent-contrast text-sm font-semibold hover:bg-accent-light inline-flex items-center justify-center gap-2 transition"
          >
            <Save className="w-4 h-4" />
            <span>Guardar cambios</span>
          </button>
        </div>
      </form>
    </div>
  );
};
