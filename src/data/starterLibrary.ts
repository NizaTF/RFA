import { Folder, SoundPad, Track } from '../types/audio';

const NOW = 1700000000000;

export const STARTER_TRACKS: Track[] = [];

export const STARTER_FOLDERS: Folder[] = [
  {
    id: 'folder-tavern',
    name: 'Taberna y Mercado',
    icon: 'beer',
    trackIds: [],
    createdAt: NOW,
  },
  {
    id: 'folder-combat',
    name: 'Combate y Tensión',
    icon: 'sword',
    trackIds: [],
    createdAt: NOW + 1,
  },
  {
    id: 'folder-dungeon',
    name: 'Mazmorra y Misterio',
    icon: 'skull',
    trackIds: [],
    createdAt: NOW + 2,
  },
  {
    id: 'folder-travel',
    name: 'Viaje y Campamento',
    icon: 'compass',
    trackIds: [],
    createdAt: NOW + 3,
  },
];

export const STARTER_SOUNDBOARD: SoundPad[] = [];
