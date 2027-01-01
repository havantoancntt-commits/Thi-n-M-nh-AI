/**
 * Studio-Grade Real-Time Procedural WebAudio Soundscape & Five-Element Synthesizer.
 * 100% offline-ready (zero external audio files, zero loop seams, zero clipping):
 *
 * - Mastering Bus: Warm Low-Shelf -> Silk Low-Pass -> Soft Dynamics Compressor -> Analyser
 * - Procedural Stereo Temple Hall Convolver Reverb (3.2s warm cedar decaying IR)
 * - Dedicated Singing Bowl Bus (preview/periodic bowls bloom uninterrupted across switches)
 * - 8 Real-Time Mixable Procedural Nature Soundscapes:
 *   1. rain      — soft porch rain wash + stochastic warm droplet plinks (stereo scatter)
 *   2. ocean     — slow asymmetric stereo surf swells with gentle foam shimmer
 *   3. forest    — dappled canopy breeze + sparse soft wooden distant bird phrases
 *   4. stream    — resonant modulated flowing mountain brook
 *   5. fireplace — velvet low draft rumble + delicate stochastic cedar ember crackles
 *   6. wind      — dual sweeping highland pine wind gusts drifting left/right
 *   7. temple    — serene temple night hush + soft distant dusk cricket shimmer
 *   8. brown     — deep velvet brown noise masking distractions & overthinking
 * - Solfeggio tuning anchor & configurable binaural pulse (2.5..10 Hz)
 * - Smooth final fade-out ramp when ending a session for uninterrupted calm/sleep
 */

import type { FiveElement } from '../calculations/calendar';
import {
  AMBIENT_SOUND_ORDER,
  ELEMENT_HARMONICS,
  SANCTUARY_MODES,
  resolveSolfeggioFreqHz,
  type AmbientLevels,
  type AmbientSoundId,
  type SanctuaryMix,
  type SanctuaryMode,
  type SolfeggioToneId,
} from './resonanceSanctuary';
import {
  WARM_BOWL_PARTIALS,
  computeAmbientEventIntervalMs,
  computeReverbDecayEnvelope,
  makeSeamlessLoop,
  resolveWarmBowlFrequency,
} from './sanctuaryDsp';

export interface SynthConfig {
  element: FiveElement;
  mode: SanctuaryMode;
  masterVolume: number; // 0..1
  reverbLevel?: number; // 0..1
  binauralHz?: number;
  solfeggio?: SolfeggioToneId;
  mix: SanctuaryMix;
  ambient?: AmbientLevels;
  sessionFadeFactor?: number; // 0..1 smooth end fade-out multiplier
}

interface AmbientChannelNodes {
  gain: GainNode;
  nodes: Array<OscillatorNode | AudioBufferSourceNode>;
  eventTimer: number | null;
}

interface ActiveLayerGroup {
  groupGain: GainNode;
  harmonyGain: GainNode;
  natureMasterGain: GainNode;
  binauralGain: GainNode;
  ambientChannels: Map<AmbientSoundId, AmbientChannelNodes>;
  nodes: Array<OscillatorNode | AudioBufferSourceNode>;
  timers: number[];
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
  private noiseCache = new Map<'brown' | 'pink' | 'white', AudioBuffer>();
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

      // Mastering Warmth Chain
      const warmthShelf = ctx.createBiquadFilter();
      warmthShelf.type = 'lowshelf';
      warmthShelf.frequency.value = 185;
      warmthShelf.gain.value = 2.6;

      const silkLowpass = ctx.createBiquadFilter();
      silkLowpass.type = 'lowpass';
      silkLowpass.frequency.value = 3400; // allows soft distant rain/bird shimmer without harsh hiss
      silkLowpass.Q.value = 0.5;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 24;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.02;
      compressor.release.value = 0.3;

      const master = ctx.createGain();
      master.gain.value = 0.88;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.88;

      // Procedural Stereo Sanctuary Hall Reverb
      const reverb = ctx.createConvolver();
      reverb.buffer = this.createHallImpulseResponse(ctx, 3.2);
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.36;
      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 1950;
      reverbFilter.Q.value = 0.4;

      // Dedicated Bowl & Harmonic Bus
      const bowlFilter = ctx.createBiquadFilter();
      bowlFilter.type = 'lowpass';
      bowlFilter.frequency.value = 1480;
      bowlFilter.Q.value = 0.52;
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

  private createHallImpulseResponse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i += 1) {
        const env = computeReverbDecayEnvelope(i, length, 2.75);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env * 0.62;
      }
    }
    return buffer;
  }

  private getSeamlessNoiseBuffer(
    ctx: AudioContext,
    kind: 'brown' | 'pink' | 'white'
  ): AudioBuffer {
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
        raw[i] = lastOut * 2.9;
      } else if (kind === 'pink') {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        raw[i] = (b0 + b1 + b2 + white * 0.015) * 1.18;
      } else {
        raw[i] = white * 0.45;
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

  /** Play a single soft organic rain droplet plink inside the stereo field. */
  private triggerRainDroplet(ctx: AudioContext, dest: AudioNode, level: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const startFreq = 720 + Math.random() * 880;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.48, now + 0.085);

    const peak = Math.max(0.002, 0.042 * level * (0.45 + Math.random() * 0.55));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    if (typeof ctx.createStereoPanner === 'function') {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.4 - 0.7;
      osc.connect(gain);
      gain.connect(pan);
      pan.connect(dest);
    } else {
      osc.connect(gain);
      gain.connect(dest);
    }
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Play a delicate cedar ember micro-crackle for the fireplace channel. */
  private triggerEmberCrackle(ctx: AudioContext, dest: AudioNode, level: number): void {
    const now = ctx.currentTime;
    const dur = 0.018 + Math.random() * 0.032;
    const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const env = Math.pow(1 - i / len, 2.6);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100 + Math.random() * 1700;
    bp.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.value = 0.18 * level * (0.4 + Math.random() * 0.6);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.start(now);
  }

  /** Play a sparse distant soft wood-flute bird note for morning forest ambience. */
  private triggerDistantBird(ctx: AudioContext, dest: AudioNode, level: number): void {
    const now = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 2);
    const baseHz = 1320 + Math.random() * 580;

    for (let i = 0; i < notes; i += 1) {
      const t = now + i * (0.19 + Math.random() * 0.08);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const pitch = baseHz * (i % 2 === 0 ? 1 : 1.18 + Math.random() * 0.12);
      osc.frequency.setValueAtTime(pitch * 0.96, t);
      osc.frequency.exponentialRampToValueAtTime(pitch * 1.04, t + 0.14);

      const peak = 0.022 * level;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  private createAmbientChannel(
    ctx: AudioContext,
    id: AmbientSoundId,
    initialLevel: number,
    natureMaster: AudioNode,
    groupTimers: number[]
  ): AmbientChannelNodes {
    const chGain = ctx.createGain();
    chGain.gain.value = Math.max(0, Math.min(1, initialLevel));
    chGain.connect(natureMaster);

    const nodes: Array<OscillatorNode | AudioBufferSourceNode> = [];
    let eventTimer: number | null = null;
    const now = ctx.currentTime;

    const addLoop = (kind: 'brown' | 'pink' | 'white', offsetSec = 0) => {
      const src = ctx.createBufferSource();
      src.buffer = this.getSeamlessNoiseBuffer(ctx, kind);
      src.loop = true;
      src.start(now, offsetSec % 7.5);
      nodes.push(src);
      return src;
    };

    const scheduleStochastic = (
      fn: () => void,
      minMs: number,
      maxMs: number,
      jitterMs: number
    ) => {
      const tick = () => {
        if (!this.running || !this.current) return;
        const lv = this.current.ambient?.[id] ?? 0;
        if (lv > 0.06 && this.current.mix.nature > 0.04) {
          fn();
        }
        const interval = computeAmbientEventIntervalMs(Math.max(0.1, lv), minMs, maxMs);
        const timer = window.setTimeout(tick, interval + Math.floor(Math.random() * jitterMs));
        groupTimers.push(timer);
        eventTimer = timer;
      };
      const first = window.setTimeout(tick, 900 + Math.floor(Math.random() * 1400));
      groupTimers.push(first);
      eventTimer = first;
    };

    if (id === 'rain') {
      // Soft pink rain curtain + low warm porch wash + stochastic droplets
      const wash = addLoop('pink', 0.4);
      const washLp = ctx.createBiquadFilter();
      washLp.type = 'lowpass';
      washLp.frequency.value = 1150;
      washLp.Q.value = 0.45;
      const washG = ctx.createGain();
      washG.gain.value = 0.34;
      wash.connect(washLp);
      washLp.connect(washG);
      washG.connect(chGain);

      const rumble = addLoop('brown', 2.7);
      const rumbleLp = ctx.createBiquadFilter();
      rumbleLp.type = 'lowpass';
      rumbleLp.frequency.value = 340;
      const rumbleG = ctx.createGain();
      rumbleG.gain.value = 0.26;
      rumble.connect(rumbleLp);
      rumbleLp.connect(rumbleG);
      rumbleG.connect(chGain);

      scheduleStochastic(
        () => this.triggerRainDroplet(ctx, chGain, 0.85),
        220,
        920,
        240
      );
    } else if (id === 'ocean') {
      // Slow tidal surf swell with asymmetric breathing rhythm
      const surf = addLoop('pink', 1.2);
      const surfLp = ctx.createBiquadFilter();
      surfLp.type = 'lowpass';
      surfLp.frequency.value = 460;
      surfLp.Q.value = 0.5;
      const surfGain = ctx.createGain();
      surfGain.gain.value = 0.38;

      const waveLfo = ctx.createOscillator();
      waveLfo.type = 'sine';
      waveLfo.frequency.value = 0.105; // ~9.5s surf cycle
      const waveDepth = ctx.createGain();
      waveDepth.gain.value = 0.24;
      const filterDepth = ctx.createGain();
      filterDepth.gain.value = 320;
      waveLfo.connect(waveDepth);
      waveLfo.connect(filterDepth);
      waveDepth.connect(surfGain.gain);
      filterDepth.connect(surfLp.frequency);
      waveLfo.start(now);
      nodes.push(waveLfo);

      surf.connect(surfLp);
      surfLp.connect(surfGain);
      surfGain.connect(chGain);

      const deep = addLoop('brown', 4.1);
      const deepLp = ctx.createBiquadFilter();
      deepLp.type = 'lowpass';
      deepLp.frequency.value = 180;
      const deepG = ctx.createGain();
      deepG.gain.value = 0.28;
      deep.connect(deepLp);
      deepLp.connect(deepG);
      deepG.connect(chGain);
    } else if (id === 'forest') {
      // Canopy breeze + sparse distant wood-flute bird phrases
      const breeze = addLoop('pink', 3.1);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620;
      bp.Q.value = 0.8;
      const bLfo = ctx.createOscillator();
      bLfo.type = 'sine';
      bLfo.frequency.value = 0.14;
      const bDepth = ctx.createGain();
      bDepth.gain.value = 260;
      bLfo.connect(bDepth);
      bDepth.connect(bp.frequency);
      bLfo.start(now);
      nodes.push(bLfo);
      const bg = ctx.createGain();
      bg.gain.value = 0.34;
      breeze.connect(bp);
      bp.connect(bg);
      bg.connect(chGain);

      scheduleStochastic(
        () => this.triggerDistantBird(ctx, chGain, 0.9),
        3600,
        9200,
        3200
      );
    } else if (id === 'stream') {
      // Resonant modulated brook water
      const flow1 = addLoop('pink', 0.8);
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.value = 780;
      bp1.Q.value = 1.6;
      const lfo1 = ctx.createOscillator();
      lfo1.type = 'sine';
      lfo1.frequency.value = 0.65;
      const d1 = ctx.createGain();
      d1.gain.value = 260;
      lfo1.connect(d1);
      d1.connect(bp1.frequency);
      lfo1.start(now);
      nodes.push(lfo1);
      const g1 = ctx.createGain();
      g1.gain.value = 0.36;
      flow1.connect(bp1);
      bp1.connect(g1);
      g1.connect(chGain);

      const flow2 = addLoop('brown', 5.2);
      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = 420;
      bp2.Q.value = 0.9;
      const g2 = ctx.createGain();
      g2.gain.value = 0.28;
      flow2.connect(bp2);
      bp2.connect(g2);
      g2.connect(chGain);
    } else if (id === 'fireplace') {
      // Warm velvet hearth rumble + delicate cedar ember crackles
      const draft = addLoop('brown', 2.0);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 210;
      const dg = ctx.createGain();
      dg.gain.value = 0.44;
      draft.connect(lp);
      lp.connect(dg);
      dg.connect(chGain);

      scheduleStochastic(
        () => this.triggerEmberCrackle(ctx, chGain, 0.95),
        280,
        1500,
        420
      );
    } else if (id === 'wind') {
      // Dual sweeping highland wind gusts
      const w1 = addLoop('pink', 1.8);
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.value = 390;
      bp1.Q.value = 2.1;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.085;
      const depth = ctx.createGain();
      depth.gain.value = 210;
      lfo.connect(depth);
      depth.connect(bp1.frequency);
      lfo.start(now);
      nodes.push(lfo);

      const wg = ctx.createGain();
      wg.gain.value = 0.36;
      const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (pan) {
        const panLfo = ctx.createOscillator();
        panLfo.type = 'sine';
        panLfo.frequency.value = 0.06;
        const pDepth = ctx.createGain();
        pDepth.gain.value = 0.55;
        panLfo.connect(pDepth);
        pDepth.connect(pan.pan);
        panLfo.start(now);
        nodes.push(panLfo);
        w1.connect(bp1);
        bp1.connect(wg);
        wg.connect(pan);
        pan.connect(chGain);
      } else {
        w1.connect(bp1);
        bp1.connect(wg);
        wg.connect(chGain);
      }
    } else if (id === 'temple') {
      // Quiet stone courtyard hush + soft dusk harmonic shimmer
      const hush = addLoop('brown', 3.4);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 240;
      const hg = ctx.createGain();
      hg.gain.value = 0.32;
      hush.connect(lp);
      lp.connect(hg);
      hg.connect(chGain);

      // Gentle distant dusk shimmer (very quiet, silky band-passed pulse)
      const cricket = ctx.createOscillator();
      cricket.type = 'sine';
      cricket.frequency.value = 2640;
      const cGain = ctx.createGain();
      cGain.gain.value = 0.011;
      const cLfo = ctx.createOscillator();
      cLfo.type = 'sine';
      cLfo.frequency.value = 3.2;
      const cDepth = ctx.createGain();
      cDepth.gain.value = 0.009;
      cLfo.connect(cDepth);
      cDepth.connect(cGain.gain);
      cricket.connect(cGain);
      cGain.connect(chGain);
      cricket.start(now);
      cLfo.start(now);
      nodes.push(cricket, cLfo);
    } else {
      // Deep velvet brown noise
      const br = addLoop('brown', 0.2);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 310;
      lp.Q.value = 0.4;
      const bg = ctx.createGain();
      bg.gain.value = 0.56;
      br.connect(lp);
      lp.connect(bg);
      bg.connect(chGain);
    }

    return { gain: chGain, nodes, eventTimer };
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
    const fadeFactor = config.sessionFadeFactor ?? 1;
    const activeBinauralHz = config.binauralHz ?? modeSpec.binauralHz;
    const rootOctaveHz = resolveSolfeggioFreqHz(config.solfeggio, elSpec.octaveFreqHz);
    const rootBaseHz = rootOctaveHz / 2;

    this.running = true;

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(
      Math.max(0.0001, config.masterVolume * 0.92 * fadeFactor),
      now,
      0.22
    );
    this.reverbSend.gain.setTargetAtTime(reverbAmt * 0.65, now, 0.22);

    if (this.activeGroup) {
      this.fadeAndStopGroup(this.activeGroup, 1.35);
      this.activeGroup = null;
    }

    const groupGain = ctx.createGain();
    groupGain.gain.setValueAtTime(0.0001, now);
    groupGain.gain.linearRampToValueAtTime(1.0, now + 1.45);
    groupGain.connect(this.bowlBus);

    const nodes: Array<OscillatorNode | AudioBufferSourceNode> = [];
    const timers: number[] = [];

    // 1. Pure Sine Warm Drone Pad anchored on element or Solfeggio tone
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
      [0.5, 0.22],
      [1.0, 0.5],
      [1.0014, 0.2],
      [1.5, 0.22],
      [2.0, 0.13],
    ];

    for (const [ratio, gainVal] of droneVoices) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = rootBaseHz * ratio;
      const vGain = ctx.createGain();
      vGain.gain.value = gainVal;
      osc.connect(vGain);
      vGain.connect(hFilter);
      osc.start(now);
      nodes.push(osc);
    }

    hFilter.connect(hGain);
    hGain.connect(groupGain);

    // 2. Multi-Layer Procedural Nature Studio (all 8 channels live-controlled smoothly)
    const natureMasterGain = ctx.createGain();
    natureMasterGain.gain.value = config.mix.nature * 0.44;
    natureMasterGain.connect(groupGain);

    const ambientMap: AmbientLevels =
      config.ambient && Object.keys(config.ambient).length > 0
        ? config.ambient
        : elSpec.noiseKind === 'brown'
          ? { brown: 0.62 }
          : { rain: 0.58 };

    const ambientChannels = new Map<AmbientSoundId, AmbientChannelNodes>();
    for (const ambId of AMBIENT_SOUND_ORDER) {
      const level = Math.max(0, Math.min(1, ambientMap[ambId] ?? 0));
      const ch = this.createAmbientChannel(ctx, ambId, level, natureMasterGain, timers);
      ambientChannels.set(ambId, ch);
      nodes.push(...ch.nodes);
    }

    // 3. Soft Stereo Binaural Focus/Sleep Carrier
    const bGain = ctx.createGain();
    bGain.gain.value = config.mix.binaural * 0.08;
    bGain.connect(groupGain);

    const carrier = resolveWarmBowlFrequency(rootOctaveHz, 1);
    const halfBeat = Math.max(0.5, Math.min(14, activeBinauralHz)) / 2;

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

    this.activeGroup = {
      groupGain,
      harmonyGain: hGain,
      natureMasterGain,
      binauralGain: bGain,
      ambientChannels,
      nodes,
      timers,
    };

    if (isFreshStart) {
      this.playBowl(rootOctaveHz, Math.max(0.72, config.mix.chimes + 0.14));
    } else {
      this.playBowl(rootOctaveHz, 0.68);
    }
    this.scheduleNextChime();
  }

  public updateConfig(config: SynthConfig): void {
    const prev = this.current;
    this.current = config;
    if (!this.running || !this.ctx || !this.masterGain) return;

    if (
      prev &&
      (prev.element !== config.element ||
        prev.mode !== config.mode ||
        (prev.solfeggio ?? 'none') !== (config.solfeggio ?? 'none') ||
        (prev.binauralHz ?? SANCTUARY_MODES[prev.mode].binauralHz) !==
          (config.binauralHz ?? SANCTUARY_MODES[config.mode].binauralHz))
    ) {
      this.start(config);
      return;
    }

    const now = this.ctx.currentTime;
    const fadeFactor = config.sessionFadeFactor ?? 1;
    this.masterGain.gain.setTargetAtTime(
      Math.max(0.0001, config.masterVolume * 0.92 * fadeFactor),
      now,
      0.14
    );
    this.reverbSend?.gain.setTargetAtTime((config.reverbLevel ?? 0.36) * 0.65, now, 0.12);
    this.activeGroup?.harmonyGain.gain.setTargetAtTime(config.mix.harmony * 0.22, now, 0.12);
    this.activeGroup?.natureMasterGain.gain.setTargetAtTime(config.mix.nature * 0.44, now, 0.12);
    this.activeGroup?.binauralGain.gain.setTargetAtTime(config.mix.binaural * 0.08, now, 0.12);

    if (this.activeGroup && config.ambient) {
      for (const ambId of AMBIENT_SOUND_ORDER) {
        const ch = this.activeGroup.ambientChannels.get(ambId);
        if (ch) {
          const lv = Math.max(0, Math.min(1, config.ambient[ambId] ?? 0));
          ch.gain.gain.setTargetAtTime(lv, now, 0.18);
        }
      }
    }
  }

  public playBowl(freqHz?: number, intensity = 0.92): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bowlFilter || !this.masterGain) return;

    const now = ctx.currentTime;
    const rawFreq =
      freqHz ?? (this.current ? ELEMENT_HARMONICS[this.current.element].octaveFreqHz : 256);
    const freq = resolveWarmBowlFrequency(rawFreq, 1);
    const clampedIntensity = Math.max(0.15, Math.min(1.0, intensity));

    if (!this.running) {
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
      this.current.mode === 'sleep' ? 12800 : this.current.mode === 'reset' ? 7800 : 9800;
    const jitter = Math.floor(Math.random() * 2200);

    this.chimeTimer = window.setTimeout(() => {
      if (!this.running || !this.current) return;
      const spec = ELEMENT_HARMONICS[this.current.element];
      const level = this.current.mix.chimes;
      if (level > 0.04) {
        const rootHz = resolveSolfeggioFreqHz(this.current.solfeggio, spec.octaveFreqHz);
        const ratio = spec.ratios[Math.floor(Math.random() * spec.ratios.length)];
        const warmFreq = resolveWarmBowlFrequency(rootHz, ratio);
        this.playBowl(warmFreq, Math.min(1, level * 1.05));
      }
      this.scheduleNextChime();
    }, baseIntervalMs + jitter);
  }

  private fadeAndStopGroup(group: ActiveLayerGroup, fadeSec: number): void {
    for (const tid of group.timers) {
      window.clearTimeout(tid);
    }
    group.timers.length = 0;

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
