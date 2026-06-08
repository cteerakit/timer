import './style.css';

const shortcutDisplay = document.getElementById('shortcut-display') as HTMLElement;
const shortcutWarning = document.getElementById('shortcut-warning') as HTMLParagraphElement;
const btnToggle = document.getElementById('btn-toggle') as HTMLButtonElement;
const btnShortcuts = document.getElementById('btn-shortcuts') as HTMLButtonElement;

function formatShortcut(shortcut: string) {
  return shortcut.replace(/\+/g, ' + ');
}

async function loadShortcut() {
  const commands = await browser.commands.getAll();
  const toggle = commands.find((cmd) => cmd.name === 'toggle-timer');
  const shortcut = toggle?.shortcut ?? '';

  shortcutDisplay.textContent = shortcut ? formatShortcut(shortcut) : 'Not assigned';
  shortcutWarning.hidden = Boolean(shortcut);
}

function setToggleLabel(visible: boolean | null) {
  if (visible === null) {
    btnToggle.disabled = true;
    btnToggle.textContent = 'Unavailable on this page';
    return;
  }

  btnToggle.disabled = false;
  btnToggle.textContent = visible ? 'Hide timer' : 'Show timer';
}

async function loadVisibility() {
  const response = await browser.runtime.sendMessage({ type: 'get-timer-visibility' });
  setToggleLabel(response?.visible ?? null);
}

btnToggle.addEventListener('click', async () => {
  const response = await browser.runtime.sendMessage({ type: 'toggle-timer-active-tab' });
  if (response?.visible !== undefined && response.visible !== null) {
    setToggleLabel(response.visible);
  }
});

btnShortcuts.addEventListener('click', () => {
  browser.tabs.create({ url: 'chrome://extensions/shortcuts' });
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    loadShortcut();
    loadVisibility();
  }
});

await loadShortcut();
await loadVisibility();
