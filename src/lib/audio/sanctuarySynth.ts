/**
 * Real-Time Procedural WebAudio Five-Element Synthesizer.
 * Generates warm harmonic drones, organic filtered noise beds, periodic
 * Ngũ Âm pentatonic singing bowls, and optional subtle binaural beats —
 * zero external audio files, zero API calls, zero background leaks.
 */

import type { FiveElement } from '../calculations/calendar';
import {
  ELEMENT_HARMONICS,
  SANCTUARY_MODES,
  type SanctuaryMix,
  type SanctuaryMode,
} from './resonanceSanctuary';

export interface SynthConfig {
  element: FiveElement;
  mode: SanctuaryMode;
  masterVolume: number; // 0..1
  mix: SanctuaryMix;
}

class SanctuarySynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private harmonyGain: GainNode | null = null;
  private harmonyFilter: BiquadFilterNode | null = null;
  private harmonyOscs: OscillatorNode[] = [];
  private lfoOsc: OscillatorNode | null = null;
  private natureGain: GainNode | null = null;
  private natureFilter: BiquadFilterNode | null = null;
  private natureSource: AudioBufferSourceNode | null = null;
  private binauralGain: GainNode | null = null;
  private binauralOscs: OscillatorNode[] = [];
  private chimeTimer: number | null = null;
  private running = false;
  private current: SynthConfig | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;

  public isRunning(): boolean {
    return this.running;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.0001;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.85;

      master.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.analyser = analyser;
      this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Normalized audio energy [0..1] for reactive sacred geometry rendering. */
  public getEnergyLevel(): number {
    if (!this.running || !this.analyser || !this.freqBins) return 0;
    this.analyser.getByteFrequencyData(this.freqBins);
    let sum = 0;
    const len = this.freqBins.length;
    for (let i = 0; i < len; i += 1) sum += this.freqBins[i];
    return Math.min(1, sum / (len * 180));
  }

  public start(config: SynthConfig): void {
    this.current = config;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.teardownNodes(false);
    this.running = true;

    const now = ctx.currentTime;
    const elSpec = ELEMENT_HARMONICS[config.element];
    const modeSpec = SANCTUARY_MODES[config.mode];

    // Smooth master fade-in
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, config.masterVolume * 0.72), now + 1.1);

    // 1. Warm pentatonic harmonic drone pad
    const hGain = ctx.createGain();
    hGain.gain.value = config.mix.harmony * 0.14;
    const hFilter = ctx.createBiquadFilter();
    hFilter.type = 'lowpass';
    hFilter.frequency.value = elSpec.filterCutoffHz;
    hFilter.Q.value = 0.85;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.085;
    lfoGain.gain.value = elSpec.filterCutoffHz * 0.24;
    lfo.connect(lfoGain);
    lfoGain.connect(hFilter.frequency);
    lfo.start(now);

    const droneRatios = [1, 1.5, 2.002];
    const hOscs = droneRatios.map((ratio, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 1 ? 'triangle' : 'sine';
      osc.frequency.value = elSpec.baseFreqHz * ratio;
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.55 : idx === 1 ? 0.24 : 0.16;
      osc.connect(voiceGain);
      voiceGain.connect(hFilter);
      osc.start(now);
      return osc;
    });

    hFilter.connect(hGain);
    hGain.connect(this.masterGain);

    this.harmonyGain = hGain;
    this.harmonyFilter = hFilter;
    this.harmonyOscs = hOscs;
    this.lfoOsc = lfo;

    // 2. Organic procedural noise bed (ocean tide / forest breeze / temple hush)
    const bufferLen = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferLen; i += 1) {
      const white = Math.random() * 2 - 1;
      if (elSpec.noiseKind === 'brown') {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.6;
      } else {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.02) * 1.1;
      }
    }

    const nSource = ctx.createBufferSource();
    nSource.buffer = noiseBuffer;
    nSource.loop = true;

    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'lowpass';
    nFilter.frequency.value = elSpec.noiseKind === 'brown' ? 320 : 680;
    nFilter.Q.value = 0.5;

    const nGain = ctx.createGain();
    nGain.gain.value = config.mix.nature * 0.14;

    nSource.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.masterGain);
    nSource.start(now);

    this.natureSource = nSource;
    this.natureFilter = nFilter;
    this.natureGain = nGain;

    // 3. Subtle stereo binaural carrier (best with headphones)
    const bGain = ctx.createGain();
    bGain.gain.value = config.mix.binaural * 0.065;
    bGain.connect(this.masterGain);

    const carrier = elSpec.octaveFreqHz;
    const halfBeat = modeSpec.binauralHz / 2;
    const bOscs: OscillatorNode[] = [];

    if (typeof ctx.createStereoPanner === 'function') {
      const leftPan = ctx.createStereoPanner();
      leftPan.pan.value = -0.8;
      leftPan.connect(bGain);
      const rightPan = ctx.createStereoPanner();
      rightPan.pan.value = 0.8;
      rightPan.connect(bGain);

      const leftOsc = ctx.createOscillator();
      leftOsc.type = 'sine';
      leftOsc.frequency.value = carrier - halfBeat;
      leftOsc.connect(leftPan);
      leftOsc.start(now);

      const rightOsc = ctx.createOscillator();
      rightOsc.type = 'sine';
      rightOsc.frequency.value = carrier + halfBeat;
      rightOsc.connect(rightPan);
      rightOsc.start(now);

      bOscs.push(leftOsc, rightOsc);
    }

    this.binauralGain = bGain;
    this.binauralOscs = bOscs;

    // 4. Opening bell + periodic pentatonic singing bowl strikes
    this.playBowl(elSpec.octaveFreqHz, 0.72);
    this.scheduleNextChime();
  }

  public updateConfig(config: SynthConfig): void {
    const prev = this.current;
    this.current = config;
    if (!this.running || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    // Element or mode switch cleanly rebuilds oscillators for pure harmonic tuning
    if (prev && (prev.element !== config.element || prev.mode !== config.mode)) {
      this.start(config);
      return;
    }

    this.masterGain.gain.setTargetAtTime(Math.max(0.0001, config.masterVolume * 0.72), now, 0.1);
    this.harmonyGain?.gain.setTargetAtTime(config.mix.harmony * 0.14, now, 0.1);
    this.natureGain?.gain.setTargetAtTime(config.mix.nature * 0.14, now, 0.1);
    this.binauralGain?.gain.setTargetAtTime(config.mix.binaural * 0.065, now, 0.1);
  }

  /** Play an immediate synthesized Tibetan singing bowl strike. */
  public playBowl(freqHz?: number, intensity = 0.85): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    // Temporarily lift master gain if previewing a bowl while stopped
    const now = ctx.currentTime;
    const freq = freqHz ?? (this.current ? ELEMENT_HARMONICS[this.current.element].octaveFreqHz : 256);
    const scale = this.running ? intensity : intensity * 0.7;

    if (!this.running) {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(0.65, now);
    }

    const partials: [number, number, number][] = [
      [1, 0.16 * scale, 4.4],
      [1.003, 0.09 * scale, 3.8],
      [2.71, 0.05 * scale, 2.4],
      [4.92, 0.02 * scale, 1.5],
    ];

    for (const [ratio, peak, tail] of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * ratio, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.055);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tail);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + tail + 0.08);
    }
  }

  private scheduleNextChime(): void {
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (!this.running || !this.current) return;
    const intervalMs = this.current.mode === 'sleep' ? 11000 : this.current.mode === 'reset' ? 6800 : 8500;
    const jitter = Math.floor(Math.random() * 2400);
    this.chimeTimer = window.setTimeout(() => {
      if (!this.running || !this.current) return;
      const spec = ELEMENT_HARMONICS[this.current.element];
      const level = this.current.mix.chimes;
      if (level > 0.05) {
        const ratio = spec.ratios[Math.floor(Math.random() * spec.ratios.length)];
        const octaveBoost = Math.random() > 0.68 ? 2 : 1;
        this.playBowl(spec.octaveFreqHz * ratio * octaveBoost, level * 0.78);
      }
      this.scheduleNextChime();
    }, intervalMs + jitter);
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    this.teardownNodes(true);
  }

  private teardownNodes(fadeOut: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const nodesToStop: Array<OscillatorNode | AudioBufferSourceNode> = [
      ...this.harmonyOscs,
      ...this.binauralOscs,
      ...(this.lfoOsc ? [this.lfoOsc] : []),
      ...(this.natureSource ? [this.natureSource] : []),
    ];

    this.harmonyOscs = [];
    this.binauralOscs = [];
    this.lfoOsc = null;
    this.natureSource = null;
    this.harmonyGain = null;
    this.harmonyFilter = null;
    this.natureGain = null;
    this.natureFilter = null;
    this.binauralGain = null;

    if (fadeOut) {
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      } catch {
        // ignore audio ramp errors
      }
      window.setTimeout(() => {
        for (const n of nodesToStop) {
          try {
            n.stop();
          } catch {
            // already stopped
          }
        }
      }, 720);
    } else {
      for (const n of nodesToStop) {
        try {
          n.stop();
        } catch {
          // already stopped
        }
      }
    }
  }
}

export const sanctuarySynth = new SanctuarySynthEngine();
