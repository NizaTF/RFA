import { YouTubeSearchResult } from '../types/audio';
import { SavedLocalAudioInfo, saveLocalAudioFile } from './localMedia';

export function parseYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;

      const parts = url.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export async function fetchYouTubeMeta(videoId: string): Promise<{
  title: string;
  author: string;
  thumbnail: string;
}> {
  const fallback = {
    title: `Pista de YouTube (${videoId})`,
    author: 'YouTube',
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };

  try {
    const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    const res = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`);
    if (!res.ok) return fallback;
    const json = await res.json();
    return {
      title: typeof json?.title === 'string' && json.title ? json.title : fallback.title,
      author:
        typeof json?.author_name === 'string' && json.author_name
          ? json.author_name
          : fallback.author,
      thumbnail:
        typeof json?.thumbnail_url === 'string' && json.thumbnail_url
          ? json.thumbnail_url
          : fallback.thumbnail,
    };
  } catch {
    return fallback;
  }
}

const PIPED_INSTANCES = [
  'https://api.piped.private.coffee',
  'https://pipedapi.ducks.party',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.leptons.xyz',
  'https://pipedapi.adminforge.de',
  'https://pipedapi.nosebs.ru',
  'https://pipedapi.drgns.space',
  'https://pipedapi-libre.kavin.rocks',
];

const INVIDIOUS_INSTANCES = [
  'https://yewtu.be',
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://invidious.tiekoetter.com',
  'https://yt.chocolatemoo53.com',
];

export interface ResolvedAudioStream {
  url: string;
  duration?: number;
  resolvedAt: number;
  isBackendStream?: boolean;
  requiresLogin?: boolean;
}

export interface YouTubeAuthStatus {
  available: boolean;
  authenticated: boolean;
  pending?: {
    verificationUrl: string;
    userCode: string;
    expiresAt: number;
  } | null;
  error?: string | null;
}

const ytAudioStreamCache = new Map<string, ResolvedAudioStream>();
let cachedDynamicPipedHosts: string[] | null = null;
let backendAvailableCache: boolean | null = null;
let backendProbePromise: Promise<boolean> | null = null;

export function isBackendAvailableSync(): boolean | null {
  return backendAvailableCache;
}

export async function checkBackendAvailable(): Promise<boolean> {
  if (backendAvailableCache !== null) return backendAvailableCache;
  if (backendProbePromise) return backendProbePromise;

  backendProbePromise = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1400);
    try {
      const res = await fetch('./api/health', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) {
        backendAvailableCache = false;
        return false;
      }
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        backendAvailableCache = false;
        return false;
      }
      const json = (await res.json()) as { ok?: boolean };
      backendAvailableCache = Boolean(json?.ok);
      return backendAvailableCache;
    } catch {
      backendAvailableCache = false;
      return false;
    } finally {
      window.clearTimeout(timer);
    }
  })();

  return backendProbePromise;
}

export async function getYouTubeAuthStatus(): Promise<YouTubeAuthStatus> {
  const hasBackend = await checkBackendAvailable();
  if (!hasBackend) {
    return { available: false, authenticated: false };
  }
  try {
    const res = await fetch('./api/youtube/auth/status', { cache: 'no-store' });
    if (!res.ok) return { available: false, authenticated: false };
    return (await res.json()) as YouTubeAuthStatus;
  } catch {
    return { available: false, authenticated: false };
  }
}

export async function startYouTubeDeviceAuth(): Promise<YouTubeAuthStatus> {
  const res = await fetch('./api/youtube/auth/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  const json = (await res.json()) as YouTubeAuthStatus;
  return { ...json, available: true };
}

export async function logoutYouTubeAuth(): Promise<void> {
  try {
    await fetch('./api/youtube/auth/logout', { method: 'POST' });
    ytAudioStreamCache.clear();
  } catch {
    // ignore
  }
}

export function invalidateYouTubeAudioStream(videoId: string): void {
  ytAudioStreamCache.delete(videoId);
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  } finally {
    window.clearTimeout(timer);
  }
}

async function probeCorsMediaUrl(url: string, timeoutMs = 4000): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      headers: { Range: 'bytes=0-1023' },
      signal: controller.signal,
    });
    const okStatus = res.ok || res.status === 206;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const isMediaContent =
      !ct.includes('text/html') &&
      !ct.includes('application/json') &&
      !ct.includes('text/plain');
    try {
      await res.body?.cancel();
    } catch {
      // ignore
    }
    return okStatus && isMediaContent;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

async function pickFirstPlayableUrl(urls: string[]): Promise<string | null> {
  const unique = Array.from(new Set(urls.filter((u) => typeof u === 'string' && u.startsWith('http'))));
  for (const url of unique.slice(0, 4)) {
    if (await probeCorsMediaUrl(url)) {
      return url;
    }
  }
  return null;
}

async function tryPipedInstance(instance: string, videoId: string): Promise<ResolvedAudioStream> {
  const data = await fetchJsonWithTimeout(
    `${instance}/streams/${encodeURIComponent(videoId)}`,
    4500
  );
  const audioStreams = Array.isArray(data.audioStreams)
    ? (data.audioStreams as Array<Record<string, unknown>>)
    : [];

  const usableAudio = audioStreams
    .filter((s) => typeof s.url === 'string' && s.url.startsWith('http'))
    .sort((a, b) => {
      const aM4a = String(a.mimeType || '').includes('mp4') ? 1 : 0;
      const bM4a = String(b.mimeType || '').includes('mp4') ? 1 : 0;
      if (aM4a !== bM4a) return bM4a - aM4a;
      return Number(b.bitrate || 0) - Number(a.bitrate || 0);
    });

  const preferredAudio = usableAudio.find((s) => Number(s.bitrate || 0) <= 192000);
  const candidates: string[] = [];
  if (preferredAudio) candidates.push(String(preferredAudio.url));
  for (const s of usableAudio) {
    candidates.push(String(s.url));
  }

  // Fallback to combined progressive MP4 streams (exclude broken odycdn mirrors)
  if (Array.isArray(data.videoStreams)) {
    const videoStreams = data.videoStreams as Array<Record<string, unknown>>;
    for (const s of videoStreams) {
      const url = String(s.url || '');
      const mime = String(s.mimeType || '');
      if (
        url.startsWith('http') &&
        !s.videoOnly &&
        mime.includes('mp4') &&
        !url.includes('odycdn.com')
      ) {
        candidates.push(url);
      }
    }
  }

  const verifiedUrl = await pickFirstPlayableUrl(candidates);
  if (!verifiedUrl) throw new Error('No playable CORS stream from Piped');

  const dur = typeof data.duration === 'number' && data.duration > 0 ? data.duration : undefined;

  return {
    url: verifiedUrl,
    duration: dur,
    resolvedAt: Date.now(),
  };
}

async function tryInvidiousInstance(instance: string, videoId: string): Promise<ResolvedAudioStream> {
  const data = await fetchJsonWithTimeout(
    `${instance}/api/v1/videos/${encodeURIComponent(videoId)}`,
    4500
  );
  const formats = Array.isArray(data.adaptiveFormats)
    ? (data.adaptiveFormats as Array<Record<string, unknown>>)
    : [];

  const audioFormats = formats
    .filter((f) => String(f.type || '').startsWith('audio/') && f.itag)
    .sort((a, b) => {
      const aMp4 = String(a.type || '').includes('mp4') ? 1 : 0;
      const bMp4 = String(b.type || '').includes('mp4') ? 1 : 0;
      if (aMp4 !== bMp4) return bMp4 - aMp4;
      return Number(b.bitrate || 0) - Number(a.bitrate || 0);
    });

  if (!audioFormats.length) throw new Error('No audio adaptiveFormats');
  const chosen = audioFormats.find((f) => Number(f.bitrate || 0) <= 192000) || audioFormats[0];
  const dur = typeof data.lengthSeconds === 'number' && data.lengthSeconds > 0 ? data.lengthSeconds : undefined;

  const proxiedUrl = `${instance}/latest_version?id=${encodeURIComponent(
    videoId
  )}&itag=${encodeURIComponent(String(chosen.itag))}&local=true`;

  const verifiedUrl = await pickFirstPlayableUrl([proxiedUrl]);
  if (!verifiedUrl) throw new Error('Invidious local proxy rejected CORS probe');

  return {
    url: verifiedUrl,
    duration: dur,
    resolvedAt: Date.now(),
  };
}

async function getDynamicPipedInstances(): Promise<string[]> {
  if (cachedDynamicPipedHosts) return cachedDynamicPipedHosts;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      'https://raw.githubusercontent.com/TeamPiped/documentation/main/content/docs/public-instances/index.md',
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (!res.ok) return [];
    const md = await res.text();
    const matches = md.match(/https:\/\/[a-zA-Z0-9.-]+/g) || [];
    const known = new Set(PIPED_INSTANCES);
    const extra = Array.from(new Set(matches)).filter(
      (u) =>
        !known.has(u) &&
        !u.includes('github.com') &&
        !u.includes('piped.video') &&
        !u.includes('shields.io')
    );
    cachedDynamicPipedHosts = extra;
    return extra;
  } catch {
    return [];
  }
}

async function tryBackendResolve(videoId: string): Promise<{
  stream: ResolvedAudioStream | null;
  requiresLogin: boolean;
}> {
  const hasBackend = await checkBackendAvailable();
  if (!hasBackend) return { stream: null, requiresLogin: false };

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(`./api/youtube/resolve?v=${encodeURIComponent(videoId)}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return { stream: null, requiresLogin: false };
    const data = (await res.json()) as {
      ok?: boolean;
      streamUrl?: string;
      duration?: number;
      reason?: string;
    };
    if (data?.ok && data.streamUrl) {
      const normalizedUrl = data.streamUrl.startsWith('/') ? `.${data.streamUrl}` : data.streamUrl;
      return {
        stream: {
          url: normalizedUrl,
          duration: typeof data.duration === 'number' && data.duration > 0 ? data.duration : undefined,
          resolvedAt: Date.now(),
          isBackendStream: true,
        },
        requiresLogin: false,
      };
    }
    return {
      stream: null,
      requiresLogin: data?.reason === 'LOGIN_REQUIRED',
    };
  } catch {
    return { stream: null, requiresLogin: false };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function resolveYouTubeAudioStream(
  videoId: string
): Promise<ResolvedAudioStream | null> {
  const cached = ytAudioStreamCache.get(videoId);
  if (cached && cached.url && Date.now() - cached.resolvedAt < 15 * 60 * 1000) {
    return cached;
  }

  // 1. Prefer same-origin server stream (/api/youtube/resolve -> /api/youtube/stream)
  const backendResult = await tryBackendResolve(videoId);
  if (backendResult.stream) {
    ytAudioStreamCache.set(videoId, backendResult.stream);
    return backendResult.stream;
  }

  // 2. Fallback to public Piped / Invidious CORS bridges (static hosting / offline server)
  try {
    const first = await Promise.any([
      ...PIPED_INSTANCES.map((inst) => tryPipedInstance(inst, videoId)),
      ...INVIDIOUS_INSTANCES.map((inst) => tryInvidiousInstance(inst, videoId)),
    ]);
    ytAudioStreamCache.set(videoId, first);
    return first;
  } catch {
    const extras = await getDynamicPipedInstances();
    if (extras.length > 0) {
      try {
        const recovered = await Promise.any(
          extras.slice(0, 8).map((inst) => tryPipedInstance(inst, videoId))
        );
        ytAudioStreamCache.set(videoId, recovered);
        return recovered;
      } catch {
        // return login marker if backend requested login
      }
    }
    if (backendResult.requiresLogin) {
      return {
        url: '',
        resolvedAt: Date.now(),
        requiresLogin: true,
      };
    }
    return null;
  }
}

async function tryPipedSearch(
  instance: string,
  query: string
): Promise<YouTubeSearchResult[]> {
  const data = await fetchJsonWithTimeout(
    `${instance}/search?q=${encodeURIComponent(query)}&filter=videos`,
    4500
  );
  const items = Array.isArray(data.items)
    ? (data.items as Array<Record<string, unknown>>)
    : [];
  const results: YouTubeSearchResult[] = [];
  for (const item of items) {
    if (item.type && item.type !== 'stream') continue;
    const rawUrl = String(item.url || '');
    const id = parseYouTubeId(rawUrl.startsWith('/') ? `https://www.youtube.com${rawUrl}` : rawUrl);
    if (!id) continue;
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!title) continue;
    const author =
      typeof item.uploaderName === 'string' && item.uploaderName.trim()
        ? item.uploaderName.trim()
        : 'YouTube';
    const dur =
      typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration > 0
        ? Math.round(item.duration)
        : undefined;
    const thumb =
      typeof item.thumbnail === 'string' && /^https?:\/\//i.test(item.thumbnail)
        ? item.thumbnail
        : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    results.push({
      id,
      title,
      author,
      duration: dur,
      thumbnail: thumb,
      url: `https://www.youtube.com/watch?v=${id}`,
    });
    if (results.length >= 16) break;
  }
  if (results.length === 0) throw new Error('No Piped results');
  return results;
}

async function tryInvidiousSearch(
  instance: string,
  query: string
): Promise<YouTubeSearchResult[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(
      `${instance}/api/v1/search?q=${encodeURIComponent(query)}&type=video`,
      { signal: controller.signal }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(list)) throw new Error('Invalid Invidious response');
    const results: YouTubeSearchResult[] = [];
    for (const item of list) {
      const id = typeof item.videoId === 'string' ? item.videoId.trim() : '';
      if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) continue;
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      if (!title) continue;
      const author =
        typeof item.author === 'string' && item.author.trim()
          ? item.author.trim()
          : 'YouTube';
      const dur =
        typeof item.lengthSeconds === 'number' &&
        Number.isFinite(item.lengthSeconds) &&
        item.lengthSeconds > 0
          ? Math.round(item.lengthSeconds)
          : undefined;
      const thumbs = Array.isArray(item.videoThumbnails)
        ? (item.videoThumbnails as Array<{ url?: string }>)
        : [];
      const rawThumb = thumbs[0]?.url;
      const thumb =
        typeof rawThumb === 'string' && /^https?:\/\//i.test(rawThumb)
          ? rawThumb
          : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      results.push({
        id,
        title,
        author,
        duration: dur,
        thumbnail: thumb,
        url: `https://www.youtube.com/watch?v=${id}`,
      });
      if (results.length >= 16) break;
    }
    if (results.length === 0) throw new Error('No Invidious results');
    return results;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function searchYouTubeVideos(
  query: string,
  kind: 'music' | 'sfx'
): Promise<YouTubeSearchResult[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  const effectiveQuery =
    kind === 'sfx' && !/sound effect|sfx|sonido|efecto|ambience|ambiente|noise|ruido/i.test(clean)
      ? `${clean} sound effect`
      : clean;

  // 1. Try local backend route first (fastest & most reliable)
  const hasBackend = await checkBackendAvailable();
  if (hasBackend) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 9000);
      const res = await fetch(
        `./api/youtube/search?q=${encodeURIComponent(clean)}&type=${encodeURIComponent(kind)}`,
        { signal: controller.signal, cache: 'no-store' }
      );
      window.clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as { ok?: boolean; results?: YouTubeSearchResult[] };
        if (json?.ok && Array.isArray(json.results) && json.results.length > 0) {
          return json.results;
        }
      }
    } catch {
      // fall through to public instances
    }
  }

  // 2. Fallback to public Piped / Invidious search bridges (works on static GitHub Pages)
  try {
    return await Promise.any([
      ...PIPED_INSTANCES.slice(0, 6).map((inst) => tryPipedSearch(inst, effectiveQuery)),
      ...INVIDIOUS_INSTANCES.map((inst) => tryInvidiousSearch(inst, effectiveQuery)),
    ]);
  } catch {
    throw new Error(
      'No se pudo buscar en YouTube ahora mismo. Puedes pegar un enlace directo de YouTube.'
    );
  }
}

export function detectPreferredCompactFormat(): 'opus' | 'm4a' {
  try {
    const a = document.createElement('audio');
    const support = a.canPlayType('audio/ogg; codecs="opus"');
    if (support === 'probably' || support === 'maybe') {
      return 'opus';
    }
  } catch {
    // ignore
  }
  return 'm4a';
}

export type DownloadOfflineFailureReason =
  | 'LOGIN_REQUIRED'
  | 'UNAVAILABLE'
  | 'TIMEOUT'
  | 'ENCODE_FAILED'
  | 'NO_BACKEND'
  | 'TOO_LARGE'
  | 'ABORTED';

export interface DownloadOfflineResult {
  saved: SavedLocalAudioInfo | null;
  reason?: DownloadOfflineFailureReason;
  message?: string;
}

export async function downloadYouTubeOfflineDetailed(
  videoId: string,
  title: string,
  kind: 'music' | 'sfx',
  options?: {
    quality?: 'ultra' | 'tiny' | 'compact';
    durationHintSec?: number;
    onProgress?: (pct: number | null, receivedBytes: number, totalBytes?: number) => void;
    signal?: AbortSignal;
  }
): Promise<DownloadOfflineResult> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return { saved: null, reason: 'UNAVAILABLE', message: 'ID de vídeo de YouTube no válido.' };
  }
  const format = detectPreferredCompactFormat();
  const quality = options?.quality || (kind === 'sfx' ? 'tiny' : 'ultra');
  const safeName = title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || videoId;

  let backendErrorReason: DownloadOfflineFailureReason | undefined;
  let backendErrorMessage: string | undefined;

  const hasBackend = await checkBackendAvailable();
  if (hasBackend) {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => controller.abort(),
      kind === 'sfx' ? 65000 : 155000
    );
    const onExternalAbort = () => controller.abort();
    options?.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const url = `./api/youtube/download?v=${encodeURIComponent(
        videoId
      )}&format=${format}&kind=${kind}&quality=${quality}`;
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      if (res.ok) {
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('json') && !ct.includes('html')) {
          const totalHeader = Number(res.headers.get('content-length') || 0);
          let blob: Blob;
          if (res.body && options?.onProgress) {
            const reader = res.body.getReader();
            const chunks: Uint8Array[] = [];
            let received = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value && value.byteLength > 0) {
                chunks.push(value);
                received += value.byteLength;
                const pct =
                  totalHeader > 0
                    ? Math.min(99, Math.round((received / totalHeader) * 100))
                    : null;
                options.onProgress(pct, received, totalHeader > 0 ? totalHeader : undefined);
              }
            }
            blob = new Blob(chunks as BlobPart[], {
              type: ct || (format === 'opus' ? 'audio/ogg' : 'audio/mp4'),
            });
          } else {
            blob = await res.blob();
          }

          if (blob.size >= 1_000) {
            options?.onProgress?.(100, blob.size, blob.size);
            const ext = ct.includes('mp4') ? 'm4a' : format === 'opus' ? 'ogg' : 'm4a';
            const file = new File([blob], `${safeName}.${ext}`, {
              type: blob.type || (ext === 'ogg' ? 'audio/ogg' : 'audio/mp4'),
            });
            const saved = await saveLocalAudioFile(file, kind, title);
            return { saved };
          }
        }
      } else {
        let payload: { reason?: string; message?: string; error?: string } | null = null;
        try {
          payload = (await res.json()) as {
            reason?: string;
            message?: string;
            error?: string;
          };
        } catch {
          payload = null;
        }
        const rawReason = payload?.reason;
        const msg = payload?.message || payload?.error;
        if (res.status === 403 || rawReason === 'LOGIN_REQUIRED') {
          return {
            saved: null,
            reason: 'LOGIN_REQUIRED',
            message:
              msg ||
              'YouTube pide vincular tu cuenta (un solo paso) para descargar audio offline desde este servidor.',
          };
        }
        if (res.status === 504 || rawReason === 'TIMEOUT') {
          backendErrorReason = 'TIMEOUT';
          backendErrorMessage =
            msg || 'La descarga tardó demasiado desde YouTube. Inténtalo de nuevo.';
        } else if (rawReason === 'ENCODE_FAILED') {
          backendErrorReason = 'ENCODE_FAILED';
          backendErrorMessage = msg || 'No se pudo compactar el audio para guardarlo offline.';
        } else {
          backendErrorReason = 'UNAVAILABLE';
          backendErrorMessage = msg || 'No se pudo descargar el audio desde YouTube.';
        }
      }
    } catch {
      if (options?.signal?.aborted) {
        return { saved: null, reason: 'ABORTED', message: 'Descarga cancelada.' };
      }
      backendErrorReason = 'TIMEOUT';
      backendErrorMessage = 'Se agotó el tiempo esperando la descarga desde el servidor.';
    } finally {
      window.clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onExternalAbort);
    }
  } else {
    backendErrorReason = 'NO_BACKEND';
    backendErrorMessage =
      'Esta web no dispone de servidor de descarga offline para YouTube. Importa archivos locales (.mp3/.ogg/.wav) para reproducir sin conexión.';
  }

  // Fallback for static hosting (GitHub Pages) or non-auth backend errors: try direct CORS stream
  if (backendErrorReason === 'TIMEOUT') {
    return { saved: null, reason: 'TIMEOUT', message: backendErrorMessage };
  }

  try {
    const resolved = await resolveYouTubeAudioStream(videoId);
    if (!resolved || !resolved.url) {
      return {
        saved: null,
        reason: backendErrorReason || 'UNAVAILABLE',
        message:
          backendErrorMessage ||
          'No se pudo obtener el audio descargable de este vídeo de YouTube.',
      };
    }
    if (kind === 'sfx' && resolved.duration && resolved.duration > 180) {
      return {
        saved: null,
        reason: 'TOO_LARGE',
        message: 'Este efecto dura demasiado (máx. 3 min) para descarga directa.',
      };
    }
    if (kind === 'music' && resolved.duration && resolved.duration > 1200) {
      return {
        saved: null,
        reason: 'TOO_LARGE',
        message: 'Esta pista supera los 20 minutos para descarga directa en el navegador.',
      };
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), kind === 'sfx' ? 18000 : 45000);
    const onExternalAbort = () => controller.abort();
    options?.signal?.addEventListener('abort', onExternalAbort, { once: true });

    const res = await fetch(resolved.url, { signal: controller.signal });
    if (!res.ok) {
      window.clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onExternalAbort);
      return {
        saved: null,
        reason: backendErrorReason || 'UNAVAILABLE',
        message: backendErrorMessage || 'El flujo directo de audio rechazó la descarga.',
      };
    }

    const totalHeader = Number(res.headers.get('content-length') || 0);
    const maxAllowed = kind === 'sfx' ? 4_000_000 : 18_000_000;
    if (totalHeader > maxAllowed) {
      window.clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onExternalAbort);
      return {
        saved: null,
        reason: 'TOO_LARGE',
        message: 'El audio es demasiado pesado para descargarlo directamente.',
      };
    }

    let blob: Blob;
    if (res.body && options?.onProgress) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          received += value.byteLength;
          if (received > maxAllowed) {
            reader.cancel().catch(() => {});
            window.clearTimeout(timer);
            options?.signal?.removeEventListener('abort', onExternalAbort);
            return {
              saved: null,
              reason: 'TOO_LARGE',
              message: 'El audio supera el tamaño máximo permitido.',
            };
          }
          chunks.push(value);
          options.onProgress(
            totalHeader > 0 ? Math.min(99, Math.round((received / totalHeader) * 100)) : null,
            received,
            totalHeader > 0 ? totalHeader : undefined
          );
        }
      }
      blob = new Blob(chunks as BlobPart[], {
        type: res.headers.get('content-type') || 'audio/mp4',
      });
    } else {
      blob = await res.blob();
    }

    window.clearTimeout(timer);
    options?.signal?.removeEventListener('abort', onExternalAbort);

    if (blob.size < 1_000 || blob.size > maxAllowed) {
      return {
        saved: null,
        reason: blob.size > maxAllowed ? 'TOO_LARGE' : 'UNAVAILABLE',
        message:
          blob.size > maxAllowed
            ? 'El audio supera el tamaño máximo permitido.'
            : 'El archivo descargado estaba vacío o dañado.',
      };
    }
    options?.onProgress?.(100, blob.size, blob.size);
    const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'mp3';
    const file = new File([blob], `${safeName}.${ext}`, { type: blob.type || 'audio/mp4' });
    const saved = await saveLocalAudioFile(file, kind, title);
    return { saved };
  } catch {
    if (options?.signal?.aborted) {
      return { saved: null, reason: 'ABORTED', message: 'Descarga cancelada.' };
    }
    return {
      saved: null,
      reason: backendErrorReason || 'UNAVAILABLE',
      message:
        backendErrorMessage ||
        'No se pudo descargar el audio para reproducirlo sin conexión.',
    };
  }
}

export async function downloadYouTubeOfflineLight(
  videoId: string,
  title: string,
  kind: 'music' | 'sfx',
  options?: {
    quality?: 'ultra' | 'tiny' | 'compact';
    durationHintSec?: number;
    onProgress?: (pct: number | null, receivedBytes: number, totalBytes?: number) => void;
    signal?: AbortSignal;
  }
): Promise<SavedLocalAudioInfo | null> {
  const result = await downloadYouTubeOfflineDetailed(videoId, title, kind, options);
  return result.saved;
}

export async function downloadYouTubeClipAsLocalFile(
  videoId: string,
  title: string,
  durationHintSec?: number
): Promise<SavedLocalAudioInfo | null> {
  return downloadYouTubeOfflineLight(videoId, title, 'sfx', {
    quality: 'tiny',
    durationHintSec,
  });
}

export function formatDuration(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '--:--';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
