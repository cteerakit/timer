import { POSITION_KEY, ROOT_ID, THEME_KEY, parseOverlayTheme, type OverlayTheme } from '@/utils/constants';
import { getTabId, storageGet, storageSet } from '@/utils/storage-client';
import { getOverlayTheme } from '@/utils/theme';

let root: HTMLDivElement | null = null;
let iframe: HTMLIFrameElement | null = null;
let visible = false;
let hostTheme: OverlayTheme = 'dark';

const HOST_THEME = {
  dark: {
    shadow: 'drop-shadow(0 12px 24px rgba(0,0,0,0.45))',
    handle: 'rgba(17,24,39,0.95)',
    grip: '#6b7280',
    close: '#9ca3af',
    closeHoverBg: 'rgba(255,255,255,0.1)',
    closeHover: '#f3f4f6',
  },
  light: {
    shadow: 'drop-shadow(0 12px 24px rgba(0,0,0,0.18))',
    handle: 'rgba(255,255,255,0.95)',
    grip: '#9ca3af',
    close: '#6b7280',
    closeHoverBg: 'rgba(0,0,0,0.08)',
    closeHover: '#111827',
  },
} as const;

function isGoogleDocs() {
  return location.hostname === 'docs.google.com';
}

function shouldHandleToggle() {
  if (!isGoogleDocs()) {
    return window.self === window.top;
  }
  if (document.fullscreenElement) {
    return true;
  }
  return window.self === window.top;
}

function applyHostTheme(theme: OverlayTheme) {
  hostTheme = theme;
  if (!root) return;

  const colors = HOST_THEME[theme];
  root.style.filter = colors.shadow;

  const handle = root.querySelector('#floating-timer-drag-handle') as HTMLDivElement | null;
  if (handle) handle.style.background = colors.handle;

  const grip = root.querySelector('#floating-timer-grip') as HTMLDivElement | null;
  if (grip) grip.style.background = colors.grip;

  const closeBtn = root.querySelector('#floating-timer-close') as HTMLButtonElement | null;
  if (closeBtn) {
    closeBtn.style.background = 'transparent';
    closeBtn.style.color = colors.close;
  }

  void notifyIframe({ type: 'theme-changed', theme });
}

async function loadHostTheme() {
  applyHostTheme(await getOverlayTheme());
}

function getOverlayParent() {
  return document.fullscreenElement ?? document.documentElement;
}

function mountRoot(parent: Element = getOverlayParent()) {
  if (!root || !parent) return;
  if (root.parentElement !== parent) {
    parent.appendChild(root);
  }
}

function bindExistingRoot() {
  const existing = document.getElementById(ROOT_ID);
  if (!existing) return false;

  root = existing as HTMLDivElement;
  iframe = existing.querySelector('iframe');
  visible = existing.style.display !== 'none';
  return true;
}

async function notifyIframe(message: Record<string, unknown>) {
  if (!iframe?.contentWindow) return;
  const tabId = await getTabId();
  iframe.contentWindow.postMessage({ ...message, tabId }, '*');
}

function onOverlayWindowMessage(event: MessageEvent) {
  if (!iframe || event.source !== iframe.contentWindow) return;
  if (event.data?.type !== 'overlay-height') return;
  if (typeof event.data.height !== 'number' || event.data.height <= 0) return;
  iframe.style.height = `${Math.ceil(event.data.height)}px`;
}

function createRoot() {
  if (root) {
    mountRoot();
    return root;
  }
  if (bindExistingRoot()) {
    const existingHandle = root?.querySelector('#floating-timer-drag-handle');
    if (existingHandle) setupCloseButton(existingHandle as HTMLDivElement);
    mountRoot();
    void loadHostTheme();
    return root;
  }

  root = document.createElement('div');
  root.id = ROOT_ID;
  root.style.cssText = [
    'position:fixed',
    'top:80px',
    'right:24px',
    'z-index:2147483647',
    'display:none',
    'border:none',
    'background:transparent',
    'pointer-events:auto',
    `filter:${HOST_THEME.dark.shadow}`,
  ].join(';');

  const dragHandle = document.createElement('div');
  dragHandle.id = 'floating-timer-drag-handle';
  dragHandle.style.cssText = [
    'position:relative',
    'height:28px',
    'cursor:grab',
    `background:${HOST_THEME.dark.handle}`,
    'border-radius:10px 10px 0 0',
    'display:flex',
    'align-items:center',
    'justify-content:center',
  ].join(';');

  const grip = document.createElement('div');
  grip.id = 'floating-timer-grip';
  grip.style.cssText = `width:48px;height:5px;background:${HOST_THEME.dark.grip};border-radius:3px;`;
  dragHandle.appendChild(grip);
  setupCloseButton(dragHandle);

  iframe = document.createElement('iframe');
  iframe.src = browser.runtime.getURL('/overlay.html');
  iframe.style.cssText = [
    'display:block',
    'width:300px',
    'height:224px',
    'border:none',
    'border-radius:0 0 10px 10px',
    'background:transparent',
    'color-scheme:none',
  ].join(';');
  iframe.setAttribute('allowtransparency', 'true');

  root.appendChild(dragHandle);
  root.appendChild(iframe);
  mountRoot();

  iframe.addEventListener('load', () => {
    notifyIframe({ type: 'init', theme: hostTheme });
  });

  setupDrag(dragHandle);
  restorePosition();
  void loadHostTheme();
  return root;
}

async function restorePosition() {
  try {
    const stored = await storageGet('local', POSITION_KEY);
    const overlayPosition = stored[POSITION_KEY] as { top: number; left: number } | undefined;
    if (!overlayPosition || !root) return;
    root.style.top = `${overlayPosition.top}px`;
    root.style.left = `${overlayPosition.left}px`;
    root.style.right = 'auto';
  } catch {
    // Extension reloaded or context gone — keep default position.
  }
}

async function savePosition() {
  if (!root) return;
  try {
    const rect = root.getBoundingClientRect();
    await storageSet('local', {
      [POSITION_KEY]: { top: rect.top, left: rect.left },
    });
  } catch {
    // Ignore if extension context is gone.
  }
}

function setupCloseButton(handle: HTMLDivElement) {
  if (handle.querySelector('#floating-timer-close')) return;

  const closeBtn = document.createElement('button');
  closeBtn.id = 'floating-timer-close';
  closeBtn.type = 'button';
  closeBtn.title = 'Close';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.style.cssText = [
    'position:absolute',
    'top:50%',
    'right:6px',
    'transform:translateY(-50%)',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'width:20px',
    'height:20px',
    'padding:0',
    'border:none',
    'border-radius:4px',
    'background:transparent',
    'color:#9ca3af',
    'cursor:pointer',
    'line-height:0',
  ].join(';');

  closeBtn.innerHTML = `
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M18.3 5.71a1 1 0 0 0-1.41 0L12 10.59 7.11 5.7A1 1 0 0 0 5.7 7.11L10.59 12l-4.89 4.89a1 1 0 1 0 1.41 1.41L12 13.41l4.89 4.89a1 1 0 0 0 1.41-1.41L13.41 12l4.89-4.89a1 1 0 0 0 0-1.4z"
        fill="currentColor"
      />
    </svg>
  `.trim();

  closeBtn.addEventListener('pointerenter', () => {
    const colors = HOST_THEME[hostTheme];
    closeBtn.style.background = colors.closeHoverBg;
    closeBtn.style.color = colors.closeHover;
  });
  closeBtn.addEventListener('pointerleave', () => {
    const colors = HOST_THEME[hostTheme];
    closeBtn.style.background = 'transparent';
    closeBtn.style.color = colors.close;
  });
  closeBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    hideOverlay();
  });

  handle.appendChild(closeBtn);
}

function setupDrag(handle: HTMLDivElement) {
  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  handle.addEventListener('pointerdown', (e) => {
    if (!root) return;
    dragging = true;
    handle.style.cursor = 'grabbing';
    const rect = root.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    root.style.right = 'auto';
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging || !root) return;
    const left = Math.max(0, Math.min(e.clientX - offsetX, window.innerWidth - root.offsetWidth));
    const top = Math.max(0, Math.min(e.clientY - offsetY, window.innerHeight - root.offsetHeight));
    root.style.left = `${left}px`;
    root.style.top = `${top}px`;
  });

  handle.addEventListener('pointerup', async (e) => {
    if (!dragging) return;
    dragging = false;
    handle.style.cursor = 'grab';
    handle.releasePointerCapture(e.pointerId);
    await savePosition();
  });
}

async function isOverlayVisibleInStorage() {
  const tabId = await getTabId();
  if (tabId === null) return visible;

  try {
    const key = `timerState_${tabId}`;
    const stored = await storageGet('session', key);
    return stored[key]?.visible ?? visible;
  } catch {
    return visible;
  }
}

async function onFullscreenChange() {
  if (document.fullscreenElement) {
    const shouldShow = await isOverlayVisibleInStorage();
    if (shouldShow) {
      createRoot();
      mountRoot(document.fullscreenElement);
      visible = true;
      if (root) root.style.display = 'block';
      await notifyIframe({ type: 'init' });
    } else if (root) {
      mountRoot(document.fullscreenElement);
    }
    return;
  }

  if (isGoogleDocs() && window.self !== window.top && root) {
    root.remove();
    root = null;
    iframe = null;
    visible = false;
    return;
  }

  if (root) {
    mountRoot(document.documentElement);
  }
}

async function setVisibility(nextVisible: boolean) {
  createRoot();
  visible = nextVisible;
  mountRoot();
  if (root) root.style.display = visible ? 'block' : 'none';

  const tabId = await getTabId();
  await notifyIframe({ type: 'visibility-changed', visible });

  if (tabId !== null) {
    try {
      const key = `timerState_${tabId}`;
      const stored = await storageGet('session', key);
      const state = stored[key] ?? {};
      state.visible = visible;
      await storageSet('session', { [key]: state });
    } catch {
      // Overlay still tracks visibility in its own state.
    }
  }
}

async function hideOverlay() {
  if (!visible) return;
  await setVisibility(false);
}

async function toggleVisibility() {
  await setVisibility(!visible);
}

export default defineContentScript({
  registration: 'runtime',
  main() {
    if (!window.__floatingTimerOverlayResizeListener) {
      window.__floatingTimerOverlayResizeListener = true;
      window.addEventListener('message', onOverlayWindowMessage);
    }

    if (!window.__floatingTimerThemeListener) {
      window.__floatingTimerThemeListener = true;
      browser.storage.onChanged.addListener((changes, area) => {
        if (area !== 'sync' || !changes[THEME_KEY]) return;
        applyHostTheme(parseOverlayTheme(changes[THEME_KEY].newValue));
      });
    }

    if (!window.__floatingTimerFullscreenListener) {
      window.__floatingTimerFullscreenListener = true;
      document.addEventListener('fullscreenchange', () => {
        onFullscreenChange();
      });
    }

    if (!window.__floatingTimerMessageListener) {
      window.__floatingTimerMessageListener = true;
      browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (message.type === 'toggle-timer') {
          if (!shouldHandleToggle()) return;

          (async () => {
            await toggleVisibility();
            sendResponse({ visible });
          })();
          return true;
        }
      });
    }
  },
});

declare global {
  interface Window {
    __floatingTimerFullscreenListener?: boolean;
    __floatingTimerMessageListener?: boolean;
    __floatingTimerThemeListener?: boolean;
    __floatingTimerOverlayResizeListener?: boolean;
  }
}
