/**
 * ELITE PULL-UP COACH — iOS-Resilient Wall-Clock Rest & EMOM Timer
 *
 * Uses wall-clock target timestamps (Date.now() + ms) instead of decrementing ticks
 * so locking the iPhone screen or switching apps never causes drift.
 * Synthesizes crisp tactile audio cues via Web Audio API (no external MP3 files).
 */

class PrecisionTimer {
  constructor() {
    this.mode = null; // 'rest' | 'cluster' | 'emom' | null
    this.label = '';
    this.totalSec = 0;
    this.endTimeMs = 0;
    this.remainingSec = 0;
    this.running = false;
    this.finished = false;
    this.soundEnabled = true;

    // EMOM specific state
    this.emomTotalRounds = 0;
    this.emomCurrentRound = 0;
    this.emomStartMs = 0;
    this.emomRepsLabel = '';
    this.lastBeepedSec = -1;

    this.intervalId = null;
    this.audioCtx = null;
    this.wakeLock = null;
    this.listeners = new Set();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.running) {
          this.tick();
        }
      });
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
  }

  setSoundEnabled(enabled) {
    this.soundEnabled = Boolean(enabled);
  }

  unlockAudio() {
    if (!this.soundEnabled || typeof window === 'undefined') return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!this.audioCtx) {
        this.audioCtx = new Ctx();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
    } catch {
      // Audio unavailable
    }
  }

  playTone(freq = 880, durationSec = 0.11, volume = 0.16, delaySec = 0) {
    if (!this.soundEnabled || !this.audioCtx) return;
    try {
      const now = this.audioCtx.currentTime + delaySec;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore audio errors
    }
  }

  playDoneChime() {
    this.playTone(784, 0.11, 0.18, 0);
    this.playTone(1046.5, 0.18, 0.22, 0.13);
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate([120, 60, 180]);
      } catch {}
    }
  }

  playCountdownTick() {
    this.playTone(620, 0.06, 0.1, 0);
  }

  playRoundGo() {
    this.playTone(987.77, 0.14, 0.2, 0);
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(100);
      } catch {}
    }
  }

  async acquireWakeLock() {
    try {
      if (typeof navigator !== 'undefined' && 'wakeLock' in navigator && !this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
      }
    } catch {
      // Ignore wake lock failures
    }
  }

  releaseWakeLock() {
    try {
      if (this.wakeLock) {
        this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch {}
  }

  startRest(seconds, label = 'Récupération') {
    this.unlockAudio();
    this.stop(false);
    this.mode = seconds <= 25 ? 'cluster' : 'rest';
    this.label = label;
    this.totalSec = Math.max(5, Math.round(seconds));
    this.remainingSec = this.totalSec;
    this.endTimeMs = Date.now() + this.totalSec * 1000;
    this.running = true;
    this.finished = false;
    this.lastBeepedSec = -1;
    this.acquireWakeLock();
    this.intervalId = setInterval(() => this.tick(), 250);
    this.emit();
  }

  startEmom(totalMinutes, repsLabel = '3 reps / min') {
    this.unlockAudio();
    this.stop(false);
    this.mode = 'emom';
    this.label = `EMOM ${totalMinutes} min`;
    this.emomRepsLabel = repsLabel;
    this.emomTotalRounds = totalMinutes;
    this.emomCurrentRound = 1;
    this.totalSec = 60;
    this.emomStartMs = Date.now();
    this.remainingSec = 60;
    this.running = true;
    this.finished = false;
    this.lastBeepedSec = -1;
    this.acquireWakeLock();
    this.playRoundGo();
    this.intervalId = setInterval(() => this.tick(), 200);
    this.emit();
  }

  adjust(deltaSec) {
    if (this.mode === 'emom' || !this.running) return;
    this.endTimeMs += deltaSec * 1000;
    const rem = Math.ceil((this.endTimeMs - Date.now()) / 1000);
    if (rem <= 0) {
      this.finish();
      return;
    }
    this.totalSec = Math.max(this.totalSec, rem);
    this.remainingSec = rem;
    this.emit();
  }

  tick() {
    if (!this.running) return;
    const now = Date.now();

    if (this.mode === 'emom') {
      const elapsedSec = Math.floor((now - this.emomStartMs) / 1000);
      const totalEmomSec = this.emomTotalRounds * 60;
      if (elapsedSec >= totalEmomSec) {
        this.emomCurrentRound = this.emomTotalRounds;
        this.remainingSec = 0;
        this.finish();
        return;
      }
      const round = Math.floor(elapsedSec / 60) + 1;
      const secIntoRound = elapsedSec % 60;
      const rem = 60 - secIntoRound;

      if (round !== this.emomCurrentRound) {
        this.emomCurrentRound = round;
        this.playRoundGo();
      } else if (rem <= 3 && rem > 0 && this.lastBeepedSec !== elapsedSec) {
        this.lastBeepedSec = elapsedSec;
        this.playCountdownTick();
      }
      this.remainingSec = rem;
      this.emit();
      return;
    }

    const remMs = this.endTimeMs - now;
    const remSec = Math.max(0, Math.ceil(remMs / 1000));
    if (remSec <= 3 && remSec > 0 && this.lastBeepedSec !== remSec) {
      this.lastBeepedSec = remSec;
      this.playCountdownTick();
    }
    if (remMs <= 0) {
      this.remainingSec = 0;
      this.finish();
      return;
    }
    if (remSec !== this.remainingSec) {
      this.remainingSec = remSec;
      this.emit();
    }
  }

  finish() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.running = false;
    this.finished = true;
    this.remainingSec = 0;
    this.releaseWakeLock();
    this.playDoneChime();
    this.emit();
  }

  stop(emitUpdate = true) {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.running = false;
    this.finished = false;
    this.mode = null;
    this.remainingSec = 0;
    this.releaseWakeLock();
    if (emitUpdate) this.emit();
  }

  getSnapshot() {
    const progress =
      this.totalSec > 0
        ? Math.max(0, Math.min(1, 1 - this.remainingSec / this.totalSec))
        : 0;
    return {
      active: Boolean(this.mode),
      mode: this.mode,
      label: this.label,
      running: this.running,
      finished: this.finished,
      remainingSec: this.remainingSec,
      totalSec: this.totalSec,
      progress,
      emomCurrentRound: this.emomCurrentRound,
      emomTotalRounds: this.emomTotalRounds,
      emomRepsLabel: this.emomRepsLabel
    };
  }
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export const timer = new PrecisionTimer();
