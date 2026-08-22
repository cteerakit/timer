import { THEME_KEY, parseOverlayTheme, type OverlayTheme } from '@/utils/constants';
import { storageGet, storageSet } from '@/utils/storage-client';

export async function getOverlayTheme(): Promise<OverlayTheme> {
  try {
    const stored = await storageGet('sync', THEME_KEY);
    return parseOverlayTheme(stored[THEME_KEY]);
  } catch {
    return parseOverlayTheme(undefined);
  }
}

export async function setOverlayTheme(theme: OverlayTheme): Promise<void> {
  await storageSet('sync', { [THEME_KEY]: theme });
}
