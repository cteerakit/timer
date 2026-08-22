import './style.css';
import type { FinishSound, OverlayTheme } from '@/utils/constants';
import { parseFinishSound } from '@/utils/constants';
import { getFinishSound, playFinishChime, setFinishSound } from '@/utils/sound';
import { getOverlayTheme, setOverlayTheme } from '@/utils/theme';

const shortcutDisplay = document.getElementById('shortcut-display') as HTMLElement;
const shortcutWarning = document.getElementById('shortcut-warning') as HTMLParagraphElement;
const btnToggle = document.getElementById('btn-toggle') as HTMLButtonElement;
const btnShortcuts = document.getElementById('btn-shortcuts') as HTMLButtonElement;
const themeDark = document.getElementById('theme-dark') as HTMLButtonElement;
const themeLight = document.getElementById('theme-light') as HTMLButtonElement;
const soundSelect = document.getElementById('sound-select') as HTMLSelectElement;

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

function syncThemeButtons(theme: OverlayTheme) {
  themeDark.setAttribute('aria-pressed', String(theme === 'dark'));
  themeLight.setAttribute('aria-pressed', String(theme === 'light'));
}

async function loadTheme() {
  syncThemeButtons(await getOverlayTheme());
}

async function chooseTheme(theme: OverlayTheme) {
  syncThemeButtons(theme);
  await setOverlayTheme(theme);
}

themeDark.addEventListener('click', () => chooseTheme('dark'));
themeLight.addEventListener('click', () => chooseTheme('light'));

async function loadSound() {
  soundSelect.value = await getFinishSound();
}

async function chooseSound(sound: FinishSound) {
  soundSelect.value = sound;
  await setFinishSound(sound);
  await playFinishChime(sound);
}

soundSelect.addEventListener('change', () => {
  void chooseSound(parseFinishSound(soundSelect.value));
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    loadShortcut();
    loadVisibility();
    loadTheme();
    loadSound();
  }
});

await loadShortcut();
await loadVisibility();
await loadTheme();
await loadSound();
