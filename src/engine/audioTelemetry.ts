// Subtle, muted-by-default Web Audio API telemetry cues.
// v2 safeguards: >= 65ms per-cue burst debounce, max 3 simultaneous voices,
// and automatic AudioContext.suspend() on document visibilitychange / pagehide.

const STORAGE_KEY = 'bts_audio_enabled';
const CUE_DEBOUNCE_MS = 65;
const MAX_SIMULTANEOUS_VOICES = 3;

type CueId = 'scan_ping' | 'lock_tick' | 'complete_chime' | 'failover_pulse';

let audioCtx: AudioContext | null = null;
let enabled = false;
let activeVoiceCount = 0;
let lifecycleBound = false;
const lastCueTime = new Map<CueId, number>();

try {
  if (typeof window !== 'undefined' && window.localStorage) {
    enabled = window.localStorage.getItem(STORAGE_KEY) === '1';
  }
} catch {
  enabled = false;
}

const nowMs = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

function handleVisibilityChange(): void {
  if (typeof document === 'undefined') return;
  if (document.hidden && audioCtx && audioCtx.state === 'running') {
    audioCtx.suspend().catch(() => {});
  }
}

function handlePageHide(): void {
  if (audioCtx && audioCtx.state === 'running') {
    audioCtx.suspend().catch(() => {});
  }
}

function bindLifecycleListeners(): void {
  if (lifecycleBound) return;
  lifecycleBound = true;
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', handlePageHide);
  }
}

function getContext(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  if (typeof document !== 'undefined' && document.hidden) return null;
  bindLifecycleListeners();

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

function shouldPlayCue(cue: CueId): boolean {
  const t = nowMs();
  const prev = lastCueTime.get(cue);
  if (prev !== undefined && t - prev < CUE_DEBOUNCE_MS) {
    return false;
  }
  lastCueTime.set(cue, t);
  return true;
}

function playTone(
  frequency: number,
  durationMs: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  delaySec = 0
): boolean {
  if (activeVoiceCount >= MAX_SIMULTANEOUS_VOICES) return false;
  const ctx = getContext();
  if (!ctx) return false;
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

    activeVoiceCount += 1;
    let cleaned = false;
    const releaseVoice = () => {
      if (cleaned) return;
      cleaned = true;
      activeVoiceCount = Math.max(0, activeVoiceCount - 1);
    };

    osc.onended = releaseVoice;
    // Safety fallback in case a mocked or suspended AudioContext never fires onended
    setTimeout(releaseVoice, Math.ceil((delaySec * 1000) + durationMs + 60));

    osc.start(start);
    osc.stop(end + 0.01);
    return true;
  } catch {
    return false;
  }
}

export function isAudioTelemetryEnabled(): boolean {
  return enabled;
}

export function setAudioTelemetryEnabled(next: boolean): void {
  enabled = Boolean(next);
  if (!enabled && audioCtx && audioCtx.state === 'running') {
    audioCtx.suspend().catch(() => {});
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
    }
  } catch {
    // ignore storage errors
  }
}

export function getActiveVoiceCount(): number {
  return activeVoiceCount;
}

/** Reset internal audio scheduler state (primarily for unit testing). */
export function resetAudioTelemetryState(): void {
  lastCueTime.clear();
  activeVoiceCount = 0;
  audioCtx = null;
}

export function playScanPing(): void {
  if (!enabled || !shouldPlayCue('scan_ping')) return;
  playTone(740, 75, 0.025, 'sine');
}

export function playLockTick(): void {
  if (!enabled || !shouldPlayCue('lock_tick')) return;
  playTone(1120, 40, 0.02, 'triangle');
}

export function playFailoverPulse(): void {
  if (!enabled || !shouldPlayCue('failover_pulse')) return;
  playTone(440, 65, 0.018, 'triangle');
}

export function playCompleteChime(): void {
  if (!enabled || !shouldPlayCue('complete_chime')) return;
  playTone(587.33, 120, 0.024, 'sine', 0);
  playTone(880, 180, 0.02, 'sine', 0.08);
}
