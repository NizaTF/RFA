import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  HardDriveUpload,
  Loader2,
  Pause,
  Play,
  Repeat,
  Trash2,
  Youtube,
} from 'lucide-react';
import {
  formatBytes,
  isLocalMediaUrl,
  isSupportedAudioFile,
  resolveLocalMediaUrl,
  saveLocalAudioFile,
} from '../services/localMedia';
import { YouTubeAuthStatus } from '../services/freeMusicApi';
import { SoundCategory, SoundPad } from '../types/audio';
import { YouTubeSearchPanel } from './YouTubeSearchPanel';

interface SoundFinderPanelProps {
  pads: SoundPad[];
  onAddPad: (input: {
    name: string;
    url: string;
    category: SoundCategory;
    loop: boolean;
    sourceLabel: string;
  }) => { id: string } | void;
  onUpgradePadUrl?: (padId: string, nextUrl: string, sourceLabel?: string) => void;
  onRemovePad?: (padId: string) => void;
  onGoToSoundboard?: () => void;
  compact?: boolean;
  ytAuthStatus?: YouTubeAuthStatus;
  ytAuthBusy?: boolean;
  onStartYtAuth?: () => void;
  onLogoutYtAuth?: () => void;
}

type FinderMode = 'youtube' | 'local';

export const SoundFinderPanel: React.FC<SoundFinderPanelProps> = ({
  pads,
  onAddPad,
  onUpgradePadUrl,
  onRemovePad,
  onGoToSoundboard,
  compact = false,
  ytAuthStatus,
  ytAuthBusy,
  onStartYtAuth,
  onLogoutYtAuth,
}) => {
  const [mode, setMode] = useState<FinderMode>('youtube');
  const [ytNotice, setYtNotice] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<SoundCategory>('escena');
  const [addWithLoop, setAddWithLoop] = useState(false);

  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const localFileInputRef = useRef<HTMLInputElement | null>(null);
  const [localImporting, setLocalImporting] = useState(false);
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localCustomTitle, setLocalCustomTitle] = useState('');

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      }
    };
  }, []);

  const stopPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setPreviewId(null);
  };

  const togglePreviewUrl = async (id: string, url: string) => {
    if (previewId === id) {
      stopPreview();
      return;
    }

    stopPreview();
    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio();
    }
    const audio = previewAudioRef.current;

    try {
      const resolvedUrl = isLocalMediaUrl(url) ? await resolveLocalMediaUrl(url) : url;
      audio.src = resolvedUrl;
      audio.volume = 0.85;
      audio.onended = () => setPreviewId(null);
      audio.onerror = () => setPreviewId(null);
      setPreviewId(id);
      await audio.play();
    } catch {
      setPreviewId(null);
    }
  };

  const handleCategoryChange = (cat: SoundCategory) => {
    setSelectedCategory(cat);
    if (cat === 'ambiente') {
      setAddWithLoop(true);
    }
  };

  const handleImportLocalFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const validFiles = files.filter(isSupportedAudioFile);

    setLocalError(null);
    setLocalNotice(null);

    if (validFiles.length === 0) {
      setLocalError(
        'Selecciona archivos de audio válidos (.mp3, .ogg, .wav, .m4a, .flac, .opus).'
      );
      return;
    }

    setLocalImporting(true);
    let importedCount = 0;
    let totalBytes = 0;

    try {
      for (let i = 0; i < validFiles.length; i += 1) {
        const file = validFiles[i];
        const titleOverride =
          validFiles.length === 1 && localCustomTitle.trim()
            ? localCustomTitle.trim()
            : undefined;
        const saved = await saveLocalAudioFile(file, 'sfx', titleOverride);
        onAddPad({
          name: saved.title,
          url: saved.mediaUrl,
          category: selectedCategory,
          loop: addWithLoop,
          sourceLabel: 'Archivo local',
        });
        importedCount += 1;
        totalBytes += saved.size;
      }

      setLocalNotice(
        importedCount === 1
          ? `Sonido guardado en el Soundboard (${formatBytes(totalBytes)})`
          : `${importedCount} sonidos importados al Soundboard (${formatBytes(totalBytes)})`
      );
      setLocalCustomTitle('');
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'No se pudieron importar los archivos.'
      );
    } finally {
      setLocalImporting(false);
    }
  };

  const localPads = pads.filter((p) => isLocalMediaUrl(p.url));

  return (
    <div
      className={
        compact
          ? 'rounded-2xl border border-accent/30 bg-surface p-4 space-y-4'
          : 'space-y-4'
      }
    >
      {/* YouTube / Local switch */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface border border-white/[0.08]">
        <button
          type="button"
          onClick={() => {
            stopPreview();
            setMode('youtube');
            setLocalError(null);
          }}
          className={`min-h-[42px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition whitespace-nowrap ${
            mode === 'youtube'
              ? 'bg-accent text-accent-contrast font-semibold'
              : 'text-[#A8B2C1] hover:text-[#EDF1F5]'
          }`}
        >
          <Youtube className="w-4 h-4 shrink-0" />
          <span>YouTube</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('local');
            setLocalError(null);
          }}
          className={`min-h-[42px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition whitespace-nowrap ${
            mode === 'local'
              ? 'bg-accent text-accent-contrast font-semibold'
              : 'text-[#A8B2C1] hover:text-[#EDF1F5]'
          }`}
        >
          <HardDriveUpload className="w-4 h-4 shrink-0" />
          <span>Archivo local</span>
        </button>
      </div>

      {/* Category & loop strip */}
      <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-white/[0.07]">
        <div className="flex items-center gap-2.5 text-xs">
          <span className="text-[#8B95A6]">Categoría:</span>
          <select
            value={selectedCategory}
            onChange={(e) => handleCategoryChange(e.target.value as SoundCategory)}
            className="min-h-[38px] px-2.5 rounded-lg bg-surface border border-white/[0.1] text-xs text-[#EDF1F5] focus:outline-none focus:border-accent"
          >
            <option value="ambiente">Ambiente</option>
            <option value="combate">Combate</option>
            <option value="criaturas">Criaturas</option>
            <option value="escena">Escena</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setAddWithLoop((v) => !v)}
          aria-pressed={addWithLoop}
          className={`min-h-[38px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition ${
            addWithLoop
              ? 'border-accent/50 bg-accent/15 text-accent-light'
              : 'border-white/[0.1] bg-surface text-[#8B95A6] hover:text-[#EDF1F5]'
          }`}
        >
          <Repeat className="w-3.5 h-3.5" />
          <span>{addWithLoop ? 'En bucle' : 'Un disparo'}</span>
        </button>
      </div>

      {mode === 'youtube' && (
        <div className="space-y-3">
          {ytNotice && (
            <div className="rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-light flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{ytNotice}</span>
            </div>
          )}
          <YouTubeSearchPanel
            kind="sfx"
            selectedCategory={selectedCategory}
            addWithLoop={addWithLoop}
            existingPadUrls={new Set(pads.map((p) => p.url))}
            onAddSoundPad={onAddPad}
            onUpgradePadUrl={onUpgradePadUrl}
            onFeedback={(msg) => {
              setYtNotice(msg);
              window.setTimeout(() => setYtNotice(null), 3500);
            }}
            ytAuthStatus={ytAuthStatus}
            ytAuthBusy={ytAuthBusy}
            onStartYtAuth={onStartYtAuth}
            onLogoutYtAuth={onLogoutYtAuth}
          />
        </div>
      )}

      {mode === 'local' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-surface p-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#9DA7B8] mb-1.5">
                Nombre personalizado (opcional con 1 archivo)
              </label>
              <input
                type="text"
                value={localCustomTitle}
                onChange={(e) => setLocalCustomTitle(e.target.value)}
                placeholder="Ej. Puerta secreta abriéndose"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-canvas border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
              />
            </div>

            <input
              ref={localFileInputRef}
              type="file"
              accept="audio/*,.mp3,.ogg,.oga,.wav,.m4a,.flac,.aac,.opus"
              multiple
              onChange={(e) => {
                handleImportLocalFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />

            <button
              type="button"
              disabled={localImporting}
              onClick={() => localFileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleImportLocalFiles(e.dataTransfer.files);
              }}
              className="w-full min-h-[124px] rounded-xl border border-dashed border-accent/45 bg-canvas/55 hover:bg-accent/8 hover:border-accent px-4 py-5 flex flex-col items-center justify-center gap-2 text-center transition"
            >
              {localImporting ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin text-accent" />
                  <span className="text-xs text-[#EDF1F5]">
                    Guardando sonidos en el dispositivo...
                  </span>
                </>
              ) : (
                <>
                  <HardDriveUpload className="w-6 h-6 text-accent" />
                  <div className="text-sm font-semibold text-[#EDF1F5]">
                    Seleccionar o arrastrar efectos locales
                  </div>
                  <div className="text-xs text-[#8B95A6]">
                    MP3 · OGG · WAV · M4A · OPUS — Listos offline
                  </div>
                </>
              )}
            </button>

            {localError && <p className="text-xs text-rose-400">{localError}</p>}
            {localNotice && (
              <p className="text-xs text-accent-light flex items-center gap-1.5">
                <Check className="w-4 h-4 shrink-0" />
                <span>{localNotice}</span>
              </p>
            )}
          </div>

          {localPads.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#9DA7B8]">
                Efectos locales en tu Soundboard ({localPads.length})
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-surface divide-y divide-white/[0.06] overflow-hidden">
                {localPads.map((pad) => {
                  const isPreviewing = previewId === pad.id;
                  return (
                    <div
                      key={pad.id}
                      className="flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[56px]"
                    >
                      <button
                        type="button"
                        onClick={() => togglePreviewUrl(pad.id, pad.url)}
                        aria-label={isPreviewing ? 'Detener prueba' : 'Probar sonido'}
                        className={`min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center shrink-0 border transition ${
                          isPreviewing
                            ? 'bg-accent text-accent-contrast border-accent'
                            : 'bg-elevated text-[#D1DAE6] border-white/[0.08] hover:text-accent-light'
                        }`}
                      >
                        {isPreviewing ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[#EDF1F5] truncate">
                          {pad.name}
                        </div>
                        <div className="text-xs text-[#8B95A6] truncate">
                          {pad.category} · {pad.loop ? 'En bucle' : 'Un disparo'}
                        </div>
                      </div>

                      {onRemovePad && (
                        <button
                          type="button"
                          onClick={() => onRemovePad(pad.id)}
                          aria-label="Eliminar sonido"
                          className="min-w-[38px] min-h-[38px] rounded-lg border border-white/[0.08] bg-elevated text-[#8B95A6] hover:text-rose-400 flex items-center justify-center shrink-0 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {onGoToSoundboard && (
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/[0.07]">
          <span className="text-xs text-[#8B95A6]">
            Soundboard: <strong className="text-[#EDF1F5] font-mono-tabular">{pads.length}</strong>{' '}
            {pads.length === 1 ? 'efecto listo' : 'efectos listos'}.
          </span>
          <button
            type="button"
            onClick={onGoToSoundboard}
            className="min-h-[38px] px-3.5 rounded-lg border border-accent/40 bg-accent/12 text-xs font-semibold text-accent-light hover:bg-accent/20 inline-flex items-center gap-1.5 shrink-0 transition"
          >
            <span>Abrir Soundboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
