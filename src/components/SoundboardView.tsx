import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  Download,
  Layers,
  Loader2,
  Pencil,
  Pin,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  Search,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  WifiOff,
  X,
} from 'lucide-react';
import studioBannerUrl from '../assets/images/rfa_studio_banner_1798421627713.jpg';
import { AddPadInput } from '../hooks/useSoundboard';
import { formatDuration, parseYouTubeId, YouTubeAuthStatus } from '../services/freeMusicApi';
import { formatBytes, isLocalMediaUrl } from '../services/localMedia';
import { SoundCategory, SoundPad } from '../types/audio';
import { PadVisual } from './IconOrEmojiPicker';
import { SoundFinderPanel } from './SoundFinderPanel';

interface SoundboardViewProps {
  pads: SoundPad[];
  masterVolume: number;
  onSetMasterVolume: (vol: number) => void;
  activePadIds: Record<string, boolean>;
  loadingPadIds: Record<string, boolean>;
  padErrors: Record<string, string>;
  activeCount: number;
  localSizeMap?: Record<string, number>;
  downloadingPadIds?: Record<
    string,
    { pct: number | null; bytes: number; totalBytes?: number }
  >;
  onNotifyLocalSaved?: (mediaUrl: string, size: number) => void;
  onDownloadPadOffline?: (pad: SoundPad) => void;
  onTogglePad: (pad: SoundPad) => void;
  onStopPad: (padId: string, fadeOutMs?: number) => void;
  onFadeOutAll: (durationMs?: number) => void;
  onToggleLoop: (padId: string) => void;
  onTogglePin: (padId: string) => void;
  onSetPadVolume: (padId: string, volume: number) => void;
  onStopAll: () => void;
  onAddPad: (input: AddPadInput) => { id: string } | void;
  onEditPad: (pad: SoundPad) => void;
  onDuplicatePad: (padId: string) => void;
  onMovePad: (padId: string, dir: 'up' | 'down') => void;
  onUpgradePadUrl?: (
    padId: string,
    nextUrl: string,
    sourceLabel?: string,
    localSizeBytes?: number
  ) => void;
  onRemovePad: (padId: string) => void;
  onResetStarterPads: () => void;
  ytAuthStatus?: YouTubeAuthStatus;
  ytAuthBusy?: boolean;
  onStartYtAuth?: () => void;
  onLogoutYtAuth?: () => void;
}

const CATEGORIES: { value: 'all' | 'pinned' | SoundCategory; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'pinned', label: 'Favoritos' },
  { value: 'ambiente', label: 'Ambiente' },
  { value: 'combate', label: 'Combate' },
  { value: 'criaturas', label: 'Criaturas' },
  { value: 'escena', label: 'Escena' },
];

export const SoundboardView: React.FC<SoundboardViewProps> = ({
  pads,
  masterVolume,
  onSetMasterVolume,
  activePadIds,
  loadingPadIds,
  padErrors,
  activeCount,
  localSizeMap = {},
  downloadingPadIds = {},
  onNotifyLocalSaved,
  onDownloadPadOffline,
  onTogglePad,
  onStopPad,
  onFadeOutAll,
  onToggleLoop,
  onTogglePin,
  onSetPadVolume,
  onStopAll,
  onAddPad,
  onEditPad,
  onDuplicatePad,
  onMovePad,
  onUpgradePadUrl,
  onRemovePad,
  onResetStarterPads,
  ytAuthStatus,
  ytAuthBusy,
  onStartYtAuth,
  onLogoutYtAuth,
}) => {
  const [category, setCategory] = useState<'all' | 'pinned' | SoundCategory>('all');
  const [showFinder, setShowFinder] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [offlineOnly, setOfflineOnly] = useState(false);
  const [reorderMode, setReorderMode] = useState(false);
  const prevMasterRef = useRef<number>(1);

  const pinnedCount = useMemo(() => pads.filter((p) => p.pinned).length, [pads]);

  const visiblePads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = pads.filter((p) => {
      if (category === 'pinned') {
        if (!p.pinned) return false;
      } else if (category !== 'all' && p.category !== category) {
        return false;
      }
      if (offlineOnly && !isLocalMediaUrl(p.url)) return false;
      if (q) {
        const hay = `${p.name} ${p.notes || ''} ${p.category} ${p.emoji || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    // Sort pinned pads first while keeping relative order stable
    if (reorderMode) return filtered;
    return [...filtered].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [category, offlineOnly, pads, reorderMode, searchQuery]);

  const activePadsList = useMemo(
    () => pads.filter((p) => Boolean(activePadIds[p.id])),
    [activePadIds, pads]
  );

  // Desktop 1-9 rapid trigger keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        const pad = visiblePads[idx];
        if (pad) {
          e.preventDefault();
          onTogglePad(pad);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onTogglePad, visiblePads]);

  const toggleMasterMute = () => {
    if (masterVolume > 0) {
      prevMasterRef.current = masterVolume;
      onSetMasterVolume(0);
    } else {
      onSetMasterVolume(prevMasterRef.current > 0 ? prevMasterRef.current : 1);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDF1F5]">
            Soundboard
          </h2>
          <p className="text-sm text-[#8B95A6] mt-1">
            Efectos instantáneos offline, recorte por ondas, iconos y disparo múltiple.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {activeCount > 0 && (
            <>
              <button
                type="button"
                onClick={() => onFadeOutAll(700)}
                title="Silenciar poco a poco los sonidos activos"
                className="min-h-[44px] px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/12 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-500/20 transition whitespace-nowrap"
              >
                <Waves className="w-3.5 h-3.5" />
                <span>Fade out</span>
              </button>
              <button
                type="button"
                onClick={onStopAll}
                className="min-h-[44px] px-3.5 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-500/25 transition whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Detener ({activeCount})</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowFinder((v) => !v)}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
              showFinder
                ? 'bg-elevated text-accent-light border border-accent/55'
                : 'bg-accent text-accent-contrast hover:bg-accent-light'
            }`}
          >
            {showFinder ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showFinder ? 'Cerrar panel' : 'Añadir sonido'}</span>
          </button>
        </div>
      </div>

      {/* Inline YouTube / Local Sound Finder */}
      {showFinder && (
        <SoundFinderPanel
          pads={pads}
          localSizeMap={localSizeMap}
          onNotifyLocalSaved={onNotifyLocalSaved}
          onAddPad={onAddPad}
          onUpgradePadUrl={onUpgradePadUrl}
          onEditPad={onEditPad}
          onRemovePad={onRemovePad}
          compact
          ytAuthStatus={ytAuthStatus}
          ytAuthBusy={ytAuthBusy}
          onStartYtAuth={onStartYtAuth}
          onLogoutYtAuth={onLogoutYtAuth}
        />
      )}

      {/* Active Pads Live Strip ("Sonando ahora") */}
      {activePadsList.length > 0 && (
        <div className="rounded-2xl border border-accent/35 bg-accent/10 p-3 flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-semibold text-accent-light uppercase tracking-wider mr-1">
            Sonando:
          </span>
          {activePadsList.map((pad) => (
            <button
              key={`active-${pad.id}`}
              type="button"
              onClick={() => onStopPad(pad.id, pad.fadeMs || 0)}
              title={`Detener ${pad.name}`}
              className="min-h-[36px] px-2.5 rounded-xl bg-surface/90 border border-accent/45 text-xs font-medium text-[#EDF1F5] hover:border-rose-400/60 hover:text-rose-200 inline-flex items-center gap-1.5 transition"
            >
              <PadVisual
                emoji={pad.emoji}
                icon={pad.icon}
                category={pad.category}
                sizeClass="w-3.5 h-3.5 text-accent-light"
                emojiClass="text-sm leading-none"
              />
              <span className="max-w-[140px] truncate">{pad.name}</span>
              <X className="w-3.5 h-3.5 text-[#8B95A6]" />
            </button>
          ))}
        </div>
      )}

      {/* Global SFX Master Volume + Filter + Reorder Toolbar */}
      {pads.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-surface p-3 flex flex-col md:flex-row md:items-center gap-3">
          {/* Master SFX Volume */}
          <div className="flex items-center gap-2.5 md:w-64 shrink-0">
            <button
              type="button"
              onClick={toggleMasterMute}
              aria-label={masterVolume > 0 ? 'Silenciar efectos' : 'Restaurar volumen de efectos'}
              className={`min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center shrink-0 transition ${
                masterVolume === 0
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-white/[0.08] bg-canvas text-accent-light hover:border-accent/50'
              }`}
            >
              {masterVolume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[11px] text-[#8B95A6] mb-1">
                <span>Volumen general SFX</span>
                <span className="font-mono-tabular text-[#EDF1F5]">
                  {Math.round(masterVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={masterVolume}
                onChange={(e) => onSetMasterVolume(Number(e.target.value))}
                aria-label="Volumen general de efectos"
                className="audio-slider w-full h-4"
                style={{
                  background: `linear-gradient(to right, var(--rfa-accent) ${
                    masterVolume * 100
                  }%, rgba(255,255,255,0.12) ${masterVolume * 100}%)`,
                  borderRadius: '9999px',
                  height: '4px',
                }}
              />
            </div>
          </div>

          {/* Search + Offline toggle + Reorder */}
          <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap sm:flex-nowrap">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-[#7E8899] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar sonidos, notas o emojis..."
                className="w-full min-h-[40px] pl-8.5 pr-8 rounded-xl bg-canvas border border-white/[0.08] text-xs text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpiar filtro"
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[#8B95A6]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setOfflineOnly((v) => !v)}
              aria-pressed={offlineOnly}
              title="Mostrar solo efectos descargados en el dispositivo"
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition ${
                offlineOnly
                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/[0.08] bg-canvas text-[#8B95A6] hover:text-[#EDF1F5]'
              }`}
            >
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline</span>
            </button>

            <button
              type="button"
              onClick={() => setReorderMode((v) => !v)}
              aria-pressed={reorderMode}
              title="Reordenar sonidos"
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition ${
                reorderMode
                  ? 'border-accent/55 bg-accent/15 text-accent-light'
                  : 'border-white/[0.08] bg-canvas text-[#8B95A6] hover:text-[#EDF1F5]'
              }`}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ordenar</span>
            </button>
          </div>
        </div>
      )}

      {/* Category Underline Tabs + Reset */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => {
            if (cat.value === 'pinned' && pinnedCount === 0) return null;
            return (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategory(cat.value)}
                className={`pb-2.5 text-xs sm:text-sm font-medium border-b-2 transition whitespace-nowrap shrink-0 ${
                  category === cat.value
                    ? 'border-accent text-[#EDF1F5]'
                    : 'border-transparent text-[#8B95A6] hover:text-[#EDF1F5]'
                }`}
              >
                {cat.label}
                {cat.value === 'pinned' ? ` (${pinnedCount})` : ''}
              </button>
            );
          })}
        </div>

        {pads.length > 0 && (
          <button
            type="button"
            onClick={onResetStarterPads}
            title="Restaurar Soundboard"
            aria-label="Restaurar soundboard"
            className="mb-1.5 min-w-[36px] min-h-[36px] rounded-lg text-[#8B95A6] hover:text-[#EDF1F5] hover:bg-white/[0.05] flex items-center justify-center shrink-0 transition"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Empty State Banner or MPC Pad Matrix */}
      {visiblePads.length === 0 ? (
        <div className="relative rounded-2xl overflow-hidden border border-white/[0.09] min-h-[240px] flex items-center">
          <img
            src={studioBannerUrl}
            alt="Consola de sonido"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0D12] via-[#0A0D12]/88 to-[#0A0D12]/35" />
          <div className="relative z-10 p-6 sm:p-8 max-w-lg space-y-3.5">
            <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#EDF1F5]">
              {pads.length === 0
                ? 'Tu matriz de efectos está vacía'
                : 'No hay sonidos con este filtro'}
            </h3>
            <p className="text-sm text-[#B8C2D1] leading-relaxed">
              {pads.length === 0
                ? 'Añade truenos, espadas, lluvia o cualquier efecto desde YouTube o desde archivos locales para dispararlos al instante durante la partida.'
                : 'Prueba limpiando la búsqueda, cambiando de categoría o añadiendo un nuevo efecto.'}
            </p>
            <div className="pt-1 flex items-center gap-2 flex-wrap">
              {(searchQuery || offlineOnly || category !== 'all') && pads.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setOfflineOnly(false);
                    setCategory('all');
                  }}
                  className="min-h-[42px] px-4 rounded-xl border border-white/[0.15] bg-surface/80 text-[#EDF1F5] text-xs font-semibold transition hover:border-accent"
                >
                  Ver todos ({pads.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFinder(true)}
                className="min-h-[42px] px-4 rounded-xl bg-accent text-accent-contrast text-xs font-semibold inline-flex items-center gap-2 hover:bg-accent-light transition"
              >
                <Plus className="w-4 h-4" />
                <span>Añadir desde YouTube o local</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {visiblePads.map((pad, idx) => {
            const isActive = Boolean(activePadIds[pad.id]);
            const isLoading = Boolean(loadingPadIds[pad.id]);
            const error = padErrors[pad.id];
            const isLocal = isLocalMediaUrl(pad.url);
            const ytId = pad.youtubeId || parseYouTubeId(pad.url);
            const downloadState = downloadingPadIds[pad.id];
            const sizeBytes =
              pad.localSizeBytes && pad.localSizeBytes > 0
                ? pad.localSizeBytes
                : localSizeMap[pad.url] || 0;
            const hasTrim =
              (typeof pad.trimStart === 'number' && pad.trimStart > 0) ||
              (typeof pad.trimEnd === 'number' && pad.trimEnd > 0);
            const hasSpeedChange =
              typeof pad.playbackRate === 'number' && pad.playbackRate !== 1;
            const volPct = Math.round(Math.max(0, Math.min(1.5, pad.volume)) * 100);
            const globalPadIdx = pads.findIndex((p) => p.id === pad.id);

            return (
              <div
                key={pad.id}
                className={`rounded-2xl border p-3.5 flex flex-col justify-between min-h-[156px] transition ${
                  isActive
                    ? 'border-accent bg-accent/14 ring-1 ring-accent/45'
                    : pad.pinned
                    ? 'border-amber-400/25 bg-surface hover:border-amber-400/45'
                    : 'border-white/[0.09] bg-surface hover:border-white/20 hover:bg-elevated'
                }`}
              >
                {/* Top: Trigger area + Quick Action Rail */}
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onTogglePad(pad)}
                    className="flex-1 min-w-0 text-left min-h-[64px] active:scale-[0.98] transition-transform flex items-start gap-2.5"
                  >
                    {/* Visual Icon / Emoji */}
                    <span
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 transition ${
                        isActive
                          ? 'bg-accent text-accent-contrast border-accent'
                          : 'bg-canvas border-white/[0.08] text-accent-light'
                      }`}
                    >
                      <PadVisual
                        emoji={pad.emoji}
                        icon={pad.icon}
                        category={pad.category}
                        sizeClass="w-5 h-5"
                        emojiClass="text-2xl leading-none"
                      />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular text-[#6E7889] mb-0.5">
                        <span>PAD {String(idx + 1).padStart(2, '0')}</span>
                        {idx < 9 && (
                          <span className="hidden sm:inline text-[#8B95A6]">
                            · Tecla {idx + 1}
                          </span>
                        )}
                      </div>

                      <div
                        className={`text-sm font-semibold leading-snug line-clamp-2 ${
                          isActive ? 'text-accent-light' : 'text-[#EDF1F5]'
                        }`}
                      >
                        {pad.name}
                      </div>

                      {pad.notes && (
                        <div className="text-[11px] text-[#9DA7B8] mt-0.5 truncate">
                          {pad.notes}
                        </div>
                      )}

                      {/* Single-line clean metadata (· separated, zero pills) */}
                      <div className="text-[11px] text-[#8B95A6] mt-1 font-mono-tabular truncate flex items-center gap-1">
                        <span className={isActive ? 'text-accent-light font-medium' : ''}>
                          {isLoading
                            ? 'Cargando...'
                            : isActive
                            ? 'Sonando'
                            : pad.category}
                        </span>
                        {pad.duration ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatDuration(pad.duration)}</span>
                          </>
                        ) : null}
                        {isLocal ? (
                          sizeBytes > 0 ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-300/90">
                                {formatBytes(sizeBytes)}
                              </span>
                            </>
                          ) : null
                        ) : (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-300/90">Online</span>
                          </>
                        )}
                        {hasTrim && (
                          <>
                            <span aria-hidden="true">·</span>
                            <Scissors className="w-3 h-3 text-accent-light inline shrink-0" />
                          </>
                        )}
                        {hasSpeedChange && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{pad.playbackRate}x</span>
                          </>
                        )}
                        {pad.multiShot && !pad.loop && (
                          <>
                            <span aria-hidden="true">·</span>
                            <Layers className="w-3 h-3 text-accent-light inline shrink-0" />
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Action Rail: Pin, Loop, Edit */}
                  <div className="flex flex-col items-end gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onTogglePin(pad.id)}
                      aria-label={pad.pinned ? 'Desfijar sonido' : 'Fijar arriba'}
                      title={pad.pinned ? 'Fijado arriba' : 'Fijar al principio'}
                      className={`min-w-[34px] min-h-[30px] rounded-lg flex items-center justify-center transition ${
                        pad.pinned
                          ? 'text-amber-300 bg-amber-400/15'
                          : 'text-[#6E7889] hover:text-[#D1DAE6]'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLoop(pad.id)}
                      aria-label={pad.loop ? 'Desactivar bucle' : 'Activar bucle'}
                      title={pad.loop ? 'Bucle activo' : 'Un disparo'}
                      className={`min-w-[34px] min-h-[30px] rounded-lg flex items-center justify-center transition ${
                        pad.loop
                          ? 'text-accent-light bg-accent/20'
                          : 'text-[#6E7889] hover:text-[#D1DAE6]'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditPad(pad)}
                      aria-label={`Editar ${pad.name}`}
                      title="Editar sonido, recorte por ondas, emoji o velocidad"
                      className="min-w-[34px] min-h-[30px] rounded-lg flex items-center justify-center text-[#6E7889] hover:text-accent-light transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 1-Tap Offline Convert Bar for Online YouTube Pads */}
                {!isLocal && ytId && onDownloadPadOffline && (
                  <div className="mt-2.5 pt-2 border-t border-white/[0.06] space-y-1.5">
                    {downloadState ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono-tabular text-accent-light">
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>
                              {downloadState.pct !== null && downloadState.pct > 0
                                ? `Descargando ${downloadState.pct}%`
                                : 'Compactando offline...'}
                            </span>
                          </span>
                          {downloadState.bytes > 0 && (
                            <span>{formatBytes(downloadState.bytes)}</span>
                          )}
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-accent transition-all duration-150"
                            style={{
                              width: `${
                                downloadState.pct !== null && downloadState.pct > 0
                                  ? Math.min(100, downloadState.pct)
                                  : 22
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onDownloadPadOffline(pad)}
                        className="w-full min-h-[34px] px-2.5 rounded-xl border border-accent/40 bg-accent/12 text-[11px] font-semibold text-accent-light hover:bg-accent/20 inline-flex items-center justify-center gap-1.5 transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Descargar offline</span>
                      </button>
                    )}
                  </div>
                )}

                {error && <p className="text-[11px] text-rose-400 mt-2">{error}</p>}

                {/* Bottom Volume Slider (10-150%) + Duplicate / Reorder / Delete */}
                <div className="mt-2.5 pt-2 border-t border-white/[0.06] flex items-center gap-2">
                  <Volume2 className="w-3.5 h-3.5 text-[#7E8899] shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={Math.min(1.5, Math.max(0, pad.volume))}
                    onChange={(e) => onSetPadVolume(pad.id, Number(e.target.value))}
                    aria-label={`Volumen de ${pad.name}`}
                    className="audio-slider flex-1 min-w-0 h-4"
                    style={{
                      background: `linear-gradient(to right, var(--rfa-accent) ${
                        (Math.min(1.5, Math.max(0, pad.volume)) / 1.5) * 100
                      }%, rgba(255,255,255,0.12) ${
                        (Math.min(1.5, Math.max(0, pad.volume)) / 1.5) * 100
                      }%)`,
                      borderRadius: '9999px',
                      height: '4px',
                    }}
                  />
                  <span className="text-[10px] font-mono-tabular text-[#8B95A6] w-8 text-right shrink-0">
                    {volPct}%
                  </span>

                  {reorderMode ? (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={globalPadIdx <= 0}
                        onClick={() => onMovePad(pad.id, 'up')}
                        aria-label="Subir sonido"
                        className="min-w-[28px] min-h-[28px] rounded-md flex items-center justify-center text-[#9DA7B8] hover:text-[#EDF1F5] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={globalPadIdx < 0 || globalPadIdx >= pads.length - 1}
                        onClick={() => onMovePad(pad.id, 'down')}
                        aria-label="Bajar sonido"
                        className="min-w-[28px] min-h-[28px] rounded-md flex items-center justify-center text-[#9DA7B8] hover:text-[#EDF1F5] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDuplicatePad(pad.id)}
                        aria-label="Duplicar sonido"
                        title="Duplicar pad"
                        className="min-w-[28px] min-h-[28px] rounded-md flex items-center justify-center text-[#6E7889] hover:text-[#EDF1F5] transition"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemovePad(pad.id)}
                        aria-label="Eliminar sonido"
                        title="Eliminar sonido"
                        className="min-w-[28px] min-h-[28px] rounded-md flex items-center justify-center text-[#6E7889] hover:text-rose-400 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
