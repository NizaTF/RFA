import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  FolderPlus,
  HardDriveUpload,
  Link2,
  Loader2,
  Music,
  Pause,
  Pencil,
  Play,
  Search,
  Volume2,
  Youtube,
} from 'lucide-react';
import {
  downloadYouTubeOfflineDetailed,
  fetchYouTubeMeta,
  formatDuration,
  parseYouTubeId,
  YouTubeAuthStatus,
} from '../services/freeMusicApi';
import {
  formatBytes,
  isSupportedAudioFile,
  saveLocalAudioFile,
} from '../services/localMedia';
import { AddPadInput } from '../hooks/useSoundboard';
import { Folder, SoundPad, Track } from '../types/audio';
import { FolderIcon } from './FolderIcon';
import { SoundFinderPanel } from './SoundFinderPanel';
import { YouTubeAuthBanner } from './YouTubeAuthBanner';
import { YouTubeSearchPanel } from './YouTubeSearchPanel';

interface SearchViewProps {
  allTracks: Track[];
  folders: Folder[];
  selectedFolderId: string;
  currentTrack: Track | null;
  isPlaying: boolean;
  introCacheSeconds?: number;
  isTrackSaved: (trackId: string) => boolean;
  getFoldersContainingTrack: (trackId: string) => string[];
  onSaveTrackToFolders: (track: Track, folderIds: string[]) => void;
  onPlayTrack: (track: Track, queue: Track[], queueName: string) => void;
  onTogglePlay: () => void;
  onOpenFolderPicker: (track: Track) => void;
  onEditTrack?: (track: Track) => void;
  soundPads: SoundPad[];
  localSizeMap?: Record<string, number>;
  onNotifyLocalSaved?: (mediaUrl: string, size: number) => void;
  onAddSoundPad: (input: AddPadInput) => { id: string } | void;
  onUpgradePadUrl?: (
    padId: string,
    nextUrl: string,
    sourceLabel?: string,
    localSizeBytes?: number
  ) => void;
  onEditSoundPad?: (pad: SoundPad) => void;
  onRemoveSoundPad: (padId: string) => void;
  onGoToSoundboard: () => void;
  ytAuthStatus?: YouTubeAuthStatus;
  ytAuthBusy?: boolean;
  onStartYtAuth?: () => void;
  onLogoutYtAuth?: () => void;
}

type MainSearchSection = 'music' | 'sounds';
type MusicTab = 'youtube' | 'local' | 'library';

export const SearchView: React.FC<SearchViewProps> = ({
  allTracks,
  folders,
  selectedFolderId,
  currentTrack,
  isPlaying,
  introCacheSeconds = 8,
  isTrackSaved,
  getFoldersContainingTrack,
  onSaveTrackToFolders,
  onPlayTrack,
  onTogglePlay,
  onOpenFolderPicker,
  onEditTrack,
  soundPads,
  localSizeMap,
  onNotifyLocalSaved,
  onAddSoundPad,
  onUpgradePadUrl,
  onEditSoundPad,
  onRemoveSoundPad,
  onGoToSoundboard,
  ytAuthStatus,
  ytAuthBusy,
  onStartYtAuth,
  onLogoutYtAuth,
}) => {
  const [section, setSection] = useState<MainSearchSection>('music');
  const [tab, setTab] = useState<MusicTab>('youtube');
  const [ytSubMode, setYtSubMode] = useState<'search' | 'url'>('search');
  const [ytSearchNotice, setYtSearchNotice] = useState<string | null>(null);

  const [urlInput, setUrlInput] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [targetFolderIds, setTargetFolderIds] = useState<string[]>(() => {
    if (selectedFolderId !== 'all') return [selectedFolderId];
    return folders[0] ? [folders[0].id] : [];
  });
  const [ytSearchHelper, setYtSearchHelper] = useState('dnd tavern ambience');
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlProgress, setUrlProgress] = useState<{
    pct: number | null;
    bytes: number;
    totalBytes?: number;
  } | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlAuthNeeded, setUrlAuthNeeded] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const localFileInputRef = useRef<HTMLInputElement | null>(null);
  const [localTitle, setLocalTitle] = useState('');
  const [localArtist, setLocalArtist] = useState('');
  const [localImporting, setLocalImporting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  const [libQuery, setLibQuery] = useState('');

  const validTargetFolderIds = useMemo(() => {
    const existing = new Set(folders.map((f) => f.id));
    return targetFolderIds.filter((id) => existing.has(id));
  }, [folders, targetFolderIds]);

  const toggleTargetFolder = (folderId: string) => {
    setTargetFolderIds((prev) =>
      prev.includes(folderId)
        ? prev.filter((id) => id !== folderId)
        : [...prev, folderId]
    );
  };

  const savedYoutubeTracks = useMemo(
    () => allTracks.filter((t) => t.source === 'youtube'),
    [allTracks]
  );

  const savedLocalTracks = useMemo(
    () => allTracks.filter((t) => t.source === 'local'),
    [allTracks]
  );

  const handleResolveAndSaveUrl = async (
    e?: React.FormEvent,
    options?: { streamOnly?: boolean }
  ) => {
    if (e) e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;

    setUrlError(null);
    setUrlAuthNeeded(false);
    setSavedNotice(null);

    const ytId = parseYouTubeId(raw);
    if (!ytId) {
      setUrlError(
        'Solo se admiten enlaces de YouTube (youtube.com/watch?v=... o youtu.be/...). Para archivos de audio, usa la pestaña Local.'
      );
      return;
    }

    setUrlLoading(true);
    setUrlProgress(options?.streamOnly ? null : { pct: 0, bytes: 0 });
    try {
      const meta = await fetchYouTubeMeta(ytId);
      const chosenNames = folders
        .filter((f) => validTargetFolderIds.includes(f.id))
        .map((f) => f.name);
      const destinationText =
        chosenNames.length > 0 ? chosenNames.join(', ') : 'Todas las canciones';

      if (options?.streamOnly) {
        const track: Track = {
          id: `yt-${ytId}`,
          title: customTitle.trim() || meta.title,
          artist: meta.author,
          source: 'youtube',
          url: `https://www.youtube.com/watch?v=${ytId}`,
          youtubeId: ytId,
          artworkUrl: meta.thumbnail,
          addedAt: Date.now(),
        };
        onSaveTrackToFolders(track, validTargetFolderIds);
        setSavedNotice(
          `"${track.title}" guardada solo como enlace online (requiere datos o Wi-Fi) en ${destinationText}`
        );
        setUrlInput('');
        setCustomTitle('');
        onPlayTrack(track, [track, ...savedYoutubeTracks], 'YouTube guardadas');
        return;
      }

      const result = await downloadYouTubeOfflineDetailed(
        ytId,
        customTitle.trim() || meta.title,
        'music',
        {
          quality: 'ultra',
          onProgress: (pct, bytes, totalBytes) => {
            setUrlProgress({ pct, bytes, totalBytes });
          },
        }
      );

      if (result.saved) {
        const offlineTrack: Track = {
          id: `yt-${ytId}`,
          title: customTitle.trim() || meta.title,
          artist: meta.author,
          source: 'local',
          url: result.saved.mediaUrl,
          youtubeId: ytId,
          duration: result.saved.duration,
          artworkUrl: meta.thumbnail,
          addedAt: Date.now(),
          localSizeBytes: result.saved.size,
        };
        onSaveTrackToFolders(offlineTrack, validTargetFolderIds);
        setSavedNotice(
          `"${offlineTrack.title}" guardada offline (${formatBytes(
            result.saved.size
          )}) en ${destinationText}`
        );
        setUrlInput('');
        setCustomTitle('');
        onPlayTrack(offlineTrack, [offlineTrack, ...savedLocalTracks], 'Música local');
        return;
      }

      setUrlError(
        result.message ||
          'No se pudo descargar el audio al dispositivo. No se guardó como enlace.'
      );
      if (result.reason === 'LOGIN_REQUIRED') {
        setUrlAuthNeeded(true);
      }
    } catch {
      setUrlError(
        'No se pudieron obtener los datos de este enlace de YouTube. Compruébalo e inténtalo de nuevo.'
      );
    } finally {
      setUrlLoading(false);
      setUrlProgress(null);
    }
  };

  const handleImportLocalMusic = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const validFiles = files.filter(isSupportedAudioFile);

    setLocalError(null);
    setLocalNotice(null);

    if (validFiles.length === 0) {
      setLocalError(
        'Formato no compatible. Elige archivos .mp3, .ogg, .wav, .m4a, .flac o .opus.'
      );
      return;
    }

    setLocalImporting(true);
    const importedTracks: Track[] = [];
    let totalBytes = 0;

    try {
      for (const file of validFiles) {
        const titleOverride =
          validFiles.length === 1 && localTitle.trim() ? localTitle.trim() : undefined;
        const saved = await saveLocalAudioFile(file, 'music', titleOverride);
        const track: Track = {
          id: `local-${saved.id}`,
          title: saved.title,
          artist: localArtist.trim() || 'Archivo local',
          source: 'local',
          url: saved.mediaUrl,
          duration: saved.duration,
          addedAt: Date.now(),
          localSizeBytes: saved.size,
        };
        onSaveTrackToFolders(track, validTargetFolderIds);
        importedTracks.push(track);
        totalBytes += saved.size;
      }

      const chosenNames = folders
        .filter((f) => validTargetFolderIds.includes(f.id))
        .map((f) => f.name);
      const destinationText =
        chosenNames.length > 0 ? chosenNames.join(', ') : 'Todas las canciones';

      setLocalNotice(
        importedTracks.length === 1
          ? `"${importedTracks[0].title}" guardada en ${destinationText} (${formatBytes(totalBytes)})`
          : `${importedTracks.length} pistas guardadas en ${destinationText} (${formatBytes(totalBytes)})`
      );
      setLocalTitle('');

      if (importedTracks.length === 1) {
        onPlayTrack(
          importedTracks[0],
          [...importedTracks, ...savedLocalTracks],
          'Música local'
        );
      }
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'No se pudieron importar los archivos locales.'
      );
    } finally {
      setLocalImporting(false);
    }
  };

  const libraryResults = useMemo(() => {
    const q = libQuery.trim().toLowerCase();
    if (!q) return allTracks;
    return allTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q)
    );
  }, [allTracks, libQuery]);

  const renderFolderTargetPicker = () => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#9DA7B8]">
          Destino al añadir ({validTargetFolderIds.length}{' '}
          {validTargetFolderIds.length === 1 ? 'carpeta' : 'carpetas'})
        </span>
        {folders.length > 0 && (
          <div className="flex items-center gap-3 text-xs">
            {validTargetFolderIds.length < folders.length ? (
              <button
                type="button"
                onClick={() => setTargetFolderIds(folders.map((f) => f.id))}
                className="text-accent-light hover:underline"
              >
                Marcar todas
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setTargetFolderIds([])}
                className="text-[#8B95A6] hover:text-[#EDF1F5]"
              >
                Desmarcar
              </button>
            )}
          </div>
        )}
      </div>

      {folders.length === 0 ? (
        <p className="text-xs text-[#8B95A6] py-1">
          No hay carpetas creadas todavía. Se guardará en la vista general.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {folders.map((folder) => {
            const selected = validTargetFolderIds.includes(folder.id);
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => toggleTargetFolder(folder.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-2 transition ${
                  selected
                    ? 'border-accent bg-accent/15 text-accent-light'
                    : 'border-white/[0.08] bg-canvas/70 text-[#B8C2D1] hover:border-white/20 hover:text-[#EDF1F5]'
                }`}
              >
                <FolderIcon name={folder.icon} className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[140px]">{folder.name}</span>
                {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderTrackRow = (track: Track, list: Track[], listName: string) => {
    const isCurrent = currentTrack?.id === track.id;
    const saved = isTrackSaved(track.id);
    const folderCount = getFoldersContainingTrack(track.id).length;

    return (
      <div
        key={track.id}
        className={`flex items-center gap-3 px-3 py-2.5 min-h-[62px] border-b border-white/[0.06] last:border-b-0 transition ${
          isCurrent ? 'bg-accent/10' : 'hover:bg-white/[0.03]'
        }`}
      >
        <button
          type="button"
          onClick={() =>
            isCurrent ? onTogglePlay() : onPlayTrack(track, list, listName)
          }
          className="flex-1 min-w-0 flex items-center gap-3 text-left min-h-[44px]"
        >
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 overflow-hidden border transition ${
              isCurrent
                ? 'bg-accent text-accent-contrast border-accent'
                : 'bg-elevated text-[#D1DAE6] border-white/[0.08]'
            }`}
          >
            {isCurrent && isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div
              className={`text-sm font-medium truncate ${
                isCurrent ? 'text-accent-light' : 'text-[#EDF1F5]'
              }`}
            >
              {track.title}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#8B95A6] truncate mt-0.5">
              <span className="truncate">{track.artist}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">
                {track.source === 'youtube' ? 'YouTube' : 'Archivo local'}
              </span>
              {track.localSizeBytes ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular shrink-0 text-accent-light/90">
                    {formatBytes(track.localSizeBytes)}
                  </span>
                </>
              ) : null}
              {track.duration ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular shrink-0">
                    {formatDuration(track.duration)}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {saved && onEditTrack && (
            <button
              type="button"
              onClick={() => onEditTrack(track)}
              aria-label="Editar canción"
              title="Editar nombre, recorte, bucle e icono"
              className="min-w-[40px] min-h-[42px] flex items-center justify-center rounded-lg text-[#8B95A6] hover:text-accent-light hover:bg-white/[0.05] transition"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenFolderPicker(track)}
            aria-label="Elegir carpetas"
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition ${
              saved
                ? 'border-accent/45 bg-accent/12 text-accent-light'
                : 'border-white/[0.1] bg-elevated text-[#EDF1F5] hover:border-accent/60 hover:text-accent-light'
            }`}
          >
            {saved ? <Check className="w-3.5 h-3.5" /> : <FolderPlus className="w-3.5 h-3.5" />}
            <span>
              {folderCount > 0
                ? `${folderCount} ${folderCount === 1 ? 'carpeta' : 'carpetas'}`
                : saved
                ? 'Guardada'
                : 'Guardar'}
            </span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Studio header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDF1F5]">
            Añadir audio
          </h2>
          <p className="text-sm text-[#8B95A6] mt-1">
            Importa música y efectos únicamente desde YouTube o desde tu dispositivo.
          </p>
        </div>

        {/* Underline section toggle */}
        <div className="flex items-center gap-5 border-b border-white/[0.08] sm:border-b-0 shrink-0">
          <button
            type="button"
            onClick={() => setSection('music')}
            className={`pb-2.5 sm:pb-1.5 text-sm font-medium inline-flex items-center gap-2 border-b-2 transition ${
              section === 'music'
                ? 'border-accent text-[#EDF1F5]'
                : 'border-transparent text-[#8B95A6] hover:text-[#EDF1F5]'
            }`}
          >
            <Music className="w-4 h-4 shrink-0" />
            <span>Música</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('sounds')}
            className={`pb-2.5 sm:pb-1.5 text-sm font-medium inline-flex items-center gap-2 border-b-2 transition ${
              section === 'sounds'
                ? 'border-accent text-[#EDF1F5]'
                : 'border-transparent text-[#8B95A6] hover:text-[#EDF1F5]'
            }`}
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>Sonidos</span>
          </button>
        </div>
      </div>

      {section === 'sounds' ? (
        <SoundFinderPanel
          pads={soundPads}
          localSizeMap={localSizeMap}
          onNotifyLocalSaved={onNotifyLocalSaved}
          onAddPad={onAddSoundPad}
          onUpgradePadUrl={onUpgradePadUrl}
          onEditPad={onEditSoundPad}
          onRemovePad={onRemoveSoundPad}
          onGoToSoundboard={onGoToSoundboard}
          ytAuthStatus={ytAuthStatus}
          ytAuthBusy={ytAuthBusy}
          onStartYtAuth={onStartYtAuth}
          onLogoutYtAuth={onLogoutYtAuth}
        />
      ) : (
        <div className="space-y-5">
          {/* Music source selector */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-surface border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setTab('youtube')}
              className={`min-h-[42px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                tab === 'youtube'
                  ? 'bg-accent text-accent-contrast font-semibold'
                  : 'text-[#A8B2C1] hover:text-[#EDF1F5]'
              }`}
            >
              <Youtube className="w-4 h-4 shrink-0" />
              <span>YouTube</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('local')}
              className={`min-h-[42px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                tab === 'local'
                  ? 'bg-accent text-accent-contrast font-semibold'
                  : 'text-[#A8B2C1] hover:text-[#EDF1F5]'
              }`}
            >
              <HardDriveUpload className="w-4 h-4 shrink-0" />
              <span>Local</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('library')}
              className={`min-h-[42px] px-2.5 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                tab === 'library'
                  ? 'bg-accent text-accent-contrast font-semibold'
                  : 'text-[#A8B2C1] hover:text-[#EDF1F5]'
              }`}
            >
              <Search className="w-4 h-4 shrink-0" />
              <span>Guardadas</span>
            </button>
          </div>

          {tab === 'youtube' && (
            <div className="space-y-5">
              {/* Target folders bar */}
              <div className="pb-4 border-b border-white/[0.07]">
                {renderFolderTargetPicker()}
              </div>

              {/* Search vs paste URL switch */}
              <div className="flex items-center gap-5 border-b border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setYtSubMode('search')}
                  className={`pb-2.5 text-xs sm:text-sm font-medium inline-flex items-center gap-2 border-b-2 transition ${
                    ytSubMode === 'search'
                      ? 'border-accent text-accent-light'
                      : 'border-transparent text-[#8B95A6] hover:text-[#EDF1F5]'
                  }`}
                >
                  <Youtube className="w-4 h-4" />
                  <span>Buscar en YouTube</span>
                </button>
                <button
                  type="button"
                  onClick={() => setYtSubMode('url')}
                  className={`pb-2.5 text-xs sm:text-sm font-medium inline-flex items-center gap-2 border-b-2 transition ${
                    ytSubMode === 'url'
                      ? 'border-accent text-accent-light'
                      : 'border-transparent text-[#8B95A6] hover:text-[#EDF1F5]'
                  }`}
                >
                  <Link2 className="w-4 h-4" />
                  <span>Pegar enlace de YouTube</span>
                </button>
              </div>

              {ytSubMode === 'search' ? (
                <div className="space-y-4">
                  {ytSearchNotice && (
                    <div className="rounded-lg border border-accent/35 bg-accent/10 px-3.5 py-2.5 text-xs text-accent-light flex items-center gap-2">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{ytSearchNotice}</span>
                    </div>
                  )}

                  <YouTubeSearchPanel
                    kind="music"
                    targetFolderIds={validTargetFolderIds}
                    introCacheSeconds={introCacheSeconds}
                    isTrackSaved={isTrackSaved}
                    onSaveTrackToFolders={onSaveTrackToFolders}
                    onPlayTrack={onPlayTrack}
                    onFeedback={(msg) => {
                      setYtSearchNotice(msg);
                      window.setTimeout(() => setYtSearchNotice(null), 4500);
                    }}
                    ytAuthStatus={ytAuthStatus}
                    ytAuthBusy={ytAuthBusy}
                    onStartYtAuth={onStartYtAuth}
                    onLogoutYtAuth={onLogoutYtAuth}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleResolveAndSaveUrl}
                    className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-medium text-[#9DA7B8] mb-1.5">
                        Enlace de YouTube
                      </label>
                      <div className="relative">
                        <Link2 className="w-4 h-4 text-[#7E8899] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder="https://www.youtube.com/watch?v=... o youtu.be/..."
                          className="w-full min-h-[46px] pl-10 pr-3 rounded-xl bg-canvas border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#9DA7B8] mb-1.5">
                        Título personalizado (opcional)
                      </label>
                      <input
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder="Ej. Emboscada en el paso norte"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-canvas border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
                      />
                    </div>

                    {(urlAuthNeeded || Boolean(ytAuthStatus?.pending)) && (
                      <YouTubeAuthBanner
                        ytAuthStatus={ytAuthStatus}
                        ytAuthBusy={ytAuthBusy}
                        onStartYtAuth={onStartYtAuth}
                        onLogoutYtAuth={onLogoutYtAuth}
                        highlighted={urlAuthNeeded}
                        reasonMessage={urlError || undefined}
                        onRetry={
                          ytAuthStatus?.authenticated && urlInput.trim()
                            ? () => handleResolveAndSaveUrl()
                            : undefined
                        }
                        onDismiss={
                          urlAuthNeeded && !ytAuthStatus?.pending
                            ? () => setUrlAuthNeeded(false)
                            : undefined
                        }
                      />
                    )}

                    {urlProgress && (
                      <div className="space-y-1.5">
                        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-accent transition-all duration-150"
                            style={{
                              width: `${
                                urlProgress.pct !== null && urlProgress.pct > 0
                                  ? Math.min(100, urlProgress.pct)
                                  : 18
                              }%`,
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#8B95A6]">
                          <span>
                            {urlProgress.pct !== null && urlProgress.pct > 0
                              ? `Descargando offline (${urlProgress.pct}%)`
                              : 'Compactando en tu dispositivo...'}
                          </span>
                          <span>
                            {urlProgress.bytes > 0
                              ? urlProgress.totalBytes
                                ? `${formatBytes(urlProgress.bytes)} / ${formatBytes(urlProgress.totalBytes)}`
                                : formatBytes(urlProgress.bytes)
                              : 'Opus mono ultra-ligero'}
                          </span>
                        </div>
                      </div>
                    )}

                    {urlError && !urlAuthNeeded && (
                      <p className="text-xs text-rose-400">{urlError}</p>
                    )}
                    {savedNotice && (
                      <p className="text-xs text-accent-light flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{savedNotice}</span>
                      </p>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2">
                      <button
                        type="submit"
                        disabled={urlLoading}
                        className="flex-1 min-h-[46px] rounded-xl bg-accent text-accent-contrast text-sm font-semibold hover:bg-accent-light disabled:opacity-60 transition flex items-center justify-center gap-2"
                      >
                        {urlLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <span>Descargar offline</span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={urlLoading || !urlInput.trim()}
                        onClick={() => handleResolveAndSaveUrl(undefined, { streamOnly: true })}
                        className="min-h-[46px] px-4 rounded-xl border border-white/[0.1] bg-elevated text-xs font-medium text-[#9DA7B8] hover:text-[#EDF1F5] hover:border-white/20 disabled:opacity-50 transition"
                      >
                        Solo enlace online
                      </button>
                    </div>
                  </form>

                  <div className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-3 h-fit">
                    <h3 className="text-sm font-semibold text-[#EDF1F5]">
                      Buscar directamente en YouTube
                    </h3>
                    <p className="text-xs text-[#8B95A6] leading-relaxed">
                      Si prefieres explorar en YouTube en otra pestaña, copia el enlace del vídeo y pégalo aquí.
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={ytSearchHelper}
                        onChange={(e) => setYtSearchHelper(e.target.value)}
                        placeholder="Ej. dnd boss battle music"
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-canvas border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
                      />
                      <a
                        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                          ytSearchHelper || 'dnd music'
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3.5 rounded-xl border border-white/[0.12] bg-elevated text-xs font-medium text-[#EDF1F5] hover:border-accent/60 inline-flex items-center gap-1.5 shrink-0 transition"
                      >
                        <span>Abrir</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {savedYoutubeTracks.length > 0 && (
                <div className="pt-2 space-y-2">
                  <div className="text-xs font-medium text-[#9DA7B8]">
                    Pistas de YouTube guardadas ({savedYoutubeTracks.length})
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-surface overflow-hidden">
                    {savedYoutubeTracks.map((track) =>
                      renderTrackRow(track, savedYoutubeTracks, 'YouTube guardadas')
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'local' && (
            <div className="space-y-5">
              <div className="pb-4 border-b border-white/[0.07]">
                {renderFolderTargetPicker()}
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#9DA7B8] mb-1.5">
                      Título personalizado (opcional con 1 pista)
                    </label>
                    <input
                      type="text"
                      value={localTitle}
                      onChange={(e) => setLocalTitle(e.target.value)}
                      placeholder="Ej. Música de posada"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-canvas border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#9DA7B8] mb-1.5">
                      Autor o etiqueta (opcional)
                    </label>
                    <input
                      type="text"
                      value={localArtist}
                      onChange={(e) => setLocalArtist(e.target.value)}
                      placeholder="Ej. Banda sonora campaña"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-canvas border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <input
                  ref={localFileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.ogg,.oga,.wav,.m4a,.flac,.aac,.opus"
                  multiple
                  onChange={(e) => {
                    handleImportLocalMusic(e.target.files);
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
                    handleImportLocalMusic(e.dataTransfer.files);
                  }}
                  className="w-full min-h-[140px] rounded-xl border border-dashed border-accent/45 bg-canvas/55 hover:bg-accent/8 hover:border-accent px-4 py-6 flex flex-col items-center justify-center gap-2 text-center transition"
                >
                  {localImporting ? (
                    <>
                      <Loader2 className="w-6 h-6 animate-spin text-accent" />
                      <span className="text-sm text-[#EDF1F5]">
                        Guardando archivos en tu dispositivo...
                      </span>
                    </>
                  ) : (
                    <>
                      <HardDriveUpload className="w-6 h-6 text-accent" />
                      <div className="text-sm font-semibold text-[#EDF1F5]">
                        Seleccionar o arrastrar archivos de audio
                      </div>
                      <div className="text-xs text-[#8B95A6]">
                        MP3 · OGG · WAV · M4A · FLAC · OPUS — Arranque instantáneo offline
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

              {savedLocalTracks.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#9DA7B8]">
                    Archivos locales guardados ({savedLocalTracks.length})
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-surface overflow-hidden">
                    {savedLocalTracks.map((track) =>
                      renderTrackRow(track, savedLocalTracks, 'Música local')
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'library' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-[#7E8899] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={libQuery}
                  onChange={(e) => setLibQuery(e.target.value)}
                  placeholder="Filtrar tus pistas de YouTube y archivos locales..."
                  className="w-full min-h-[46px] pl-10 pr-3 rounded-xl bg-surface border border-white/[0.08] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
                />
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-surface overflow-hidden">
                {libraryResults.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#8B95A6]">
                    No hay canciones guardadas que coincidan.
                  </p>
                ) : (
                  libraryResults.map((track) =>
                    renderTrackRow(track, libraryResults, 'Biblioteca guardada')
                  )
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
