import { isRestrictedUrl, usesAllFrames } from '@/utils/tabs';

const CONTENT_SCRIPT = '/content-scripts/timer.js';

function getStorageArea(area: string) {
  return browser.storage[area as keyof typeof browser.storage] ?? browser.storage.local;
}

async function sendToggleToTab(tabId: number) {
  try {
    return await browser.tabs.sendMessage(tabId, { type: 'toggle-timer' });
  } catch {
    return null;
  }
}

async function injectContentScript(tabId: number, url?: string) {
  await browser.scripting.executeScript({
    target: { tabId, allFrames: usesAllFrames(url) },
    files: [CONTENT_SCRIPT],
  });
}

async function sendToggleToAllFrames(tabId: number, url?: string) {
  if (!usesAllFrames(url)) {
    return sendToggleToTab(tabId);
  }

  const frames = await browser.webNavigation.getAllFrames({ tabId });
  let lastResponse: { visible?: boolean } | null = null;

  for (const frame of frames) {
    try {
      const response = await browser.tabs.sendMessage(
        tabId,
        { type: 'toggle-timer' },
        { frameId: frame.frameId },
      );
      if (response) lastResponse = response;
    } catch {
      // Frame has no content script yet.
    }
  }

  return lastResponse;
}

async function toggleTimerOnTab(tab: Browser.tabs.Tab) {
  if (!tab?.id || isRestrictedUrl(tab.url)) return null;

  const sendToggle = usesAllFrames(tab.url) ? sendToggleToAllFrames : sendToggleToTab;

  let response = await sendToggle(tab.id, tab.url);
  if (response === null) {
    await injectContentScript(tab.id, tab.url);
    response = await sendToggle(tab.id, tab.url);
  }

  return response;
}

async function getActiveTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function getTimerVisibilityOnTab(tab?: Browser.tabs.Tab) {
  if (!tab?.id || isRestrictedUrl(tab.url)) return null;

  const key = `timerState_${tab.id}`;
  const stored = await browser.storage.session.get(key);
  return stored[key]?.visible ?? false;
}

async function toggleTimerOnActiveTab() {
  const tab = await getActiveTab();
  return toggleTimerOnTab(tab);
}

export default defineBackground(() => {
  browser.commands.onCommand.addListener(async (command) => {
    if (command !== 'toggle-timer') return;
    await toggleTimerOnActiveTab();
  });

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'get-tab-id') {
      sendResponse({ tabId: sender.tab?.id ?? null });
      return true;
    }

    if (message.type === 'storage-get') {
      (async () => {
        const area = getStorageArea(message.area);
        const data = await area.get(message.keys);
        sendResponse(data);
      })();
      return true;
    }

    if (message.type === 'storage-set') {
      (async () => {
        const area = getStorageArea(message.area);
        await area.set(message.data);
        sendResponse({ ok: true });
      })();
      return true;
    }

    if (message.type === 'get-timer-visibility') {
      (async () => {
        const tab = await getActiveTab();
        sendResponse({ visible: await getTimerVisibilityOnTab(tab) });
      })();
      return true;
    }

    if (message.type === 'toggle-timer-active-tab') {
      (async () => {
        const response = await toggleTimerOnActiveTab();
        sendResponse({ visible: response?.visible ?? null });
      })();
      return true;
    }
  });

  browser.runtime.onInstalled.addListener(async (details) => {
    if (details.reason !== browser.runtime.OnInstalledReason.INSTALL) return;

    const commands = await browser.commands.getAll();
    const toggleCommand = commands.find((cmd) => cmd.name === 'toggle-timer');
    if (toggleCommand && !toggleCommand.shortcut) {
      await browser.storage.local.set({ shortcutUnassigned: true });
    }
  });
});
