import './style.css';
import type { FinishSound, OverlayTheme } from '@/utils/constants';
import { parseFinishSound } from '@/utils/constants';
import { getFinishSound, playFinishChime, setFinishSound } from '@/utils/sound';
import { getOverlayTheme, setOverlayTheme } from '@/utils/theme';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const shortcutHint = $('shortcut-hint');
const shortcutKeys = $('shortcut-keys');
const shortcutWarning = $('shortcut-warning');
const btnToggle = $<HTMLButtonElement>('btn-toggle');
const toggleLabel = $('toggle-label');
const iconShow = $('toggle-icon-show');
const iconHide = $('toggle-icon-hide');
const btnShortcuts = $<HTMLButtonElement>('btn-shortcuts');
const btnAssign = $<HTMLButtonElement>('btn-assign');
const themeDark = $<HTMLButtonElement>('theme-dark');
const themeLight = $<HTMLButtonElement>('theme-light');
const soundSelect = $<HTMLSelectElement>('sound-select');
const btnPreview = $<HTMLButtonElement>('btn-preview');

const KEY_LABELS: Record<string, string> = {
  Period: '.',
  Comma: ',',
  Command: '⌘',
  MacCtrl: '⌃',
};

function renderShortcutKeys(shortcut: string) {
  const parts = shortcut.includes('+') ? shortcut.split('+') : [...shortcut];
  shortcutKeys.replaceChildren(
    ...parts.map((part) => {
      const kbd = document.createElement('kbd');
      kbd.textContent = KEY_LABELS[part] ?? part;
      return kbd;
    }),
  );
}

async function loadShortcut() {
  const commands = await browser.commands.getAll();
  const toggle = commands.find((cmd) => cmd.name === 'toggle-timer');
  const shortcut = toggle?.shortcut ?? '';

  if (shortcut) renderShortcutKeys(shortcut);
  shortcutHint.hidden = !shortcut;
  shortcutWarning.hidden = Boolean(shortcut);
  btnShortcuts.textContent = shortcut ? 'Change' : 'Assign';
}

function setToggleState(visible: boolean | null) {
  btnToggle.disabled = visible === null;
  iconShow.hidden = visible === true;
  iconHide.hidden = visible !== true;

  if (visible === null) {
    toggleLabel.textContent = "Can't run on this page";
    iconShow.hidden = true;
    return;
  }

  toggleLabel.textContent = visible ? 'Hide timer' : 'Show timer';
}

async function loadVisibility() {
  const response = await browser.runtime.sendMessage({ type: 'get-timer-visibility' });
  setToggleState(response?.visible ?? null);
}

btnToggle.addEventListener('click', async () => {
  const response = await browser.runtime.sendMessage({ type: 'toggle-timer-active-tab' });
  if (response?.visible !== undefined && response.visible !== null) {
    setToggleState(response.visible);
  }
});

function openShortcutSettings() {
  // Firefox exposes its own shortcut manager; Chromium browsers use the extensions page.
  const commands = browser.commands as typeof browser.commands & {
    openShortcutSettings?: () => Promise<void>;
  };
  if (typeof commands.openShortcutSettings === 'function') {
    void commands.openShortcutSettings();
    return;
  }
  void browser.tabs.create({ url: 'chrome://extensions/shortcuts' });
}

btnShortcuts.addEventListener('click', openShortcutSettings);
btnAssign.addEventListener('click', openShortcutSettings);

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

function syncPreviewButton(sound: FinishSound) {
  btnPreview.disabled = sound === 'off';
}

async function loadSound() {
  const sound = await getFinishSound();
  soundSelect.value = sound;
  syncPreviewButton(sound);
}

async function chooseSound(sound: FinishSound) {
  soundSelect.value = sound;
  syncPreviewButton(sound);
  await setFinishSound(sound);
  await playFinishChime(sound);
}

soundSelect.addEventListener('change', () => {
  void chooseSound(parseFinishSound(soundSelect.value));
});

btnPreview.addEventListener('click', () => {
  void playFinishChime(parseFinishSound(soundSelect.value));
});

async function loadAll() {
  await Promise.all([loadShortcut(), loadVisibility(), loadTheme(), loadSound()]);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void loadAll();
});

await loadAll();
