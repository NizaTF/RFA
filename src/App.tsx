import { useEffect, useRef, useState } from 'react';
import {
  FolderOpen,
  Music2,
  Play,
  Plus,
  Settings,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import { FolderIcon } from './components/FolderIcon';
import { FolderPickerModal } from './components/FolderPickerModal';
import { LibraryView } from './components/LibraryView';
import { MasterConsoleBar } from './components/MasterConsoleBar';
import { MiniPlayer } from './components/MiniPlayer';
import { PlayerDeck } from './components/PlayerDeck';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SearchView } from './components/SearchView';
import { SettingsView } from './components/SettingsView';
import { SoundboardView } from './components/SoundboardView';
import { SoundPadEditorModal } from './components/SoundPadEditorModal';
import { TrackEditorModal } from './components/TrackEditorModal';
import { YouTubeAuthBanner } from './components/YouTubeAuthBanner';
import { useAppearance } from './hooks/useAppearance';
import { useDualDeckPlayer } from './hooks/useDualDeckPlayer';
import { useLibraryStore } from './hooks/useLibraryStore';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useSoundboard } from './hooks/useSoundboard';
import rfaLogoUrl from './assets/images/rfa_custom_logo_1796395849911.jpg';
import {
  downloadYouTubeOfflineDetailed,
  formatDuration,
  parseYouTubeId,
} from './services/freeMusicApi';
import { triggerHaptic } from './services/haptics';
import {
  formatBytes,
  getAllLocalMediaRecords,
  hydrateLocalMediaUrls,
  isLocalMediaUrl,
  makeLocalMediaUrl,
  saveRawLocalMediaRecords,
} from './services/localMedia';
import {
  buildRfaArchiveBlob,
  downloadArchiveBlob,
  parseRfaArchiveFile,
} from './services/rfaArchive';
import {
  notifyServiceWorkerPlaybackState,
  warmSoundboardInServiceWorker,
} from './services/swController';
import { LoopMode, SoundPad, Track } from './types/audio';

type MainTab = 'library' | 'search' | 'soundboard' | 'settings';
const ACTIVE_TAB_KEY = 'rfa_dnd_active_tab_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_TAB_KEY);
      if (
        saved === 'library' ||
        saved === 'search' ||
        saved === 'soundboard' ||
        saved === 'settings'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'library';
  });
  const [playerSheetOpen, setPlayerSheetOpen] = useState(false);
  const [showYoutubeFrame, setShowYoutubeFrame] = useState(false);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [editingPad, setEditingPad] = useState<SoundPad | null>(null);
  const [downloadingTrackIds, setDownloadingTrackIds] = useState<
    Record<string, { pct: number | null; bytes: number; totalBytes?: number }>
  >({});
  const [downloadingPadIds, setDownloadingPadIds] = useState<
    Record<string, { pct: number | null; bytes: number; totalBytes?: number }>
  >({});
  const [localSizeMap, setLocalSizeMap] = useState<Record<string, number>>({});
  const [offlineToast, setOfflineToast] = useState<string | null>(null);
  const [offlineAuthPrompt, setOfflineAuthPrompt] = useState<
    | { kind: 'track'; track: Track; message: string }
    | { kind: 'pad'; pad: SoundPad; message: string }
    | null
  >(null);

  const isOnline = useOnlineStatus();
  const appearance = useAppearance();
  const library = useLibraryStore();
  const player = useDualDeckPlayer();
  const soundboard = useSoundboard();

  useEffect(() => {
    player.setBatterySaver(appearance.settings.batterySaver);
  }, [appearance.settings.batterySaver, player.setBatterySaver]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_TAB_KEY, activeTab);
    } catch {
      // ignore
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      const canonical = document.querySelector('link[rel="canonical"]');
      if (canonical) canonical.setAttribute('href', cleanUrl);
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute('content', cleanUrl);
      const twUrl = document.querySelector('meta[name="twitter:url"]');
      if (twUrl) twUrl.setAttribute('content', cleanUrl);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const active = player.isPlaying || soundboard.activeCount > 0;
    notifyServiceWorkerPlaybackState(active);
  }, [player.isPlaying, soundboard.activeCount]);

  useEffect(() => {
    const remoteUrls = soundboard.pads
      .map((p) => p.url)
      .filter((u) => !isLocalMediaUrl(u));
    if (remoteUrls.length > 0) {
      warmSoundboardInServiceWorker(remoteUrls);
    }
  }, [soundboard.pads]);

  const navStateRef = useRef({
    activeTab,
    playerSheetOpen,
    hasPicker: Boolean(pickerTrack),
    hasEditor: Boolean(editingTrack),
    hasPadEditor: Boolean(editingPad),
    showYoutubeFrame,
  });
  navStateRef.current = {
    activeTab,
    playerSheetOpen,
    hasPicker: Boolean(pickerTrack),
    hasEditor: Boolean(editingTrack),
    hasPadEditor: Boolean(editingPad),
    showYoutubeFrame,
  };

  const pushGuardHistoryIfNeeded = () => {
    try {
      if (window.history.state?.rfaSpaGuard !== true) {
        window.history.pushState({ rfaSpaGuard: true }, '');
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (
      activeTab !== 'library' ||
      playerSheetOpen ||
      Boolean(pickerTrack) ||
      Boolean(editingTrack) ||
      Boolean(editingPad) ||
      showYoutubeFrame
    ) {
      pushGuardHistoryIfNeeded();
    }
  }, [activeTab, playerSheetOpen, pickerTrack, editingTrack, editingPad, showYoutubeFrame]);

  useEffect(() => {
    const onPopState = () => {
      const s = navStateRef.current;
      if (s.hasPadEditor) {
        setEditingPad(null);
        return;
      }
      if (s.hasEditor) {
        setEditingTrack(null);
        return;
      }
      if (s.hasPicker) {
        setPickerTrack(null);
        return;
      }
      if (s.showYoutubeFrame) {
        setShowYoutubeFrame(false);
        return;
      }
      if (s.playerSheetOpen) {
        setPlayerSheetOpen(false);
        return;
      }
      if (s.activeTab !== 'library') {
        setActiveTab('library');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const hasActiveAudio = player.isPlaying || soundboard.activeCount > 0;
    if (!hasActiveAudio) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [player.isPlaying, soundboard.activeCount]);

  const currentFolderTracks = library.getFolderTracks(library.selectedFolderId);
  const allTracksSignature = library.allTracks.map((t) => `${t.id}:${t.url}`).join('|');
  const allPadsSignature = soundboard.pads.map((p) => `${p.id}:${p.url}`).join('|');

  useEffect(() => {
    let active = true;
    hydrateLocalMediaUrls()
      .then((sizes) => {
        if (active) setLocalSizeMap(sizes);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [allTracksSignature, allPadsSignature]);

  useEffect(() => {
    if (library.allTracks.length > 0) {
      const tracksToWarm = appearance.settings.batterySaver
        ? currentFolderTracks.slice(0, 3)
        : [...currentFolderTracks, ...library.allTracks];
      player.warmTracks(tracksToWarm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    library.selectedFolderId,
    allTracksSignature,
    player.introCacheSeconds,
    appearance.settings.batterySaver,
    isOnline,
  ]);

  const cycleLoopMode = () => {
    const order: LoopMode[] = ['folder', 'track', 'none'];
    const next = order[(order.indexOf(player.loopMode) + 1) % order.length];
    player.setLoopMode(next);
  };

  const handlePlayTrack = (track: Track, queue: Track[], queueName: string) => {
    triggerHaptic('light', appearance.settings.haptics);
    player.playTrack(track, { queue, queueName });
  };

  const handleTogglePlay = () => {
    triggerHaptic('light', appearance.settings.haptics);
    player.togglePlay();
  };

  const handleNextTrack = () => {
    triggerHaptic('light', appearance.settings.haptics);
    player.nextTrack();
  };

  const handlePrevTrack = () => {
    triggerHaptic('light', appearance.settings.haptics);
    player.prevTrack();
  };

  const handleFadeOutPause = () => {
    triggerHaptic('medium', appearance.settings.haptics);
    player.fadeOutAndPause(2000);
  };

  const handleSaveTrackEdit = (trackId: string, patch: Partial<Track>) => {
    library.updateTrack(trackId, patch);
    const base =
      library.tracksById[trackId] ||
      (editingTrack && editingTrack.id === trackId ? editingTrack : null);
    if (base) {
      const merged: Track = {
        ...base,
        ...patch,
        id: base.id,
        title:
          typeof patch.title === 'string' && patch.title.trim()
            ? patch.title.trim()
            : base.title,
        artist:
          typeof patch.artist === 'string' && patch.artist.trim()
            ? patch.artist.trim()
            : base.artist,
      };
      player.syncUpdatedTrack(merged);
    }
    triggerHaptic('success', appearance.settings.haptics);
  };

  const handlePreloadTrack = (track: Track) => {
    triggerHaptic('light', appearance.settings.haptics);
    player.preloadTrack(track);
  };

  const handleDownloadTrackOffline = async (track: Track) => {
    if (!track.youtubeId || downloadingTrackIds[track.id]) return;
    triggerHaptic('light', appearance.settings.haptics);
    setDownloadingTrackIds((prev) => ({ ...prev, [track.id]: { pct: 0, bytes: 0 } }));
    try {
      const result = await downloadYouTubeOfflineDetailed(track.youtubeId, track.title, 'music', {
        quality: 'ultra',
        durationHintSec: track.duration,
        onProgress: (pct, bytes, totalBytes) => {
          setDownloadingTrackIds((prev) => ({
            ...prev,
            [track.id]: { pct, bytes, totalBytes },
          }));
        },
      });
      if (result.saved) {
        const patch: Partial<Track> = {
          source: 'local',
          url: result.saved.mediaUrl,
          duration: result.saved.duration || track.duration,
          localSizeBytes: result.saved.size,
        };
        setLocalSizeMap((prev) => ({ ...prev, [result.saved!.mediaUrl]: result.saved!.size }));
        library.updateTrack(track.id, patch);
        const merged: Track = { ...track, ...patch };
        player.syncUpdatedTrack(merged);
        if (editingTrack?.id === track.id) {
          setEditingTrack(merged);
        }
        if (offlineAuthPrompt?.kind === 'track' && offlineAuthPrompt.track.id === track.id) {
          setOfflineAuthPrompt(null);
        }
        triggerHaptic('success', appearance.settings.haptics);
        setOfflineToast(`"${track.title}" lista offline (${formatBytes(result.saved.size)})`);
        window.setTimeout(() => setOfflineToast(null), 4000);
      } else if (result.reason === 'LOGIN_REQUIRED') {
        setOfflineAuthPrompt({
          kind: 'track',
          track,
          message:
            result.message ||
            'YouTube pide vincular tu cuenta (un solo paso) para descargar audio offline.',
        });
      } else {
        setOfflineToast(
          result.message || `No se pudo descargar "${track.title}" para uso offline.`
        );
        window.setTimeout(() => setOfflineToast(null), 4500);
      }
    } finally {
      setDownloadingTrackIds((prev) => {
        const next = { ...prev };
        delete next[track.id];
        return next;
      });
    }
  };

  const handleNotifyLocalSaved = (mediaUrl: string, size: number) => {
    setLocalSizeMap((prev) => ({ ...prev, [mediaUrl]: size }));
  };

  const handleDownloadPadOffline = async (pad: SoundPad) => {
    const ytId = pad.youtubeId || parseYouTubeId(pad.url);
    if (!ytId || downloadingPadIds[pad.id]) return;
    triggerHaptic('light', appearance.settings.haptics);
    setDownloadingPadIds((prev) => ({ ...prev, [pad.id]: { pct: 0, bytes: 0 } }));
    try {
      const result = await downloadYouTubeOfflineDetailed(ytId, pad.name, 'sfx', {
        quality: 'tiny',
        durationHintSec: pad.duration,
        onProgress: (pct, bytes, totalBytes) => {
          setDownloadingPadIds((prev) => ({
            ...prev,
            [pad.id]: { pct, bytes, totalBytes },
          }));
        },
      });
      if (result.saved) {
        setLocalSizeMap((prev) => ({
          ...prev,
          [result.saved!.mediaUrl]: result.saved!.size,
        }));
        soundboard.updatePadUrl(
          pad.id,
          result.saved.mediaUrl,
          `Offline · ${formatBytes(result.saved.size)}`,
          result.saved.size
        );
        soundboard.updatePad(pad.id, {
          duration: result.saved.duration || pad.duration,
          youtubeId: ytId,
          localSizeBytes: result.saved.size,
        });
        if (editingPad?.id === pad.id) {
          setEditingPad((prev) =>
            prev
              ? {
                  ...prev,
                  url: result.saved!.mediaUrl,
                  duration: result.saved!.duration || prev.duration,
                  localSizeBytes: result.saved!.size,
                }
              : null
          );
        }
        if (offlineAuthPrompt?.kind === 'pad' && offlineAuthPrompt.pad.id === pad.id) {
          setOfflineAuthPrompt(null);
        }
        triggerHaptic('success', appearance.settings.haptics);
        setOfflineToast(
          `"${pad.name}" listo offline en el Soundboard (${formatBytes(result.saved.size)})`
        );
        window.setTimeout(() => setOfflineToast(null), 4000);
      } else if (result.reason === 'LOGIN_REQUIRED') {
        setOfflineAuthPrompt({
          kind: 'pad',
          pad,
          message:
            result.message ||
            'YouTube pide vincular tu cuenta (un solo paso) para descargar efectos offline.',
        });
      } else {
        setOfflineToast(
          result.message || `No se pudo descargar "${pad.name}" para uso offline.`
        );
        window.setTimeout(() => setOfflineToast(null), 4500);
      }
    } finally {
      setDownloadingPadIds((prev) => {
        const next = { ...prev };
        delete next[pad.id];
        return next;
      });
    }
  };

  const handleExportFullArchive = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const allLocalRecords = await getAllLocalMediaRecords();
      const referencedUrls = new Set<string>();
      for (const track of Object.values(library.tracksById)) {
        if (isLocalMediaUrl(track.url)) referencedUrls.add(track.url);
      }
      for (const pad of soundboard.pads) {
        if (isLocalMediaUrl(pad.url)) referencedUrls.add(pad.url);
      }
      const mediaRecords = allLocalRecords.filter((rec) =>
        referencedUrls.has(makeLocalMediaUrl(rec.id))
      );

      const { blob, filename, summary } = buildRfaArchiveBlob({
        library: {
          tracks: library.tracksById,
          folders: library.folders,
          selectedFolderId: library.selectedFolderId,
        },
        soundboard: soundboard.pads,
        appearance: appearance.settings,
        playerPrefs: {
          ...player.getPrefsSnapshot(),
          soundboardMasterVolume: soundboard.masterVolume,
        },
        mediaRecords,
      });

      downloadArchiveBlob(blob, filename);
      return {
        ok: true,
        message: `Pack .rfa exportado (${summary.folderCount} carpetas, ${summary.trackCount} pistas, ${summary.soundCount} sonidos, ${summary.mediaCount} audios locales · ${formatBytes(summary.totalBytes)})`,
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error ? err.message : 'No se pudo generar el archivo .rfa',
      };
    }
  };

  const handleImportArchiveFile = async (
    file: File
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const parsed = await parseRfaArchiveFile(file);
      if (parsed.kind === 'archive') {
        if (parsed.mediaRecords.length > 0) {
          await saveRawLocalMediaRecords(parsed.mediaRecords);
          const refreshedSizes = await hydrateLocalMediaUrls();
          setLocalSizeMap(refreshedSizes);
        }

        const { manifest } = parsed;
        library.replaceLibrarySnapshot(manifest.library);
        soundboard.replacePads(manifest.soundboard);
        if (manifest.appearance) {
          appearance.replaceAppearance(manifest.appearance);
        }
        if (manifest.playerPrefs) {
          player.applyPrefsSnapshot(manifest.playerPrefs);
          if (typeof manifest.playerPrefs.soundboardMasterVolume === 'number') {
            soundboard.setMasterVolume(manifest.playerPrefs.soundboardMasterVolume);
          }
        }

        const importedTracks = Object.values(manifest.library.tracks);
        if (importedTracks.length > 0) {
          player.warmTracks(importedTracks);
        }

        return {
          ok: true,
          message: `Pack .rfa restaurado: ${manifest.library.folders.length} carpetas, ${importedTracks.length} pistas, ${manifest.soundboard.length} sonidos y ${parsed.mediaRecords.length} audios locales.`,
        };
      }

      return library.importListOrBackup(parsed.jsonText);
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo importar el archivo seleccionado.',
      };
    }
  };

  const showYtOverlay =
    showYoutubeFrame && player.currentTrack?.source === 'youtube';
  const currentLocalSizeBytes = player.currentTrack
    ? (player.currentTrack.localSizeBytes && player.currentTrack.localSizeBytes > 0
        ? player.currentTrack.localSizeBytes
        : localSizeMap[player.currentTrack.url]) || 0
    : 0;
  const activeDownloadEntry = Object.entries(downloadingTrackIds)[0] || null;
  const activeDownloadTrack = activeDownloadEntry
    ? library.tracksById[activeDownloadEntry[0]] || null
    : null;

  const navItems: { id: MainTab; label: string; icon: typeof FolderOpen; badge?: number }[] = [
    { id: 'library', label: 'Carpetas', icon: FolderOpen },
    { id: 'search', label: 'Añadir', icon: Plus },
    {
      id: 'soundboard',
      label: 'Soundboard',
      icon: Volume2,
      badge: soundboard.activeCount > 0 ? soundboard.activeCount : undefined,
    },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];

  return (
    <div className="min-h-dvh bg-canvas text-[#EDF1F5] flex">
      {/* Desktop Persistent Left Sidebar Rail */}
      <aside
        aria-label="Barra lateral"
        className="hidden lg:flex lg:flex-col fixed inset-y-0 left-0 w-60 xl:w-64 border-r border-white/[0.08] bg-surface/65 backdrop-blur-md z-30"
      >
        {/* Brand */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('library');
          }}
          className="px-5 h-16 flex items-center gap-3 border-b border-white/[0.07] shrink-0"
        >
          <img
            src={rfaLogoUrl}
            alt="Logo de RFA — Roll For Ambience"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-accent/40 shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display text-base font-semibold tracking-tight text-[#EDF1F5] leading-none">
              RFA
            </div>
            <div className="text-[11px] text-[#8B95A6] truncate mt-0.5">
              Roll For Ambience
            </div>
          </div>
        </a>

        {/* Primary Vertical Nav */}
        <nav className="px-3 py-4 space-y-1 shrink-0" aria-label="Navegación principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full h-10 px-3 rounded-lg text-sm font-medium flex items-center justify-between gap-2 transition ${
                  active
                    ? 'bg-accent/15 text-accent-light'
                    : 'text-[#9DA7B8] hover:text-[#EDF1F5] hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="font-mono-tabular text-[11px] text-accent-light">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Live Folder Quick-Jump List */}
        <div className="flex-1 min-h-0 flex flex-col border-t border-white/[0.07] px-3 py-4">
          <div className="px-2 pb-2 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#6E7889]">
            <span>Escenas</span>
            <span className="font-mono-tabular">{library.folders.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
            <button
              type="button"
              onClick={() => {
                library.setSelectedFolderId('all');
                setActiveTab('library');
              }}
              className={`w-full h-9 px-2.5 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                activeTab === 'library' && library.selectedFolderId === 'all'
                  ? 'bg-white/[0.07] text-[#EDF1F5] font-medium'
                  : 'text-[#8B95A6] hover:text-[#EDF1F5] hover:bg-white/[0.03]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Todas las pistas</span>
              </span>
              <span className="font-mono-tabular text-[11px] opacity-70">
                {library.allTracks.length}
              </span>
            </button>

            {library.folders.map((folder) => {
              const active =
                activeTab === 'library' && library.selectedFolderId === folder.id;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    library.setSelectedFolderId(folder.id);
                    setActiveTab('library');
                  }}
                  className={`w-full h-9 px-2.5 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                    active
                      ? 'bg-white/[0.07] text-accent-light font-medium'
                      : 'text-[#8B95A6] hover:text-[#EDF1F5] hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FolderIcon name={folder.icon} className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{folder.name}</span>
                  </span>
                  <span className="font-mono-tabular text-[11px] opacity-70">
                    {folder.trackIds.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom PWA install slot */}
        <div className="p-3 border-t border-white/[0.07] shrink-0">
          <PWAInstallButton />
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col lg:pl-60 xl:pl-64">
        {/* Compact Mobile Top Header */}
        <header className="lg:hidden border-b border-white/[0.08] bg-canvas/95 px-4 h-13 flex items-center justify-between gap-3">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('library');
            }}
            className="flex items-center gap-2.5 font-display text-base font-semibold tracking-tight text-[#EDF1F5] whitespace-nowrap shrink-0"
          >
            <img
              src={rfaLogoUrl}
              alt="Logo de RFA — Roll For Ambience"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-lg object-cover border border-accent/40 shrink-0"
            />
            <span>RFA</span>
          </a>
          <div className="shrink-0">
            <PWAInstallButton />
          </div>
        </header>

        {/* Offline Banner */}
        {!isOnline && (
          <div className="bg-amber-500/12 border-b border-amber-500/25 px-4 py-2 text-xs text-amber-200 flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Sin conexión — reproduciendo archivos guardados en el dispositivo</span>
          </div>
        )}

        {/* Resume session banner */}
        {player.pendingResumeTime !== null && player.currentTrack && !player.isPlaying && (
          <div className="bg-accent/12 border-b border-accent/30 px-4 py-2.5">
            <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={player.resumePending}
                className="flex-1 min-w-0 flex items-center gap-2.5 text-left min-h-[38px]"
              >
                <span className="w-8 h-8 rounded-lg bg-accent text-accent-contrast flex items-center justify-center shrink-0">
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </span>
                <span className="text-xs text-[#EDF1F5] truncate">
                  Continuar <strong>{player.currentTrack.title}</strong> en{' '}
                  <span className="font-mono-tabular text-accent-light">
                    {formatDuration(player.pendingResumeTime)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={player.dismissPendingResume}
                aria-label="Cerrar aviso"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#8B95A6] hover:text-[#EDF1F5] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Open Hairline Main Workspace */}
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-36 lg:pb-28">
          {activeTab === 'library' && (
            <LibraryView
              folders={library.folders}
              selectedFolderId={library.selectedFolderId}
              onSelectFolder={library.setSelectedFolderId}
              activeFolder={library.activeFolder}
              tracks={currentFolderTracks}
              currentTrack={player.currentTrack}
              isPlaying={player.isPlaying}
              getFoldersContainingTrack={library.getFoldersContainingTrack}
              onPlayTrack={handlePlayTrack}
              onTogglePlay={handleTogglePlay}
              onCreateFolder={library.createFolder}
              onUpdateFolder={library.updateFolder}
              onDeleteFolder={library.deleteFolder}
              onOpenFolderPicker={(t) => setPickerTrack(t)}
              onEditTrack={(t) => setEditingTrack(t)}
              preloadedTrack={player.preloadedTrack}
              onPreloadTrack={handlePreloadTrack}
              downloadingTrackIds={downloadingTrackIds}
              localSizeMap={localSizeMap}
              onDownloadTrackOffline={handleDownloadTrackOffline}
              onRemoveTrackFromFolder={library.removeTrackFromFolder}
              onMoveTrack={library.moveTrackInFolder}
              onExportPlaylist={library.exportPlaylist}
              onExportBackup={library.exportBackup}
              onExportFullArchive={handleExportFullArchive}
              onImportArchiveFile={handleImportArchiveFile}
              onResetStarter={library.resetToStarter}
              onGoToSearch={() => setActiveTab('search')}
            />
          )}

          {activeTab === 'search' && (
            <SearchView
              allTracks={library.allTracks}
              folders={library.folders}
              selectedFolderId={library.selectedFolderId}
              currentTrack={player.currentTrack}
              isPlaying={player.isPlaying}
              isTrackSaved={library.isTrackSaved}
              getFoldersContainingTrack={library.getFoldersContainingTrack}
              onSaveTrackToFolders={library.addTrackToFolders}
              onPlayTrack={handlePlayTrack}
              onTogglePlay={handleTogglePlay}
              onOpenFolderPicker={(t) => setPickerTrack(t)}
              onEditTrack={(t) => setEditingTrack(t)}
              introCacheSeconds={player.introCacheSeconds}
              soundPads={soundboard.pads}
              localSizeMap={localSizeMap}
              onNotifyLocalSaved={handleNotifyLocalSaved}
              onAddSoundPad={soundboard.addPad}
              onUpgradePadUrl={soundboard.updatePadUrl}
              onEditSoundPad={(pad) => setEditingPad(pad)}
              onRemoveSoundPad={soundboard.removePad}
              onGoToSoundboard={() => setActiveTab('soundboard')}
              ytAuthStatus={player.ytAuthStatus}
              ytAuthBusy={player.ytAuthBusy}
              onStartYtAuth={player.startYtAuth}
              onLogoutYtAuth={player.logoutYtAuth}
            />
          )}

          {activeTab === 'soundboard' && (
            <SoundboardView
              pads={soundboard.pads}
              masterVolume={soundboard.masterVolume}
              onSetMasterVolume={soundboard.setMasterVolume}
              activePadIds={soundboard.activePadIds}
              loadingPadIds={soundboard.loadingPadIds}
              padErrors={soundboard.padErrors}
              activeCount={soundboard.activeCount}
              localSizeMap={localSizeMap}
              downloadingPadIds={downloadingPadIds}
              onNotifyLocalSaved={handleNotifyLocalSaved}
              onDownloadPadOffline={handleDownloadPadOffline}
              onTogglePad={(pad) => {
                triggerHaptic('light', appearance.settings.haptics);
                soundboard.togglePad(pad);
              }}
              onStopPad={(padId, fadeMs) => {
                triggerHaptic('light', appearance.settings.haptics);
                soundboard.stopPad(padId, fadeMs);
              }}
              onFadeOutAll={(ms) => {
                triggerHaptic('medium', appearance.settings.haptics);
                soundboard.fadeOutAll(ms);
              }}
              onToggleLoop={soundboard.togglePadLoop}
              onTogglePin={soundboard.togglePinPad}
              onSetPadVolume={soundboard.setPadVolume}
              onStopAll={() => {
                triggerHaptic('medium', appearance.settings.haptics);
                soundboard.stopAll();
              }}
              onAddPad={soundboard.addPad}
              onEditPad={(pad) => setEditingPad(pad)}
              onDuplicatePad={(padId) => {
                triggerHaptic('light', appearance.settings.haptics);
                soundboard.duplicatePad(padId);
              }}
              onMovePad={soundboard.movePad}
              onUpgradePadUrl={soundboard.updatePadUrl}
              onRemovePad={soundboard.removePad}
              onResetStarterPads={soundboard.resetStarterPads}
              ytAuthStatus={player.ytAuthStatus}
              ytAuthBusy={player.ytAuthBusy}
              onStartYtAuth={player.startYtAuth}
              onLogoutYtAuth={player.logoutYtAuth}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={appearance.settings}
              onUpdate={appearance.updateSettings}
              onReset={appearance.resetAppearance}
              onExportFullArchive={handleExportFullArchive}
              onImportArchiveFile={handleImportArchiveFile}
            />
          )}

          <footer className="mt-12 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E7889]">
            <span>RFA — Roll For Ambience · YouTube y archivos locales</span>
            <span>NizaTF (Nico Talens)</span>
          </footer>
        </main>
      </div>

      {/* Desktop Docked Master Console Bar + Mixer Drawer */}
      <MasterConsoleBar
        currentTrack={player.currentTrack}
        queueName={player.queueName}
        isPlaying={player.isPlaying}
        isBuffering={player.isBuffering}
        currentTime={player.currentTime}
        duration={player.duration}
        playerError={player.playerError}
        crossfadeSeconds={player.crossfadeSeconds}
        onChangeCrossfade={player.setCrossfadeSeconds}
        introCacheSeconds={player.introCacheSeconds}
        onChangeIntroCache={player.setIntroCacheSeconds}
        audioFilter={player.audioFilter}
        onChangeAudioFilter={player.setAudioFilter}
        filterIntensity={player.filterIntensity}
        onChangeFilterIntensity={player.setFilterIntensity}
        equalizer={player.equalizer}
        onChangeEqualizer={player.setEqualizer}
        onResetEqualizer={player.resetEqualizer}
        ytAuthStatus={player.ytAuthStatus}
        ytLoginSuggested={player.ytLoginSuggested}
        ytAuthBusy={player.ytAuthBusy}
        onStartYtAuth={player.startYtAuth}
        onLogoutYtAuth={player.logoutYtAuth}
        activeDeckMode={player.activeDeckMode}
        filterStatusNote={player.filterStatusNote}
        crossfadeStatus={player.crossfadeStatus}
        masterVolume={player.masterVolume}
        onChangeVolume={player.setMasterVolume}
        loopMode={player.loopMode}
        onCycleLoopMode={cycleLoopMode}
        shuffle={player.shuffle}
        onToggleShuffle={() => player.setShuffle((s) => !s)}
        keepScreenAwake={player.keepScreenAwake}
        onToggleWakeLock={() => player.setKeepScreenAwake((v) => !v)}
        showYoutubeFrame={showYoutubeFrame}
        onToggleYoutubeFrame={() => setShowYoutubeFrame((v) => !v)}
        onTogglePlay={handleTogglePlay}
        onSeek={player.seekTo}
        onSkipBy={player.skipBy}
        onNext={handleNextTrack}
        onPrev={handlePrevTrack}
        onOpenFolderPicker={(t) => setPickerTrack(t)}
        onEditTrack={(t) => setEditingTrack(t)}
        preloadedTrack={player.preloadedTrack}
        onPlayPreloaded={(skip) => {
          triggerHaptic('light', appearance.settings.haptics);
          player.playPreloadedTrack({ skipCrossfade: skip });
        }}
        onClearPreloaded={player.clearPreloadedTrack}
        downloadingCurrentOffline={
          player.currentTrack ? downloadingTrackIds[player.currentTrack.id] || null : null
        }
        currentLocalSizeBytes={currentLocalSizeBytes}
        onDownloadTrackOffline={handleDownloadTrackOffline}
        sleepTimerMinutes={player.sleepTimerMinutes}
        sleepTimerEndsAt={player.sleepTimerEndsAt}
        onSetSleepTimer={player.setSleepTimer}
        isFadingOutPause={player.isFadingOutPause}
        onFadeOutPause={handleFadeOutPause}
      />

      {/* Floating Download Progress Indicator */}
      {activeDownloadEntry && (
        <div className="fixed bottom-32 lg:bottom-24 right-4 left-4 sm:left-auto sm:w-80 z-[60] rounded-xl border border-accent/40 bg-surface/95 px-3.5 py-2.5 shadow-xl space-y-1.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#EDF1F5] font-medium truncate">
              {activeDownloadTrack ? activeDownloadTrack.title : 'Descargando audio...'}
            </span>
            <span className="font-mono-tabular text-accent-light shrink-0">
              {activeDownloadEntry[1].pct !== null && activeDownloadEntry[1].pct > 0
                ? `${activeDownloadEntry[1].pct}%`
                : 'Compactando'}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            {activeDownloadEntry[1].pct !== null && activeDownloadEntry[1].pct > 0 ? (
              <div
                className="h-full bg-accent transition-all duration-150"
                style={{ width: `${Math.min(100, activeDownloadEntry[1].pct)}%` }}
              />
            ) : (
              <div className="h-full w-2/5 bg-accent/80 rounded-full" />
            )}
          </div>
        </div>
      )}

      {offlineAuthPrompt && (
        <div className="fixed bottom-32 lg:bottom-24 left-1/2 -translate-x-1/2 z-[65] w-[min(94vw,520px)] shadow-2xl rounded-xl bg-canvas/95 backdrop-blur-md">
          <YouTubeAuthBanner
            ytAuthStatus={player.ytAuthStatus}
            ytAuthBusy={player.ytAuthBusy}
            onStartYtAuth={player.startYtAuth}
            onLogoutYtAuth={player.logoutYtAuth}
            highlighted
            reasonMessage={offlineAuthPrompt.message}
            onRetry={
              player.ytAuthStatus.authenticated
                ? () => {
                    const current = offlineAuthPrompt;
                    setOfflineAuthPrompt(null);
                    if (current.kind === 'track') {
                      handleDownloadTrackOffline(current.track);
                    } else {
                      handleDownloadPadOffline(current.pad);
                    }
                  }
                : undefined
            }
            retryLabel={
              offlineAuthPrompt.kind === 'track'
                ? `Descargar "${offlineAuthPrompt.track.title.slice(0, 24)}"`
                : `Descargar "${offlineAuthPrompt.pad.name.slice(0, 24)}"`
            }
            onDismiss={() => setOfflineAuthPrompt(null)}
          />
        </div>
      )}

      {offlineToast && !activeDownloadEntry && !offlineAuthPrompt && (
        <div className="fixed bottom-32 lg:bottom-24 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-xl border border-accent/40 bg-surface/95 text-xs text-[#EDF1F5] shadow-xl max-w-[90vw] truncate">
          {offlineToast}
        </div>
      )}

      {/* Mobile Bottom Dock (MiniPlayer + 4-Tab Nav) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40">
        {player.currentTrack && (
          <MiniPlayer
            currentTrack={player.currentTrack}
            isPlaying={player.isPlaying}
            isBuffering={player.isBuffering}
            currentTime={player.currentTime}
            duration={player.duration}
            crossfadeStatus={player.crossfadeStatus}
            preloadedTrack={player.preloadedTrack}
            onPlayPreloaded={() => {
              triggerHaptic('light', appearance.settings.haptics);
              player.playPreloadedTrack({ skipCrossfade: false });
            }}
            onClearPreloaded={player.clearPreloadedTrack}
            onTogglePlay={handleTogglePlay}
            onNext={handleNextTrack}
            onPrev={handlePrevTrack}
            onExpand={() => setPlayerSheetOpen(true)}
          />
        )}

        <nav
          aria-label="Navegación móvil"
          className="bg-surface/95 backdrop-blur-md border-t border-white/[0.09] grid grid-cols-4 h-14 pb-safe"
        >
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className={`flex flex-col items-center justify-center gap-0.5 transition ${
              activeTab === 'library' ? 'text-accent-light' : 'text-[#8B95A6]'
            }`}
          >
            <FolderOpen className="w-5 h-5" />
            <span className="text-[11px] font-medium">Carpetas</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`flex flex-col items-center justify-center gap-0.5 transition ${
              activeTab === 'search' ? 'text-accent-light' : 'text-[#8B95A6]'
            }`}
          >
            <Plus className="w-5 h-5" />
            <span className="text-[11px] font-medium">Añadir</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('soundboard')}
            className={`flex flex-col items-center justify-center gap-0.5 transition ${
              activeTab === 'soundboard' ? 'text-accent-light' : 'text-[#8B95A6]'
            }`}
          >
            <Volume2 className="w-5 h-5" />
            <span className="text-[11px] font-medium">
              Sonidos{soundboard.activeCount > 0 ? ` (${soundboard.activeCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex flex-col items-center justify-center gap-0.5 transition ${
              activeTab === 'settings' ? 'text-accent-light' : 'text-[#8B95A6]'
            }`}
          >
            <Settings className="w-5 h-5" />
            <span className="text-[11px] font-medium">Ajustes</span>
          </button>
        </nav>
      </div>

      {/* Mobile Full Console Bottom Sheet */}
      {playerSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end"
          onClick={() => setPlayerSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl border-t border-white/[0.1] bg-surface p-5 pb-safe max-h-[92dvh] overflow-y-auto shadow-2xl"
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-3" />
            <PlayerDeck
              currentTrack={player.currentTrack}
              queueName={player.queueName}
              isPlaying={player.isPlaying}
              isBuffering={player.isBuffering}
              currentTime={player.currentTime}
              duration={player.duration}
              playerError={player.playerError}
              crossfadeSeconds={player.crossfadeSeconds}
              onChangeCrossfade={player.setCrossfadeSeconds}
              introCacheSeconds={player.introCacheSeconds}
              onChangeIntroCache={player.setIntroCacheSeconds}
              audioFilter={player.audioFilter}
              onChangeAudioFilter={player.setAudioFilter}
              filterIntensity={player.filterIntensity}
              onChangeFilterIntensity={player.setFilterIntensity}
              equalizer={player.equalizer}
              onChangeEqualizer={player.setEqualizer}
              onResetEqualizer={player.resetEqualizer}
              ytAuthStatus={player.ytAuthStatus}
              ytLoginSuggested={player.ytLoginSuggested}
              ytAuthBusy={player.ytAuthBusy}
              onStartYtAuth={player.startYtAuth}
              onLogoutYtAuth={player.logoutYtAuth}
              activeDeckMode={player.activeDeckMode}
              filterStatusNote={player.filterStatusNote}
              crossfadeStatus={player.crossfadeStatus}
              masterVolume={player.masterVolume}
              onChangeVolume={player.setMasterVolume}
              loopMode={player.loopMode}
              onCycleLoopMode={cycleLoopMode}
              shuffle={player.shuffle}
              onToggleShuffle={() => player.setShuffle((s) => !s)}
              keepScreenAwake={player.keepScreenAwake}
              onToggleWakeLock={() => player.setKeepScreenAwake((v) => !v)}
              showYoutubeFrame={showYoutubeFrame}
              onToggleYoutubeFrame={() => setShowYoutubeFrame((v) => !v)}
              onTogglePlay={handleTogglePlay}
              onSeek={player.seekTo}
              onSkipBy={player.skipBy}
              onNext={handleNextTrack}
              onPrev={handlePrevTrack}
              onOpenFolderPicker={(t) => setPickerTrack(t)}
              onEditTrack={(t) => setEditingTrack(t)}
              preloadedTrack={player.preloadedTrack}
              onPlayPreloaded={(skip) => {
                triggerHaptic('light', appearance.settings.haptics);
                player.playPreloadedTrack({ skipCrossfade: skip });
              }}
              onClearPreloaded={player.clearPreloadedTrack}
              downloadingCurrentOffline={
                player.currentTrack ? downloadingTrackIds[player.currentTrack.id] || null : null
              }
              currentLocalSizeBytes={currentLocalSizeBytes}
              onDownloadTrackOffline={handleDownloadTrackOffline}
              sleepTimerMinutes={player.sleepTimerMinutes}
              sleepTimerEndsAt={player.sleepTimerEndsAt}
              onSetSleepTimer={player.setSleepTimer}
              isFadingOutPause={player.isFadingOutPause}
              onFadeOutPause={handleFadeOutPause}
              onCloseSheet={() => setPlayerSheetOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Save Track to Folder Modal */}
      <FolderPickerModal
        track={pickerTrack}
        folders={library.folders}
        containingFolderIds={
          pickerTrack ? library.getFoldersContainingTrack(pickerTrack.id) : []
        }
        isSaved={pickerTrack ? library.isTrackSaved(pickerTrack.id) : false}
        onClose={() => setPickerTrack(null)}
        onSaveTrackOnly={library.saveTrack}
        onAddTrackToFolder={library.addTrackToFolder}
        onAddTrackToFolders={library.addTrackToFolders}
        onRemoveTrackFromFolder={library.removeTrackFromFolder}
        onCreateFolder={library.createFolder}
      />

      {/* Full Track Editor Modal */}
      <TrackEditorModal
        track={editingTrack}
        isCurrentTrack={Boolean(
          editingTrack && player.currentTrack?.id === editingTrack.id
        )}
        currentTime={player.currentTime}
        currentDuration={player.duration}
        onClose={() => setEditingTrack(null)}
        onSave={handleSaveTrackEdit}
        onPreviewFrom={(track, startSec) => {
          setEditingTrack(null);
          player.playTrack(track, { skipCrossfade: true, startSeconds: startSec });
        }}
        onPauseMainIfPlaying={() => {
          if (player.isPlaying) {
            player.togglePlay();
          }
        }}
      />

      {/* Full Sound Pad Editor Modal */}
      <SoundPadEditorModal
        pad={editingPad}
        localSizeBytes={editingPad ? localSizeMap[editingPad.url] || 0 : 0}
        onClose={() => setEditingPad(null)}
        onSave={(padId, patch) => {
          soundboard.updatePad(padId, patch);
          triggerHaptic('success', appearance.settings.haptics);
        }}
        onDuplicate={(padId) => {
          soundboard.duplicatePad(padId);
          triggerHaptic('light', appearance.settings.haptics);
        }}
        onTestPad={(pad) => {
          triggerHaptic('light', appearance.settings.haptics);
          soundboard.togglePad(pad);
        }}
      />

      {/* Persistent Dual YouTube IFrame Mount */}
      <div
        className={
          showYtOverlay
            ? 'fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[60] rounded-2xl border border-white/15 bg-canvas p-2 shadow-2xl'
            : 'fixed bottom-0 left-0 w-px h-px opacity-0 pointer-events-none overflow-hidden'
        }
      >
        {showYtOverlay && (
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="text-xs font-medium text-[#D1DAE6]">
              Reproductor de YouTube
            </span>
            <button
              type="button"
              onClick={() => setShowYoutubeFrame(false)}
              aria-label="Ocultar vídeo"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#8B95A6] hover:text-[#EDF1F5]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {showYtOverlay && player.activeDeckMode !== 'youtube' && (
          <div className="mb-2 rounded-xl border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-light flex items-center justify-between gap-2">
            <span>
              Reproduciendo flujo de audio local con ecualizador (vídeo pausado).
            </span>
            <button
              type="button"
              onClick={() => player.switchActiveYoutubeToIframe()}
              className="shrink-0 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-contrast"
            >
              Ver vídeo
            </button>
          </div>
        )}
        <div
          className={
            showYtOverlay
              ? `aspect-video w-full rounded-xl overflow-hidden bg-black ${
                  player.activeDeckMode === 'youtube' && player.activeDeckIndex === 0
                    ? 'block'
                    : 'hidden'
                }`
              : 'w-full h-full'
          }
        >
          <div id="yt-deck-0" className="w-full h-full" />
        </div>
        <div
          className={
            showYtOverlay
              ? `aspect-video w-full rounded-xl overflow-hidden bg-black ${
                  player.activeDeckMode === 'youtube' && player.activeDeckIndex === 1
                    ? 'block'
                    : 'hidden'
                }`
              : 'w-full h-full'
          }
        >
          <div id="yt-deck-1" className="w-full h-full" />
        </div>
      </div>
    </div>
  );
}
