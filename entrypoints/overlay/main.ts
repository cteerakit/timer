import './style.css';
import { DEFAULT_DURATION_MS, EXTEND_MINUTES, PRESET_MINUTES, SOUND_ENABLED_KEY, SOUND_KEY, THEME_KEY, parseFinishSound, parseOverlayTheme, type FinishSound, type OverlayTheme } from '@/utils/constants';
import { getTabId, storageGet, storageSet } from '@/utils/storage-client';
import { getOverlayTheme } from '@/utils/theme';
import { getFinishSound, playFinishChime, unlockAudio } from '@/utils/sound';
import {
  clampDurationMs,
  defaultMinutesFromMs,
  fallbackDefaultMinutes,
  formatDisplay,
  parseDisplay,
  protectDisplayBeforeInput,
  sanitizeDisplayInput,
  type TimerState,
} from '@/utils/timer';

function applyTheme(theme: OverlayTheme) {
  document.documentElement.dataset.theme = theme;
}

const display = document.getElementById('display') as HTMLInputElement;
const panel = document.getElementById('timer-panel') as HTMLDivElement;
const presets = document.getElementById('presets') as HTMLDivElement;
const btnToggle = document.getElementById('btn-toggle') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;

let tabId: number | null = null;
let tickInterval: ReturnType<typeof setInterval> | null = null;
let finishSound: FinishSound = 'chime';

const state: TimerState = {
  durationMs: DEFAULT_DURATION_MS,
  remainingMs: DEFAULT_DURATION_MS,
  status: 'idle',
  endTime: null,
  visible: false,
};

function stateKey() {
  return tabId !== null ? `timerState_${tabId}` : null;
}

async function persistState() {
  const key = stateKey();
  if (!key) return;
  try {
    await storageSet('session', {
      [key]: {
        durationMs: state.durationMs,
        remainingMs: state.remainingMs,
        status: state.status,
        endTime: state.endTime,
        visible: state.visible,
      },
    });
  } catch {
    // Extension reloaded — in-memory state still valid for this session.
  }
}

async function saveDefaultDuration(ms: number) {
  const durationMs = clampDurationMs(ms);
  try {
    await storageSet('sync', {
      defaultDurationMs: durationMs,
      defaultMinutes: defaultMinutesFromMs(durationMs),
    });
  } catch {
    // Ignore if extension context is gone.
  }
}

async function getDefaultDurationMs() {
  try {
    const stored = await storageGet('sync', ['defaultDurationMs', 'defaultMinutes']);
    if (stored.defaultDurationMs > 0) {
      return stored.defaultDurationMs as number;
    }
    return fallbackDefaultMinutes(stored.defaultMinutes) * 60 * 1000;
  } catch {
    return DEFAULT_DURATION_MS;
  }
}

async function loadDefaultDuration() {
  const ms = await getDefaultDurationMs();
  state.durationMs = ms;
  state.remainingMs = ms;
  syncUiFromState();
}

async function loadState() {
  const key = stateKey();
  if (!key) return;

  try {
    const stored = await storageGet('session', key);
    const saved = stored[key] as Partial<TimerState> | undefined;
    if (!saved) {
      await loadDefaultDuration();
      return;
    }

    Object.assign(state, saved);

    if (state.status === 'idle' && state.remainingMs <= 0) {
      state.status = 'finished';
    }

    if (state.status === 'running' && state.endTime) {
      state.remainingMs = Math.max(0, state.endTime - Date.now());
      if (state.remainingMs <= 0) {
        finishTimer();
        return;
      }
      startTicking();
    }

    syncUiFromState();
  } catch {
    await loadDefaultDuration();
  }
}

function commitDisplayEdit() {
  if (state.status === 'running') return;

  const ms = parseDisplay(display.value);
  if (ms > 0) {
    if (state.status === 'finished') {
      state.status = 'idle';
    }
    state.durationMs = ms;
    state.remainingMs = ms;
    display.value = formatDisplay(ms);
    saveDefaultDuration(ms);
    persistState();
    syncUiFromState();
    return;
  }

  display.value = formatDisplay(state.remainingMs);
}

function applyPreset(minutes: number) {
  if (state.status !== 'idle') return;

  const ms = clampDurationMs(minutes * 60 * 1000);
  state.durationMs = ms;
  state.remainingMs = ms;
  display.value = formatDisplay(ms);
  saveDefaultDuration(ms);
  persistState();
  syncUiFromState();
}

async function extendTimer(minutes: number) {
  if (state.status !== 'finished' && state.status !== 'paused') return;

  const extraMs = minutes * 60 * 1000;
  state.remainingMs = clampDurationMs(state.remainingMs + extraMs);

  if (state.status === 'paused') {
    syncUiFromState();
    await persistState();
    return;
  }

  await unlockAudio();
  state.status = 'running';
  state.endTime = Date.now() + state.remainingMs;
  panel.classList.remove('finished');
  syncUiFromState();
  startTicking();
  await persistState();
}

function reportOverlayHeight() {
  const height = Math.ceil(panel.getBoundingClientRect().height);
  window.parent.postMessage({ type: 'overlay-height', height }, '*');
}

let heightTrackingFrame = 0;

function trackOverlayHeightUntilSettled() {
  const started = performance.now();
  const durationMs = 320;

  cancelAnimationFrame(heightTrackingFrame);

  const tick = (now: number) => {
    reportOverlayHeight();
    if (now - started < durationMs) {
      heightTrackingFrame = requestAnimationFrame(tick);
    }
  };

  heightTrackingFrame = requestAnimationFrame(tick);
}

function syncUiFromState() {
  display.value = formatDisplay(state.remainingMs);

  const isRunning = state.status === 'running';
  const isPaused = state.status === 'paused';
  const isFinished = state.status === 'finished';
  const isEditable = !isRunning;
  const actionsCollapsed = isRunning;
  const wasCollapsed = panel.classList.contains('actions-collapsed');

  panel.classList.toggle('running', isRunning);
  if (isFinished || isPaused) {
    panel.classList.add('extend-actions');
  } else if (!actionsCollapsed) {
    panel.classList.remove('extend-actions');
  }
  panel.classList.toggle('actions-collapsed', actionsCollapsed);
  display.readOnly = !isEditable;
  display.classList.toggle('editable', isEditable);
  presets.toggleAttribute('inert', actionsCollapsed);
  presets.setAttribute('aria-hidden', String(actionsCollapsed));
  presets.setAttribute('aria-label', isFinished || isPaused ? 'Add more time' : 'Timer presets');

  for (const button of presets.querySelectorAll<HTMLButtonElement>('button[data-minutes]')) {
    const minutes = Number(button.dataset.minutes);
    button.setAttribute('aria-pressed', String(state.durationMs === minutes * 60 * 1000));
  }

  btnToggle.disabled = isFinished;
  btnToggle.title = isRunning ? 'Pause' : 'Start';
  btnToggle.setAttribute('aria-label', isRunning ? 'Pause' : 'Start');
  btnReset.toggleAttribute('inert', isRunning);
  btnReset.setAttribute('aria-hidden', String(isRunning));
  btnReset.disabled = isRunning;

  if (wasCollapsed !== actionsCollapsed && panel.classList.contains('presets-ready')) {
    trackOverlayHeightUntilSettled();
  }
}

function startTicking() {
  stopTicking();
  tickInterval = setInterval(tick, 250);
}

function stopTicking() {
  if (tickInterval !== null) {
    clearInterval(tickInterval);
    tickInterval = null;
  }
}

function tick() {
  if (state.status !== 'running' || !state.endTime) return;

  state.remainingMs = Math.max(0, state.endTime - Date.now());
  display.value = formatDisplay(state.remainingMs);

  if (state.remainingMs <= 0) {
    finishTimer();
  }
}

function finishTimer() {
  stopTicking();
  state.status = 'finished';
  state.endTime = null;
  state.remainingMs = 0;
  panel.classList.add('finished');
  setTimeout(() => panel.classList.remove('finished'), 1200);
  syncUiFromState();
  persistState();
  void playFinishChime(finishSound);
}

async function startTimer() {
  if (state.status === 'idle') {
    commitDisplayEdit();
  }

  if (state.remainingMs <= 0) return;

  await unlockAudio();
  state.status = 'running';
  state.endTime = Date.now() + state.remainingMs;
  syncUiFromState();
  startTicking();
  await persistState();
}

async function pauseTimer() {
  if (state.status !== 'running' || !state.endTime) return;

  stopTicking();
  state.remainingMs = Math.max(0, state.endTime - Date.now());
  state.endTime = null;
  state.status = 'paused';
  syncUiFromState();
  await persistState();
}

async function resetTimer() {
  stopTicking();
  state.status = 'idle';
  state.endTime = null;
  const ms = await getDefaultDurationMs();
  state.durationMs = ms;
  state.remainingMs = ms;
  syncUiFromState();
  await persistState();
}

presets.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest('button[data-minutes], button[data-extend]');
  if (!button) return;

  const extendMinutes = Number(button.getAttribute('data-extend'));
  if (EXTEND_MINUTES.includes(extendMinutes as (typeof EXTEND_MINUTES)[number])) {
    void extendTimer(extendMinutes);
    return;
  }

  const minutes = Number(button.getAttribute('data-minutes'));
  if (PRESET_MINUTES.includes(minutes as (typeof PRESET_MINUTES)[number])) {
    applyPreset(minutes);
  }
});

btnToggle.addEventListener('click', () => {
  void unlockAudio();
  if (state.status === 'running') {
    pauseTimer();
  } else {
    startTimer();
  }
});

btnReset.addEventListener('click', resetTimer);

function onDisplayInput() {
  if (state.status === 'running' || display.readOnly) return;

  const start = display.selectionStart ?? 0;
  const prev = display.value;
  const next = sanitizeDisplayInput(prev);
  if (next === prev) return;

  display.value = next;
  const colonIndex = next.indexOf(':');
  const nextStart = start > colonIndex ? Math.min(next.length, start + (next.length - prev.length)) : start;
  display.setSelectionRange(nextStart, nextStart);
}

display.addEventListener('focus', () => {
  if (state.status !== 'running') {
    display.select();
  }
});

display.addEventListener('beforeinput', (event) => {
  if (state.status === 'running' || display.readOnly) return;
  protectDisplayBeforeInput(event, display);
});

display.addEventListener('input', onDisplayInput);

display.addEventListener('blur', commitDisplayEdit);

display.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    commitDisplayEdit();
    display.blur();
  }
});

window.addEventListener('message', async (event) => {
  if (!event.data?.type) return;

  if (event.data.tabId !== null && event.data.tabId !== undefined) {
    tabId = event.data.tabId;
  }

  if (event.data.theme) {
    applyTheme(parseOverlayTheme(event.data.theme));
  }

  if (event.data.type === 'init') {
    await loadState();
    syncUiFromState();
    return;
  }

  if (event.data.type === 'theme-changed') {
    return;
  }

  if (event.data.type === 'visibility-changed') {
    state.visible = event.data.visible;
    await persistState();
  }
});

new ResizeObserver(reportOverlayHeight).observe(panel);
reportOverlayHeight();
requestAnimationFrame(() => {
  panel.classList.add('presets-ready');
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  if (changes[THEME_KEY]) {
    applyTheme(parseOverlayTheme(changes[THEME_KEY].newValue));
  }
  if (changes[SOUND_KEY] || changes[SOUND_ENABLED_KEY]) {
    finishSound = parseFinishSound(changes[SOUND_KEY]?.newValue, changes[SOUND_ENABLED_KEY]?.newValue);
  }
});

applyTheme(await getOverlayTheme());
finishSound = await getFinishSound();
tabId = await getTabId();
await loadState();
syncUiFromState();
