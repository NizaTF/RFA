import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Check,
  Coffee,
  Download,
  ExternalLink,
  Github,
  HardDrive,
  Loader2,
  Package,
  Palette,
  RotateCcw,
  Sliders,
  Smartphone,
  Type,
  Upload,
  Zap,
} from 'lucide-react';
import rfaLogoUrl from '../assets/images/rfa_custom_logo_1796395849911.jpg';
import {
  APP_ACCENT_PRESETS,
  APP_BG_PRESETS,
  APP_FONT_PRESETS,
  resolvePalette,
} from '../services/appearance';
import { formatBytes, getLocalMediaStats } from '../services/localMedia';
import {
  AppAppearanceSettings,
  AppCardRadius,
  AppTextScale,
} from '../types/audio';

interface SettingsViewProps {
  settings: AppAppearanceSettings;
  onUpdate: (patch: Partial<AppAppearanceSettings>) => void;
  onReset: () => void;
  onExportFullArchive: () => Promise<{ ok: boolean; message: string }>;
  onImportArchiveFile: (file: File) => Promise<{ ok: boolean; message: string }>;
}

const APP_VERSION = '1.0.0';

const TEXT_SCALE_OPTIONS: { id: AppTextScale; label: string; hint: string }[] = [
  { id: 'compact', label: 'Compacto', hint: 'Más contenido visible' },
  { id: 'normal', label: 'Normal', hint: 'Equilibrio estándar' },
  { id: 'large', label: 'Grande', hint: 'Ideal para mesa' },
];

const CARD_RADIUS_OPTIONS: { id: AppCardRadius; label: string }[] = [
  { id: 'sharp', label: 'Angular' },
  { id: 'balanced', label: 'Equilibrado' },
  { id: 'soft', label: 'Suave' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdate,
  onReset,
  onExportFullArchive,
  onImportArchiveFile,
}) => {
  const palette = resolvePalette(settings);
  const [localStats, setLocalStats] = useState<{
    count: number;
    totalBytes: number;
    musicCount: number;
    sfxCount: number;
  }>({ count: 0, totalBytes: 0, musicCount: 0, sfxCount: 0 });
  const [archiveBusy, setArchiveBusy] = useState<'export' | 'import' | null>(null);
  const [archiveNotice, setArchiveNotice] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [batteryInfo, setBatteryInfo] = useState<{ level: number; charging: boolean } | null>(
    null
  );
  const archiveInputRef = useRef<HTMLInputElement | null>(null);

  const refreshLocalStats = useCallback(async () => {
    const stats = await getLocalMediaStats();
    setLocalStats(stats);
  }, []);

  useEffect(() => {
    let mounted = true;
    getLocalMediaStats().then((stats) => {
      if (mounted) setLocalStats(stats);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    type BatteryManagerLike = {
      level: number;
      charging: boolean;
      addEventListener: (type: string, cb: () => void) => void;
      removeEventListener: (type: string, cb: () => void) => void;
    };
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (typeof nav.getBattery !== 'function') return;

    let active = true;
    let mgr: BatteryManagerLike | null = null;
    const sync = () => {
      if (!active || !mgr) return;
      setBatteryInfo({ level: Math.round(mgr.level * 100), charging: mgr.charging });
    };

    nav
      .getBattery()
      .then((b) => {
        if (!active) return;
        mgr = b;
        sync();
        b.addEventListener('levelchange', sync);
        b.addEventListener('chargingchange', sync);
      })
      .catch(() => {
        // ignore unsupported battery API errors
      });

    return () => {
      active = false;
      if (mgr) {
        mgr.removeEventListener('levelchange', sync);
        mgr.removeEventListener('chargingchange', sync);
      }
    };
  }, []);

  const handleExportClick = async () => {
    setArchiveBusy('export');
    setArchiveNotice(null);
    const res = await onExportFullArchive();
    setArchiveBusy(null);
    setArchiveNotice({ ok: res.ok, text: res.message });
  };

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setArchiveBusy('import');
    setArchiveNotice(null);
    const res = await onImportArchiveFile(file);
    setArchiveBusy(null);
    setArchiveNotice({ ok: res.ok, text: res.message });
    if (res.ok) {
      await refreshLocalStats();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDF1F5]">
            Ajustes
          </h2>
          <p className="text-sm text-[#8B95A6] mt-1">
            Personaliza el aspecto de la consola, el rendimiento móvil y tus copias .rfa.
          </p>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="min-h-[40px] px-3.5 rounded-xl border border-white/[0.1] bg-surface text-xs font-medium text-[#B8C2D1] hover:text-accent-light hover:border-accent/50 inline-flex items-center gap-1.5 transition shrink-0 self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restaurar tema</span>
        </button>
      </div>

      {/* Full-Width Live Preview Strip */}
      <div className="rounded-2xl border border-white/[0.08] bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-[#6E7889]">
            Vista previa · {palette.fontPreset.label}
          </div>
          <div className="font-display text-lg font-semibold text-[#EDF1F5] truncate mt-0.5">
            Taberna del Dragón Dorado
          </div>
          <div className="text-xs text-[#8B95A6] truncate">
            Texto de lectura · <span className="text-accent-light">elemento activo</span> ·{' '}
            <span className="font-mono-tabular">02:48</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3.5 py-2 rounded-lg bg-accent text-accent-contrast text-xs font-semibold">
            Reproducir
          </span>
          <span className="px-3.5 py-2 rounded-lg border border-accent/45 bg-accent/12 text-accent-light text-xs font-medium">
            En bucle
          </span>
        </div>
      </div>

      {/* 2-Column Bento Grid on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Font & Text Size */}
        <section className="rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#EDF1F5]">
            <Type className="w-4 h-4 text-accent" />
            <span>Tipografía y tamaño</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {APP_FONT_PRESETS.map((preset) => {
              const selected = settings.fontId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onUpdate({ fontId: preset.id })}
                  className={`min-h-[62px] px-3 py-2 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                    selected
                      ? 'border-accent bg-accent/12 text-[#EDF1F5]'
                      : 'border-white/[0.08] bg-canvas/60 text-[#D1DAE6] hover:border-white/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className="text-sm font-semibold truncate"
                      style={{ fontFamily: preset.display }}
                    >
                      {preset.label}
                    </div>
                    <div
                      className="text-[11px] text-[#8B95A6] truncate mt-0.5"
                      style={{ fontFamily: preset.sans }}
                    >
                      {preset.sample}
                    </div>
                  </div>
                  {selected && (
                    <span className="w-5 h-5 rounded-full bg-accent text-accent-contrast flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="text-xs text-[#8B95A6]">Escala general</div>
            <div className="grid grid-cols-3 gap-2">
              {TEXT_SCALE_OPTIONS.map((opt) => {
                const active = settings.textScale === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdate({ textScale: opt.id })}
                    className={`min-h-[48px] px-2 py-2 rounded-xl border text-center transition ${
                      active
                        ? 'border-accent bg-accent text-accent-contrast font-semibold'
                        : 'border-white/[0.08] bg-canvas/60 text-[#B8C2D1] hover:text-[#EDF1F5]'
                    }`}
                  >
                    <div className="text-xs">{opt.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        active ? 'opacity-80' : 'text-[#6E7889]'
                      }`}
                    >
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Background Color */}
        <section className="rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#EDF1F5]">
              <Palette className="w-4 h-4 text-accent" />
              <span>Fondo de la aplicación</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#8B95A6]">
              {palette.bg}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {APP_BG_PRESETS.map((preset) => {
              const selected = settings.bgPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onUpdate({ bgPreset: preset.id })}
                  className={`min-h-[50px] px-3 py-2 rounded-xl border flex items-center gap-2.5 text-left transition ${
                    selected
                      ? 'border-accent bg-accent/12 text-[#EDF1F5]'
                      : 'border-white/[0.08] bg-canvas/55 text-[#D1DAE6] hover:border-white/20'
                  }`}
                >
                  <span
                    className="w-7 h-7 rounded-lg border border-white/20 shrink-0 flex items-center justify-center"
                    style={{
                      background: `linear-gradient(135deg, ${preset.bg} 55%, ${preset.surface} 100%)`,
                    }}
                  >
                    {selected && <Check className="w-3.5 h-3.5 text-accent-light" />}
                  </span>
                  <span className="text-xs font-medium truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-canvas/55 px-3 py-2.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#EDF1F5]">Fondo personalizado</div>
              <div className="text-[11px] text-[#6E7889]">
                Ajustado a tono oscuro para lectura clara
              </div>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input
                type="color"
                value={settings.customBgColor}
                onChange={(e) =>
                  onUpdate({
                    bgPreset: 'custom',
                    customBgColor: e.target.value.toUpperCase(),
                  })
                }
                aria-label="Elegir color de fondo personalizado"
                className="w-9 h-8 rounded-lg border border-white/20 bg-transparent cursor-pointer"
              />
              <span
                className={`text-xs font-mono-tabular ${
                  settings.bgPreset === 'custom' ? 'text-accent-light' : 'text-[#8B95A6]'
                }`}
              >
                {settings.customBgColor}
              </span>
            </label>
          </div>

          <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#EDF1F5]">Brillo ambiental</div>
              <div className="text-[11px] text-[#6E7889]">
                Halo sutil superior con el color de acento
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.bgAtmosphere}
              onChange={(e) => onUpdate({ bgAtmosphere: e.target.checked })}
              className="w-4 h-4 accent-accent shrink-0"
            />
          </label>
        </section>

        {/* Accent Color */}
        <section className="rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#EDF1F5]">
              <Sliders className="w-4 h-4 text-accent" />
              <span>Color de acento</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-accent-light">
              {palette.accent}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {APP_ACCENT_PRESETS.map((preset) => {
              const selected = settings.accentPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onUpdate({ accentPreset: preset.id })}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border flex items-center gap-2.5 text-left transition ${
                    selected
                      ? 'border-accent bg-accent/12 text-[#EDF1F5]'
                      : 'border-white/[0.08] bg-canvas/55 text-[#D1DAE6] hover:border-white/20'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full shrink-0 border border-white/20 flex items-center justify-center"
                    style={{ backgroundColor: preset.color, color: preset.contrast }}
                  >
                    {selected && <Check className="w-3 h-3" />}
                  </span>
                  <span className="text-xs font-medium truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-canvas/55 px-3 py-2.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#EDF1F5]">Color personalizado</div>
              <div className="text-[11px] text-[#6E7889]">
                Aplica a botones, controles y barras
              </div>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input
                type="color"
                value={settings.customAccentColor}
                onChange={(e) =>
                  onUpdate({
                    accentPreset: 'custom',
                    customAccentColor: e.target.value.toUpperCase(),
                  })
                }
                aria-label="Elegir color de selección personalizado"
                className="w-9 h-8 rounded-lg border border-white/20 bg-transparent cursor-pointer"
              />
              <span
                className={`text-xs font-mono-tabular ${
                  settings.accentPreset === 'custom' ? 'text-accent-light' : 'text-[#8B95A6]'
                }`}
              >
                {settings.customAccentColor}
              </span>
            </label>
          </div>
        </section>

        {/* Card Style & Mobile Performance */}
        <section className="rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#EDF1F5]">
            <Zap className="w-4 h-4 text-accent" />
            <span>Estilo y rendimiento</span>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs text-[#8B95A6]">Radio de bordes</div>
            <div className="grid grid-cols-3 gap-2">
              {CARD_RADIUS_OPTIONS.map((opt) => {
                const active = settings.cardRadius === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdate({ cardRadius: opt.id })}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium transition ${
                      active
                        ? 'border-accent bg-accent text-accent-contrast font-semibold'
                        : 'border-white/[0.08] bg-canvas/55 text-[#B8C2D1] hover:text-[#EDF1F5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] pt-1">
            <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#EDF1F5]">Reducir animaciones</div>
                <div className="text-[11px] text-[#6E7889]">
                  Más fluido en móviles antiguos
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.reduceMotion}
                onChange={(e) => onUpdate({ reduceMotion: e.target.checked })}
                className="w-4 h-4 accent-accent shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer">
              <div className="min-w-0 flex items-start gap-2">
                <BatteryCharging className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#EDF1F5] flex items-center gap-2 flex-wrap">
                    <span>Ahorro de batería</span>
                    {batteryInfo && (
                      <span className="text-[10px] font-mono-tabular text-accent-light">
                        {batteryInfo.level}%{batteryInfo.charging ? ' · cargando' : ''}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#6E7889]">
                    Quita desenfoques y limita precargas en segundo plano
                  </div>
                  {batteryInfo &&
                    batteryInfo.level <= 25 &&
                    !batteryInfo.charging &&
                    !settings.batterySaver && (
                      <div className="text-[11px] text-amber-300 mt-1">
                        Batería baja detectada: recomendado activar.
                      </div>
                    )}
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.batterySaver}
                onChange={(e) => onUpdate({ batterySaver: e.target.checked })}
                className="w-4 h-4 accent-accent shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-2.5 cursor-pointer">
              <div className="min-w-0 flex items-start gap-2">
                <Smartphone className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#EDF1F5]">Vibración háptica</div>
                  <div className="text-[11px] text-[#6E7889]">
                    Respuesta táctil en pads y controles móviles
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.haptics}
                onChange={(e) => onUpdate({ haptics: e.target.checked })}
                className="w-4 h-4 accent-accent shrink-0"
              />
            </label>
          </div>
        </section>

        {/* Local Storage & .rfa Full Backup */}
        <section className="rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/30 text-accent-light flex items-center justify-center shrink-0">
                <HardDrive className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#EDF1F5]">
                  Almacenamiento local
                </div>
                <div className="text-xs text-[#8B95A6] truncate">
                  {localStats.count === 0
                    ? 'Ningún archivo guardado'
                    : `${localStats.musicCount} pistas · ${localStats.sfxCount} efectos`}
                </div>
              </div>
            </div>
            <span className="text-xs font-mono-tabular text-accent-light shrink-0">
              {formatBytes(localStats.totalBytes)}
            </span>
          </div>

          <div className="pt-3 border-t border-white/[0.07] space-y-3">
            <div className="flex items-start gap-2">
              <Package className="w-4 h-4 text-accent mt-0.5 shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#EDF1F5]">
                  Pack completo (.rfa)
                </h3>
                <p className="text-xs text-[#8B95A6] mt-0.5 leading-relaxed">
                  Incluye carpetas, canciones, soundboard, archivos locales, ecualizador y tema.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={archiveBusy !== null}
                onClick={handleExportClick}
                className="min-h-[42px] px-3.5 rounded-xl bg-accent text-accent-contrast text-xs font-semibold hover:bg-accent-light disabled:opacity-60 inline-flex items-center justify-center gap-2 transition"
              >
                {archiveBusy === 'export' ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>Exportar todo (.rfa)</span>
              </button>

              <button
                type="button"
                disabled={archiveBusy !== null}
                onClick={() => archiveInputRef.current?.click()}
                className="min-h-[42px] px-3.5 rounded-xl border border-white/[0.12] bg-elevated text-xs font-semibold text-[#EDF1F5] hover:border-accent/60 hover:text-accent-light disabled:opacity-60 inline-flex items-center justify-center gap-2 transition"
              >
                {archiveBusy === 'import' ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Upload className="w-4 h-4 shrink-0" />
                )}
                <span>Importar (.rfa / .json)</span>
              </button>

              <input
                ref={archiveInputRef}
                type="file"
                accept=".rfa,.json,application/json,application/octet-stream"
                onChange={handleImportChange}
                className="hidden"
              />
            </div>

            {archiveNotice && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs ${
                  archiveNotice.ok
                    ? 'border-accent/40 bg-accent/12 text-accent-light'
                    : 'border-rose-500/40 bg-rose-500/12 text-rose-200'
                }`}
              >
                {archiveNotice.text}
              </div>
            )}
          </div>
        </section>

        {/* About RFA, Version, Credits & Support */}
        <section className="rounded-2xl border border-white/[0.08] bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={rfaLogoUrl}
                alt="Logo de RFA — Roll For Ambience"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover border border-accent/40 shrink-0"
              />
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#EDF1F5]">
                  RFA — Roll For Ambience
                </h3>
                <p className="text-xs text-[#8B95A6] mt-0.5">
                  Creado por <strong className="font-medium text-[#EDF1F5]">NizaTF</strong>{' '}
                  (Nico Talens)
                </p>
              </div>
            </div>
            <span className="text-xs font-mono-tabular text-accent-light shrink-0">
              v{APP_VERSION}
            </span>
          </div>

          <p className="text-xs text-[#8B95A6] leading-relaxed">
            Consola gratuita de música ambiental y{' '}
            <strong className="font-medium text-[#D1DAE6]">DnD soundboard</strong> para partidas
            de rol. Funciona exclusivamente con YouTube (búsqueda y descarga ultraligera offline)
            y tus propios archivos locales.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <a
              href="https://github.com/NizaTF/Roll-For-Ambience"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 rounded-xl border border-white/[0.12] bg-elevated text-xs font-semibold text-[#EDF1F5] hover:border-accent/60 hover:text-accent-light inline-flex items-center justify-center gap-2 transition"
            >
              <Github className="w-4 h-4 shrink-0" />
              <span>Proyecto en GitHub</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </a>

            <a
              href="https://buymeacoffee.com/NizaTF"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 rounded-xl bg-accent text-accent-contrast text-xs font-semibold hover:bg-accent-light inline-flex items-center justify-center gap-2 transition"
            >
              <Coffee className="w-4 h-4 shrink-0" />
              <span>Cómprame un café</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-75 shrink-0" />
            </a>
          </div>
        </section>
      </div>
    </div>
  );
};
