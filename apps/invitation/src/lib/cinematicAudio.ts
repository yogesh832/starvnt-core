/**
 * Procedural Web Audio API Cinematic Sound Designer for STARVNT INVITE.
 * - Strictly disabled by default (never autoplays audible sound).
 * - User-activated via explicit toggle button.
 * - Zero external audio file dependencies (no 404s).
 * - Cooldown-protected so rapid reverse scrolling never spams chimes.
 */

export type CinematicCue =
  | 'envelope-open'
  | 'phone-rise'
  | 'door-open'
  | 'world-wedding'
  | 'world-birthday'
  | 'world-anniversary'
  | 'world-corporate'
  | 'stage-select'
  | 'aura-signature';

class CinematicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private enabled = false;
  private lastCueTimestamps = new Map<string, number>();

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (this.enabled) {
      this.disable();
      return false;
    }
    this.enable();
    return true;
  }

  public enable(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.enabled = true;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.cancelScheduledValues(now);
    this.masterGain?.gain.linearRampToValueAtTime(0.24, now + 0.6);

    this.startWarmAmbience();
    this.playCue('aura-signature');
  }

  public disable(): void {
    this.enabled = false;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
    }
    this.stopWarmAmbience();
  }

  private startWarmAmbience(): void {
    if (!this.ctx || !this.masterGain || this.padOscs.length > 0) return;
    // Warm D-major / tanpura-inspired fifth drone (D3 + A3) at whisper level
    const freqs = [146.83, 220.0];
    const padGain = this.ctx.createGain();
    padGain.gain.value = 0.055;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    padGain.connect(filter);
    filter.connect(this.masterGain);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      osc.connect(padGain);
      osc.start();
      this.padOscs.push(osc);
    }
  }

  private stopWarmAmbience(): void {
    for (const osc of this.padOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already stopped oscillators
      }
    }
    this.padOscs = [];
  }

  public playCue(cue: CinematicCue): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const nowMs = Date.now();
    const last = this.lastCueTimestamps.get(cue) || 0;
    // Cooldown prevents repeated sounds during rapid scroll scrubbing
    if (nowMs - last < 1800) return;
    this.lastCueTimestamps.set(cue, nowMs);

    const now = this.ctx.currentTime;
    const playTone = (freq: number, delay: number, dur: number, peak: number, type: OscillatorType = 'sine') => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(peak, now + delay + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.05);
    };

    switch (cue) {
      case 'envelope-open':
        playTone(587.33, 0, 1.1, 0.14, 'triangle'); // D5 metallic shimmer
        playTone(880.0, 0.12, 1.2, 0.1, 'sine'); // A5
        break;
      case 'phone-rise':
        playTone(440.0, 0, 0.9, 0.1, 'sine');
        playTone(659.25, 0.14, 1.0, 0.11, 'sine');
        playTone(880.0, 0.28, 1.2, 0.09, 'triangle');
        break;
      case 'door-open':
        playTone(293.66, 0, 1.4, 0.12, 'triangle');
        playTone(587.33, 0.12, 1.4, 0.11, 'sine');
        playTone(739.99, 0.24, 1.5, 0.1, 'sine'); // F#5 royal warmth
        break;
      case 'world-wedding':
        playTone(587.33, 0, 1.2, 0.11, 'triangle');
        playTone(739.99, 0.14, 1.3, 0.1, 'sine');
        break;
      case 'world-birthday':
        playTone(523.25, 0, 0.7, 0.11, 'sine');
        playTone(659.25, 0.1, 0.8, 0.11, 'sine');
        playTone(783.99, 0.2, 0.9, 0.1, 'sine');
        break;
      case 'world-anniversary':
        playTone(392.0, 0, 1.4, 0.1, 'sine');
        playTone(493.88, 0.16, 1.4, 0.1, 'sine');
        playTone(587.33, 0.32, 1.5, 0.09, 'sine');
        break;
      case 'world-corporate':
        playTone(329.63, 0, 0.9, 0.1, 'triangle');
        playTone(493.88, 0.12, 1.0, 0.09, 'sine');
        break;
      case 'stage-select':
        playTone(587.33, 0, 0.65, 0.1, 'sine');
        playTone(880.0, 0.08, 0.75, 0.08, 'sine');
        break;
      case 'aura-signature':
        playTone(440.0, 0, 1.3, 0.09, 'sine');
        playTone(554.37, 0.12, 1.4, 0.09, 'sine');
        playTone(659.25, 0.24, 1.5, 0.09, 'sine');
        playTone(880.0, 0.36, 1.6, 0.08, 'triangle');
        break;
    }
  }

  public dispose(): void {
    this.stopWarmAmbience();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
    this.enabled = false;
  }
}

export const cinematicAudio = new CinematicAudioEngine();
