import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { YouTubeAuthStatus } from '../services/freeMusicApi';

interface YouTubeAuthBannerProps {
  ytAuthStatus?: YouTubeAuthStatus;
  ytAuthBusy?: boolean;
  onStartYtAuth?: () => void;
  onLogoutYtAuth?: () => void;
  /** Shown when a download failed with LOGIN_REQUIRED */
  highlighted?: boolean;
  reasonMessage?: string;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
}

export const YouTubeAuthBanner: React.FC<YouTubeAuthBannerProps> = ({
  ytAuthStatus,
  ytAuthBusy = false,
  onStartYtAuth,
  onLogoutYtAuth,
  highlighted = false,
  reasonMessage,
  onRetry,
  retryLabel = 'Reintentar descarga',
  onDismiss,
}) => {
  const [copied, setCopied] = useState(false);

  if (!ytAuthStatus?.available) return null;

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be blocked in some contexts; ignore
    }
  };

  if (ytAuthStatus.authenticated) {
    if (onRetry) {
      return (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-emerald-200 min-w-0">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>YouTube vinculado. Ya puedes descargar audio para uso offline.</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[36px] px-3.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:bg-accent-light transition"
            >
              {retryLabel}
            </button>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Cerrar aviso"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#9DA7B8] hover:text-[#EDF1F5]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-white/[0.08] bg-surface/70 text-[11px] text-[#9DA7B8]">
        <span className="inline-flex items-center gap-1.5 text-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>YouTube vinculado · descargas offline activas</span>
        </span>
        {onLogoutYtAuth && (
          <button
            type="button"
            disabled={ytAuthBusy}
            onClick={onLogoutYtAuth}
            className="text-[#8B95A6] hover:text-[#EDF1F5] underline shrink-0 disabled:opacity-50"
          >
            Desvincular
          </button>
        )}
      </div>
    );
  }

  const pending = ytAuthStatus.pending;

  if (pending) {
    return (
      <div className="rounded-xl border border-accent/45 bg-accent/10 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="text-sm font-semibold text-[#EDF1F5] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-accent-light shrink-0" />
              <span>Vincula tu cuenta de YouTube (un solo paso)</span>
            </div>
            <p className="text-xs text-[#C7D0DC] leading-relaxed">
              YouTube pide confirmar tu sesión en este servidor para poder descargar audio al
              dispositivo y escucharlo sin datos ni Wi-Fi.
            </p>
          </div>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Cerrar"
              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#9DA7B8] hover:text-[#EDF1F5] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="rounded-lg border border-white/[0.1] bg-canvas/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[11px] text-[#8B95A6]">
              1. Abre{' '}
              <a
                href={pending.verificationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-light underline inline-flex items-center gap-1"
              >
                {pending.verificationUrl.replace(/^https?:\/\//, '')}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="text-[11px] text-[#8B95A6]">2. Introduce este código:</div>
            <div className="font-mono-tabular text-xl font-bold tracking-[0.14em] text-accent-light select-all">
              {pending.userCode}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => handleCopyCode(pending.userCode)}
              className="min-h-[40px] px-3 rounded-lg border border-white/[0.12] bg-elevated text-xs font-medium text-[#EDF1F5] hover:border-accent/60 inline-flex items-center gap-1.5 transition"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar código</span>
                </>
              )}
            </button>
            <a
              href={pending.verificationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:bg-accent-light inline-flex items-center gap-1.5 transition"
            >
              <span>Abrir Google</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <p className="text-[11px] text-[#9DA7B8]">
          Al confirmar en Google se activa automáticamente aquí. Luego pulsa de nuevo{' '}
          <strong className="text-[#EDF1F5]">Descargar offline</strong>.
        </p>
      </div>
    );
  }

  if (!highlighted) return null;

  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="text-sm font-semibold text-[#EDF1F5] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Necesitas vincular YouTube para descargar offline</span>
          </div>
          <p className="text-xs text-[#D6DCE6] leading-relaxed">
            {reasonMessage ||
              'YouTube bloquea las descargas anónimas en este servidor. Vincula tu cuenta una sola vez para guardar pistas compactas en tu dispositivo y reproducirlas sin datos ni Wi-Fi.'}
          </p>
          {ytAuthStatus.error && (
            <p className="text-xs text-rose-300 pt-0.5">{ytAuthStatus.error}</p>
          )}
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Cerrar"
            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#9DA7B8] hover:text-[#EDF1F5] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {onStartYtAuth && (
          <button
            type="button"
            disabled={ytAuthBusy}
            onClick={onStartYtAuth}
            className="min-h-[42px] px-4 rounded-lg bg-accent text-accent-contrast text-xs font-semibold hover:bg-accent-light disabled:opacity-60 inline-flex items-center gap-2 transition"
          >
            {ytAuthBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            <span>{ytAuthBusy ? 'Generando código...' : 'Vincular YouTube'}</span>
          </button>
        )}
        <span className="text-[11px] text-[#9DA7B8]">
          También puedes importar archivos locales (.mp3, .ogg, .wav) sin vincular nada.
        </span>
      </div>
    </div>
  );
};
