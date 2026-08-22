import { DEFAULT_MINUTES } from './constants';

export type TimerStatus = 'idle' | 'running' | 'paused' | 'finished';

export interface TimerState {
  durationMs: number;
  remainingMs: number;
  status: TimerStatus;
  endTime: number | null;
  visible: boolean;
}

export function formatDisplay(ms: number): string {
  if (ms <= 0) return '0:00';

  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function sanitizeDisplayInput(value: string): string {
  const colonIndex = value.indexOf(':');

  if (colonIndex === -1) {
    const digits = value.replace(/\D/g, '').slice(0, 4);
    if (digits.length === 0) return '0:';
    if (digits.length <= 2) return `${digits}:`;
    const minutes = digits.slice(0, digits.length - 2).slice(0, 2) || '0';
    const seconds = digits.slice(-2);
    return `${minutes}:${seconds}`;
  }

  const minutes = value.slice(0, colonIndex).replace(/\D/g, '').slice(0, 2);
  const seconds = value.slice(colonIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${minutes || '0'}:${seconds}`;
}

export function protectDisplayBeforeInput(event: InputEvent, input: HTMLInputElement): void {
  const colonIndex = input.value.indexOf(':');
  if (colonIndex === -1) return;

  const start = input.selectionStart ?? 0;
  const end = input.selectionEnd ?? 0;

  if (
    (event.inputType === 'insertText' || event.inputType === 'insertFromPaste') &&
    event.data?.length === 1 &&
    !/^\d$/.test(event.data)
  ) {
    event.preventDefault();
    return;
  }

  if (event.inputType !== 'deleteContentBackward' && event.inputType !== 'deleteContentForward') {
    return;
  }

  if (start !== end) {
    if (start <= colonIndex && end > colonIndex) {
      event.preventDefault();
    }
    return;
  }

  if (event.inputType === 'deleteContentBackward' && start === colonIndex + 1) {
    event.preventDefault();
    input.setSelectionRange(colonIndex, colonIndex);
    return;
  }

  if (event.inputType === 'deleteContentForward' && start === colonIndex) {
    event.preventDefault();
    input.setSelectionRange(colonIndex + 1, colonIndex + 1);
  }
}

export function parseDisplay(text: string): number {
  const trimmed = text.trim();
  const colonMatch = trimmed.match(/^(\d{1,2}):(\d{1,2})$/);
  if (colonMatch) {
    const minutes = Math.min(99, Math.max(0, parseInt(colonMatch[1], 10) || 0));
    const seconds = Math.min(59, Math.max(0, parseInt(colonMatch[2], 10) || 0));
    return (minutes * 60 + seconds) * 1000;
  }

  const digitsOnly = trimmed.match(/^(\d{1,2})$/);
  if (digitsOnly) {
    const minutes = Math.min(99, Math.max(1, parseInt(digitsOnly[1], 10) || 1));
    return minutes * 60 * 1000;
  }

  return 0;
}

export function clampDurationMs(ms: number): number {
  return Math.max(1000, Math.min(99 * 60 * 1000 + 59 * 1000, ms));
}

export function defaultMinutesFromMs(ms: number): number {
  return Math.max(1, Math.ceil(ms / 60000));
}

export function fallbackDefaultMinutes(minutes?: number): number {
  return Math.max(1, Math.min(99, minutes ?? DEFAULT_MINUTES));
}
