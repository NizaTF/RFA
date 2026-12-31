export type HapticKind = 'light' | 'medium' | 'success';

const PATTERNS: Record<HapticKind, number | number[]> = {
  light: 12,
  medium: 24,
  success: [14, 40, 18],
};

export function triggerHaptic(kind: HapticKind = 'light', enabled = true): void {
  if (!enabled) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    // ignore unsupported haptic errors
  }
}
