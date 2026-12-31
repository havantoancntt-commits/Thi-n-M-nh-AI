import { useEffect, useState } from 'react';

const STORAGE_KEY = 'thienmenh_sacred_audio_enabled';

type Listener = (enabled: boolean) => void;

class SacredAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private padNodes: OscillatorNode[] = [];
  private lfo: OscillatorNode | null = null;
  private enabled = false;
  private listeners = new Set<Listener>();

  constructor() {
    // Always start silent on page load to respect browser autoplay policies
    // and ensure the toggle accurately reflects active sound output.
    this.enabled = false;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    for (const fn of this.listeners) fn(this.enabled);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.75;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Toggle serene ambient harmonic resonance strictly from a user click. */
  public toggle(): boolean {
    this.enabled = !this.enabled;
    try {
      window.localStorage.setItem(STORAGE_KEY, this.enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }

    if (this.enabled) {
      const ctx = this.ensureContext();
      if (ctx) {
        this.playSingingBowl(432, 3.8);
        this.startAmbientPad(ctx);
      }
    } else {
      this.stopAmbientPad();
    }

    this.emit();
    return this.enabled;
  }

  /** Warm synthesized bronze Tibetan singing bowl chime (zero external audio files). */
  public playSingingBowl(baseFreq = 216, duration = 6.2) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const warmFreq = baseFreq > 360 ? baseFreq / 2 : baseFreq;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1280;
    filter.Q.value = 0.5;
    filter.connect(this.masterGain);

    // Rich deep bronze partial structure with velvet attack & zero metallic buzz
    const partials: [number, number, number][] = [
      [0.5, 0.18, duration * 1.15],
      [1, 0.28, duration],
      [1.0022, 0.16, duration * 0.94],
      [2.0, 0.085, duration * 0.65],
      [2.756, 0.032, duration * 0.38],
    ];

    for (const [ratio, peak, tail] of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(warmFreq * ratio, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.085);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tail);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now);
      osc.stop(now + tail + 0.12);
    }
  }

  /** Soft temple harmonic interval for casting hexagrams or locking milestones. */
  public playRitualChime() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playSingingBowl(528, 3.2);
    window.setTimeout(() => {
      if (this.enabled) {
        this.playSingingBowl(648, 2.8);
      }
    }, 180);
  }

  private startAmbientPad(ctx: AudioContext) {
    if (!this.masterGain || this.padNodes.length > 0) return;

    const now = ctx.currentTime;
    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, now);
    padGain.gain.exponentialRampToValueAtTime(0.022, now + 2.4);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.Q.value = 0.7;

    // Gentle breath-like LFO modulating low-pass warmth
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.085;
    lfoGain.gain.value = 65;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    filter.connect(padGain);
    padGain.connect(this.masterGain);

    // Serene Pythagorean fifths drone tuned to 432Hz family (108 / 162 / 216 Hz)
    const freqs = [108, 162, 216.4];
    const nodes = freqs.map((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start(now);
      return osc;
    });

    this.padGain = padGain;
    this.padNodes = nodes;
    this.lfo = lfo;
  }

  private stopAmbientPad() {
    if (!this.ctx || !this.padGain) return;
    const now = this.ctx.currentTime;
    const padGain = this.padGain;
    const nodes = this.padNodes;
    const lfo = this.lfo;

    this.padGain = null;
    this.padNodes = [];
    this.lfo = null;

    try {
      padGain.gain.cancelScheduledValues(now);
      padGain.gain.setValueAtTime(Math.max(0.0001, padGain.gain.value), now);
      padGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      window.setTimeout(() => {
        for (const n of nodes) {
          try {
            n.stop();
          } catch {
            // already stopped
          }
        }
        try {
          lfo?.stop();
        } catch {
          // already stopped
        }
      }, 1000);
    } catch {
      // ignore teardown errors
    }
  }
}

export const sacredAudio = new SacredAudioEngine();

export function useSacredAudio() {
  const [enabled, setEnabled] = useState<boolean>(() => sacredAudio.isEnabled());

  useEffect(() => {
    return sacredAudio.subscribe(setEnabled);
  }, []);

  return {
    enabled,
    toggle: () => sacredAudio.toggle(),
    playChime: () => sacredAudio.playRitualChime(),
    playBowl: (freq?: number) => sacredAudio.playSingingBowl(freq),
  };
}
