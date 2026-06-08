import { browser } from 'wxt/browser';

type StorageArea = 'local' | 'sync' | 'session';

export async function storageGet(
  area: StorageArea,
  keys: string | string[] | Record<string, unknown>,
): Promise<Record<string, any>> {
  return browser.runtime.sendMessage({ type: 'storage-get', area, keys });
}

export async function storageSet(area: StorageArea, data: Record<string, unknown>): Promise<void> {
  await browser.runtime.sendMessage({ type: 'storage-set', area, data });
}

export async function getTabId(): Promise<number | null> {
  try {
    const response = await browser.runtime.sendMessage({ type: 'get-tab-id' });
    return response?.tabId ?? null;
  } catch {
    return null;
  }
}
