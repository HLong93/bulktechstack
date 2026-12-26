// Subtle, muted-by-default Web Audio API telemetry cues.
// Safe no-op whenever muted or AudioContext is unavailable/blocked.

const STORAGE_KEY = 'bts_audio_enabled';

let audioCtx: AudioContext | null = null;
let enabled = false;

try {
  if (typeof window !== 'undefined' && window.localStorage) {
    enabled = window.localStorage.getItem(STORAGE_KEY) === '1';
  }
} catch {
  enabled = false;
}

function getContext(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  frequency: number,
  durationMs: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  delaySec = 0
): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delaySec;
    const end = start + durationMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(end + 0.01);
  } catch {
    // Never surface audio exceptions into scan flows.
  }
}

export function isAudioTelemetryEnabled(): boolean {
  return enabled;
}

export function setAudioTelemetryEnabled(next: boolean): void {
  enabled = Boolean(next);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
    }
  } catch {
    // ignore storage errors
  }
}

export function playScanPing(): void {
  playTone(740, 75, 0.025, 'sine');
}

export function playLockTick(): void {
  playTone(1120, 40, 0.02, 'triangle');
}

export function playCompleteChime(): void {
  playTone(587.33, 120, 0.024, 'sine', 0);
  playTone(880, 180, 0.02, 'sine', 0.08);
}
