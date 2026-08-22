export const DEFAULT_MINUTES = 5;
export const DEFAULT_DURATION_MS = DEFAULT_MINUTES * 60 * 1000;
export const PRESET_MINUTES = [2, 5, 10] as const;
export const EXTEND_MINUTES = [1, 2, 5] as const;
export const POSITION_KEY = 'overlayPosition';
export const THEME_KEY = 'overlayTheme';
export const DEFAULT_THEME = 'dark';
export const SOUND_KEY = 'finishSound';
export const SOUND_ENABLED_KEY = 'finishSoundEnabled';
export const FINISH_SOUNDS = ['off', 'chime', 'bell', 'beep', 'soft'] as const;
export const DEFAULT_FINISH_SOUND = 'chime';
export const ROOT_ID = 'floating-timer-root';

export type OverlayTheme = 'dark' | 'light';
export type FinishSound = (typeof FINISH_SOUNDS)[number];

export function parseOverlayTheme(value: unknown): OverlayTheme {
  return value === 'light' ? 'light' : DEFAULT_THEME;
}

export function parseFinishSound(value: unknown, enabled?: unknown): FinishSound {
  if (typeof value === 'string' && FINISH_SOUNDS.includes(value as FinishSound)) {
    return value as FinishSound;
  }
  if (enabled === false) return 'off';
  return DEFAULT_FINISH_SOUND;
}

export const RESTRICTED_URL_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'https://chrome.google.com/webstore',
] as const;
