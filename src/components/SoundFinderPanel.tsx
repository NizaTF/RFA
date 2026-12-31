import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  HardDriveUpload,
  Layers,
  Link2,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Trash2,
  Youtube,
} from 'lucide-react';
import { AddPadInput } from '../hooks/useSoundboard';
import {
  downloadYouTubeOfflineDetailed,
  fetchYouTubeMeta,
  formatDuration,
  parseYouTubeId,
  YouTubeAuthStatus,
} from '../services/freeMusicApi';
import {
  formatBytes,
  isLocalMediaUrl,
  isSupportedAudioFile,
  resolveLocalMediaUrl,
  saveLocalAudioFile,
} from '../services/localMedia';
import { FolderIconName, SoundCategory, SoundPad } from '../types/audio';
import { IconOrEmojiPicker, PadVisual } from './IconOrEmojiPicker';
import { YouTubeAuthBanner } from './YouTubeAuthBanner';
import { YouTubeSearchPanel } from './YouTubeSearchPanel';

interface SoundFinderPanelProps {
  pads: SoundPad[];
  localSizeMap?: Record<string, number>;
  onNotifyLocalSaved?: (mediaUrl: string, size: number) => void;
  onAddPad: (input: AddPadInput) => { id: string } | void;
  onUpgradePadUrl?: (
    padId: string,
    nextUrl: string,
    sourceLabel?: string,
    localSizeBytes?: number
  ) => void;
  onEditPad?: (pad: SoundPad) => void;
  onRemovePad?: (padId: string) => void;
  onGoToSoundboard?: () => void;
  compact?: boolean;
  ytAuthStatus?: YouTubeAuthStatus;
  ytAuthBusy?: boolean;
  onStartYtAuth?: () => void;
  onLogoutYtAuth?: () => void;
}

type FinderMode = 'youtube' | 'local';
type YtSubMode = 'search' | 'url';

export const SoundFinderPanel: React.FC<SoundFinderPanelProps> = ({
  pads,
  localSizeMap = {},
  onNotifyLocalSaved,
  onAddPad,
  onUpgradePadUrl,
  onEditPad,
  onRemovePad,
  onGoToSoundboard,
  compact = false,
  ytAuthStatus,
  ytAuthBusy,
  onStartYtAuth,
  onLogoutYtAuth,
}) => {
  const [mode, setMode] = useState<FinderMode>('youtube');
  const [ytSubMode, setYtSubMode] = useState<YtSubMode>('search');
  const [ytNotice, setYtNotice] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<SoundCategory>('escena');
  const [addWithLoop, setAddWithLoop] = useState(false);
  const [addWithMultiShot, setAddWithMultiShot] = useState(false);
  const [addEmoji, setAddEmoji] = useState<string | undefined>(undefined);
  const [addIcon, setAddIcon] = useState<FolderIconName | undefined>(undefined);
  const [showVisualPicker, setShowVisualPicker] = useState(false);

  // Direct YouTube URL paste state
  const [urlInput, setUrlInput] = useState('');
  const [urlCustomName, setUrlCustomName] = useState('');
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlProgress, setUrlProgress] = useState<{
    pct: number | null;
    bytes: number;
    totalBytes?: number;
  } | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlAuthNeeded, setUrlAuthNeeded] = useState(false);

  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const localFileInputRef = useRef<HTMLInputElement | null>(null);
  const [localImporting, setLocalImporting] = useState(false);
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localCustomTitle, setLocalCustomTitle] = useState('');

  useEffect(() => {
    if (ytAuthStatus?.authenticated) {
      setUrlAuthNeeded(false);
    }
  }, [ytAuthStatus?.authenticated]);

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
      setAddWithMultiShot(false);
    }
  };

  const handleSaveYouTubeUrl = async (
    e?: React.FormEvent,
    options?: { streamOnly?: boolean }
  ) => {
    if (e) e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;

    setUrlError(null);
    setUrlAuthNeeded(false);

    const ytId = parseYouTubeId(raw);
    if (!ytId) {
      setUrlError(
        'Enlace no válido. Pega una URL de youtube.com/watch?v=... o youtu.be/...'
      );
      return;
    }

    setUrlLoading(true);
    setUrlProgress(options?.streamOnly ? null : { pct: 0, bytes: 0 });
    try {
      const meta = await fetchYouTubeMeta(ytId);
      const padName = (urlCustomName.trim() || meta.title).slice(0, 64);

      if (options?.streamOnly) {
        onAddPad({
          name: padName,
          url: `https://www.youtube.com/watch?v=${ytId}`,
          category: selectedCategory,
          loop: addWithLoop,
          multiShot: addWithLoop ? false : addWithMultiShot,
          emoji: addEmoji,
          icon: addEmoji ? undefined : addIcon,
          youtubeId: ytId,
          sourceLabel: 'YouTube (online)',
        });
        setYtNotice(`"${padName}" añadido como enlace online (requiere internet).`);
        setUrlInput('');
        setUrlCustomName('');
        return;
      }

      const result = await downloadYouTubeOfflineDetailed(ytId, padName, 'sfx', {
        quality: 'tiny',
        onProgress: (pct, bytes, totalBytes) => {
          setUrlProgress({ pct, bytes, totalBytes });
        },
      });

      if (result.saved) {
        onAddPad({
          name: padName,
          url: result.saved.mediaUrl,
          category: selectedCategory,
          loop: addWithLoop,
          multiShot: addWithLoop ? false : addWithMultiShot,
          emoji: addEmoji,
          icon: addEmoji ? undefined : addIcon,
          duration: result.saved.duration,
          youtubeId: ytId,
          localSizeBytes: result.saved.size,
          sourceLabel: `Offline · ${formatBytes(result.saved.size)}`,
        });
        onNotifyLocalSaved?.(result.saved.mediaUrl, result.saved.size);
        setYtNotice(
          `"${padName}" listo offline en el Soundboard (${formatBytes(result.saved.size)})`
        );
        setUrlInput('');
        setUrlCustomName('');
      } else {
        if (result.reason === 'LOGIN_REQUIRED') {
          setUrlAuthNeeded(true);
        }
        setUrlError(
          result.message ||
            'No se pudo descargar el audio al dispositivo. No se añadió ningún enlace.'
        );
      }
    } catch {
      setUrlError('Error de red al descargar este enlace de YouTube.');
    } finally {
      setUrlLoading(false);
      setUrlProgress(null);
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
          multiShot: addWithLoop ? false : addWithMultiShot,
          emoji: addEmoji,
          icon: addEmoji ? undefined : addIcon,
          duration: saved.duration,
          localSizeBytes: saved.size,
          sourceLabel: `Archivo local · ${formatBytes(saved.size)}`,
        });
        onNotifyLocalSaved?.(saved.mediaUrl, saved.size);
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
          className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition whitespace-nowrap ${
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
          className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition whitespace-nowrap ${
            mode === 'local'
              ? 'bg-accent text-accent-contrast font-semibold'
              : 'text-[#A8B2C1] hover:text-[#EDF1F5]'
          }`}
        >
          <HardDriveUpload className="w-4 h-4 shrink-0" />
          <span>Archivo local</span>
        </button>
      </div>

      {/* Category, Loop, Multi-Shot & Icon/Emoji quick config */}
      <div className="space-y-3 pb-3 border-b border-white/[0.07]">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#8B95A6]">Categoría:</span>
            <select
              value={selectedCategory}
              onChange={(e) => handleCategoryChange(e.target.value as SoundCategory)}
              className="min-h-[38px] px-2.5 rounded-lg bg-canvas border border-white/[0.1] text-xs text-[#EDF1F5] focus:outline-none focus:border-accent"
            >
              <option value="ambiente">Ambiente</option>
              <option value="combate">Combate</option>
              <option value="criaturas">Criaturas</option>
              <option value="escena">Escena</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const nextLoop = !addWithLoop;
                setAddWithLoop(nextLoop);
                if (nextLoop) setAddWithMultiShot(false);
              }}
              aria-pressed={addWithLoop}
              className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition ${
                addWithLoop
                  ? 'border-accent/50 bg-accent/15 text-accent-light'
                  : 'border-white/[0.1] bg-canvas text-[#8B95A6] hover:text-[#EDF1F5]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>{addWithLoop ? 'Bucle' : 'Un disparo'}</span>
            </button>

            <button
              type="button"
              disabled={addWithLoop}
              onClick={() => setAddWithMultiShot((v) => !v)}
              aria-pressed={!addWithLoop && addWithMultiShot}
              title={
                addWithLoop
                  ? 'Solo para sonidos de un disparo'
                  : 'Permite disparar varias copias superpuestas sin cortarse'
              }
              className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition disabled:opacity-45 ${
                !addWithLoop && addWithMultiShot
                  ? 'border-accent/50 bg-accent/15 text-accent-light'
                  : 'border-white/[0.1] bg-canvas text-[#8B95A6] hover:text-[#EDF1F5]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Superponer</span>
            </button>

            <button
              type="button"
              onClick={() => setShowVisualPicker((v) => !v)}
              aria-expanded={showVisualPicker}
              className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition ${
                addEmoji || addIcon || showVisualPicker
                  ? 'border-accent/50 bg-accent/15 text-accent-light'
                  : 'border-white/[0.1] bg-canvas text-[#8B95A6] hover:text-[#EDF1F5]'
              }`}
            >
              <PadVisual
                emoji={addEmoji}
                icon={addIcon}
                category={selectedCategory}
                sizeClass="w-3.5 h-3.5"
                emojiClass="text-sm leading-none"
              />
              <span>{addEmoji || addIcon ? 'Visual activo' : 'Emoji / Icono'}</span>
            </button>
          </div>
        </div>

        {showVisualPicker && (
          <div className="rounded-xl border border-white/[0.08] bg-canvas p-3">
            <IconOrEmojiPicker
              emoji={addEmoji}
              icon={addIcon}
              category={selectedCategory}
              compact
              onChange={(next) => {
                setAddEmoji(next.emoji);
                setAddIcon(next.icon);
              }}
            />
          </div>
        )}
      </div>

      {mode === 'youtube' && (
        <div className="space-y-3">
          {/* Submode: Buscar en YouTube vs Pegar enlace */}
          <div className="inline-flex rounded-xl bg-canvas border border-white/[0.08] p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setYtSubMode('search');
                setUrlError(null);
              }}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                ytSubMode === 'search'
                  ? 'bg-elevated text-[#EDF1F5] border border-white/[0.1]'
                  : 'text-[#8B95A6] hover:text-[#EDF1F5]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Buscar en YouTube</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopPreview();
                setYtSubMode('url');
                setUrlError(null);
              }}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
                ytSubMode === 'url'
                  ? 'bg-elevated text-[#EDF1F5] border border-white/[0.1]'
                  : 'text-[#8B95A6] hover:text-[#EDF1F5]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Pegar enlace</span>
            </button>
          </div>

          {ytNotice && (
            <div className="rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-light flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{ytNotice}</span>
            </div>
          )}

          {ytSubMode === 'search' ? (
            <YouTubeSearchPanel
              kind="sfx"
              selectedCategory={selectedCategory}
              addWithLoop={addWithLoop}
              addWithMultiShot={addWithMultiShot}
              addWithEmoji={addEmoji}
              addWithIcon={addEmoji ? undefined : addIcon}
              existingPadUrls={new Set(pads.map((p) => p.url))}
              onAddSoundPad={onAddPad}
              onUpgradePadUrl={onUpgradePadUrl}
              onNotifyLocalSaved={onNotifyLocalSaved}
              onFeedback={(msg) => {
                setYtNotice(msg);
                window.setTimeout(() => setYtNotice(null), 4000);
              }}
              ytAuthStatus={ytAuthStatus}
              ytAuthBusy={ytAuthBusy}
              onStartYtAuth={onStartYtAuth}
              onLogoutYtAuth={onLogoutYtAuth}
            />
          ) : (
            <div className="space-y-3">
              <YouTubeAuthBanner
                ytAuthStatus={ytAuthStatus}
                ytAuthBusy={ytAuthBusy}
                onStartYtAuth={onStartYtAuth}
                onLogoutYtAuth={onLogoutYtAuth}
                highlighted={urlAuthNeeded}
                reasonMessage={
                  urlAuthNeeded
                    ? 'YouTube pide vincular tu cuenta para descargar este efecto offline.'
                    : undefined
                }
                onRetry={
                  urlAuthNeeded && ytAuthStatus?.authenticated && urlInput.trim()
                    ? () => handleSaveYouTubeUrl()
                    : undefined
                }
                onDismiss={
                  urlAuthNeeded && !ytAuthStatus?.pending
                    ? () => setUrlAuthNeeded(false)
                    : undefined
                }
              />

              <form
                onSubmit={(e) => handleSaveYouTubeUrl(e)}
                className="rounded-2xl border border-white/[0.08] bg-canvas p-4 space-y-3"
              >
                <div>
                  <label className="block text-xs font-medium text-[#9DA7B8] mb-1.5">
                    Enlace de YouTube del efecto
                  </label>
                  <input
                    type="url"
                    required
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... o https://youtu.be/..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-surface border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9DA7B8] mb-1.5">
                    Nombre en el Soundboard (opcional)
                  </label>
                  <input
                    type="text"
                    value={urlCustomName}
                    onChange={(e) => setUrlCustomName(e.target.value)}
                    placeholder="Ej. Espada crítica, Campana catedral..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-surface border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
                  />
                </div>

                {urlProgress && urlLoading && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all duration-150"
                        style={{
                          width: `${
                            urlProgress.pct !== null && urlProgress.pct > 0
                              ? Math.min(100, urlProgress.pct)
                              : 20
                          }%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#8B95A6]">
                      <span>
                        {urlProgress.pct !== null && urlProgress.pct > 0
                          ? `Descargando (${urlProgress.pct}%)`
                          : 'Compactando efecto offline...'}
                      </span>
                      <span>
                        {urlProgress.bytes > 0 ? formatBytes(urlProgress.bytes) : 'Opus mono ligero'}
                      </span>
                    </div>
                  </div>
                )}

                {urlError && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 space-y-2 text-xs text-amber-100">
                    <p>{urlError}</p>
                    {parseYouTubeId(urlInput.trim()) && (
                      <button
                        type="button"
                        disabled={urlLoading}
                        onClick={() => handleSaveYouTubeUrl(undefined, { streamOnly: true })}
                        className="min-h-[34px] px-3 rounded-lg border border-white/[0.12] bg-surface text-[11px] font-medium text-[#D1DAE6] hover:text-[#EDF1F5] inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Añadir solo online (requiere internet)</span>
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={urlLoading}
                  className="w-full min-h-[44px] rounded-xl bg-accent text-accent-contrast text-xs sm:text-sm font-semibold hover:bg-accent-light disabled:opacity-60 inline-flex items-center justify-center gap-2 transition"
                >
                  {urlLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Descargando efecto offline...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Descargar y añadir al Soundboard</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {mode === 'local' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-canvas p-4 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#9DA7B8] mb-1.5">
                Nombre personalizado (opcional con 1 archivo)
              </label>
              <input
                type="text"
                value={localCustomTitle}
                onChange={(e) => setLocalCustomTitle(e.target.value)}
                placeholder="Ej. Puerta secreta abriéndose"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-surface border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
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
              className="w-full min-h-[124px] rounded-xl border border-dashed border-accent/45 bg-surface/65 hover:bg-accent/8 hover:border-accent px-4 py-5 flex flex-col items-center justify-center gap-2 text-center transition"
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
                    MP3 · OGG · WAV · M4A · OPUS — Disparo instantáneo offline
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
              <div className="rounded-xl border border-white/[0.08] bg-canvas divide-y divide-white/[0.06] overflow-hidden">
                {localPads.map((pad) => {
                  const isPreviewing = previewId === pad.id;
                  const sizeBytes =
                    pad.localSizeBytes || localSizeMap[pad.url] || 0;
                  return (
                    <div
                      key={pad.id}
                      className="flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[56px]"
                    >
                      <button
                        type="button"
                        onClick={() => togglePreviewUrl(pad.id, pad.url)}
                        aria-label={isPreviewing ? 'Detener prueba' : 'Probar sonido'}
                        className={`min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center shrink-0 border transition ${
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

                      <span className="w-8 h-8 rounded-lg bg-surface border border-white/[0.08] text-accent-light flex items-center justify-center shrink-0">
                        <PadVisual
                          emoji={pad.emoji}
                          icon={pad.icon}
                          category={pad.category}
                          sizeClass="w-4 h-4"
                          emojiClass="text-lg leading-none"
                        />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[#EDF1F5] truncate">
                          {pad.name}
                        </div>
                        <div className="text-xs text-[#8B95A6] truncate font-mono-tabular">
                          {pad.category} · {pad.loop ? 'En bucle' : pad.multiShot ? 'Superponer' : 'Un disparo'}
                          {pad.duration ? ` · ${formatDuration(pad.duration)}` : ''}
                          {sizeBytes > 0 ? ` · ${formatBytes(sizeBytes)}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {onEditPad && (
                          <button
                            type="button"
                            onClick={() => onEditPad(pad)}
                            aria-label="Editar sonido"
                            title="Editar nombre, emoji/icono y recorte"
                            className="min-w-[38px] min-h-[38px] rounded-lg border border-white/[0.08] bg-elevated text-[#8B95A6] hover:text-accent-light flex items-center justify-center shrink-0 transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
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
