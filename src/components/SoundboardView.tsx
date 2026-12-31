import React, { useMemo, useState } from 'react';
import {
  Plus,
  Repeat,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import studioBannerUrl from '../assets/images/rfa_studio_banner_1798421627713.jpg';
import { YouTubeAuthStatus } from '../services/freeMusicApi';
import { SoundCategory, SoundPad } from '../types/audio';
import { SoundFinderPanel } from './SoundFinderPanel';

interface SoundboardViewProps {
  pads: SoundPad[];
  activePadIds: Record<string, boolean>;
  loadingPadIds: Record<string, boolean>;
  padErrors: Record<string, string>;
  activeCount: number;
  onTogglePad: (pad: SoundPad) => void;
  onToggleLoop: (padId: string) => void;
  onSetPadVolume: (padId: string, volume: number) => void;
  onStopAll: () => void;
  onAddPad: (input: {
    name: string;
    url: string;
    category: SoundCategory;
    loop: boolean;
    sourceLabel: string;
  }) => { id: string } | void;
  onUpgradePadUrl?: (padId: string, nextUrl: string, sourceLabel?: string) => void;
  onRemovePad: (padId: string) => void;
  onResetStarterPads: () => void;
  ytAuthStatus?: YouTubeAuthStatus;
  ytAuthBusy?: boolean;
  onStartYtAuth?: () => void;
  onLogoutYtAuth?: () => void;
}

const CATEGORIES: { value: 'all' | SoundCategory; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'ambiente', label: 'Ambiente' },
  { value: 'combate', label: 'Combate' },
  { value: 'criaturas', label: 'Criaturas' },
  { value: 'escena', label: 'Escena' },
];

export const SoundboardView: React.FC<SoundboardViewProps> = ({
  pads,
  activePadIds,
  loadingPadIds,
  padErrors,
  activeCount,
  onTogglePad,
  onToggleLoop,
  onSetPadVolume,
  onStopAll,
  onAddPad,
  onUpgradePadUrl,
  onRemovePad,
  onResetStarterPads,
  ytAuthStatus,
  ytAuthBusy,
  onStartYtAuth,
  onLogoutYtAuth,
}) => {
  const [category, setCategory] = useState<'all' | SoundCategory>('all');
  const [showFinder, setShowFinder] = useState(false);

  const visiblePads = useMemo(() => {
    if (category === 'all') return pads;
    return pads.filter((p) => p.category === category);
  }, [category, pads]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDF1F5]">
            Soundboard
          </h2>
          <p className="text-sm text-[#8B95A6] mt-1">
            Matriz de efectos simultáneos desde YouTube y archivos locales.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onStopAll}
              className="min-h-[42px] px-3.5 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-500/25 transition whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Detener ({activeCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowFinder((v) => !v)}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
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
          onAddPad={onAddPad}
          onUpgradePadUrl={onUpgradePadUrl}
          onRemovePad={onRemovePad}
          compact
          ytAuthStatus={ytAuthStatus}
          ytAuthBusy={ytAuthBusy}
          onStartYtAuth={onStartYtAuth}
          onLogoutYtAuth={onLogoutYtAuth}
        />
      )}

      {/* Category Underline Tabs + Reset */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-5 overflow-x-auto">
          {CATEGORIES.map((cat) => (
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
            </button>
          ))}
        </div>

        {pads.length > 0 && (
          <button
            type="button"
            onClick={onResetStarterPads}
            title="Limpiar efectos"
            aria-label="Restaurar soundboard"
            className="mb-1.5 min-w-[34px] min-h-[34px] rounded-lg text-[#8B95A6] hover:text-[#EDF1F5] hover:bg-white/[0.05] flex items-center justify-center shrink-0 transition"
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
                : 'No hay sonidos en esta categoría'}
            </h3>
            <p className="text-sm text-[#B8C2D1] leading-relaxed">
              {pads.length === 0
                ? 'Añade truenos, espadas, lluvia o cualquier efecto desde YouTube o desde archivos locales para dispararlos al instante durante la partida.'
                : 'Prueba otra categoría o añade un nuevo efecto.'}
            </p>
            <div className="pt-1">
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
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {visiblePads.map((pad, idx) => {
            const isActive = Boolean(activePadIds[pad.id]);
            const isLoading = Boolean(loadingPadIds[pad.id]);
            const error = padErrors[pad.id];

            return (
              <div
                key={pad.id}
                className={`rounded-2xl border p-3.5 flex flex-col justify-between min-h-[140px] transition ${
                  isActive
                    ? 'border-accent bg-accent/14 ring-1 ring-accent/45'
                    : 'border-white/[0.09] bg-surface hover:border-white/20 hover:bg-elevated'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTogglePad(pad)}
                    className="flex-1 min-w-0 text-left min-h-[58px] active:scale-[0.98] transition-transform"
                  >
                    <div className="text-[10px] font-mono-tabular text-[#6E7889] mb-1">
                      PAD {String(idx + 1).padStart(2, '0')}
                    </div>
                    <div
                      className={`text-sm font-semibold leading-snug line-clamp-2 ${
                        isActive ? 'text-accent-light' : 'text-[#EDF1F5]'
                      }`}
                    >
                      {pad.name}
                    </div>
                    <div className="text-[11px] text-[#8B95A6] mt-1">
                      {isLoading
                        ? 'Cargando...'
                        : isActive
                        ? 'Sonando'
                        : pad.category}
                    </div>
                  </button>

                  <div className="flex flex-col items-end gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLoop(pad.id)}
                      aria-label={pad.loop ? 'Desactivar bucle' : 'Activar bucle'}
                      title={pad.loop ? 'Bucle activo' : 'Un disparo'}
                      className={`min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center transition ${
                        pad.loop
                          ? 'text-accent-light bg-accent/20'
                          : 'text-[#6E7889] hover:text-[#D1DAE6]'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                    </button>
                    {pad.isCustom && (
                      <button
                        type="button"
                        onClick={() => onRemovePad(pad.id)}
                        aria-label="Eliminar sonido"
                        className="min-w-[34px] min-h-[32px] rounded-lg flex items-center justify-center text-[#6E7889] hover:text-rose-400 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {error ? (
                  <p className="text-[11px] text-rose-400 mt-2">{error}</p>
                ) : (
                  <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center gap-2">
                    <Volume2 className="w-3.5 h-3.5 text-[#7E8899] shrink-0" />
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={pad.volume}
                      onChange={(e) => onSetPadVolume(pad.id, Number(e.target.value))}
                      aria-label={`Volumen de ${pad.name}`}
                      className="audio-slider w-full h-4"
                      style={{
                        background: `linear-gradient(to right, var(--rfa-accent) ${
                          pad.volume * 100
                        }%, rgba(255,255,255,0.12) ${pad.volume * 100}%)`,
                        borderRadius: '9999px',
                        height: '4px',
                      }}
                    />
                    <span className="text-[10px] font-mono-tabular text-[#8B95A6] w-7 text-right shrink-0">
                      {Math.round(pad.volume * 100)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
