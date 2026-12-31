/**
 * Studio-Grade Real-Time Procedural WebAudio Five-Element Synthesizer.
 *
 * Engineered for deep, uninterrupted relaxation (zero clipping, zero harshness, zero seam pops):
 * - Dedicated Mastering Bus: Warm Low-Shelf -> Silk Low-Pass -> Soft Dynamics Compressor -> Analyser
 * - Procedural Stereo Temple Hall Convolver Reverb (3.2s warm decaying silk IR — zero external files)
 * - Separated Bowl Bus & Crossfading Layer Groups: preview/periodic bowls bloom uninterrupted
 *   even when switching elements or modes (1.4s equal-power smooth crossfade)
 * - Seamless 8-second equal-power crossfade-looped brown/pink nature beds (zero loop click)
 * - Authentic bronze Himalayan singing bowls with sub-octave body, liquid beating pair, and felt mallet attack
 */

import type { FiveElement } from '../calculations/calendar';
import {
  ELEMENT_HARMONICS,
  SANCTUARY_MODES,
  type SanctuaryMix,
  type SanctuaryMode,
} from './resonanceSanctuary';
import {
  WARM_BOWL_PARTIALS,
  computeReverbDecayEnvelope,
  makeSeamlessLoop,
  resolveWarmBowlFrequency,
} from './sanctuaryDsp';

export interface SynthConfig {
  element: FiveElement;
  mode: SanctuaryMode;
  masterVolume: number; // 0..1
  reverbLevel?: number; // 0..1
  mix: SanctuaryMix;
}

interface ActiveLayerGroup {
  groupGain: GainNode;
  harmonyGain: GainNode;
  natureGain: GainNode;
  binauralGain: GainNode;
  nodes: Array<OscillatorNode | AudioBufferSourceNode>;
}

class SanctuarySynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bowlBus: GainNode | null = null;
  private bowlFilter: BiquadFilterNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;

  private activeGroup: ActiveLayerGroup | null = null;
  private noiseCache = new Map<'brown' | 'pink', AudioBuffer>();
  private chimeTimer: number | null = null;
  private running = false;
  private current: SynthConfig | null = null;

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
      const ctx = new AudioCtx({ latencyHint: 'playback' });

      // Mastering Warmth Chain (prevents buzz/clipping even with layered bowls + drone)
      const warmthShelf = ctx.createBiquadFilter();
      warmthShelf.type = 'lowshelf';
      warmthShelf.frequency.value = 185;
      warmthShelf.gain.value = 2.8;

      const silkLowpass = ctx.createBiquadFilter();
      silkLowpass.type = 'lowpass';
      silkLowpass.frequency.value = 2650;
      silkLowpass.Q.value = 0.55;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 24;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.018;
      compressor.release.value = 0.28;

      const master = ctx.createGain();
      master.gain.value = 0.88;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.88;

      // Procedural Stereo Sanctuary Hall Reverb
      const reverb = ctx.createConvolver();
      reverb.buffer = this.createHallImpulseResponse(ctx, 3.2);
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.34;
      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 1850;
      reverbFilter.Q.value = 0.4;

      // Dedicated Bowl Bus (never cut off when switching element/mode)
      const bowlFilter = ctx.createBiquadFilter();
      bowlFilter.type = 'lowpass';
      bowlFilter.frequency.value = 1280;
      bowlFilter.Q.value = 0.55;
      const bowlBus = ctx.createGain();
      bowlBus.gain.value = 0.92;

      bowlFilter.connect(bowlBus);
      bowlBus.connect(warmthShelf);
      bowlBus.connect(reverbSend);

      reverbSend.connect(reverb);
      reverb.connect(reverbFilter);
      reverbFilter.connect(warmthShelf);

      warmthShelf.connect(silkLowpass);
      silkLowpass.connect(compressor);
      compressor.connect(master);
      master.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.bowlBus = bowlBus;
      this.bowlFilter = bowlFilter;
      this.reverbNode = reverb;
      this.reverbSend = reverbSend;
      this.analyser = analyser;
      this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Build a warm stereo silk hall impulse response (zero metallic ringing). */
  private createHallImpulseResponse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i += 1) {
        const env = computeReverbDecayEnvelope(i, length, 2.75);
        const white = Math.random() * 2 - 1;
        // One-pole low-pass inside IR keeps reflections lush & dark like cedar/stone
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env * 0.62;
      }
    }
    return buffer;
  }

  /** Generate & cache a click-free seamless 8-second nature noise bed. */
  private getSeamlessNoiseBuffer(ctx: AudioContext, kind: 'brown' | 'pink'): AudioBuffer {
    const cached = this.noiseCache.get(kind);
    if (cached && cached.sampleRate === ctx.sampleRate) return cached;

    const length = ctx.sampleRate * 8;
    const raw = new Float32Array(length);
    let lastOut = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      if (kind === 'brown') {
        lastOut = (lastOut + 0.018 * white) / 1.018;
        raw[i] = lastOut * 2.8;
      } else {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        raw[i] = (b0 + b1 + b2 + white * 0.015) * 1.15;
      }
    }

    const seamless = makeSeamlessLoop(raw, Math.floor(ctx.sampleRate * 1.2));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    buffer.copyToChannel(seamless, 0);
    this.noiseCache.set(kind, buffer);
    return buffer;
  }

  /** Normalized audio energy [0..1] for reactive sacred geometry rendering. */
  public getEnergyLevel(): number {
    if (!this.running || !this.analyser || !this.freqBins) return 0;
    this.analyser.getByteFrequencyData(this.freqBins);
    let sum = 0;
    const len = this.freqBins.length;
    for (let i = 0; i < len; i += 1) sum += this.freqBins[i];
    return Math.min(1, sum / (len * 165));
  }

  public start(config: SynthConfig): void {
    const isFreshStart = !this.running;
    this.current = config;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.bowlBus || !this.reverbSend) return;

    const now = ctx.currentTime;
    const elSpec = ELEMENT_HARMONICS[config.element];
    const modeSpec = SANCTUARY_MODES[config.mode];
    const reverbAmt = config.reverbLevel ?? 0.36;

    this.running = true;

    // Smooth master target without abrupt jumps
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(Math.max(0.0001, config.masterVolume * 0.92), now, 0.25);
    this.reverbSend.gain.setTargetAtTime(reverbAmt * 0.65, now, 0.25);

    // Crossfade previous layer group smoothly (zero dropout / zero pop!)
    if (this.activeGroup) {
      this.fadeAndStopGroup(this.activeGroup, 1.35);
      this.activeGroup = null;
    }

    const groupGain = ctx.createGain();
    groupGain.gain.setValueAtTime(0.0001, now);
    groupGain.gain.linearRampToValueAtTime(1.0, now + 1.45);
    groupGain.connect(this.bowlBus); // share warmth shelf + compressor + hall reverb send cleanly

    const nodes: Array<OscillatorNode | AudioBufferSourceNode> = [];

    // 1. Pure Sine Warm Drone Pad (eliminates buzzy triangle odd harmonics)
    const hGain = ctx.createGain();
    hGain.gain.value = config.mix.harmony * 0.22;
    const hFilter = ctx.createBiquadFilter();
    hFilter.type = 'lowpass';
    hFilter.frequency.value = Math.min(480, elSpec.filterCutoffHz + 90);
    hFilter.Q.value = 0.6;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.075;
    lfoGain.gain.value = 72;
    lfo.connect(lfoGain);
    lfoGain.connect(hFilter.frequency);
    lfo.start(now);
    nodes.push(lfo);

    const droneVoices: [number, number][] = [
      [0.5, 0.22], // Velvet deep sub-octave bed
      [1.0, 0.52], // Fundamental warmth
      [1.0014, 0.22], // Gentle analog chorus shimmer
      [1.5, 0.24], // Pure Pythagorean fifth
      [2.0, 0.14], // Airy octave halo
    ];

    for (const [ratio, gainVal] of droneVoices) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = elSpec.baseFreqHz * ratio;
      const vGain = ctx.createGain();
      vGain.gain.value = gainVal;
      osc.connect(vGain);
      vGain.connect(hFilter);
      osc.start(now);
      nodes.push(osc);
    }

    hFilter.connect(hGain);
    hGain.connect(groupGain);

    // 2. Click-Free Seamless 8s Nature Bed
    const noiseBuffer = this.getSeamlessNoiseBuffer(ctx, elSpec.noiseKind);
    const nSource = ctx.createBufferSource();
    nSource.buffer = noiseBuffer;
    nSource.loop = true;

    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'lowpass';
    nFilter.frequency.value = elSpec.noiseKind === 'brown' ? 280 : 540;
    nFilter.Q.value = 0.4;

    const nGain = ctx.createGain();
    nGain.gain.value = config.mix.nature * 0.20;

    nSource.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(groupGain);
    nSource.start(now);
    nodes.push(nSource);

    // 3. Soft Stereo Binaural Focus/Sleep Carrier
    const bGain = ctx.createGain();
    bGain.gain.value = config.mix.binaural * 0.08;
    bGain.connect(groupGain);

    const carrier = resolveWarmBowlFrequency(elSpec.octaveFreqHz, 1);
    const halfBeat = modeSpec.binauralHz / 2;

    if (typeof ctx.createStereoPanner === 'function') {
      const leftPan = ctx.createStereoPanner();
      leftPan.pan.value = -0.82;
      leftPan.connect(bGain);
      const rightPan = ctx.createStereoPanner();
      rightPan.pan.value = 0.82;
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

      nodes.push(leftOsc, rightOsc);
    }

    this.activeGroup = { groupGain, harmonyGain: hGain, natureGain: nGain, binauralGain: bGain, nodes };

    // Strike a rich warm opening bowl when starting or changing element
    if (isFreshStart) {
      this.playBowl(elSpec.octaveFreqHz, Math.max(0.75, config.mix.chimes + 0.15));
    } else {
      this.playBowl(elSpec.octaveFreqHz, 0.72);
    }
    this.scheduleNextChime();
  }

  public updateConfig(config: SynthConfig): void {
    const prev = this.current;
    this.current = config;
    if (!this.running || !this.ctx || !this.masterGain) return;

    if (prev && (prev.element !== config.element || prev.mode !== config.mode)) {
      this.start(config);
      return;
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(Math.max(0.0001, config.masterVolume * 0.92), now, 0.12);
    this.reverbSend?.gain.setTargetAtTime((config.reverbLevel ?? 0.36) * 0.65, now, 0.12);
    this.activeGroup?.harmonyGain.gain.setTargetAtTime(config.mix.harmony * 0.22, now, 0.12);
    this.activeGroup?.natureGain.gain.setTargetAtTime(config.mix.nature * 0.20, now, 0.12);
    this.activeGroup?.binauralGain.gain.setTargetAtTime(config.mix.binaural * 0.08, now, 0.12);
  }

  /**
   * Strike a rich, warm, long-sustaining bronze Himalayan singing bowl.
   * Never clicks, never buzzes, never gets cut off when previewed while stopped.
   */
  public playBowl(freqHz?: number, intensity = 0.92): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bowlFilter || !this.masterGain) return;

    const now = ctx.currentTime;
    const rawFreq =
      freqHz ?? (this.current ? ELEMENT_HARMONICS[this.current.element].octaveFreqHz : 256);
    const freq = resolveWarmBowlFrequency(rawFreq, 1);
    const clampedIntensity = Math.max(0.15, Math.min(1.0, intensity));

    if (!this.running) {
      // Gently ensure master bus is open for preview bowls without jumping live tails
      const targetVol = (this.current?.masterVolume ?? 0.85) * 0.92;
      this.masterGain.gain.setTargetAtTime(Math.max(0.6, targetVol), now, 0.04);
      this.reverbSend?.gain.setTargetAtTime((this.current?.reverbLevel ?? 0.38) * 0.65, now, 0.04);
    }

    for (const partial of WARM_BOWL_PARTIALS) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * partial.ratio, now);

      const peak = Math.max(0.001, partial.gain * clampedIntensity);
      gain.gain.setValueAtTime(0.0001, now);
      // Soft felt-mallet attack (85ms velvet rise = zero metallic click)
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.085);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + partial.decaySec);

      osc.connect(gain);
      gain.connect(this.bowlFilter);
      osc.start(now);
      osc.stop(now + partial.decaySec + 0.15);
    }
  }

  private scheduleNextChime(): void {
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (!this.running || !this.current) return;

    const baseIntervalMs =
      this.current.mode === 'sleep' ? 12500 : this.current.mode === 'reset' ? 7500 : 9500;
    const jitter = Math.floor(Math.random() * 2000);

    this.chimeTimer = window.setTimeout(() => {
      if (!this.running || !this.current) return;
      const spec = ELEMENT_HARMONICS[this.current.element];
      const level = this.current.mix.chimes;
      if (level > 0.04) {
        const ratio = spec.ratios[Math.floor(Math.random() * spec.ratios.length)];
        const warmFreq = resolveWarmBowlFrequency(spec.octaveFreqHz, ratio);
        this.playBowl(warmFreq, Math.min(1, level * 1.05));
      }
      this.scheduleNextChime();
    }, baseIntervalMs + jitter);
  }

  private fadeAndStopGroup(group: ActiveLayerGroup, fadeSec: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      group.groupGain.gain.cancelScheduledValues(now);
      group.groupGain.gain.setValueAtTime(Math.max(0.0001, group.groupGain.gain.value), now);
      group.groupGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
    } catch {
      // ignore ramp errors
    }
    window.setTimeout(() => {
      for (const n of group.nodes) {
        try {
          n.stop();
          n.disconnect();
        } catch {
          // already stopped
        }
      }
      try {
        group.groupGain.disconnect();
      } catch {
        // already disconnected
      }
    }, Math.ceil((fadeSec + 0.15) * 1000));
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (this.activeGroup) {
      this.fadeAndStopGroup(this.activeGroup, 1.15);
      this.activeGroup = null;
    }
  }
}

export const sanctuarySynth = new SanctuarySynthEngine();
