import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Loader2,
  Pause,
  Play,
  Plus,
  Search,
  Video,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  DownloadOfflineFailureReason,
  downloadYouTubeOfflineDetailed,
  fetchYouTubeMeta,
  formatDuration,
  parseYouTubeId,
  resolveYouTubeAudioStream,
  searchYouTubeVideos,
  YouTubeAuthStatus,
} from '../services/freeMusicApi';
import { cacheTrackIntro } from '../services/introCache';
import { formatBytes } from '../services/localMedia';
import { AddPadInput } from '../hooks/useSoundboard';
import { FolderIconName, SoundCategory, Track, YouTubeSearchResult } from '../types/audio';
import { YouTubeAuthBanner } from './YouTubeAuthBanner';

const MUSIC_PRESETS = [
  'DnD tavern music',
  'medieval battle epic',
  'dark dungeon ambience',
  'fantasy forest calm',
  'boss fight choir',
  'horror mystery rpg',
];

const SFX_PRESETS = [
  'espada choque',
  'trueno tormenta',
  'rugido dragon',
  'puerta crujiendo',
  'monedas oro',
  'hechizo magia',
];

interface YouTubeSearchPanelProps {
  kind: 'music' | 'sfx';
  // Music mode props
  targetFolderIds?: string[];
  introCacheSeconds?: number;
  isTrackSaved?: (trackId: string) => boolean;
  onSaveTrackToFolders?: (track: Track, folderIds: string[]) => void;
  onPlayTrack?: (track: Track, queue: Track[], queueName: string) => void;
  // SFX mode props
  selectedCategory?: SoundCategory;
  addWithLoop?: boolean;
  addWithMultiShot?: boolean;
  addWithEmoji?: string;
  addWithIcon?: FolderIconName;
  existingPadUrls?: Set<string>;
  onAddSoundPad?: (input: AddPadInput) => { id: string } | void;
  onUpgradePadUrl?: (padId: string, nextUrl: string, sourceLabel?: string, localSizeBytes?: number) => void;
  onNotifyLocalSaved?: (mediaUrl: string, size: number) => void;
  onFeedback?: (msg: string) => void;
  // YouTube device auth for offline downloads
  ytAuthStatus?: YouTubeAuthStatus;
  ytAuthBusy?: boolean;
  onStartYtAuth?: () => void;
  onLogoutYtAuth?: () => void;
}

export const YouTubeSearchPanel: React.FC<YouTubeSearchPanelProps> = ({
  kind,
  targetFolderIds = [],
  introCacheSeconds = 8,
  isTrackSaved,
  onSaveTrackToFolders,
  onPlayTrack,
  selectedCategory = 'escena',
  addWithLoop = false,
  addWithMultiShot = false,
  addWithEmoji,
  addWithIcon,
  existingPadUrls,
  onAddSoundPad,
  onUpgradePadUrl,
  onNotifyLocalSaved,
  onFeedback,
  ytAuthStatus,
  ytAuthBusy = false,
  onStartYtAuth,
  onLogoutYtAuth,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<YouTubeSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  // Inline preview state
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'audio' | 'iframe'>('audio');
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Offline download state tracking (no silent link fallback)
  const [installingIds, setInstallingIds] = useState<
    Record<string, { pct: number | null; bytes: number; totalBytes?: number }>
  >({});
  const [installedOfflineSizes, setInstalledOfflineSizes] = useState<Record<string, number>>({});
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [streamOnlyIds, setStreamOnlyIds] = useState<Record<string, boolean>>({});
  const [failedItems, setFailedItems] = useState<
    Record<string, { reason?: DownloadOfflineFailureReason; message: string }>
  >({});
  const [authNeededMessage, setAuthNeededMessage] = useState<string | null>(null);

  const lastFailedAuthItemRef = useRef<YouTubeSearchResult | null>(null);

  // Clear LOGIN_REQUIRED errors automatically once account gets linked
  useEffect(() => {
    if (ytAuthStatus?.authenticated) {
      setAuthNeededMessage(null);
      setFailedItems((prev) => {
        const next = { ...prev };
        for (const [id, info] of Object.entries(next)) {
          if (info.reason === 'LOGIN_REQUIRED') {
            delete next[id];
          }
        }
        return next;
      });
    }
  }, [ytAuthStatus?.authenticated]);

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setPreviewId(null);
    setPreviewLoadingId(null);
    setPreviewError(null);
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
    };
  }, []);

  const runSearch = async (rawQuery?: string) => {
    const clean = (rawQuery ?? query).trim();
    if (clean.length < 2) {
      setError('Escribe al menos 2 caracteres para buscar en YouTube.');
      return;
    }
    stopPreview();
    setLoading(true);
    setError(null);
    setHasSearched(true);
    try {
      const directYtId = parseYouTubeId(clean);
      if (directYtId) {
        const meta = await fetchYouTubeMeta(directYtId);
        setResults([
          {
            id: directYtId,
            title: meta.title,
            author: meta.author || 'YouTube',
            thumbnail: meta.thumbnail,
            url: `https://www.youtube.com/watch?v=${directYtId}`,
          },
        ]);
        return;
      }

      const items = await searchYouTubeVideos(clean, kind);
      setResults(items);
      if (items.length === 0) {
        setError('No se encontraron vídeos en YouTube para esta búsqueda.');
      }
    } catch (err) {
      setResults([]);
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con la búsqueda de YouTube.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePreview = async (item: YouTubeSearchResult, forceIframe = false) => {
    if (!forceIframe && previewId === item.id) {
      stopPreview();
      return;
    }

    stopPreview();
    setPreviewError(null);
    setPreviewId(item.id);

    if (forceIframe) {
      setPreviewMode('iframe');
      return;
    }

    setPreviewMode('audio');
    setPreviewLoadingId(item.id);
    try {
      const resolved = await resolveYouTubeAudioStream(item.id);
      if (resolved && resolved.url) {
        if (!audioRef.current) {
          audioRef.current = new Audio();
          audioRef.current.preload = 'none';
        }
        const audio = audioRef.current;
        audio.src = resolved.url;
        audio.onended = () => setPreviewId(null);
        audio.onerror = () => {
          setPreviewMode('iframe');
          setPreviewLoadingId(null);
        };
        await audio.play();
        setPreviewLoadingId(null);
        return;
      }
      setPreviewMode('iframe');
      setPreviewLoadingId(null);
    } catch {
      setPreviewMode('iframe');
      setPreviewLoadingId(null);
    }
  };

  const toTrack = (item: YouTubeSearchResult): Track => ({
    id: `yt-${item.id}`,
    title: item.title,
    artist: item.author,
    source: 'youtube',
    url: item.url,
    youtubeId: item.id,
    duration: item.duration,
    artworkUrl: item.thumbnail,
    addedAt: Date.now(),
  });

  const handleInstallMusicOffline = async (item: YouTubeSearchResult, playAfter = false) => {
    stopPreview();
    setFailedItems((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    setInstallingIds((prev) => ({ ...prev, [item.id]: { pct: 0, bytes: 0 } }));
    onFeedback?.(`Descargando "${item.title}" para reproducir sin datos ni Wi-Fi...`);

    try {
      const result = await downloadYouTubeOfflineDetailed(item.id, item.title, 'music', {
        quality: 'ultra',
        durationHintSec: item.duration,
        onProgress: (pct, bytes, totalBytes) => {
          setInstallingIds((prev) => ({
            ...prev,
            [item.id]: { pct, bytes, totalBytes },
          }));
        },
      });

      if (result.saved) {
        const offlineTrack: Track = {
          id: `yt-${item.id}`,
          title: item.title,
          artist: item.author,
          source: 'local',
          url: result.saved.mediaUrl,
          youtubeId: item.id,
          duration: result.saved.duration || item.duration,
          artworkUrl: item.thumbnail,
          addedAt: Date.now(),
          localSizeBytes: result.saved.size,
        };
        onSaveTrackToFolders?.(offlineTrack, targetFolderIds);
        onNotifyLocalSaved?.(result.saved.mediaUrl, result.saved.size);
        setAddedIds((prev) => ({ ...prev, [item.id]: true }));
        setStreamOnlyIds((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
        setInstalledOfflineSizes((prev) => ({ ...prev, [item.id]: result.saved!.size }));
        if (lastFailedAuthItemRef.current?.id === item.id) {
          lastFailedAuthItemRef.current = null;
        }
        if (playAfter) {
          onPlayTrack?.(offlineTrack, [offlineTrack], 'Offline');
        }
        onFeedback?.(
          `"${item.title}" guardada offline (${formatBytes(result.saved.size)}) · lista sin internet.`
        );
        return;
      }

      const message =
        result.message ||
        'No se pudo descargar el audio al dispositivo. No se guardó ningún enlace rápido.';
      setFailedItems((prev) => ({
        ...prev,
        [item.id]: { reason: result.reason, message },
      }));
      if (result.reason === 'LOGIN_REQUIRED') {
        lastFailedAuthItemRef.current = item;
        setAuthNeededMessage(message);
      }
      onFeedback?.(
        result.reason === 'LOGIN_REQUIRED'
          ? 'YouTube pide vincular tu cuenta para descargar audio offline.'
          : `No se pudo descargar "${item.title}". No se guardó como enlace.`
      );
    } catch {
      const message = 'Error de red al descargar el audio. No se guardó ningún enlace.';
      setFailedItems((prev) => ({
        ...prev,
        [item.id]: { reason: 'UNAVAILABLE', message },
      }));
      onFeedback?.(message);
    } finally {
      setInstallingIds((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  };

  // Explicit opt-in only: save as online streaming link (never called automatically on failure)
  const handleSaveMusicStreamExplicit = (item: YouTubeSearchResult, playNow: boolean) => {
    const track = toTrack(item);
    onSaveTrackToFolders?.(track, targetFolderIds);
    cacheTrackIntro(track, Math.max(5, introCacheSeconds)).catch(() => {});
    setAddedIds((prev) => ({ ...prev, [item.id]: true }));
    setStreamOnlyIds((prev) => ({ ...prev, [item.id]: true }));
    setFailedItems((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });

    if (playNow) {
      stopPreview();
      onPlayTrack?.(track, [track], 'YouTube');
      onFeedback?.(`Guardada solo como enlace online (requiere datos o Wi-Fi): "${item.title}"`);
    } else {
      onFeedback?.(`Guardada solo como enlace online (requiere internet): "${item.title}"`);
    }
  };

  // Offline-first SFX install: download BEFORE adding pad (never silently add an online-only pad)
  const handleInstallSfx = async (item: YouTubeSearchResult) => {
    if (!onAddSoundPad) return;
    stopPreview();
    setFailedItems((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });

    setInstallingIds((prev) => ({ ...prev, [item.id]: { pct: 0, bytes: 0 } }));
    onFeedback?.(`Descargando efecto "${item.title}" para uso offline...`);

    try {
      const result = await downloadYouTubeOfflineDetailed(item.id, item.title, 'sfx', {
        quality: 'tiny',
        durationHintSec: item.duration,
        onProgress: (pct, bytes, totalBytes) => {
          setInstallingIds((prev) => ({
            ...prev,
            [item.id]: { pct, bytes, totalBytes },
          }));
        },
      });
      if (result.saved) {
        onAddSoundPad({
          name: item.title.slice(0, 64),
          url: result.saved.mediaUrl,
          category: selectedCategory,
          loop: addWithLoop,
          multiShot: addWithLoop ? false : addWithMultiShot,
          emoji: addWithEmoji,
          icon: addWithEmoji ? undefined : addWithIcon,
          duration: result.saved.duration || item.duration,
          youtubeId: item.id,
          localSizeBytes: result.saved.size,
          sourceLabel: `Offline · ${formatBytes(result.saved.size)}`,
        });
        onNotifyLocalSaved?.(result.saved.mediaUrl, result.saved.size);
        setAddedIds((prev) => ({ ...prev, [item.id]: true }));
        setStreamOnlyIds((prev) => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
        setInstalledOfflineSizes((prev) => ({ ...prev, [item.id]: result.saved!.size }));
        if (lastFailedAuthItemRef.current?.id === item.id) {
          lastFailedAuthItemRef.current = null;
        }
        onFeedback?.(
          `"${item.title}" listo offline en el Soundboard (${formatBytes(result.saved.size)})`
        );
        return;
      }

      const message =
        result.message ||
        'No se pudo descargar este efecto para uso offline. No se añadió como enlace.';
      setFailedItems((prev) => ({
        ...prev,
        [item.id]: { reason: result.reason, message },
      }));
      if (result.reason === 'LOGIN_REQUIRED') {
        lastFailedAuthItemRef.current = item;
        setAuthNeededMessage(message);
      }
      onFeedback?.(
        result.reason === 'LOGIN_REQUIRED'
          ? 'YouTube pide vincular tu cuenta para descargar efectos offline.'
          : `No se pudo descargar "${item.title}".`
      );
    } catch {
      const message = 'Error de red al descargar el efecto. No se añadió ningún enlace.';
      setFailedItems((prev) => ({
        ...prev,
        [item.id]: { reason: 'UNAVAILABLE', message },
      }));
      onFeedback?.(message);
    } finally {
      setInstallingIds((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  };

  const handleAddSfxStreamExplicit = (item: YouTubeSearchResult) => {
    if (!onAddSoundPad) return;
    onAddSoundPad({
      name: item.title.slice(0, 64),
      url: item.url,
      category: selectedCategory,
      loop: addWithLoop,
      multiShot: addWithLoop ? false : addWithMultiShot,
      emoji: addWithEmoji,
      icon: addWithEmoji ? undefined : addWithIcon,
      duration: item.duration,
      youtubeId: item.id,
      sourceLabel: 'YouTube (online)',
    });
    setAddedIds((prev) => ({ ...prev, [item.id]: true }));
    setStreamOnlyIds((prev) => ({ ...prev, [item.id]: true }));
    setFailedItems((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    onFeedback?.(`"${item.title}" añadido como enlace online (requiere internet).`);
  };

  // Support upgrading an existing pad callback if provided
  void onUpgradePadUrl;

  const retryPendingAuthItem = () => {
    const item = lastFailedAuthItemRef.current;
    if (!item) return;
    if (kind === 'music') {
      handleInstallMusicOffline(item, false);
    } else {
      handleInstallSfx(item);
    }
  };

  const presets = kind === 'music' ? MUSIC_PRESETS : SFX_PRESETS;
  const hasLoginFailure = Boolean(
    authNeededMessage ||
      Object.values(failedItems).some((f) => f.reason === 'LOGIN_REQUIRED')
  );

  return (
    <div className="space-y-3">
      {/* YouTube auth status / device-code linking prompt */}
      <YouTubeAuthBanner
        ytAuthStatus={ytAuthStatus}
        ytAuthBusy={ytAuthBusy}
        onStartYtAuth={onStartYtAuth}
        onLogoutYtAuth={onLogoutYtAuth}
        highlighted={hasLoginFailure}
        reasonMessage={authNeededMessage || undefined}
        onRetry={
          ytAuthStatus?.authenticated && lastFailedAuthItemRef.current
            ? retryPendingAuthItem
            : undefined
        }
        onDismiss={
          hasLoginFailure && !ytAuthStatus?.pending
            ? () => setAuthNeededMessage(null)
            : undefined
        }
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#7E8899] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              kind === 'music'
                ? 'Buscar música en YouTube (ej. taberna medieval, jefe final)...'
                : 'Buscar efecto en YouTube (ej. trueno, rugido dragón, espada)...'
            }
            className="w-full min-h-[46px] pl-10 pr-9 rounded-xl bg-surface border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-[#8B95A6] hover:text-[#EDF1F5]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={loading}
          className="min-h-[46px] px-4 rounded-xl bg-accent text-accent-contrast text-xs font-semibold hover:bg-accent-light disabled:opacity-60 inline-flex items-center gap-1.5 shrink-0 transition"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>Buscar</span>
        </button>
      </form>

      {/* Quick preset chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setQuery(preset);
              runSearch(preset);
            }}
            className="min-h-[36px] px-3 rounded-lg bg-surface border border-white/[0.08] text-[11px] font-medium text-[#A8B2C1] hover:border-accent/50 hover:text-accent-light whitespace-nowrap shrink-0 transition"
          >
            {preset}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {previewError && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          {previewError}
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border border-white/[0.08] bg-surface p-6 text-center text-xs text-[#8B95A6] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-accent-light" />
          <span>Buscando en YouTube...</span>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="space-y-2.5">
          {results.map((item) => {
            const isPreviewing = previewId === item.id;
            const isPreviewLoading = previewLoadingId === item.id;
            const trackId = `yt-${item.id}`;
            const saved =
              kind === 'music'
                ? Boolean(addedIds[item.id] || isTrackSaved?.(trackId))
                : Boolean(addedIds[item.id] || existingPadUrls?.has(item.url));
            const installState = installingIds[item.id];
            const installing = Boolean(installState);
            const offlineSize = installedOfflineSizes[item.id];
            const offlineReady = typeof offlineSize === 'number' && offlineSize > 0;
            const isStreamOnly = Boolean(streamOnlyIds[item.id] && !offlineReady);
            const itemFailure = failedItems[item.id];

            return (
              <div
                key={item.id}
                className={`rounded-2xl border bg-surface overflow-hidden transition ${
                  itemFailure
                    ? 'border-amber-500/40'
                    : isPreviewing
                    ? 'border-accent/50'
                    : 'border-white/[0.08]'
                }`}
              >
                <div className="flex items-center gap-3 p-3">
                  <button
                    type="button"
                    onClick={() => handleTogglePreview(item)}
                    aria-label={isPreviewing ? 'Detener vista previa' : 'Escuchar vista previa'}
                    className="relative w-20 h-14 rounded-xl overflow-hidden bg-elevated shrink-0 border border-white/[0.1] group"
                  >
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span
                      className={`absolute inset-0 flex items-center justify-center transition ${
                        isPreviewing
                          ? 'bg-accent/70 text-accent-contrast'
                          : 'bg-black/45 text-white group-hover:bg-black/60'
                      }`}
                    >
                      {isPreviewLoading ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : isPreviewing ? (
                        <Pause className="w-5 h-5 fill-current" />
                      ) : (
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      )}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#EDF1F5] line-clamp-2 leading-snug">
                      {item.title}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#8B95A6] mt-1 truncate">
                      <span className="truncate">{item.author}</span>
                      {item.duration ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular shrink-0">
                            {formatDuration(item.duration)}
                          </span>
                        </>
                      ) : null}
                      {offlineReady && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-300 font-medium font-mono-tabular shrink-0 inline-flex items-center gap-1">
                            <WifiOff className="w-3 h-3" />
                            <span>Offline {formatBytes(offlineSize)}</span>
                          </span>
                        </>
                      )}
                      {isStreamOnly && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#9DA7B8] shrink-0">Solo online</span>
                        </>
                      )}
                      {installState && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-accent-light font-mono-tabular shrink-0 inline-flex items-center gap-1">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            {installState.pct !== null && installState.pct > 0
                              ? `${installState.pct}%`
                              : installState.bytes > 0
                              ? formatBytes(installState.bytes)
                              : 'Compactando...'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Inline preview player when active */}
                {isPreviewing && previewMode === 'iframe' && (
                  <div className="px-3 pb-2">
                    <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-white/[0.1]">
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.id)}?autoplay=1&rel=0&playsinline=1`}
                        title={`Vista previa: ${item.title}`}
                        allow="autoplay; encrypted-media; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    </div>
                  </div>
                )}

                {isPreviewing && previewMode === 'audio' && !isPreviewLoading && (
                  <div className="px-3 pb-2 flex items-center justify-between gap-2 text-[11px] text-accent-light">
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5" />
                      Vista previa de audio (antes de descargar)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleTogglePreview(item, true)}
                      className="inline-flex items-center gap-1 text-[#A8B2C1] hover:text-[#EDF1F5] underline"
                    >
                      <Video className="w-3 h-3" />
                      <span>Ver vídeo</span>
                    </button>
                  </div>
                )}

                {/* Action buttons — offline download is always primary */}
                <div className="flex items-center gap-2 px-3 pb-3 pt-0.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleTogglePreview(item)}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition ${
                      isPreviewing
                        ? 'border-accent/50 bg-accent/15 text-accent-light'
                        : 'border-white/[0.1] bg-elevated text-[#D1DAE6] hover:text-[#EDF1F5]'
                    }`}
                  >
                    {isPreviewing ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Parar</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Escuchar</span>
                      </>
                    )}
                  </button>

                  {kind === 'music' ? (
                    <>
                      <button
                        type="button"
                        disabled={installing}
                        onClick={() => handleInstallMusicOffline(item, false)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-70 ${
                          offlineReady
                            ? 'bg-emerald-500/18 border border-emerald-500/40 text-emerald-200'
                            : 'bg-accent text-accent-contrast hover:bg-accent-light'
                        }`}
                      >
                        {installing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : offlineReady ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {installing
                            ? installState?.pct
                              ? `Descargando ${installState.pct}%`
                              : 'Compactando...'
                            : offlineReady
                            ? `Offline (${formatBytes(offlineSize)})`
                            : 'Descargar offline'}
                        </span>
                      </button>
                      {!offlineReady && (
                        <button
                          type="button"
                          disabled={installing}
                          title="Guardar únicamente como enlace de streaming (requiere datos o Wi-Fi)"
                          onClick={() => handleSaveMusicStreamExplicit(item, true)}
                          className="min-h-[40px] px-3 rounded-xl border border-white/[0.08] bg-transparent text-xs font-medium text-[#8B95A6] hover:text-[#EDF1F5] hover:border-white/20 inline-flex items-center gap-1.5 transition disabled:opacity-50"
                        >
                          <span>Solo stream</span>
                        </button>
                      )}
                      {!offlineReady && saved && (
                        <span className="text-[11px] text-[#9DA7B8] font-medium">
                          Guardada (online)
                        </span>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={installing}
                      onClick={() => handleInstallSfx(item)}
                      className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-70 ${
                        offlineReady
                          ? 'bg-emerald-500/18 border border-emerald-500/40 text-emerald-200'
                          : 'bg-accent text-accent-contrast hover:bg-accent-light'
                      }`}
                    >
                      {installing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : offlineReady ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {installing
                          ? installState?.pct
                            ? `Descargando ${installState.pct}%`
                            : 'Compactando...'
                          : offlineReady
                          ? `Offline (${formatBytes(offlineSize)})`
                          : 'Descargar offline'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Inline explicit failure panel (never silently saved as quick-link) */}
                {itemFailure && !installing && (
                  <div className="mx-3 mb-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 space-y-2">
                    <div className="flex items-start gap-2 text-xs text-amber-100">
                      <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <span className="leading-snug">{itemFailure.message}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-6">
                      {itemFailure.reason === 'LOGIN_REQUIRED' &&
                        ytAuthStatus?.available &&
                        !ytAuthStatus.authenticated &&
                        !ytAuthStatus.pending &&
                        onStartYtAuth && (
                          <button
                            type="button"
                            disabled={ytAuthBusy}
                            onClick={onStartYtAuth}
                            className="min-h-[34px] px-3 rounded-lg bg-accent text-accent-contrast text-[11px] font-semibold hover:bg-accent-light disabled:opacity-60 transition"
                          >
                            {ytAuthBusy ? 'Conectando...' : 'Vincular YouTube'}
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() =>
                          kind === 'music'
                            ? handleInstallMusicOffline(item, false)
                            : handleInstallSfx(item)
                        }
                        className="min-h-[34px] px-3 rounded-lg border border-white/[0.12] bg-elevated text-[11px] font-medium text-[#EDF1F5] hover:border-accent/50 transition"
                      >
                        Reintentar descarga
                      </button>
                      {kind === 'sfx' && !saved && (
                        <button
                          type="button"
                          onClick={() => handleAddSfxStreamExplicit(item)}
                          className="min-h-[34px] px-2.5 rounded-lg text-[11px] text-[#A8B2C1] hover:text-[#EDF1F5] underline inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Añadir solo online</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Full-width download progress bar */}
                {installState && (
                  <div className="px-3 pb-3 space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all duration-150"
                        style={{
                          width: `${
                            installState.pct !== null && installState.pct > 0
                              ? Math.min(100, installState.pct)
                              : 18
                          }%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#8B95A6]">
                      <span>
                        {installState.pct !== null && installState.pct > 0
                          ? `Descargando (${installState.pct}%)`
                          : 'Compactando en tu dispositivo...'}
                      </span>
                      <span>
                        {installState.bytes > 0
                          ? installState.totalBytes
                            ? `${formatBytes(installState.bytes)} / ${formatBytes(installState.totalBytes)}`
                            : formatBytes(installState.bytes)
                          : 'Opus mono ultra-ligero'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!loading && !hasSearched && (
        <p className="text-xs text-[#8B95A6] px-1 leading-relaxed">
          {kind === 'music'
            ? 'Busca en YouTube y pulsa Descargar offline para guardar la pista compactada (~90 KB/min Opus mono) en tu dispositivo y reproducirla al instante sin datos ni Wi-Fi.'
            : 'Busca efectos en YouTube y descárgalos offline (~60 KB/min) directamente dentro del dispositivo.'}
        </p>
      )}
    </div>
  );
};
