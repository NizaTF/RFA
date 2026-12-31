import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Layers,
  Pin,
  Play,
  Repeat,
  Save,
  Volume2,
  X,
} from 'lucide-react';
import { formatBytes, isLocalMediaUrl } from '../services/localMedia';
import { FolderIconName, SoundCategory, SoundPad, Track } from '../types/audio';
import { IconOrEmojiPicker, PadVisual } from './IconOrEmojiPicker';
import { WaveformTrimmer } from './WaveformTrimmer';

const SPEED_OPTIONS = [0.75, 0.9, 1, 1.1, 1.25, 1.5];
const FADE_OPTIONS = [
  { value: 0, label: '0 ms (Golpe)' },
  { value: 150, label: '150 ms' },
  { value: 400, label: '400 ms' },
  { value: 1000, label: '1.0 s' },
];

interface SoundPadEditorModalProps {
  pad: SoundPad | null;
  localSizeBytes?: number;
  onClose: () => void;
  onSave: (padId: string, patch: Partial<SoundPad>) => void;
  onDuplicate?: (padId: string) => void;
  onTestPad?: (pad: SoundPad) => void;
}

export const SoundPadEditorModal: React.FC<SoundPadEditorModalProps> = ({
  pad,
  localSizeBytes = 0,
  onClose,
  onSave,
  onDuplicate,
  onTestPad,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SoundCategory>('escena');
  const [notes, setNotes] = useState('');
  const [emoji, setEmoji] = useState<string | undefined>(undefined);
  const [icon, setIcon] = useState<FolderIconName | undefined>(undefined);
  const [showVisualPicker, setShowVisualPicker] = useState(false);

  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [detectedDuration, setDetectedDuration] = useState(0);

  const [loop, setLoop] = useState(false);
  const [multiShot, setMultiShot] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [fadeMs, setFadeMs] = useState(0);
  const [volumePct, setVolumePct] = useState(80);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => {
    if (!pad) return;
    setName(pad.name);
    setCategory(pad.category);
    setNotes(pad.notes || '');
    setEmoji(pad.emoji);
    setIcon(pad.icon);
    setShowVisualPicker(false);
    setTrimStart(
      typeof pad.trimStart === 'number' ? Math.max(0, Math.round(pad.trimStart * 2) / 2) : 0
    );
    setTrimEnd(
      typeof pad.trimEnd === 'number' ? Math.max(0, Math.round(pad.trimEnd * 2) / 2) : 0
    );
    setDetectedDuration(0);
    setLoop(Boolean(pad.loop));
    setMultiShot(Boolean(pad.multiShot));
    setPinned(Boolean(pad.pinned));
    setFadeMs(typeof pad.fadeMs === 'number' ? pad.fadeMs : 0);
    setVolumePct(
      typeof pad.volume === 'number' ? Math.round(Math.max(0.1, Math.min(1.5, pad.volume)) * 100) : 80
    );
    setPlaybackRate(typeof pad.playbackRate === 'number' ? pad.playbackRate : 1);
  }, [pad]);

  const effectiveDuration = Math.max(pad?.duration || 0, detectedDuration);

  const syntheticTrack: Track | null = useMemo(() => {
    if (!pad) return null;
    const isLocal = isLocalMediaUrl(pad.url);
    return {
      id: pad.id,
      title: name || pad.name,
      artist: pad.category,
      source: isLocal ? 'local' : 'youtube',
      url: pad.url,
      youtubeId: pad.youtubeId,
      duration: effectiveDuration || pad.duration,
      addedAt: 0,
      volume: Math.max(0.1, Math.min(1.5, volumePct / 100)),
      playbackRate,
    };
  }, [pad, name, effectiveDuration, volumePct, playbackRate]);

  if (!pad || !syntheticTrack) return null;

  const maxTrim = effectiveDuration > 0 ? effectiveDuration : 36000;
  const clampedStart = Math.max(0, Math.min(trimStart, maxTrim > 1 ? maxTrim - 1 : 0));
  const clampedEnd = trimEnd > 0 ? Math.max(clampedStart + 0.5, Math.min(trimEnd, maxTrim)) : 0;

  const resolvedSize =
    localSizeBytes > 0
      ? localSizeBytes
      : typeof pad.localSizeBytes === 'number' && pad.localSizeBytes > 0
      ? pad.localSizeBytes
      : 0;

  const buildPatch = (): Partial<SoundPad> => ({
    name: name.trim() || pad.name,
    category,
    notes: notes.trim() || undefined,
    emoji: emoji || undefined,
    icon: emoji ? undefined : icon,
    duration: detectedDuration > 0 && !pad.duration ? Math.round(detectedDuration * 10) / 10 : pad.duration,
    trimStart: clampedStart > 0 ? clampedStart : undefined,
    trimEnd: clampedEnd > clampedStart ? clampedEnd : undefined,
    loop,
    multiShot: loop ? false : multiShot,
    pinned,
    fadeMs: fadeMs > 0 ? fadeMs : undefined,
    volume: Math.max(0.1, Math.min(1.5, Math.round(volumePct) / 100)),
    playbackRate: playbackRate !== 1 ? playbackRate : undefined,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(pad.id, buildPatch());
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
            <button
              type="button"
              onClick={() => setShowVisualPicker((v) => !v)}
              title="Cambiar emoji o icono"
              className="w-11 h-11 rounded-xl bg-elevated border border-accent/40 text-accent-light flex items-center justify-center shrink-0 hover:border-accent transition"
            >
              <PadVisual
                emoji={emoji}
                icon={icon}
                category={category}
                sizeClass="w-5 h-5"
                emojiClass="text-2xl leading-none"
              />
            </button>
            <div className="min-w-0">
              <h3 className="font-display text-lg font-semibold text-[#EDF1F5] truncate">
                Editar sonido
              </h3>
              <p className="text-[11px] text-[#8B95A6] truncate font-mono-tabular">
                {resolvedSize > 0 ? `Offline · ${formatBytes(resolvedSize)}` : pad.sourceLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor de sonido"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#8B95A6] hover:text-[#EDF1F5]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Name & Category */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-[#9DA7B8] mb-1">Nombre</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-canvas border border-white/[0.12] text-sm text-[#EDF1F5] focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-xs text-[#9DA7B8] mb-1">Categoría</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SoundCategory)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-canvas border border-white/[0.12] text-sm text-[#EDF1F5] focus:outline-none focus:border-accent"
            >
              <option value="ambiente">Ambiente</option>
              <option value="combate">Combate</option>
              <option value="criaturas">Criaturas</option>
              <option value="escena">Escena</option>
            </select>
          </div>
        </div>

        {/* Scene Notes */}
        <div>
          <label className="block text-xs text-[#9DA7B8] mb-1">
            Nota rápida / cuándo usarlo (opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ej. Al fallar salvación de trampa o rugido de entrada"
            className="w-full min-h-[44px] px-3 rounded-xl bg-canvas border border-white/[0.12] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
          />
        </div>

        {/* Icon & Emoji Picker Section */}
        <div className="rounded-2xl border border-white/[0.08] bg-canvas p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowVisualPicker((v) => !v)}
              className="min-h-[40px] px-3 rounded-xl border border-white/[0.1] bg-surface text-xs font-medium text-[#EDF1F5] inline-flex items-center gap-2 hover:border-accent/50 transition"
            >
              <PadVisual
                emoji={emoji}
                icon={icon}
                category={category}
                sizeClass="w-4 h-4 text-accent-light"
                emojiClass="text-base leading-none"
              />
              <span>
                {emoji
                  ? `Emoji activo (${emoji})`
                  : icon
                  ? 'Icono RPG activo'
                  : 'Elegir icono o emoji'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowVisualPicker((v) => !v)}
              className="text-xs text-accent-light hover:underline"
            >
              {showVisualPicker ? 'Ocultar' : 'Cambiar'}
            </button>
          </div>

          {showVisualPicker && (
            <IconOrEmojiPicker
              emoji={emoji}
              icon={icon}
              category={category}
              compact
              onChange={(next) => {
                setEmoji(next.emoji);
                setIcon(next.icon);
              }}
            />
          )}
        </div>

        {/* Visual Waveform Trim & Loop Editor */}
        <WaveformTrimmer
          track={syntheticTrack}
          duration={effectiveDuration}
          trimStart={clampedStart}
          trimEnd={clampedEnd}
          loop={loop}
          isMainTrack={false}
          mainCurrentTime={0}
          audioNoun="este sonido"
          onChangeTrim={(nextStart, nextEnd) => {
            setTrimStart(nextStart);
            setTrimEnd(nextEnd);
          }}
          onDurationDetected={setDetectedDuration}
        />

        {onTestPad && (
          <button
            type="button"
            onClick={() => {
              const draft = { ...pad, ...buildPatch() };
              onSave(pad.id, buildPatch());
              onTestPad(draft);
            }}
            className="w-full min-h-[42px] px-3 rounded-xl bg-elevated border border-white/[0.1] text-xs font-medium text-[#EDF1F5] hover:border-accent/50 inline-flex items-center justify-center gap-1.5 transition"
          >
            <Play className="w-3.5 h-3.5 fill-current text-accent-light" />
            <span>Disparar ahora en el Soundboard</span>
          </button>
        )}

        {/* Playback behavior: Loop, Multi-Shot, Pin, Fade, Volume, Speed */}
        <div className="rounded-2xl border border-white/[0.08] bg-canvas p-3.5 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const nextLoop = !loop;
                setLoop(nextLoop);
                if (nextLoop) setMultiShot(false);
              }}
              className={`min-h-[44px] px-3 rounded-xl border flex items-center justify-between transition ${
                loop
                  ? 'border-accent/50 bg-accent/15 text-accent-light'
                  : 'border-white/[0.08] bg-surface text-[#D1DAE6]'
              }`}
            >
              <span className="text-xs font-semibold inline-flex items-center gap-2">
                <Repeat className="w-4 h-4 shrink-0" />
                <span>Bucle continuo</span>
              </span>
              <span className="text-[11px] font-semibold">{loop ? 'Sí' : 'No'}</span>
            </button>

            <button
              type="button"
              disabled={loop}
              onClick={() => setMultiShot((v) => !v)}
              title={
                loop
                  ? 'Desactiva el bucle para superponer varios golpes a la vez'
                  : 'Al tocar varias veces seguidas, los golpes se superponen sin cortarse'
              }
              className={`min-h-[44px] px-3 rounded-xl border flex items-center justify-between transition disabled:opacity-45 ${
                !loop && multiShot
                  ? 'border-accent/50 bg-accent/15 text-accent-light'
                  : 'border-white/[0.08] bg-surface text-[#D1DAE6]'
              }`}
            >
              <span className="text-xs font-semibold inline-flex items-center gap-2">
                <Layers className="w-4 h-4 shrink-0" />
                <span>Superponer golpes</span>
              </span>
              <span className="text-[11px] font-semibold">
                {!loop && multiShot ? 'Sí' : 'No'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPinned((v) => !v)}
            className={`w-full min-h-[42px] px-3 rounded-xl border flex items-center justify-between transition ${
              pinned
                ? 'border-amber-400/50 bg-amber-400/12 text-amber-200'
                : 'border-white/[0.08] bg-surface text-[#D1DAE6]'
            }`}
          >
            <span className="text-xs font-semibold inline-flex items-center gap-2">
              <Pin className="w-4 h-4 shrink-0" />
              <span>Fijar al principio del Soundboard</span>
            </span>
            <span className="text-[11px] font-semibold">{pinned ? 'Fijado' : 'No'}</span>
          </button>

          {/* Smooth Fade */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#C7C2B6]">Entrada / salida suave (Fade)</span>
              <span className="font-mono-tabular text-accent-light">{fadeMs} ms</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {FADE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFadeMs(opt.value)}
                  className={`min-h-[38px] px-1.5 rounded-xl text-[11px] font-medium border transition ${
                    fadeMs === opt.value
                      ? 'bg-accent text-accent-contrast border-accent font-semibold'
                      : 'bg-surface border-white/[0.08] text-[#C7C2B6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Volume (10-150%) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#C7C2B6] inline-flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-accent-light" />
                Volumen del pad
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

          {/* Speed / Pitch */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#C7C2B6]">Velocidad / Tono</span>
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
                      : 'bg-surface border-white/[0.08] text-[#C7C2B6]'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Submit & Duplicate */}
        <div className="flex items-center gap-2 pt-1">
          {onDuplicate && (
            <button
              type="button"
              onClick={() => {
                onSave(pad.id, buildPatch());
                onDuplicate(pad.id);
                onClose();
              }}
              title="Duplicar pad para hacer una variante"
              className="min-h-[48px] px-3.5 rounded-xl border border-white/[0.12] bg-elevated text-xs font-medium text-[#D1DAE6] hover:text-[#EDF1F5] inline-flex items-center gap-1.5 transition"
            >
              <Copy className="w-4 h-4" />
              <span className="hidden sm:inline">Duplicar</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-xl border border-white/[0.12] bg-elevated text-sm font-medium text-[#D1DAE6]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[48px] rounded-xl bg-accent text-accent-contrast text-sm font-semibold hover:bg-accent-light inline-flex items-center justify-center gap-2 transition"
          >
            <Save className="w-4 h-4" />
            <span>Guardar</span>
          </button>
        </div>
      </form>
    </div>
  );
};
