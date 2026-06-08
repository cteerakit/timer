import './style.css';
import { DEFAULT_DURATION_MS } from '@/utils/constants';
import { getTabId, storageGet, storageSet } from '@/utils/storage-client';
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

const display = document.getElementById('display') as HTMLInputElement;
const panel = document.getElementById('timer-panel') as HTMLDivElement;
const btnToggle = document.getElementById('btn-toggle') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;

let tabId: number | null = null;
let tickInterval: ReturnType<typeof setInterval> | null = null;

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
    state.durationMs = ms;
    state.remainingMs = ms;
    display.value = formatDisplay(ms);
    saveDefaultDuration(ms);
    persistState();
  } else {
    display.value = formatDisplay(state.remainingMs);
  }
}

function syncUiFromState() {
  display.value = formatDisplay(state.remainingMs);

  const isRunning = state.status === 'running';
  const isEditable = !isRunning;

  panel.classList.toggle('running', isRunning);
  display.readOnly = !isEditable;
  display.classList.toggle('editable', isEditable);

  btnToggle.title = isRunning ? 'Pause' : 'Start';
  btnToggle.setAttribute('aria-label', isRunning ? 'Pause' : 'Start');
  btnReset.disabled = false;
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
  state.status = 'idle';
  state.endTime = null;
  state.remainingMs = 0;
  panel.classList.add('finished');
  setTimeout(() => panel.classList.remove('finished'), 1200);
  syncUiFromState();
  persistState();
}

async function startTimer() {
  if (state.status === 'idle') {
    commitDisplayEdit();
  }

  if (state.remainingMs <= 0) return;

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

btnToggle.addEventListener('click', () => {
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

  if (event.data.type === 'init') {
    await loadState();
    syncUiFromState();
    return;
  }

  if (event.data.type === 'visibility-changed') {
    state.visible = event.data.visible;
    await persistState();
  }
});

tabId = await getTabId();
await loadState();
syncUiFromState();
