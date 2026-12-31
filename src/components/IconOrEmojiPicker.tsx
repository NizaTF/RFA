import React, { useState } from 'react';
import { Smile, Shapes, Volume2, X } from 'lucide-react';
import { FolderIconName, SoundCategory } from '../types/audio';
import { FolderIcon } from './FolderIcon';
import { FolderIconGallery } from './FolderIconGallery';

const SFX_EMOJI_GROUPS: { label: string; emojis: string[] }[] = [
  {
    label: 'Combate y Magia',
    emojis: ['⚔️', '🛡️', '🏹', '🗡️', '🪓', '💥', '🔥', '⚡', '🪄', '🔮', '💣', '🩸'],
  },
  {
    label: 'Criaturas',
    emojis: ['🐉', '🐺', '💀', '👻', '🕷️', '🦇', '🧟', '🐍', '🦅', '🐎', '🐻', '👹'],
  },
  {
    label: 'Clima y Entorno',
    emojis: ['⛈️', '🌧️', '🌬️', '🌊', '🌲', '🌋', '❄️', '🌙', '☀️', '🔥', '💧', '🌫️'],
  },
  {
    label: 'Taberna y Objetos',
    emojis: ['🍺', '🪙', '🚪', '🔑', '🔔', '📜', '🎲', '🎭', '👑', '🕯️', '🥁', '🎺'],
  },
];

const CATEGORY_FALLBACK_ICON: Record<SoundCategory, FolderIconName> = {
  ambiente: 'cloudRain',
  combate: 'sword',
  criaturas: 'skull',
  escena: 'bell',
};

export function extractFirstEmojiOrSymbol(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const iter = segmenter.segment(trimmed)[Symbol.iterator]();
    const first = iter.next();
    if (!first.done && first.value?.segment) {
      return first.value.segment;
    }
  }
  return Array.from(trimmed).slice(0, 2).join('');
}

interface PadVisualProps {
  emoji?: string;
  icon?: FolderIconName;
  category?: SoundCategory;
  sizeClass?: string;
  emojiClass?: string;
}

export const PadVisual: React.FC<PadVisualProps> = ({
  emoji,
  icon,
  category,
  sizeClass = 'w-5 h-5',
  emojiClass = 'text-xl leading-none',
}) => {
  if (emoji) {
    return (
      <span className={`${emojiClass} select-none inline-flex items-center justify-center`} aria-hidden="true">
        {emoji}
      </span>
    );
  }
  if (icon) {
    return <FolderIcon name={icon} className={sizeClass} />;
  }
  if (category) {
    return <FolderIcon name={CATEGORY_FALLBACK_ICON[category]} className={sizeClass} />;
  }
  return <Volume2 className={sizeClass} />;
};

interface IconOrEmojiPickerProps {
  emoji?: string;
  icon?: FolderIconName;
  category?: SoundCategory;
  compact?: boolean;
  onChange: (next: { emoji?: string; icon?: FolderIconName }) => void;
}

export const IconOrEmojiPicker: React.FC<IconOrEmojiPickerProps> = ({
  emoji,
  icon,
  category,
  compact = false,
  onChange,
}) => {
  const [mode, setMode] = useState<'emoji' | 'icon'>(icon && !emoji ? 'icon' : 'emoji');
  const [customEmojiInput, setCustomEmojiInput] = useState(emoji || '');

  const hasSelection = Boolean(emoji || icon);

  return (
    <div className="space-y-3">
      {/* Mode Switch + Clear */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex rounded-xl bg-surface border border-white/[0.08] p-1 gap-1">
          <button
            type="button"
            onClick={() => setMode('emoji')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
              mode === 'emoji'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-[#A8B2C1] hover:text-[#EDF1F5]'
            }`}
          >
            <Smile className="w-3.5 h-3.5" />
            <span>Emojis</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('icon')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition ${
              mode === 'icon'
                ? 'bg-accent text-accent-contrast font-semibold'
                : 'text-[#A8B2C1] hover:text-[#EDF1F5]'
            }`}
          >
            <Shapes className="w-3.5 h-3.5" />
            <span>Iconos RPG</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-elevated border border-white/[0.1] text-accent-light flex items-center justify-center">
            <PadVisual emoji={emoji} icon={icon} category={category} sizeClass="w-4 h-4" emojiClass="text-lg leading-none" />
          </span>
          {hasSelection && (
            <button
              type="button"
              onClick={() => {
                setCustomEmojiInput('');
                onChange({ emoji: undefined, icon: undefined });
              }}
              className="min-h-[34px] px-2.5 rounded-lg border border-white/[0.08] bg-surface text-[11px] text-[#9DA7B8] hover:text-[#EDF1F5] inline-flex items-center gap-1 transition"
            >
              <X className="w-3 h-3" />
              <span>Quitar</span>
            </button>
          )}
        </div>
      </div>

      {mode === 'emoji' ? (
        <div className="space-y-3">
          {/* Custom native keyboard emoji input */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customEmojiInput}
              onChange={(e) => {
                const raw = e.target.value;
                setCustomEmojiInput(raw);
                const parsed = extractFirstEmojiOrSymbol(raw);
                onChange({ emoji: parsed || undefined, icon: undefined });
              }}
              placeholder="Pega o escribe cualquier emoji de tu teclado..."
              className="flex-1 min-h-[42px] px-3 rounded-xl bg-surface border border-white/[0.1] text-sm text-[#EDF1F5] placeholder:text-[#667082] focus:outline-none focus:border-accent"
            />
          </div>

          {/* Curated quick-tap grid */}
          <div className={`space-y-2.5 overflow-y-auto pr-1 ${compact ? 'max-h-[195px]' : 'max-h-[240px]'}`}>
            {SFX_EMOJI_GROUPS.map((group) => (
              <div key={group.label} className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#8B95A6]">{group.label}</div>
                <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                  {group.emojis.map((em, i) => {
                    const selected = emoji === em;
                    return (
                      <button
                        key={`${group.label}-${em}-${i}`}
                        type="button"
                        onClick={() => {
                          setCustomEmojiInput(em);
                          onChange({ emoji: em, icon: undefined });
                        }}
                        className={`min-h-[44px] rounded-xl border text-xl flex items-center justify-center transition active:scale-95 ${
                          selected
                            ? 'border-accent bg-accent/20 ring-1 ring-accent/50'
                            : 'border-white/[0.08] bg-elevated/60 hover:bg-elevated hover:border-white/20'
                        }`}
                      >
                        {em}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <FolderIconGallery
          value={icon || CATEGORY_FALLBACK_ICON[category || 'escena']}
          compact={compact}
          onChange={(nextIcon) => {
            setCustomEmojiInput('');
            onChange({ emoji: undefined, icon: nextIcon });
          }}
        />
      )}
    </div>
  );
};
