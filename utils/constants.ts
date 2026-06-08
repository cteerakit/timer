export const DEFAULT_MINUTES = 5;
export const DEFAULT_DURATION_MS = DEFAULT_MINUTES * 60 * 1000;
export const POSITION_KEY = 'overlayPosition';
export const ROOT_ID = 'floating-timer-root';

export const RESTRICTED_URL_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'https://chrome.google.com/webstore',
] as const;
