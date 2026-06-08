import { RESTRICTED_URL_PREFIXES } from './constants';

export function isRestrictedUrl(url?: string): boolean {
  if (!url) return true;
  return RESTRICTED_URL_PREFIXES.some((prefix) => url.startsWith(prefix));
}

export function usesAllFrames(url?: string): boolean {
  return Boolean(url?.includes('docs.google.com'));
}
