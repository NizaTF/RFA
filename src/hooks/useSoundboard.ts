import { useCallback, useEffect, useRef, useState } from 'react';
import { STARTER_SOUNDBOARD } from '../data/starterLibrary';
import { parseYouTubeId } from '../services/freeMusicApi';
import {
  deleteLocalMedia,
  getLocalMediaUrlSync,
  isLocalMediaUrl,
  resolveLocalMediaUrl,
} from '../services/localMedia';
import {
  loadIndexedDBJSON,
  loadLocalStorageJSON,
  savePersistedJSON,
} from '../services/persistence';
import { FolderIconName, SoundCategory, SoundPad } from '../types/audio';

const SOUNDBOARD_KEY = 'rfa_dnd_soundboard_v1';
const LEGACY_SOUNDBOARD_KEY = 'bardo_dnd_soundboard_v1';
const SFX_MASTER_VOL_KEY = 'rfa_dnd_sfx_master_vol_v1';

interface PadAudioInstance {
  padId: string;
  audio: HTMLAudioElement;
  gainNode: GainNode | null;
  isBlobUrl: boolean;
  fadeRafId: number | null;
  isFadingOut: boolean;
}

function sanitizePads(raw: SoundPad[]): SoundPad[] {
  return raw
    .filter((p) => {
      if (!p || typeof p.url !== 'string') return false;
      if (!p.isCustom && (p.url.includes('wikimedia.org') || p.url.includes('archive.org'))) {
        return false;
      }
      return true;
    })
    .map((p) => {
      const ytId = p.youtubeId || parseYouTubeId(p.url) || undefined;
      return ytId && ytId !== p.youtubeId ? { ...p, youtubeId: ytId } : p;
    });
}

function loadInitialPads(): SoundPad[] {
  const current = loadLocalStorageJSON<SoundPad[]>(SOUNDBOARD_KEY);
  if (Array.isArray(current)) return sanitizePads(current);
  const legacy = loadLocalStorageJSON<SoundPad[]>(LEGACY_SOUNDBOARD_KEY);
  if (Array.isArray(legacy)) return sanitizePads(legacy);
  return STARTER_SOUNDBOARD;
}

function loadInitialMasterVolume(): number {
  const saved = loadLocalStorageJSON<number>(SFX_MASTER_VOL_KEY);
  if (typeof saved === 'number' && Number.isFinite(saved)) {
    return Math.max(0, Math.min(1, saved));
  }
  return 1;
}

export interface AddPadInput {
  name: string;
  url: string;
  category: SoundCategory;
  loop: boolean;
  sourceLabel: string;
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

export function useSoundboard() {
  const [pads, setPads] = useState<SoundPad[]>(loadInitialPads);
  const [masterVolume, setMasterVolumeState] = useState<number>(loadInitialMasterVolume);
  const [activePadIds, setActivePadIds] = useState<Record<string, boolean>>({});
  const [loadingPadIds, setLoadingPadIds] = useState<Record<string, boolean>>({});
  const [padErrors, setPadErrors] = useState<Record<string, string>>({});
  const hydratedRef = useRef(false);

  const primaryMapRef = useRef<Map<string, PadAudioInstance>>(new Map());
  const extraShotsMapRef = useRef<Map<string, Set<PadAudioInstance>>>(new Map());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const monitorRafRef = useRef<number | null>(null);
  const padsRef = useRef<SoundPad[]>(pads);
  padsRef.current = pads;
  const masterVolRef = useRef<number>(masterVolume);
  masterVolRef.current = masterVolume;

  useEffect(() => {
    const hasLocal = Boolean(loadLocalStorageJSON<SoundPad[]>(SOUNDBOARD_KEY));
    if (!hasLocal) {
      loadIndexedDBJSON<SoundPad[]>(SOUNDBOARD_KEY).then((idbPads) => {
        if (Array.isArray(idbPads)) {
          setPads(sanitizePads(idbPads));
        }
        hydratedRef.current = true;
      });
    } else {
      hydratedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    savePersistedJSON(SOUNDBOARD_KEY, pads);
  }, [pads]);

  useEffect(() => {
    savePersistedJSON(SFX_MASTER_VOL_KEY, masterVolume);
  }, [masterVolume]);

  const getAudioContext = useCallback((): AudioContext | null => {
    if (audioCtxRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    }
    const Ctx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtxRef.current = new Ctx();
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const ensureGainNodeIfBoostNeeded = useCallback(
    (inst: PadAudioInstance, targetGain: number) => {
      if (inst.gainNode || !inst.isBlobUrl || targetGain <= 1) return;
      const ctx = getAudioContext();
      if (!ctx) return;
      try {
        const src = ctx.createMediaElementSource(inst.audio);
        const gain = ctx.createGain();
        src.connect(gain);
        gain.connect(ctx.destination);
        inst.audio.volume = 1;
        inst.gainNode = gain;
      } catch {
        // Fallback silently to standard HTMLAudioElement.volume
      }
    },
    [getAudioContext]
  );

  const applyInstanceGain = useCallback(
    (inst: PadAudioInstance, gainValue: number) => {
      const clamped = Math.max(0, Math.min(1.5, gainValue));
      ensureGainNodeIfBoostNeeded(inst, clamped);
      if (inst.gainNode && audioCtxRef.current) {
        inst.gainNode.gain.setValueAtTime(clamped, audioCtxRef.current.currentTime);
      } else {
        inst.audio.volume = Math.max(0, Math.min(1, clamped));
      }
    },
    [ensureGainNodeIfBoostNeeded]
  );

  const readInstanceGain = (inst: PadAudioInstance): number => {
    if (inst.gainNode) return inst.gainNode.gain.value;
    return inst.audio.volume;
  };

  const cancelInstanceFade = (inst: PadAudioInstance) => {
    if (inst.fadeRafId !== null) {
      cancelAnimationFrame(inst.fadeRafId);
      inst.fadeRafId = null;
    }
    inst.isFadingOut = false;
  };

  const animateInstanceGain = useCallback(
    (
      inst: PadAudioInstance,
      fromGain: number,
      toGain: number,
      durationMs: number,
      onComplete?: () => void
    ) => {
      cancelInstanceFade(inst);
      if (durationMs <= 16) {
        applyInstanceGain(inst, toGain);
        onComplete?.();
        return;
      }
      const startTime = performance.now();
      applyInstanceGain(inst, fromGain);
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const nextGain = fromGain + (toGain - fromGain) * t;
        applyInstanceGain(inst, nextGain);
        if (t < 1) {
          inst.fadeRafId = requestAnimationFrame(step);
        } else {
          inst.fadeRafId = null;
          onComplete?.();
        }
      };
      inst.fadeRafId = requestAnimationFrame(step);
    },
    [applyInstanceGain]
  );

  const syncPadActiveFlag = useCallback((padId: string) => {
    const primary = primaryMapRef.current.get(padId);
    const primaryPlaying = Boolean(primary && !primary.audio.paused && !primary.audio.ended);
    const shots = extraShotsMapRef.current.get(padId);
    const anyShotPlaying = Boolean(
      shots && Array.from(shots).some((s) => !s.audio.paused && !s.audio.ended)
    );
    const isNowActive = primaryPlaying || anyShotPlaying;
    setActivePadIds((prev) => {
      if (Boolean(prev[padId]) === isNowActive) return prev;
      const next = { ...prev };
      if (isNowActive) {
        next[padId] = true;
      } else {
        delete next[padId];
      }
      return next;
    });
  }, []);

  const stopInstanceImmediate = useCallback((inst: PadAudioInstance) => {
    cancelInstanceFade(inst);
    inst.audio.pause();
    try {
      inst.audio.currentTime = 0;
    } catch {
      // ignore seek error if not loaded
    }
  }, []);

  // Pre-warm all local:// pads into Blob URLs & preloaded Audio elements for 0-latency triggers
  useEffect(() => {
    let cancelled = false;
    const warm = async () => {
      for (const pad of pads) {
        if (cancelled) return;
        if (!isLocalMediaUrl(pad.url)) continue;
        try {
          const blobUrl =
            getLocalMediaUrlSync(pad.url) || (await resolveLocalMediaUrl(pad.url));
          if (cancelled || !blobUrl) continue;
          let inst = primaryMapRef.current.get(pad.id);
          if (!inst) {
            const audio = new Audio();
            audio.preload = 'auto';
            inst = {
              padId: pad.id,
              audio,
              gainNode: null,
              isBlobUrl: true,
              fadeRafId: null,
              isFadingOut: false,
            };
            primaryMapRef.current.set(pad.id, inst);
          } else {
            inst.isBlobUrl = true;
          }
          if (inst.audio.src !== blobUrl) {
            inst.audio.src = blobUrl;
            inst.audio.load();
          }
        } catch {
          // ignore prewarm miss
        }
      }
    };
    warm();
    return () => {
      cancelled = true;
    };
  }, [pads]);

  // Cleanup on unmount
  useEffect(() => {
    const primaryMap = primaryMapRef.current;
    const shotsMap = extraShotsMapRef.current;
    return () => {
      if (monitorRafRef.current !== null) {
        cancelAnimationFrame(monitorRafRef.current);
      }
      primaryMap.forEach((inst) => {
        cancelInstanceFade(inst);
        inst.audio.pause();
        inst.audio.src = '';
      });
      primaryMap.clear();
      shotsMap.forEach((set) => {
        set.forEach((inst) => {
          cancelInstanceFade(inst);
          inst.audio.pause();
          inst.audio.src = '';
        });
      });
      shotsMap.clear();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Trim & Loop precision monitor (runs only while at least 1 pad is active)
  const activeCount = Object.keys(activePadIds).length;

  useEffect(() => {
    if (activeCount === 0) {
      if (monitorRafRef.current !== null) {
        cancelAnimationFrame(monitorRafRef.current);
        monitorRafRef.current = null;
      }
      return;
    }

    const tick = () => {
      const checkInstance = (inst: PadAudioInstance, isExtraShot: boolean) => {
        const { audio, padId } = inst;
        if (audio.paused || audio.ended) return;
        const pad = padsRef.current.find((p) => p.id === padId);
        if (!pad) return;

        const trimStart = Math.max(0, pad.trimStart || 0);
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
        const trimEnd =
          typeof pad.trimEnd === 'number' && pad.trimEnd > trimStart + 0.3
            ? pad.trimEnd
            : dur;

        if (trimEnd > trimStart + 0.3 && audio.currentTime >= trimEnd - 0.04) {
          if (pad.loop && !isExtraShot) {
            try {
              audio.currentTime = trimStart;
            } catch {
              // ignore
            }
          } else {
            stopInstanceImmediate(inst);
            if (isExtraShot) {
              extraShotsMapRef.current.get(padId)?.delete(inst);
            }
            syncPadActiveFlag(padId);
          }
        }
      };

      primaryMapRef.current.forEach((inst) => checkInstance(inst, false));
      extraShotsMapRef.current.forEach((set) => {
        set.forEach((inst) => checkInstance(inst, true));
      });

      monitorRafRef.current = requestAnimationFrame(tick);
    };

    monitorRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (monitorRafRef.current !== null) {
        cancelAnimationFrame(monitorRafRef.current);
        monitorRafRef.current = null;
      }
    };
  }, [activeCount, stopInstanceImmediate, syncPadActiveFlag]);

  const stopPad = useCallback(
    (padId: string, fadeOutDurationMs = 0) => {
      const primary = primaryMapRef.current.get(padId);
      const shots = extraShotsMapRef.current.get(padId);

      const doFadeOrStop = (inst: PadAudioInstance, isShot: boolean) => {
        if (inst.audio.paused) {
          stopInstanceImmediate(inst);
          if (isShot) shots?.delete(inst);
          return;
        }
        if (fadeOutDurationMs > 30) {
          inst.isFadingOut = true;
          const startGain = readInstanceGain(inst);
          animateInstanceGain(inst, startGain, 0, fadeOutDurationMs, () => {
            inst.isFadingOut = false;
            stopInstanceImmediate(inst);
            if (isShot) shots?.delete(inst);
            syncPadActiveFlag(padId);
          });
        } else {
          stopInstanceImmediate(inst);
          if (isShot) shots?.delete(inst);
        }
      };

      if (primary) doFadeOrStop(primary, false);
      if (shots) {
        Array.from(shots).forEach((s) => doFadeOrStop(s, true));
      }

      if (fadeOutDurationMs <= 30) {
        setActivePadIds((prev) => {
          if (!prev[padId]) return prev;
          const next = { ...prev };
          delete next[padId];
          return next;
        });
      }
      setLoadingPadIds((prev) => {
        if (!prev[padId]) return prev;
        const next = { ...prev };
        delete next[padId];
        return next;
      });
    },
    [animateInstanceGain, stopInstanceImmediate, syncPadActiveFlag]
  );

  const togglePad = useCallback(
    async (pad: SoundPad) => {
      const primary = primaryMapRef.current.get(pad.id);
      const isPrimaryActive = Boolean(
        primary && !primary.audio.paused && !primary.audio.ended && !primary.isFadingOut
      );
      const isPolyphonic = Boolean(pad.multiShot && !pad.loop);

      // Single-voice / Loop pad: toggle off on second tap (with smooth fadeMs if configured)
      if (isPrimaryActive && !isPolyphonic) {
        stopPad(pad.id, pad.fadeMs || 0);
        return;
      }

      setPadErrors((prev) => {
        if (!prev[pad.id]) return prev;
        const next = { ...prev };
        delete next[pad.id];
        return next;
      });

      const isLocal = isLocalMediaUrl(pad.url);
      let playableUrl = pad.url;
      let isBlobUrl = false;

      if (isLocal) {
        const cachedSync = getLocalMediaUrlSync(pad.url);
        if (cachedSync) {
          playableUrl = cachedSync;
          isBlobUrl = true;
        } else {
          setLoadingPadIds((prev) => ({ ...prev, [pad.id]: true }));
          try {
            playableUrl = await resolveLocalMediaUrl(pad.url);
            isBlobUrl = true;
          } catch {
            setLoadingPadIds((prev) => {
              const next = { ...prev };
              delete next[pad.id];
              return next;
            });
            setPadErrors((prev) => ({
              ...prev,
              [pad.id]: 'Archivo local no disponible',
            }));
            return;
          }
        }
      }

      const startSec = Math.max(0, pad.trimStart || 0);
      const effectiveTargetGain = Math.max(0, Math.min(1.5, pad.volume * masterVolRef.current));
      const rate = Math.max(0.5, Math.min(2, pad.playbackRate || 1));
      const fadeInMs = Math.max(0, pad.fadeMs || 0);

      let inst: PadAudioInstance;
      let isExtraShot = false;

      if (isPolyphonic && primary && (!primary.audio.paused || primary.isFadingOut)) {
        // Spawn polyphonic overlapping shot
        isExtraShot = true;
        const audio = new Audio();
        audio.preload = 'auto';
        inst = {
          padId: pad.id,
          audio,
          gainNode: null,
          isBlobUrl,
          fadeRafId: null,
          isFadingOut: false,
        };
        let shots = extraShotsMapRef.current.get(pad.id);
        if (!shots) {
          shots = new Set();
          extraShotsMapRef.current.set(pad.id, shots);
        }
        shots.add(inst);
      } else {
        if (!primary) {
          const audio = new Audio();
          audio.preload = 'auto';
          inst = {
            padId: pad.id,
            audio,
            gainNode: null,
            isBlobUrl,
            fadeRafId: null,
            isFadingOut: false,
          };
          primaryMapRef.current.set(pad.id, inst);
        } else {
          inst = primary;
          cancelInstanceFade(inst);
          inst.isBlobUrl = isBlobUrl;
        }
      }

      const { audio } = inst;
      if (audio.src !== playableUrl) {
        audio.src = playableUrl;
      }
      audio.loop = !isExtraShot && Boolean(pad.loop) && !pad.trimEnd && startSec === 0;
      audio.playbackRate = rate;

      try {
        audio.currentTime = startSec;
      } catch {
        // ignore if metadata not yet parsed; seek again after play starts if needed
      }

      if (fadeInMs > 30) {
        applyInstanceGain(inst, 0);
      } else {
        applyInstanceGain(inst, effectiveTargetGain);
      }

      audio.onended = () => {
        const latestPad = padsRef.current.find((p) => p.id === pad.id);
        if (!isExtraShot && latestPad?.loop) {
          // If pad had custom trimStart/trimEnd, loop cleanly back to trimStart
          try {
            audio.currentTime = Math.max(0, latestPad.trimStart || 0);
            audio.play().catch(() => {});
            return;
          } catch {
            // fall through
          }
        }
        if (isExtraShot) {
          extraShotsMapRef.current.get(pad.id)?.delete(inst);
        }
        syncPadActiveFlag(pad.id);
      };

      audio.onerror = () => {
        if (isExtraShot) {
          extraShotsMapRef.current.get(pad.id)?.delete(inst);
        }
        setLoadingPadIds((prev) => {
          const next = { ...prev };
          delete next[pad.id];
          return next;
        });
        syncPadActiveFlag(pad.id);
        setPadErrors((prev) => ({
          ...prev,
          [pad.id]: 'No se pudo cargar el audio',
        }));
      };

      if (!isBlobUrl) {
        setLoadingPadIds((prev) => ({ ...prev, [pad.id]: true }));
      }
      try {
        await audio.play();
        if (startSec > 0 && Math.abs(audio.currentTime - startSec) > 0.25) {
          try {
            audio.currentTime = startSec;
          } catch {
            // ignore
          }
        }
        if (fadeInMs > 30) {
          animateInstanceGain(inst, 0, effectiveTargetGain, fadeInMs);
        }
        setLoadingPadIds((prev) => {
          if (!prev[pad.id]) return prev;
          const next = { ...prev };
          delete next[pad.id];
          return next;
        });
        setActivePadIds((prev) => (prev[pad.id] ? prev : { ...prev, [pad.id]: true }));
      } catch {
        if (isExtraShot) {
          extraShotsMapRef.current.get(pad.id)?.delete(inst);
        }
        setLoadingPadIds((prev) => {
          const next = { ...prev };
          delete next[pad.id];
          return next;
        });
        setPadErrors((prev) => ({
          ...prev,
          [pad.id]: 'Error al reproducir',
        }));
      }
    },
    [animateInstanceGain, applyInstanceGain, stopPad, syncPadActiveFlag]
  );

  const setMasterVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol));
      setMasterVolumeState(clamped);
      masterVolRef.current = clamped;

      primaryMapRef.current.forEach((inst) => {
        if (inst.isFadingOut) return;
        const pad = padsRef.current.find((p) => p.id === inst.padId);
        if (pad) {
          applyInstanceGain(inst, Math.max(0, Math.min(1.5, pad.volume * clamped)));
        }
      });
      extraShotsMapRef.current.forEach((set) => {
        set.forEach((inst) => {
          if (inst.isFadingOut) return;
          const pad = padsRef.current.find((p) => p.id === inst.padId);
          if (pad) {
            applyInstanceGain(inst, Math.max(0, Math.min(1.5, pad.volume * clamped)));
          }
        });
      });
    },
    [applyInstanceGain]
  );

  const togglePadLoop = useCallback((padId: string) => {
    setPads((prev) =>
      prev.map((p) => {
        if (p.id !== padId) return p;
        const nextLoop = !p.loop;
        const inst = primaryMapRef.current.get(padId);
        if (inst) {
          inst.audio.loop = nextLoop && !p.trimEnd && !(p.trimStart && p.trimStart > 0);
        }
        return {
          ...p,
          loop: nextLoop,
          multiShot: nextLoop ? false : p.multiShot,
        };
      })
    );
  }, []);

  const setPadVolume = useCallback(
    (padId: string, volume: number) => {
      const clamped = Math.max(0, Math.min(1.5, volume));
      const gain = Math.max(0, Math.min(1.5, clamped * masterVolRef.current));

      const primary = primaryMapRef.current.get(padId);
      if (primary && !primary.isFadingOut) {
        applyInstanceGain(primary, gain);
      }
      extraShotsMapRef.current.get(padId)?.forEach((inst) => {
        if (!inst.isFadingOut) {
          applyInstanceGain(inst, gain);
        }
      });

      setPads((prev) => prev.map((p) => (p.id === padId ? { ...p, volume: clamped } : p)));
    },
    [applyInstanceGain]
  );

  const stopAll = useCallback(() => {
    primaryMapRef.current.forEach((inst) => stopInstanceImmediate(inst));
    extraShotsMapRef.current.forEach((set) => {
      set.forEach((inst) => stopInstanceImmediate(inst));
      set.clear();
    });
    setActivePadIds({});
    setLoadingPadIds({});
  }, [stopInstanceImmediate]);

  const fadeOutAll = useCallback(
    (durationMs = 700) => {
      const activeIds = Object.keys(activePadIds);
      activeIds.forEach((id) => stopPad(id, durationMs));
    },
    [activePadIds, stopPad]
  );

  const addPad = useCallback((input: AddPadInput) => {
    const newPad: SoundPad = {
      id: `sfx-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: input.name.trim() || 'Efecto personalizado',
      category: input.category,
      url: input.url.trim(),
      loop: input.loop,
      volume: 0.85,
      sourceLabel: input.sourceLabel || 'Internet',
      isCustom: true,
      icon: input.icon,
      emoji: input.emoji,
      notes: input.notes,
      duration: input.duration,
      trimStart: input.trimStart,
      trimEnd: input.trimEnd,
      playbackRate: input.playbackRate,
      fadeMs: input.fadeMs,
      multiShot: input.multiShot,
      pinned: input.pinned,
      youtubeId: input.youtubeId || parseYouTubeId(input.url) || undefined,
      localSizeBytes: input.localSizeBytes,
    };
    setPads((prev) => [newPad, ...prev]);
    return newPad;
  }, []);

  const updatePad = useCallback(
    (padId: string, patch: Partial<SoundPad>) => {
      setPads((prev) =>
        prev.map((p) => {
          if (p.id !== padId) return p;
          const updated: SoundPad = {
            ...p,
            ...patch,
            id: p.id,
          };
          const primary = primaryMapRef.current.get(padId);
          if (primary) {
            primary.audio.loop =
              updated.loop && !updated.trimEnd && !(updated.trimStart && updated.trimStart > 0);
            primary.audio.playbackRate = Math.max(0.5, Math.min(2, updated.playbackRate || 1));
            if (!primary.isFadingOut) {
              applyInstanceGain(
                primary,
                Math.max(0, Math.min(1.5, updated.volume * masterVolRef.current))
              );
            }
          }
          return updated;
        })
      );
    },
    [applyInstanceGain]
  );

  const togglePinPad = useCallback((padId: string) => {
    setPads((prev) =>
      prev.map((p) => (p.id === padId ? { ...p, pinned: !p.pinned } : p))
    );
  }, []);

  const duplicatePad = useCallback((padId: string) => {
    setPads((prev) => {
      const idx = prev.findIndex((p) => p.id === padId);
      if (idx === -1) return prev;
      const orig = prev[idx];
      const clone: SoundPad = {
        ...orig,
        id: `sfx-copy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${orig.name} (copia)`,
        isCustom: true,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
  }, []);

  const movePad = useCallback((padId: string, dir: 'up' | 'down') => {
    setPads((prev) => {
      const idx = prev.findIndex((p) => p.id === padId);
      if (idx === -1) return prev;
      const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
      return next;
    });
  }, []);

  const updatePadUrl = useCallback(
    (padId: string, nextUrl: string, sourceLabel?: string, localSizeBytes?: number) => {
      const primary = primaryMapRef.current.get(padId);
      if (primary) {
        stopInstanceImmediate(primary);
        primary.audio.src = '';
        primaryMapRef.current.delete(padId);
      }
      setPads((prev) =>
        prev.map((p) =>
          p.id === padId
            ? {
                ...p,
                url: nextUrl,
                sourceLabel: sourceLabel ?? p.sourceLabel,
                localSizeBytes:
                  typeof localSizeBytes === 'number' ? localSizeBytes : p.localSizeBytes,
              }
            : p
        )
      );
      setPadErrors((prev) => {
        if (!prev[padId]) return prev;
        const next = { ...prev };
        delete next[padId];
        return next;
      });
    },
    [stopInstanceImmediate]
  );

  const removePad = useCallback(
    (padId: string) => {
      stopPad(padId);
      const primary = primaryMapRef.current.get(padId);
      if (primary) {
        primary.audio.src = '';
        primaryMapRef.current.delete(padId);
      }
      const shots = extraShotsMapRef.current.get(padId);
      if (shots) {
        shots.forEach((s) => {
          s.audio.src = '';
        });
        extraShotsMapRef.current.delete(padId);
      }
      setPads((prev) => {
        const target = prev.find((p) => p.id === padId);
        const remaining = prev.filter((p) => p.id !== padId);
        if (
          target &&
          isLocalMediaUrl(target.url) &&
          !remaining.some((p) => p.url === target.url)
        ) {
          deleteLocalMedia(target.url);
        }
        return remaining;
      });
    },
    [stopPad]
  );

  const resetStarterPads = useCallback(() => {
    stopAll();
    setPads(STARTER_SOUNDBOARD);
  }, [stopAll]);

  const replacePads = useCallback(
    (nextPads: SoundPad[]) => {
      stopAll();
      setPadErrors({});
      const valid = Array.isArray(nextPads)
        ? sanitizePads(
            nextPads.filter(
              (p) => p && typeof p.id === 'string' && typeof p.url === 'string'
            )
          )
        : [];
      setPads(valid);
    },
    [stopAll]
  );

  return {
    pads,
    masterVolume,
    setMasterVolume,
    activePadIds,
    loadingPadIds,
    padErrors,
    activeCount,
    togglePad,
    stopPad,
    fadeOutAll,
    togglePadLoop,
    setPadVolume,
    stopAll,
    addPad,
    updatePad,
    togglePinPad,
    duplicatePad,
    movePad,
    updatePadUrl,
    removePad,
    resetStarterPads,
    replacePads,
  };
}
