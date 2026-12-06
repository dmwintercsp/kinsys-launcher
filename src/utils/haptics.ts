let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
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
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Triggers a crisp, subtle tactile tick (Web Audio micro-impulse + mobile Vibration API)
 * mimicking Android HapticFeedbackConstants.CLOCK_TICK / CONFIRM.
 */
export function triggerTactileFeedback(
  kind: 'tick' | 'confirm' | 'cancel',
  enabled: boolean
): void {
  if (!enabled) return;

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(kind === 'confirm' ? 14 : kind === 'cancel' ? 6 : 8);
    } catch {
      // Ignore unsupported environments
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const freq = kind === 'confirm' ? 680 : kind === 'cancel' ? 320 : 520;
    const duration = kind === 'confirm' ? 0.032 : 0.018;
    const peakGain = kind === 'confirm' ? 0.045 : 0.025;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.005);
  } catch {
    // Ignore audio errors in restricted headless environments
  }
}
