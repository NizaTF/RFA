import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Download,
  FolderCheck,
  FolderPlus,
  ListEnd,
  Loader2,
  MoreVertical,
  Music2,
  Package,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  Search,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import studioBannerUrl from '../assets/images/rfa_studio_banner_1798421627713.jpg';
import { formatDuration } from '../services/freeMusicApi';
import { formatBytes } from '../services/localMedia';
import { Folder, FolderIconName, PreloadedTrackState, Track } from '../types/audio';
import { FolderIcon } from './FolderIcon';
import { FolderIconGallery } from './FolderIconGallery';

interface LibraryViewProps {
  folders: Folder[];
  selectedFolderId: string;
  onSelectFolder: (folderId: string) => void;
  activeFolder: Folder | null;
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  getFoldersContainingTrack: (trackId: string) => string[];
  onPlayTrack: (track: Track, queue: Track[], queueName: string) => void;
  onTogglePlay: () => void;
  onCreateFolder: (name: string, icon: FolderIconName) => void;
  onUpdateFolder: (
    folderId: string,
    updates: { name?: string; icon?: FolderIconName }
  ) => void;
  onDeleteFolder: (folderId: string) => void;
  onOpenFolderPicker: (track: Track) => void;
  onEditTrack?: (track: Track) => void;
  preloadedTrack?: PreloadedTrackState | null;
  onPreloadTrack?: (track: Track) => void;
  downloadingTrackIds?: Record<
    string,
    { pct: number | null; bytes: number; totalBytes?: number }
  >;
  localSizeMap?: Record<string, number>;
  onDownloadTrackOffline?: (track: Track) => void;
  onRemoveTrackFromFolder: (trackId: string, folderId: string) => void;
  onMoveTrack: (folderId: string, trackId: string, dir: 'up' | 'down') => void;
  onExportPlaylist: (folderId: string) => string;
  onExportBackup: () => string;
  onExportFullArchive: () => Promise<{ ok: boolean; message: string }>;
  onImportArchiveFile: (file: File) => Promise<{ ok: boolean; message: string }>;
  onResetStarter: () => void;
  onGoToSearch: () => void;
}

function sourceLabel(source: Track['source']): string {
  return source === 'youtube' ? 'YouTube' : 'Archivo local';
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  folders,
  selectedFolderId,
  onSelectFolder,
  activeFolder,
  tracks,
  currentTrack,
  isPlaying,
  getFoldersContainingTrack,
  onPlayTrack,
  onTogglePlay,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onOpenFolderPicker,
  onEditTrack,
  preloadedTrack = null,
  onPreloadTrack,
  downloadingTrackIds = {},
  localSizeMap = {},
  onDownloadTrackOffline,
  onRemoveTrackFromFolder,
  onMoveTrack,
  onExportPlaylist,
  onExportBackup,
  onExportFullArchive,
  onImportArchiveFile,
  onResetStarter,
  onGoToSearch,
}) => {
  const [filterText, setFilterText] = useState('');
  const [reorderMode, setReorderMode] = useState(false);

  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState<FolderIconName>('sword');

  const [showEditFolderModal, setShowEditFolderModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState<FolderIconName>('music');

  const [showFolderOptions, setShowFolderOptions] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredTracks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q)
    );
  }, [filterText, tracks]);

  const queueTitle = activeFolder ? activeFolder.name : 'Todas las pistas';

  const showNotice = (ok: boolean, text: string) => {
    setBackupNotice({ ok, text });
    window.setTimeout(() => setBackupNotice(null), 3200);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateFolder(newName.trim(), newIcon);
    setNewName('');
    setNewIcon('sword');
    setShowNewFolderModal(false);
  };

  const openEditFolder = () => {
    if (!activeFolder) return;
    setEditName(activeFolder.name);
    setEditIcon(activeFolder.icon);
    setShowEditFolderModal(true);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFolder || !editName.trim()) return;
    onUpdateFolder(activeFolder.id, { name: editName.trim(), icon: editIcon });
    setShowEditFolderModal(false);
  };

  const triggerDownload = (json: string, filename: string) => {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPlaylist = () => {
    const json = onExportPlaylist(selectedFolderId);
    const slug = queueTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '');
    triggerDownload(json, `rfa-lista-${slug || 'escena'}.json`);
    showNotice(true, `Lista "${queueTitle}" exportada`);
  };

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    triggerDownload(json, `rfa-biblioteca-${new Date().toISOString().slice(0, 10)}.json`);
    showNotice(true, 'Biblioteca completa exportada');
  };

  const handleDownloadFullArchive = async () => {
    const res = await onExportFullArchive();
    showNotice(res.ok, res.message);
    if (res.ok) setShowFolderOptions(false);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await onImportArchiveFile(file);
    showNotice(res.ok, res.message);
    if (res.ok) setShowFolderOptions(false);
  };

  return (
    <div className="space-y-6">
      {/* Tactile Scene Folder Tile Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-[#6E7889]">
            Carpetas de escena
          </span>
          <button
            type="button"
            onClick={() => setShowNewFolderModal(true)}
            className="text-xs font-medium text-accent-light hover:underline inline-flex items-center gap-1"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Nueva carpeta</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
          <button
            type="button"
            onClick={() => onSelectFolder('all')}
            className={`min-h-[60px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition ${
              selectedFolderId === 'all'
                ? 'border-accent bg-accent/12 text-[#EDF1F5]'
                : 'border-white/[0.08] bg-surface text-[#B8C2D1] hover:border-white/20 hover:bg-elevated'
            }`}
          >
            <span
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                selectedFolderId === 'all'
                  ? 'bg-accent text-accent-contrast'
                  : 'bg-elevated text-[#8B95A6]'
              }`}
            >
              <Music2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">Todas</div>
              <div className="text-[11px] font-mono-tabular text-[#8B95A6]">
                {selectedFolderId === 'all' ? `${tracks.length} pistas` : 'Biblioteca'}
              </div>
            </div>
          </button>

          {folders.map((folder) => {
            const active = selectedFolderId === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => onSelectFolder(folder.id)}
                className={`min-h-[60px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition ${
                  active
                    ? 'border-accent bg-accent/12 text-[#EDF1F5]'
                    : 'border-white/[0.08] bg-surface text-[#B8C2D1] hover:border-white/20 hover:bg-elevated'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    active
                      ? 'bg-accent text-accent-contrast'
                      : 'bg-elevated text-accent-light/85'
                  }`}
                >
                  <FolderIcon name={folder.icon} className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{folder.name}</div>
                  <div className="text-[11px] font-mono-tabular text-[#8B95A6]">
                    {folder.trackIds.length}{' '}
                    {folder.trackIds.length === 1 ? 'pista' : 'pistas'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Scene Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="min-w-0 flex items-center gap-3.5">
          {activeFolder && (
            <span className="w-12 h-12 rounded-xl bg-surface border border-white/[0.1] text-accent-light flex items-center justify-center shrink-0">
              <FolderIcon name={activeFolder.icon} className="w-6 h-6" />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDF1F5] truncate">
              {queueTitle}
            </h1>
            <p className="text-xs text-[#8B95A6] mt-1 font-mono-tabular">
              {tracks.length} {tracks.length === 1 ? 'pista' : 'pistas'} · YouTube y local
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayTrack(tracks[0], tracks, queueTitle)}
              className="min-h-[42px] px-4 rounded-xl bg-accent text-accent-contrast text-xs font-semibold inline-flex items-center gap-2 hover:bg-accent-light active:scale-[0.98] transition whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Reproducir</span>
            </button>
          )}

          {activeFolder && tracks.length > 1 && !filterText && (
            <button
              type="button"
              onClick={() => setReorderMode((v) => !v)}
              aria-label="Ordenar canciones"
              className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition ${
                reorderMode
                  ? 'border-accent bg-accent/15 text-accent-light'
                  : 'border-white/[0.09] bg-surface text-[#A8B2C1] hover:text-[#EDF1F5] hover:bg-elevated'
              }`}
            >
              <ArrowUpDown className="w-4 h-4" />
              <span className="hidden sm:inline">Ordenar</span>
            </button>
          )}

          {activeFolder && (
            <button
              type="button"
              onClick={openEditFolder}
              aria-label="Personalizar carpeta"
              title="Personalizar nombre e icono"
              className="min-w-[42px] min-h-[42px] rounded-xl border border-white/[0.09] bg-surface text-[#A8B2C1] hover:text-accent-light hover:bg-elevated flex items-center justify-center transition"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowFolderOptions(true)}
            aria-label="Opciones e importación"
            title="Exportar / Importar .rfa y opciones"
            className="min-w-[42px] min-h-[42px] rounded-xl border border-white/[0.09] bg-surface text-[#A8B2C1] hover:text-[#EDF1F5] hover:bg-elevated flex items-center justify-center transition"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>
      </div>

      {backupNotice && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
            backupNotice.ok
              ? 'border-accent/40 bg-accent/12 text-accent-light'
              : 'border-rose-500/40 bg-rose-500/12 text-rose-200'
          }`}
        >
          {backupNotice.text}
        </div>
      )}

      {/* Inline filter */}
      {tracks.length > 3 && (
        <div className="relative">
          <Search className="w-4 h-4 text-[#7E8899] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filtrar canciones en esta escena..."
            className="w-full min-h-[42px] pl-10 pr-9 rounded-xl bg-surface border border-white/[0.08] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent/60"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              aria-label="Limpiar filtro"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] flex items-center justify-center text-[#8B95A6]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Empty State Hero Banner or Open Studio Table */}
      {filteredTracks.length === 0 ? (
        <div className="relative rounded-2xl overflow-hidden border border-white/[0.09] min-h-[240px] flex items-center">
          <img
            src={studioBannerUrl}
            alt="Consola de mezcla de estudio"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0D12] via-[#0A0D12]/88 to-[#0A0D12]/35" />
          <div className="relative z-10 p-6 sm:p-8 max-w-lg space-y-3.5">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#EDF1F5]">
              {tracks.length === 0
                ? 'Esta escena aún no tiene pistas'
                : 'Ninguna pista coincide con el filtro'}
            </h2>
            <p className="text-sm text-[#B8C2D1] leading-relaxed">
              {tracks.length === 0
                ? 'Busca música directamente en YouTube, pega un enlace o importa tus propios archivos locales para reproducir al instante sin conexión.'
                : 'Prueba con otro término de búsqueda o limpia el filtro.'}
            </p>
            {tracks.length === 0 && (
              <div className="pt-1 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onGoToSearch}
                  className="min-h-[42px] px-4 rounded-xl bg-accent text-accent-contrast text-xs font-semibold inline-flex items-center gap-2 hover:bg-accent-light transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Añadir desde YouTube o local</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="border-t border-white/[0.08]">
          {/* Subtle Desktop Table Header */}
          <div className="hidden sm:grid sm:grid-cols-[32px_40px_1fr_auto] items-center gap-3 px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-[#6E7889] border-b border-white/[0.06]">
            <span className="text-center">#</span>
            <span />
            <span>Pista</span>
            <span className="pr-2">Acciones</span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {filteredTracks.map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              const folderCount = getFoldersContainingTrack(track.id).length;
              const localBytes =
                (track.localSizeBytes && track.localSizeBytes > 0
                  ? track.localSizeBytes
                  : localSizeMap[track.url]) || 0;
              const dlState = downloadingTrackIds[track.id];

              return (
                <div
                  key={track.id}
                  className={`transition ${
                    isCurrent ? 'bg-accent/[0.09]' : 'hover:bg-white/[0.025]'
                  }`}
                >
                  <div className="flex sm:grid sm:grid-cols-[32px_40px_1fr_auto] items-center gap-2.5 sm:gap-3 px-2 sm:px-3 py-2.5 min-h-[62px]">
                    <span className="hidden sm:block text-center text-xs font-mono-tabular text-[#6E7889]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        isCurrent
                          ? onTogglePlay()
                          : onPlayTrack(track, filteredTracks, queueTitle)
                      }
                      aria-label={isCurrent && isPlaying ? 'Pausar' : 'Reproducir'}
                      className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border transition ${
                        isCurrent
                          ? 'bg-accent text-accent-contrast border-accent'
                          : 'bg-elevated text-[#D1DAE6] border-white/[0.08] hover:border-accent/50'
                      }`}
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : track.icon && !isCurrent ? (
                        <FolderIcon name={track.icon} className="w-4 h-4 text-accent-light" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        isCurrent
                          ? onTogglePlay()
                          : onPlayTrack(track, filteredTracks, queueTitle)
                      }
                      className="flex-1 min-w-0 text-left py-0.5"
                    >
                      <div
                        className={`text-sm font-medium truncate flex items-center gap-1.5 ${
                          isCurrent ? 'text-accent-light' : 'text-[#EDF1F5]'
                        }`}
                      >
                        <span className="truncate">{track.title}</span>
                        {track.loop && (
                          <Repeat
                            className="w-3 h-3 text-accent-light shrink-0"
                            aria-label="Bucle individual activo"
                          />
                        )}
                        {track.trimStart || track.trimEnd ? (
                          <Scissors
                            className="w-3 h-3 text-[#8B95A6] shrink-0"
                            aria-label="Recorte activo"
                          />
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-[#8B95A6] truncate mt-0.5">
                        <span className="truncate">{track.artist}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{sourceLabel(track.source)}</span>
                        {track.duration ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular shrink-0">
                              {formatDuration(track.duration)}
                            </span>
                          </>
                        ) : null}
                        {localBytes > 0 ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-accent-light/90 shrink-0">
                              {formatBytes(localBytes)}
                            </span>
                          </>
                        ) : null}
                        {track.playbackRate && track.playbackRate !== 1 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-accent-light shrink-0">
                              {track.playbackRate}x
                            </span>
                          </>
                        )}
                      </div>
                      {track.notes && (
                        <div className="text-[11px] text-[#6E7889] truncate mt-0.5">
                          {track.notes}
                        </div>
                      )}
                    </button>

                    <div className="flex items-center shrink-0">
                      {activeFolder && !filterText && reorderMode ? (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveTrack(activeFolder.id, track.id, 'up')}
                            aria-label="Subir"
                            className="min-w-[38px] min-h-[40px] flex items-center justify-center rounded-lg text-[#D1DAE6] hover:text-accent-light disabled:opacity-25"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === filteredTracks.length - 1}
                            onClick={() => onMoveTrack(activeFolder.id, track.id, 'down')}
                            aria-label="Bajar"
                            className="min-w-[38px] min-h-[40px] flex items-center justify-center rounded-lg text-[#D1DAE6] hover:text-accent-light disabled:opacity-25"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          {onPreloadTrack && !isCurrent && (
                            <button
                              type="button"
                              onClick={() => onPreloadTrack(track)}
                              aria-label="Precargar para reproducir sin esperar"
                              title="Precargar mientras suena la pista actual"
                              className={`min-w-[36px] min-h-[38px] flex items-center justify-center rounded-lg transition ${
                                preloadedTrack?.track.id === track.id
                                  ? preloadedTrack.status === 'ready'
                                    ? 'text-emerald-300 bg-emerald-500/15'
                                    : preloadedTrack.status === 'loading'
                                    ? 'text-accent-light bg-accent/15'
                                    : 'text-rose-300 bg-rose-500/10'
                                  : 'text-[#8B95A6] hover:text-accent-light hover:bg-white/[0.05]'
                              }`}
                            >
                              {preloadedTrack?.track.id === track.id &&
                              preloadedTrack.status === 'loading' ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : preloadedTrack?.track.id === track.id &&
                                preloadedTrack.status === 'ready' ? (
                                <Check className="w-4 h-4" />
                              ) : (
                                <ListEnd className="w-4 h-4" />
                              )}
                            </button>
                          )}

                          {onDownloadTrackOffline &&
                            track.source === 'youtube' &&
                            Boolean(track.youtubeId) && (
                              <button
                                type="button"
                                disabled={Boolean(downloadingTrackIds[track.id])}
                                onClick={() => onDownloadTrackOffline(track)}
                                aria-label="Descargar ligero offline"
                                title="Descargar versión ultraligera en el dispositivo"
                                className="min-w-[36px] min-h-[38px] flex items-center justify-center rounded-lg text-[#8B95A6] hover:text-accent-light hover:bg-white/[0.05] disabled:opacity-70 transition"
                              >
                                {downloadingTrackIds[track.id] ? (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-mono-tabular text-accent-light">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    {downloadingTrackIds[track.id].pct !== null &&
                                    downloadingTrackIds[track.id].pct! > 0
                                      ? `${downloadingTrackIds[track.id].pct}`
                                      : ''}
                                  </span>
                                ) : (
                                  <Download className="w-4 h-4" />
                                )}
                              </button>
                            )}

                          {onEditTrack && (
                            <button
                              type="button"
                              onClick={() => onEditTrack(track)}
                              aria-label="Editar canción"
                              title="Editar nombre, ondas, recorte, bucle e icono"
                              className="min-w-[36px] min-h-[38px] flex items-center justify-center rounded-lg text-[#8B95A6] hover:text-accent-light hover:bg-white/[0.05] transition"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onOpenFolderPicker(track)}
                            aria-label="Modificar carpetas"
                            title="Asignar a múltiples carpetas"
                            className={`min-w-[36px] min-h-[38px] px-1.5 flex items-center justify-center gap-1 rounded-lg transition ${
                              folderCount > 1
                                ? 'text-accent-light bg-accent/12 hover:bg-accent/20'
                                : 'text-[#8B95A6] hover:text-accent-light hover:bg-white/[0.05]'
                            }`}
                          >
                            <FolderCheck className="w-4 h-4" />
                            {folderCount > 0 && (
                              <span className="text-[11px] font-mono-tabular">
                                {folderCount}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onRemoveTrackFromFolder(
                                track.id,
                                activeFolder ? activeFolder.id : 'all'
                              )
                            }
                            aria-label={
                              activeFolder
                                ? `Quitar de ${activeFolder.name}`
                                : 'Eliminar canción'
                            }
                            className="min-w-[36px] min-h-[38px] flex items-center justify-center rounded-lg text-[#8B95A6] hover:text-rose-400 hover:bg-white/[0.05] transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {dlState && (
                    <div className="px-3 pb-2.5 space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        {dlState.pct !== null && dlState.pct > 0 ? (
                          <div
                            className="h-full bg-accent transition-all duration-150"
                            style={{ width: `${Math.min(100, dlState.pct)}%` }}
                          />
                        ) : (
                          <div className="h-full w-2/5 bg-accent/80 rounded-full" />
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#8B95A6]">
                        <span>
                          {dlState.pct !== null && dlState.pct > 0
                            ? `Descargando (${dlState.pct}%)`
                            : 'Compactando al mínimo tamaño...'}
                        </span>
                        <span>
                          {dlState.bytes > 0
                            ? dlState.totalBytes
                              ? `${formatBytes(dlState.bytes)} / ${formatBytes(dlState.totalBytes)}`
                              : formatBytes(dlState.bytes)
                            : 'Audio ultra-ligero'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create Folder Modal */}
      {showNewFolderModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setShowNewFolderModal(false)}
        >
          <form
            onSubmit={handleCreateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-white/10 bg-surface p-5 pb-safe space-y-4 shadow-2xl max-h-[88dvh] flex flex-col"
          >
            <div className="flex items-center justify-between shrink-0">
              <h3 className="font-display text-lg font-semibold text-[#EDF1F5]">
                Nueva carpeta
              </h3>
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                aria-label="Cerrar"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#8B95A6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="shrink-0">
              <label className="block text-xs text-[#8B95A6] mb-1.5">
                Nombre de la escena o carpeta
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Jefe final, Bosque encantado, Ciudad"
                autoFocus
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-canvas border border-white/15 text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
              />
            </div>

            <FolderIconGallery value={newIcon} onChange={setNewIcon} />

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-contrast text-sm font-semibold hover:bg-accent-light transition shrink-0"
            >
              Crear carpeta
            </button>
          </form>
        </div>
      )}

      {/* Edit Folder Modal */}
      {showEditFolderModal && activeFolder && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setShowEditFolderModal(false)}
        >
          <form
            onSubmit={handleEditSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-white/10 bg-surface p-5 pb-safe space-y-4 shadow-2xl max-h-[88dvh] flex flex-col"
          >
            <div className="flex items-center justify-between shrink-0">
              <h3 className="font-display text-lg font-semibold text-[#EDF1F5]">
                Personalizar carpeta
              </h3>
              <button
                type="button"
                onClick={() => setShowEditFolderModal(false)}
                aria-label="Cerrar"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#8B95A6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="shrink-0 flex items-center gap-2.5">
              <span className="w-11 h-11 rounded-xl bg-canvas border border-accent/40 text-accent-light flex items-center justify-center shrink-0">
                <FolderIcon name={editIcon} className="w-5 h-5" />
              </span>
              <div className="flex-1 min-w-0">
                <label className="block text-xs text-[#8B95A6] mb-1">
                  Nombre de la carpeta
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  autoFocus
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-canvas border border-white/15 text-sm text-[#EDF1F5] focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <FolderIconGallery value={editIcon} onChange={setEditIcon} />

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-accent text-accent-contrast text-sm font-semibold hover:bg-accent-light transition shrink-0"
            >
              Guardar cambios
            </button>
          </form>
        </div>
      )}

      {/* Folder Options / Import-Export Modal */}
      {showFolderOptions && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setShowFolderOptions(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-white/10 bg-surface p-5 pb-safe space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#EDF1F5]">
                Listas y opciones
              </h3>
              <button
                type="button"
                onClick={() => setShowFolderOptions(false)}
                aria-label="Cerrar"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#8B95A6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeFolder && (
              <div className="space-y-2 pb-2 border-b border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    setShowFolderOptions(false);
                    openEditFolder();
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-elevated text-sm text-[#EDF1F5] flex items-center gap-3 hover:bg-white/10"
                >
                  <Pencil className="w-4 h-4 text-accent" />
                  <span>Personalizar icono y nombre</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onDeleteFolder(activeFolder.id);
                    setShowFolderOptions(false);
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-elevated text-sm text-rose-400 flex items-center gap-3 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Eliminar "{activeFolder.name}"</span>
                </button>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs text-[#8B95A6]">Exportar e importar (.rfa y .json)</p>

              <button
                type="button"
                onClick={handleDownloadFullArchive}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-accent/15 border border-accent/40 text-sm font-semibold text-accent-light flex items-center gap-3 hover:bg-accent/25"
              >
                <Package className="w-4 h-4 shrink-0" />
                <span>Exportar todo (.rfa: carpetas, soundboard y audios)</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPlaylist}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-elevated text-sm text-[#EDF1F5] flex items-center gap-3 hover:bg-white/10"
              >
                <Share2 className="w-4 h-4 text-accent" />
                <span>Exportar lista "{queueTitle}" (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-elevated text-sm text-[#EDF1F5] flex items-center gap-3 hover:bg-white/10"
              >
                <Upload className="w-4 h-4 text-accent" />
                <span>Importar (.rfa o lista .json)</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".rfa,.json,application/json,application/octet-stream"
                onChange={handleFileImport}
                className="hidden"
              />

              <button
                type="button"
                onClick={handleDownloadBackup}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-elevated text-sm text-[#EDF1F5] flex items-center gap-3 hover:bg-white/10"
              >
                <Download className="w-4 h-4 text-accent" />
                <span>Exportar solo carpetas (.json ligero)</span>
              </button>
            </div>

            <div className="pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  onResetStarter();
                  setShowFolderOptions(false);
                }}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-elevated text-sm text-[#B8C2D1] flex items-center gap-3 hover:bg-white/10"
              >
                <RotateCcw className="w-4 h-4 text-[#8B95A6]" />
                <span>Restaurar carpetas iniciales</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
