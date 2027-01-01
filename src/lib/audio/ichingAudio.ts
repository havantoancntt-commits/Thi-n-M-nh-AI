/**
 * Studio-Grade Real-Time Procedural WebAudio Engine for Sacred I Ching Rituals.
 * 100% offline-ready — zero external MP3 dependencies, zero clipping, zero latency.
 *
 * Acoustic architecture:
 * - Warm Cedar/Stone Mastering Chain (Low-Shelf -> Silk Low-Pass -> Soft Compressor)
 * - 3.6s Stereo Ancient Temple Hall Convolver Reverb
 * - Authentic 3-Coin Antique Bronze Toss (wood table resonance + stereo coin ring & bounce)
 * - Ascending Ngũ Âm Hào Chimes (distinguishes Yang, Yin, and mystical Moving Lines 6/9)
 * - Majestic Đại Hồng Chung (Great Bronze Temple Gong) + Singing Bowl Chord + Golden Shimmer
 *
 * Defaults ON for direct casting gestures (browsers legally unlock AudioContext on click),
 * and remembers explicit mute preference per device in localStorage.
 */

import { useEffect, useState } from 'react';
import type { LineValue } from '../calculations/iching';
import { computeReverbDecayEnvelope } from './sanctuaryDsp';
import {
  buildCoinTossTimings,
  resolveElementVoice,
  resolveHexagramLineTone,
  resolveRevealChordHz,
} from './ichingAudioMath';

const ICHING_AUDIO_KEY = 'tm_iching_ritual_sound_v1';

type AudioListener = (enabled: boolean) => void;

function readInitialEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(ICHING_AUDIO_KEY);
    if (raw === '0') return false;
    return true; // Default ON on direct user cast gesture
  } catch {
    return true;
  }
}

class IChingSacredAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private enabled = true;
  private listeners = new Set<AudioListener>();
  private sequenceTimers: number[] = [];

  constructor() {
    this.enabled = readInitialEnabled();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public subscribe(listener: AudioListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.enabled);
  }

  public setEnabled(next: boolean): boolean {
    this.enabled = next;
    try {
      window.localStorage.setItem(ICHING_AUDIO_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (!next) {
      this.cancelSequence();
    } else {
      this.playPreviewChime();
    }
    this.emit();
    return this.enabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public cancelSequence(): void {
    for (const id of this.sequenceTimers) {
      window.clearTimeout(id);
    }
    this.sequenceTimers.length = 0;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx({ latencyHint: 'interactive' });

      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowshelf';
      warmth.frequency.value = 175;
      warmth.gain.value = 3.2;

      const silk = ctx.createBiquadFilter();
      silk.type = 'lowpass';
      silk.frequency.value = 4800; // crisp antique bronze coin shimmer without harshness
      silk.Q.value = 0.45;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -13;
      compressor.knee.value = 22;
      compressor.ratio.value = 4.2;
      compressor.attack.value = 0.012;
      compressor.release.value = 0.28;

      const master = ctx.createGain();
      master.gain.value = 0.88;

      // 3.6s Stereo Ancient Temple Hall Reverb
      const reverb = ctx.createConvolver();
      reverb.buffer = this.createTempleIr(ctx, 3.6);
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.46;
      const reverbTone = ctx.createBiquadFilter();
      reverbTone.type = 'lowpass';
      reverbTone.frequency.value = 2200;
      reverbTone.Q.value = 0.35;

      const dryBus = ctx.createGain();
      dryBus.gain.value = 0.92;

      dryBus.connect(warmth);
      dryBus.connect(reverbSend);
      reverbSend.connect(reverb);
      reverb.connect(reverbTone);
      reverbTone.connect(warmth);

      warmth.connect(silk);
      silk.connect(compressor);
      compressor.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.dryBus = dryBus;
      this.reverbSend = reverbSend;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createTempleIr(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i += 1) {
        const env = computeReverbDecayEnvelope(i, length, 2.55);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.68 + white * 0.32;
        // Subtle early stone reflection shimmer
        const earlyBoost = i < ctx.sampleRate * 0.08 ? 1.25 : 1.0;
        data[i] = lp * env * 0.66 * earlyBoost;
      }
    }
    return buffer;
  }

  private connectPanned(ctx: AudioContext, node: AudioNode, pan: number, dest: AudioNode): void {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.9, Math.min(0.9, pan));
      node.connect(panner);
      panner.connect(dest);
    } else {
      node.connect(dest);
    }
  }

  /** Soft wooden-cup bronze coin rattle before the 3 coins land. */
  private triggerWoodTableTap(ctx: AudioContext, when: number, gainAmt = 0.2, pan = 0): void {
    if (!this.dryBus) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, when);
    osc.frequency.exponentialRampToValueAtTime(72, when + 0.065);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gainAmt, when + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.085);
    osc.connect(g);
    this.connectPanned(ctx, g, pan, this.dryBus);
    osc.start(when);
    osc.stop(when + 0.11);
  }

  /** Single antique bronze coin ring strike (warm brass partials, zero harsh hiss). */
  private triggerBronzeCoin(
    ctx: AudioContext,
    when: number,
    baseHz: number,
    intensity: number,
    pan: number,
    isBounce: boolean
  ): void {
    if (!this.dryBus) return;
    const tail = isBounce ? 0.12 : 0.28;
    const ratios: Array<[number, number]> = [
      [1.0, 0.055],
      [1.62, 0.032], // inharmonic antique brass character
      [2.41, 0.018],
    ];
    for (const [ratio, amp] of ratios) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz * ratio, when);
      osc.frequency.exponentialRampToValueAtTime(baseHz * ratio * 0.992, when + tail);
      const peak = Math.max(0.0005, amp * intensity);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(peak, when + 0.0035);
      g.gain.exponentialRampToValueAtTime(0.0001, when + tail / Math.sqrt(ratio));
      osc.connect(g);
      this.connectPanned(ctx, g, pan, this.dryBus);
      osc.start(when);
      osc.stop(when + tail + 0.04);
    }
  }

  /** Play one authentic 3-coin bronze toss onto a cedar ritual tray. */
  public playCoinToss(throwIndex = 0): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.dryBus) return;

    const now = ctx.currentTime;
    const events = buildCoinTossTimings(throwIndex);

    // Subtle soft shake + wooden tray resonance right as coins drop
    this.triggerWoodTableTap(ctx, now, 0.12, (throwIndex % 2 === 0 ? -0.15 : 0.15));
    for (const ev of events) {
      const t = now + ev.delayMs / 1000;
      this.triggerBronzeCoin(ctx, t, ev.freqHz, ev.gain, ev.pan, ev.isBounce);
    }
  }

  /** Warm bronze singing bowl tone with velvet mallet attack. */
  private triggerWarmBowl(
    ctx: AudioContext,
    when: number,
    freqHz: number,
    intensity: number,
    durationSec: number,
    pan = 0,
    filterCutoff = 1650
  ): void {
    if (!this.dryBus) return;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = filterCutoff;
    lp.Q.value = 0.55;
    this.connectPanned(ctx, lp, pan, this.dryBus);

    const partials: Array<[number, number, number]> = [
      [0.5, 0.14, durationSec * 1.12],
      [1.0, 0.28, durationSec],
      [1.0024, 0.15, durationSec * 0.94],
      [2.0, 0.085, durationSec * 0.62],
      [2.756, 0.032, durationSec * 0.36],
    ];

    for (const [ratio, amp, tail] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqHz * ratio, when);
      const peak = Math.max(0.0005, amp * intensity);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(peak, when + 0.055);
      g.gain.exponentialRampToValueAtTime(0.0001, when + tail);
      osc.connect(g);
      g.connect(lp);
      osc.start(when);
      osc.stop(when + tail + 0.1);
    }
  }

  /** Sacred ascending Ngũ Âm chime synced with each illuminated hexagram line (bottom -> top). */
  public playLineReveal(lineValue: LineValue, lineIndex: number, element?: string | null): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.dryBus) return;

    const now = ctx.currentTime;
    const voice = resolveElementVoice(element);
    const tone = resolveHexagramLineTone(lineValue, lineIndex, element);

    if (tone.isYang) {
      // Solid Yang line: noble single bronze chime
      this.triggerWarmBowl(
        ctx,
        now,
        tone.freqHz,
        tone.isMoving ? 0.86 : 0.62,
        tone.durationSec,
        tone.pan,
        voice.filterCutoffHz
      );
    } else {
      // Split Yin line: serene delicate dual jade pulse (whispering duality)
      this.triggerWarmBowl(
        ctx,
        now,
        tone.freqHz,
        tone.isMoving ? 0.72 : 0.5,
        tone.durationSec * 0.9,
        tone.pan - 0.12,
        voice.filterCutoffHz * 0.92
      );
      this.triggerWarmBowl(
        ctx,
        now + 0.068,
        tone.freqHz * 1.003,
        tone.isMoving ? 0.62 : 0.44,
        tone.durationSec * 0.85,
        tone.pan + 0.12,
        voice.filterCutoffHz * 0.88
      );
    }

    // Mystical upper-fifth harmonic halo for Hào Động (Moving Line 6 or 9)
    if (tone.isMoving && tone.haloFreqHz) {
      this.triggerWarmBowl(
        ctx,
        now + 0.11,
        tone.haloFreqHz,
        0.54,
        tone.durationSec * 1.08,
        tone.pan * 0.5,
        2450
      );
    }
  }

  /** Deep majestic Đại Hồng Chung (Great Bronze Temple Gong). */
  private triggerTempleGong(
    ctx: AudioContext,
    when: number,
    gongHz: number,
    tailSec: number
  ): void {
    if (!this.dryBus) return;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, when);
    lp.frequency.exponentialRampToValueAtTime(980, when + 0.36); // classic gong bloom!
    lp.frequency.exponentialRampToValueAtTime(240, when + tailSec);
    lp.Q.value = 0.7;
    lp.connect(this.dryBus);

    const gongPartials: Array<[number, number, number]> = [
      [0.5, 0.22, tailSec * 1.05], // deep chest sub-breath
      [1.0, 0.42, tailSec], // solemn bronze fundamental
      [1.008, 0.22, tailSec * 0.96], // organic slow temple beating
      [1.498, 0.16, tailSec * 0.78], // sacred fifth shimmer
      [2.01, 0.11, tailSec * 0.62],
      [2.64, 0.055, tailSec * 0.42], // warm bronze halo
    ];

    for (const [ratio, amp, dur] of gongPartials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(gongHz * ratio, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(amp, when + 0.095);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(g);
      g.connect(lp);
      osc.start(when);
      osc.stop(when + dur + 0.12);
    }

    // Soft felt mallet thump
    this.triggerWoodTableTap(ctx, when, 0.24, 0);
  }

  /**
   * Grand sacred hexagram reveal:
   * Deep Temple Gong + lush stereo Singing Bowl Chord + soaring golden shimmer.
   */
  public playHexagramReveal(params: {
    primaryElement?: string | null;
    transformedElement?: string | null;
    hasMovingLines: boolean;
    hexagramNumber: number;
  }): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.dryBus) return;

    const now = ctx.currentTime;
    const chord = resolveRevealChordHz({
      element: params.primaryElement,
      secondaryElement: params.transformedElement,
      hasMovingLines: params.hasMovingLines,
      hexagramNumber: params.hexagramNumber,
    });

    // 1. Solemn Temple Gong bloom
    this.triggerTempleGong(ctx, now, chord.gongHz, chord.tailSec);

    // 2. Stereo Singing Bowl Chord swelling right behind the gong
    chord.bowlFreqsHz.forEach((hz, idx) => {
      const pan = idx % 2 === 0 ? -0.42 : 0.42;
      this.triggerWarmBowl(
        ctx,
        now + 0.16 + idx * 0.09,
        hz,
        0.54 - idx * 0.06,
        chord.tailSec * 0.85,
        pan,
        1850
      );
    });

    // 3. Delicate ascending golden wind-chime cascade
    chord.shimmerFreqsHz.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + 0.34 + idx * 0.16;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.065, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      osc.connect(g);
      this.connectPanned(ctx, g, -0.5 + idx * 0.5, this.dryBus!);
      osc.start(t);
      osc.stop(t + 2.9);
    });
  }

  /**
   * Compressed ~1.3s full sacred ritual sequence for instant "Gieo quẻ mới" casts.
   * Plays coin toss -> 6 crisp ascending hào chimes -> majestic Temple Gong reveal.
   */
  public playQuickCastSequence(params: {
    lines: LineValue[];
    primaryElement?: string | null;
    transformedElement?: string | null;
    hexagramNumber: number;
  }): void {
    if (!this.enabled) return;
    this.cancelSequence();
    this.ensureContext();

    // Instant tactile 3-coin bronze toss
    this.playCoinToss(params.hexagramNumber);

    // Rapid ascending 6-line pentatonic illumination
    params.lines.forEach((val, idx) => {
      const tid = window.setTimeout(() => {
        this.playLineReveal(val, idx, params.primaryElement);
      }, 190 + idx * 145);
      this.sequenceTimers.push(tid);
    });

    // Final majestic Temple Gong & bowl chord bloom
    const hasMoving = params.lines.some((v) => v === 6 || v === 9);
    const revealTid = window.setTimeout(() => {
      this.playHexagramReveal({
        primaryElement: params.primaryElement,
        transformedElement: params.transformedElement,
        hasMovingLines: hasMoving,
        hexagramNumber: params.hexagramNumber,
      });
    }, 1080);
    this.sequenceTimers.push(revealTid);
  }

  /** Soft wooden chime touch when exploring any of the 64 Hexagrams in the library. */
  public playLibrarySelect(element?: string | null, hexagramNumber = 1): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const voice = resolveElementVoice(element);
    const ratio = voice.scaleRatios[hexagramNumber % 5];
    const freq = voice.rootHz * 2 * ratio;
    this.triggerWarmBowl(ctx, ctx.currentTime, freq > 480 ? freq / 2 : freq, 0.56, 2.6, 0, 1650);
  }

  /** Gentle sanctuary chime preview when toggling sound on. */
  public playPreviewChime(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.triggerWarmBowl(ctx, ctx.currentTime, 256, 0.62, 3.2, -0.25, 1850);
    this.triggerWarmBowl(ctx, ctx.currentTime + 0.14, 384, 0.48, 3.4, 0.25, 1950);
  }
}

export const ichingAudio = new IChingSacredAudioEngine();

export function useIChingAudio() {
  const [enabled, setEnabled] = useState<boolean>(() => ichingAudio.isEnabled());

  useEffect(() => {
    return ichingAudio.subscribe(setEnabled);
  }, []);

  return {
    enabled,
    toggle: () => ichingAudio.toggle(),
    setEnabled: (next: boolean) => ichingAudio.setEnabled(next),
  };
}
