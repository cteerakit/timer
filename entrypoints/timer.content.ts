import { POSITION_KEY, ROOT_ID } from '@/utils/constants';
import { getTabId, storageGet, storageSet } from '@/utils/storage-client';

let root: HTMLDivElement | null = null;
let iframe: HTMLIFrameElement | null = null;
let visible = false;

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

function createRoot() {
  if (root) {
    mountRoot();
    return root;
  }
  if (bindExistingRoot()) {
    const existingHandle = root?.querySelector('#floating-timer-drag-handle');
    if (existingHandle) setupCloseButton(existingHandle as HTMLDivElement);
    mountRoot();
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
  ].join(';');

  const dragHandle = document.createElement('div');
  dragHandle.id = 'floating-timer-drag-handle';
  dragHandle.style.cssText = [
    'position:relative',
    'height:28px',
    'cursor:grab',
    'background:rgba(31,41,55,0.9)',
    'border-radius:10px 10px 0 0',
    'display:flex',
    'align-items:center',
    'justify-content:center',
  ].join(';');

  const grip = document.createElement('div');
  grip.style.cssText = 'width:48px;height:5px;background:#6b7280;border-radius:3px;';
  dragHandle.appendChild(grip);
  setupCloseButton(dragHandle);

  iframe = document.createElement('iframe');
  iframe.src = browser.runtime.getURL('/overlay.html');
  iframe.style.cssText = [
    'display:block',
    'width:300px',
    'height:188px',
    'border:none',
    'border-radius:0 0 10px 10px',
    'background:transparent',
  ].join(';');

  root.appendChild(dragHandle);
  root.appendChild(iframe);
  mountRoot();

  iframe.addEventListener('load', () => {
    notifyIframe({ type: 'init' });
  });

  setupDrag(dragHandle);
  restorePosition();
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
    closeBtn.style.background = 'rgba(255,255,255,0.1)';
    closeBtn.style.color = '#f3f4f6';
  });
  closeBtn.addEventListener('pointerleave', () => {
    closeBtn.style.background = 'transparent';
    closeBtn.style.color = '#9ca3af';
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
  }
}
