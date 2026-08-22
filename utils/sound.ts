import { SOUND_ENABLED_KEY, SOUND_KEY, parseFinishSound, type FinishSound } from '@/utils/constants';
import { storageGet, storageSet } from '@/utils/storage-client';

let audioCtx: AudioContext | null = null;

export async function getFinishSound(): Promise<FinishSound> {
  try {
    const stored = await storageGet('sync', [SOUND_KEY, SOUND_ENABLED_KEY]);
    return parseFinishSound(stored[SOUND_KEY], stored[SOUND_ENABLED_KEY]);
  } catch {
    return parseFinishSound(undefined);
  }
}

export async function setFinishSound(sound: FinishSound): Promise<void> {
  await storageSet('sync', {
    [SOUND_KEY]: sound,
    [SOUND_ENABLED_KEY]: sound !== 'off',
  });
}

function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
  return audioCtx;
}

export async function unlockAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  } catch {
    // Autoplay policy or missing Web Audio — skip.
  }
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  options: { type?: OscillatorType; gain?: number } = {},
) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  const peak = options.gain ?? 0.2;

  oscillator.type = options.type ?? 'sine';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function scheduleSound(ctx: AudioContext, sound: Exclude<FinishSound, 'off'>) {
  const now = ctx.currentTime;

  if (sound === 'chime') {
    playTone(ctx, 880, now, 0.14);
    playTone(ctx, 1175, now + 0.16, 0.22);
    return;
  }

  if (sound === 'bell') {
    playTone(ctx, 784, now, 0.18, { type: 'triangle', gain: 0.16 });
    playTone(ctx, 1046, now + 0.14, 0.42, { type: 'triangle', gain: 0.22 });
    return;
  }

  if (sound === 'beep') {
    playTone(ctx, 1000, now, 0.1, { gain: 0.18 });
    playTone(ctx, 1000, now + 0.18, 0.1, { gain: 0.18 });
    playTone(ctx, 1000, now + 0.36, 0.12, { gain: 0.18 });
    return;
  }

  playTone(ctx, 330, now, 0.28, { gain: 0.12 });
  playTone(ctx, 494, now + 0.22, 0.4, { gain: 0.14 });
}

export async function playFinishChime(sound: FinishSound) {
  if (sound === 'off') return;

  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    scheduleSound(ctx, sound);
  } catch {
    // Ignore if the page blocks audio.
  }
}
