import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FolderPlus,
  ListEnd,
  Loader2,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import { formatDuration, YouTubeAuthStatus } from '../services/freeMusicApi';
import { formatBytes } from '../services/localMedia';
import {
  AudioFilterId,
  CrossfadeStatus,
  EqualizerBands,
  LoopMode,
  PreloadedTrackState,
  Track,
} from '../types/audio';
import { FolderIcon } from './FolderIcon';
import { PlayerDeck } from './PlayerDeck';

interface MasterConsoleBarProps {
  currentTrack: Track | null;
  queueName: string;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  playerError: string | null;
  crossfadeSeconds: number;
  onChangeCrossfade: (sec: number) => void;
  introCacheSeconds: number;
  onChangeIntroCache: (sec: number) => void;
  audioFilter: AudioFilterId;
  onChangeAudioFilter: (filterId: AudioFilterId) => void;
  filterIntensity: number;
  onChangeFilterIntensity: (intensity: number) => void;
  equalizer: EqualizerBands;
  onChangeEqualizer: (bands: EqualizerBands) => void;
  onResetEqualizer: () => void;
  ytAuthStatus?: YouTubeAuthStatus;
  ytLoginSuggested?: boolean;
  ytAuthBusy?: boolean;
  onStartYtAuth?: () => void;
  onLogoutYtAuth?: () => void;
  activeDeckMode?: 'idle' | 'audio' | 'youtube';
  filterStatusNote?: string | null;
  crossfadeStatus: CrossfadeStatus;
  masterVolume: number;
  onChangeVolume: (vol: number) => void;
  loopMode: LoopMode;
  onCycleLoopMode: () => void;
  shuffle: boolean;
  onToggleShuffle: () => void;
  keepScreenAwake: boolean;
  onToggleWakeLock: () => void;
  showYoutubeFrame: boolean;
  onToggleYoutubeFrame: () => void;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onSkipBy: (delta: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onOpenFolderPicker: (track: Track) => void;
  onEditTrack: (track: Track) => void;
  preloadedTrack: PreloadedTrackState | null;
  onPlayPreloaded: (skipCrossfade?: boolean) => void;
  onClearPreloaded: () => void;
  downloadingCurrentOffline: {
    pct: number | null;
    bytes: number;
    totalBytes?: number;
  } | null;
  currentLocalSizeBytes: number;
  onDownloadTrackOffline: (track: Track) => void;
  sleepTimerMinutes: number | null;
  sleepTimerEndsAt: number | null;
  onSetSleepTimer: (minutes: number | null) => void;
  isFadingOutPause: boolean;
  onFadeOutPause: () => void;
}

export const MasterConsoleBar: React.FC<MasterConsoleBarProps> = ({
  currentTrack,
  queueName,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  playerError,
  crossfadeSeconds,
  onChangeCrossfade,
  introCacheSeconds,
  onChangeIntroCache,
  audioFilter,
  onChangeAudioFilter,
  filterIntensity,
  onChangeFilterIntensity,
  equalizer,
  onChangeEqualizer,
  onResetEqualizer,
  ytAuthStatus,
  ytLoginSuggested,
  ytAuthBusy,
  onStartYtAuth,
  onLogoutYtAuth,
  activeDeckMode,
  filterStatusNote,
  crossfadeStatus,
  masterVolume,
  onChangeVolume,
  loopMode,
  onCycleLoopMode,
  shuffle,
  onToggleShuffle,
  keepScreenAwake,
  onToggleWakeLock,
  showYoutubeFrame,
  onToggleYoutubeFrame,
  onTogglePlay,
  onSeek,
  onSkipBy,
  onNext,
  onPrev,
  onOpenFolderPicker,
  onEditTrack,
  preloadedTrack,
  onPlayPreloaded,
  onClearPreloaded,
  downloadingCurrentOffline,
  currentLocalSizeBytes,
  onDownloadTrackOffline,
  sleepTimerMinutes,
  sleepTimerEndsAt,
  onSetSleepTimer,
  isFadingOutPause,
  onFadeOutPause,
}) => {
  const [mixerOpen, setMixerOpen] = useState(false);
  const lastVolRef = useRef(masterVolume > 0.02 ? masterVolume : 0.8);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (masterVolume > 0.02) {
      lastVolRef.current = masterVolume;
    }
  }, [masterVolume]);

  useEffect(() => {
    if (!mixerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMixerOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        drawerRef.current &&
        !drawerRef.current.contains(target) &&
        toggleBtnRef.current &&
        !toggleBtnRef.current.contains(target)
      ) {
        setMixerOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [mixerOpen]);

  const safeDuration = duration > 0 ? duration : 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;
  const eqModified =
    equalizer.bassDb !== 0 || equalizer.midDb !== 0 || equalizer.trebleDb !== 0;
  const mixerHasActiveFx =
    audioFilter !== 'none' || eqModified || Boolean(sleepTimerEndsAt) || isFadingOutPause;

  const toggleMute = () => {
    if (masterVolume > 0.01) {
      onChangeVolume(0);
    } else {
      onChangeVolume(lastVolRef.current || 0.8);
    }
  };

  return (
    <>
      {/* Upward Floating Studio Mixer Drawer */}
      {mixerOpen && (
        <div
          ref={drawerRef}
          role="dialog"
          aria-label="Mezclador de estudio"
          className="hidden lg:block fixed bottom-[94px] right-5 z-40 w-[440px] max-w-[calc(100vw-280px)] max-h-[calc(100dvh-118px)] overflow-y-auto rounded-2xl border border-white/[0.12] bg-surface/98 backdrop-blur-xl p-5 shadow-2xl"
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/[0.08]">
            <div>
              <h3 className="font-display text-base font-semibold text-[#EDF1F5]">
                Mezclador de estudio
              </h3>
              <p className="text-[11px] text-[#8B95A6]">
                Fundido, precarga, filtros acústicos, ecualizador y sesión
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMixerOpen(false)}
              aria-label="Cerrar mezclador"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8B95A6] hover:text-[#EDF1F5] hover:bg-white/[0.06] transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <PlayerDeck
            currentTrack={currentTrack}
            queueName={queueName}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            currentTime={currentTime}
            duration={duration}
            playerError={playerError}
            crossfadeSeconds={crossfadeSeconds}
            onChangeCrossfade={onChangeCrossfade}
            introCacheSeconds={introCacheSeconds}
            onChangeIntroCache={onChangeIntroCache}
            audioFilter={audioFilter}
            onChangeAudioFilter={onChangeAudioFilter}
            filterIntensity={filterIntensity}
            onChangeFilterIntensity={onChangeFilterIntensity}
            equalizer={equalizer}
            onChangeEqualizer={onChangeEqualizer}
            onResetEqualizer={onResetEqualizer}
            ytAuthStatus={ytAuthStatus}
            ytLoginSuggested={ytLoginSuggested}
            ytAuthBusy={ytAuthBusy}
            onStartYtAuth={onStartYtAuth}
            onLogoutYtAuth={onLogoutYtAuth}
            activeDeckMode={activeDeckMode}
            filterStatusNote={filterStatusNote}
            crossfadeStatus={crossfadeStatus}
            masterVolume={masterVolume}
            onChangeVolume={onChangeVolume}
            loopMode={loopMode}
            onCycleLoopMode={onCycleLoopMode}
            shuffle={shuffle}
            onToggleShuffle={onToggleShuffle}
            keepScreenAwake={keepScreenAwake}
            onToggleWakeLock={onToggleWakeLock}
            showYoutubeFrame={showYoutubeFrame}
            onToggleYoutubeFrame={onToggleYoutubeFrame}
            onTogglePlay={onTogglePlay}
            onSeek={onSeek}
            onSkipBy={onSkipBy}
            onNext={onNext}
            onPrev={onPrev}
            onOpenFolderPicker={onOpenFolderPicker}
            onEditTrack={onEditTrack}
            preloadedTrack={preloadedTrack}
            onPlayPreloaded={onPlayPreloaded}
            onClearPreloaded={onClearPreloaded}
            downloadingCurrentOffline={downloadingCurrentOffline}
            currentLocalSizeBytes={currentLocalSizeBytes}
            onDownloadTrackOffline={onDownloadTrackOffline}
            sleepTimerMinutes={sleepTimerMinutes}
            sleepTimerEndsAt={sleepTimerEndsAt}
            onSetSleepTimer={onSetSleepTimer}
            isFadingOutPause={isFadingOutPause}
            onFadeOutPause={onFadeOutPause}
          />
        </div>
      )}

      {/* Docked Desktop Master Console Bar */}
      <footer
        aria-label="Consola de reproducción"
        className="hidden lg:flex fixed bottom-0 left-60 xl:left-64 right-0 z-30 h-[84px] border-t border-white/[0.09] bg-surface/95 backdrop-blur-lg px-5 items-center justify-between gap-5"
      >
        {/* Top ultra-slim live status stripe (download or crossfade) */}
        {(crossfadeStatus.active || downloadingCurrentOffline) && (
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-white/[0.08] overflow-hidden">
            {downloadingCurrentOffline ? (
              <div
                className="h-full bg-accent-light transition-all duration-150"
                style={{
                  width: `${
                    downloadingCurrentOffline.pct && downloadingCurrentOffline.pct > 0
                      ? Math.min(100, downloadingCurrentOffline.pct)
                      : 35
                  }%`,
                }}
              />
            ) : (
              <div
                className="h-full bg-accent transition-all duration-75"
                style={{ width: `${Math.round(crossfadeStatus.progress * 100)}%` }}
              />
            )}
          </div>
        )}

        {/* Left: Artwork + Track Metadata + Quick Actions */}
        <div className="flex items-center gap-3 min-w-0 w-[29%] max-w-[360px]">
          <div className="w-12 h-12 rounded-xl border border-white/[0.1] bg-elevated flex items-center justify-center shrink-0 overflow-hidden">
            {currentTrack?.artworkUrl ? (
              <img
                src={currentTrack.artworkUrl}
                alt={currentTrack.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : currentTrack?.icon ? (
              <FolderIcon
                name={currentTrack.icon}
                className={`w-5 h-5 ${isPlaying ? 'text-accent-light' : 'text-[#A8B2C1]'}`}
              />
            ) : (
              <Waves
                className={`w-5 h-5 ${isPlaying ? 'text-accent-light' : 'text-[#667082]'}`}
              />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-[#EDF1F5] truncate leading-tight">
              {currentTrack ? currentTrack.title : 'Sin pista activa'}
            </div>
            <div className="text-xs text-[#8B95A6] truncate mt-0.5 flex items-center gap-1.5">
              <span className="truncate">
                {currentTrack
                  ? `${currentTrack.artist} · ${
                      currentTrack.source === 'youtube' ? 'YouTube' : 'Archivo local'
                    }`
                  : 'Elige una pista para empezar'}
              </span>
              {currentTrack && currentLocalSizeBytes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-accent-light shrink-0">
                    {formatBytes(currentLocalSizeBytes)}
                  </span>
                </>
              )}
            </div>
          </div>

          {currentTrack && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => onEditTrack(currentTrack)}
                aria-label="Editar pista"
                title="Editar nombre, ondas, recorte e icono"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8B95A6] hover:text-accent-light hover:bg-white/[0.06] transition"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenFolderPicker(currentTrack)}
                aria-label="Asignar carpetas"
                title="Guardar en carpetas"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8B95A6] hover:text-accent-light hover:bg-white/[0.06] transition"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
              {currentTrack.source === 'youtube' && Boolean(currentTrack.youtubeId) && (
                <button
                  type="button"
                  disabled={Boolean(downloadingCurrentOffline)}
                  onClick={() => onDownloadTrackOffline(currentTrack)}
                  aria-label="Descargar ligero offline"
                  title="Descargar versión ultraligera offline"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8B95A6] hover:text-accent-light hover:bg-white/[0.06] disabled:opacity-70 transition"
                >
                  {downloadingCurrentOffline ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-light" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Center: Transport + Scrubbable Seek Bar */}
        <div className="flex-1 max-w-[540px] flex flex-col items-center gap-1.5 min-w-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onPrev}
              disabled={!currentTrack}
              aria-label="Canción anterior"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#B8C2D1] hover:text-[#EDF1F5] hover:bg-white/[0.06] disabled:opacity-35 transition"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onSkipBy(-10)}
              disabled={!currentTrack}
              aria-label="Atrasar 10 segundos"
              title="-10s"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8B95A6] hover:text-[#EDF1F5] hover:bg-white/[0.06] disabled:opacity-35 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="w-10 h-10 rounded-full bg-accent text-accent-contrast flex items-center justify-center hover:bg-accent-light active:scale-95 transition shrink-0"
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onSkipBy(10)}
              disabled={!currentTrack}
              aria-label="Adelantar 10 segundos"
              title="+10s"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8B95A6] hover:text-[#EDF1F5] hover:bg-white/[0.06] disabled:opacity-35 transition"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!currentTrack}
              aria-label="Siguiente canción"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#B8C2D1] hover:text-[#EDF1F5] hover:bg-white/[0.06] disabled:opacity-35 transition"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="text-[11px] font-mono-tabular text-[#8B95A6] w-10 text-right shrink-0">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={safeDuration || 100}
              step={0.5}
              value={safeDuration ? Math.min(currentTime, safeDuration) : 0}
              disabled={!currentTrack || !safeDuration}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Posición de reproducción"
              className="audio-slider w-full h-4 disabled:opacity-40"
              style={{
                background: `linear-gradient(to right, var(--rfa-accent) ${progressPct}%, rgba(255,255,255,0.12) ${progressPct}%)`,
                borderRadius: '9999px',
                height: '4px',
              }}
            />
            <span className="text-[11px] font-mono-tabular text-[#8B95A6] w-10 shrink-0">
              {safeDuration ? formatDuration(safeDuration) : '--:--'}
            </span>
          </div>
        </div>

        {/* Right: Modes, Preloaded Cue, Mixer Drawer Toggle & Master Volume */}
        <div className="flex items-center justify-end gap-2 w-[30%] max-w-[380px] min-w-0">
          {preloadedTrack && (
            <div
              className={`hidden xl:flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-lg border text-[11px] max-w-[165px] shrink-0 ${
                preloadedTrack.status === 'ready'
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                  : 'border-accent/35 bg-accent/10 text-accent-light'
              }`}
            >
              {preloadedTrack.status === 'loading' ? (
                <Loader2 className="w-3 h-3 animate-spin shrink-0" />
              ) : (
                <ListEnd className="w-3 h-3 shrink-0" />
              )}
              <button
                type="button"
                onClick={() => onPlayPreloaded(false)}
                title={`Lanzar "${preloadedTrack.track.title}"`}
                className="truncate font-medium hover:underline"
              >
                {preloadedTrack.status === 'ready' ? 'Lanzar' : `${preloadedTrack.progress}%`}
              </button>
              <button
                type="button"
                onClick={onClearPreloaded}
                aria-label="Quitar precarga"
                className="p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label="Aleatorio"
            title="Reproducción aleatoria"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition shrink-0 ${
              shuffle
                ? 'text-accent-light bg-accent/15'
                : 'text-[#8B95A6] hover:text-[#EDF1F5] hover:bg-white/[0.06]'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onCycleLoopMode}
            aria-label="Modo bucle"
            title={
              loopMode === 'track'
                ? 'Bucle: pista'
                : loopMode === 'folder'
                ? 'Bucle: carpeta'
                : 'Sin bucle'
            }
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition shrink-0 ${
              loopMode !== 'none'
                ? 'text-accent-light bg-accent/15'
                : 'text-[#8B95A6] hover:text-[#EDF1F5] hover:bg-white/[0.06]'
            }`}
          >
            {loopMode === 'track' ? (
              <Repeat1 className="w-4 h-4" />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
          </button>

          <button
            ref={toggleBtnRef}
            type="button"
            onClick={() => setMixerOpen((v) => !v)}
            aria-expanded={mixerOpen}
            className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition shrink-0 whitespace-nowrap ${
              mixerOpen || mixerHasActiveFx
                ? 'border-accent/55 bg-accent/15 text-accent-light'
                : 'border-white/[0.1] bg-elevated text-[#D1DAE6] hover:border-white/25 hover:text-[#EDF1F5]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Mezclador</span>
          </button>

          <div className="flex items-center gap-1.5 w-24 xl:w-28 shrink-0 pl-1">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={masterVolume <= 0.01 ? 'Activar sonido' : 'Silenciar'}
              className="text-[#8B95A6] hover:text-[#EDF1F5] shrink-0"
            >
              {masterVolume <= 0.01 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={masterVolume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              aria-label="Volumen maestro"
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
      </footer>
    </>
  );
};
