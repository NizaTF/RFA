export type AudioSourceType = 'youtube' | 'local';

export type FolderIconName =
  // Legacy & Core
  | 'beer'
  | 'sword'
  | 'shield'
  | 'skull'
  | 'ghost'
  | 'compass'
  | 'map'
  | 'trees'
  | 'mountain'
  | 'waves'
  | 'cloudRain'
  | 'flame'
  | 'snowflake'
  | 'wand'
  | 'zap'
  | 'crown'
  | 'castle'
  | 'church'
  | 'gem'
  | 'coins'
  | 'anchor'
  | 'tent'
  | 'moon'
  | 'sun'
  | 'scroll'
  | 'eye'
  | 'music'
  // Lugares y Arquitectura
  | 'wine'
  | 'utensils'
  | 'landmark'
  | 'tower'
  | 'home'
  | 'warehouse'
  // Entornos y Biomas
  | 'treePine'
  | 'treeDeciduous'
  | 'leaf'
  | 'sprout'
  | 'flower'
  | 'mountainSnow'
  | 'palmtree'
  | 'wind'
  | 'tornado'
  | 'cloudLightning'
  | 'droplets'
  // Monstruos y Criaturas
  | 'bone'
  | 'rat'
  | 'bug'
  | 'worm'
  | 'biohazard'
  | 'bird'
  | 'dog'
  | 'cat'
  | 'fish'
  // Combate y Armas
  | 'swordSingle'
  | 'axe'
  | 'hammer'
  | 'bow'
  | 'shieldAlert'
  | 'target'
  // Magia, Reliquias y Objetos
  | 'book'
  | 'feather'
  | 'key'
  | 'lock'
  | 'hourglass'
  | 'bell'
  | 'scale'
  // Aventura, Navegación y Rol
  | 'signpost'
  | 'footprints'
  | 'ship'
  | 'sailboat'
  | 'caravan'
  | 'dices'
  | 'mask'
  | 'drama'
  | 'flag'
  | 'award'
  | 'heart'
  | 'drum';

export interface Track {
  id: string;
  title: string;
  artist: string;
  source: AudioSourceType;
  url: string;
  youtubeId?: string;
  duration?: number;
  artworkUrl?: string;
  addedAt: number;
  icon?: FolderIconName;
  emoji?: string;
  trimStart?: number;
  trimEnd?: number;
  loop?: boolean;
  volume?: number;
  playbackRate?: number;
  notes?: string;
  localSizeBytes?: number;
}

export type PreloadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface PreloadedTrackState {
  track: Track;
  status: PreloadStatus;
  progress: number;
  error?: string;
}

export interface Folder {
  id: string;
  name: string;
  icon: FolderIconName;
  trackIds: string[];
  createdAt: number;
}

export type SoundCategory = 'ambiente' | 'combate' | 'criaturas' | 'escena';

export interface SoundPad {
  id: string;
  name: string;
  category: SoundCategory;
  url: string;
  loop: boolean;
  volume: number;
  sourceLabel: string;
  isCustom?: boolean;
  icon?: FolderIconName;
  emoji?: string;
  notes?: string;
  duration?: number;
  trimStart?: number;
  trimEnd?: number;
  playbackRate?: number;
  fadeMs?: number;
  multiShot?: boolean;
  pinned?: boolean;
  youtubeId?: string;
  localSizeBytes?: number;
}

export type LoopMode = 'none' | 'folder' | 'track';

export type AudioFilterId =
  | 'none'
  | 'muffled_house'
  | 'behind_door'
  | 'far_away'
  | 'underwater'
  | 'echo_cave'
  | 'cathedral'
  | 'dream_ethereal';

export interface EqualizerBands {
  bassDb: number;
  midDb: number;
  trebleDb: number;
}

export interface CrossfadeStatus {
  active: boolean;
  phase?: 'loading' | 'fading';
  progress: number;
  durationSec: number;
  fromTitle?: string;
  toTitle?: string;
}

export interface YouTubeSearchResult {
  id: string;
  title: string;
  author: string;
  duration?: number;
  thumbnail: string;
  url: string;
}

export type AppFontId =
  | 'studio'
  | 'classic'
  | 'fantasy'
  | 'chronicle'
  | 'modern'
  | 'arcane'
  | 'system';

export type AppBgPresetId =
  | 'midnight'
  | 'obsidian'
  | 'abyss'
  | 'forest'
  | 'crimson'
  | 'grimoire'
  | 'oled'
  | 'custom';

export type AppAccentPresetId =
  | 'teal'
  | 'amber'
  | 'crimson'
  | 'emerald'
  | 'sapphire'
  | 'violet'
  | 'silver'
  | 'custom';

export type AppTextScale = 'compact' | 'normal' | 'large';
export type AppCardRadius = 'sharp' | 'balanced' | 'soft';

export interface AppAppearanceSettings {
  fontId: AppFontId;
  textScale: AppTextScale;
  bgPreset: AppBgPresetId;
  customBgColor: string;
  bgAtmosphere: boolean;
  accentPreset: AppAccentPresetId;
  customAccentColor: string;
  cardRadius: AppCardRadius;
  reduceMotion: boolean;
  batterySaver: boolean;
  haptics: boolean;
}
