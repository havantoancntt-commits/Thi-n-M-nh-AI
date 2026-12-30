import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, Sparkles } from 'lucide-react';
import {
  computeCardTilt,
  computeMagneticOffset,
  splitOdometerDigits,
} from '../../lib/visual/motionMath';

function isMotionReduced(): boolean {
  if (typeof window === 'undefined') return true;
  if (document.documentElement.getAttribute('data-reduce-motion') === 'true') return true;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Single delegated GPU interaction engine across the entire app:
 * 1. Pointer-tracked champagne-gold radial spotlight on every `.panel-luxury` card
 * 2. Damped 3D micro-tilt on every `.tilt-luxury` card (desktop fine pointers only)
 * 3. Subtle magnetic pull on `.btn-magnetic` primary CTAs (desktop fine pointers only)
 * 4. Crisp tactile click ripple on `.btn-sheen` / `.btn-ripple` buttons (desktop & mobile)
 * Zero React re-renders, single RAF flush, fully respects prefers-reduced-motion & data-reduce-motion.
 */
export function GlobalCardSpotlight() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isFinePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

    let pendingSpot: { card: HTMLElement; x: number; y: number } | null = null;
    let pendingTilt: { card: HTMLElement; x: number; y: number } | null = null;
    let pendingMag: { btn: HTMLElement; x: number; y: number } | null = null;
    let activeTiltCard: HTMLElement | null = null;
    let activeMagBtn: HTMLElement | null = null;
    let rafId = 0;

    const resetTilt = (card: HTMLElement | null) => {
      if (!card) return;
      card.removeAttribute('data-tilting');
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    };

    const resetMag = (btn: HTMLElement | null) => {
      if (!btn) return;
      btn.style.setProperty('--mag-x', '0px');
      btn.style.setProperty('--mag-y', '0px');
    };

    const flush = () => {
      rafId = 0;
      if (pendingSpot) {
        const { card, x, y } = pendingSpot;
        pendingSpot = null;
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(x - rect.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(y - rect.top).toFixed(1)}px`);
      }
      if (pendingTilt) {
        const { card, x, y } = pendingTilt;
        pendingTilt = null;
        const rect = card.getBoundingClientRect();
        const tilt = computeCardTilt(x, y, rect, 2.4);
        card.setAttribute('data-tilting', 'true');
        card.style.setProperty('--rx', `${tilt.rotateX}deg`);
        card.style.setProperty('--ry', `${tilt.rotateY}deg`);
      }
      if (pendingMag) {
        const { btn, x, y } = pendingMag;
        pendingMag = null;
        const rect = btn.getBoundingClientRect();
        const offset = computeMagneticOffset(x, y, rect, 0.16, 4);
        btn.style.setProperty('--mag-x', `${offset.x}px`);
        btn.style.setProperty('--mag-y', `${offset.y}px`);
      }
    };

    const scheduleFlush = () => {
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };

    const onMove = (e: PointerEvent) => {
      if (!isFinePointer || e.pointerType !== 'mouse' || isMotionReduced()) return;
      const target = e.target as HTMLElement | null;

      const spotCard = target?.closest?.('.panel-luxury') as HTMLElement | null;
      if (spotCard) {
        pendingSpot = { card: spotCard, x: e.clientX, y: e.clientY };
      }

      const tiltCard = target?.closest?.('.tilt-luxury') as HTMLElement | null;
      if (tiltCard !== activeTiltCard) {
        resetTilt(activeTiltCard);
        activeTiltCard = tiltCard;
      }
      if (tiltCard) {
        pendingTilt = { card: tiltCard, x: e.clientX, y: e.clientY };
      }

      const magBtn = target?.closest?.('.btn-magnetic') as HTMLElement | null;
      if (magBtn !== activeMagBtn) {
        resetMag(activeMagBtn);
        activeMagBtn = magBtn;
      }
      if (magBtn) {
        pendingMag = { btn: magBtn, x: e.clientX, y: e.clientY };
      }

      if (pendingSpot || pendingTilt || pendingMag) scheduleFlush();
    };

    const onPointerLeaveDoc = () => {
      resetTilt(activeTiltCard);
      resetMag(activeMagBtn);
      activeTiltCard = null;
      activeMagBtn = null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isMotionReduced()) return;
      const target = e.target as HTMLElement | null;
      const btn = target?.closest?.('.btn-sheen, .btn-ripple') as HTMLElement | null;
      if (!btn || (btn as HTMLButtonElement).disabled) return;
      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 2.1;
      const wave = document.createElement('span');
      wave.className = 'tm-ripple-wave';
      wave.setAttribute('aria-hidden', 'true');
      wave.style.width = `${size}px`;
      wave.style.height = `${size}px`;
      wave.style.left = `${e.clientX - rect.left}px`;
      wave.style.top = `${e.clientY - rect.top}px`;
      btn.appendChild(wave);
      window.setTimeout(() => wave.remove(), 580);
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('mouseleave', onPointerLeaveDoc);
    return () => {
      window.cancelAnimationFrame(rafId);
      resetTilt(activeTiltCard);
      resetMag(activeMagBtn);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('mouseleave', onPointerLeaveDoc);
    };
  }, []);

  return null;
}

/**
 * Zero-blur drifting Celestial Aurora Silk ribbons rendered purely with GPU
 * radial gradients and translate3d transforms for buttery 60fps across mobile & desktop.
 */
export function CelestialAurora() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="aurora-ribbon-a absolute inset-x-0 -top-[10%] h-[58vh] w-full" />
    </div>
  );
}

/**
 * Swiss perpetual-calendar rolling odometer numeral readout.
 * Animates only the individual digit slots that change — zero layout jitter.
 */
export function OdometerNumber({
  value,
  className = '',
}: {
  value: string;
  className?: string;
}) {
  const digits = splitOdometerDigits(value);
  return (
    <span className={`inline-flex items-baseline tabular-nums ${className}`}>
      {digits.map((ch, idx) => (
        <span key={`${idx}-${digits.length}`} className="odometer-digit-clip">
          <span key={ch} className="odometer-digit-val">
            {ch}
          </span>
        </span>
      ))}
    </span>
  );
}

interface SafeViewTransition {
  ready?: Promise<void>;
  finished?: Promise<void>;
  updateCallbackDone?: Promise<void>;
  skipTransition?: () => void;
}

let activeViewTransition: SafeViewTransition | null = null;

/**
 * Safe View Transitions API wrapper with instant fallback when unsupported,
 * hidden, or reduced motion. Suppresses benign AbortError rejections caused
 * by viewport resizes, mobile keyboard changes, or rapid screen switches.
 */
export function transitionScreen(update: () => void): void {
  if (
    typeof document === 'undefined' ||
    document.visibilityState === 'hidden' ||
    isMotionReduced()
  ) {
    update();
    return;
  }

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => SafeViewTransition;
  };
  if (typeof doc.startViewTransition === 'function') {
    if (activeViewTransition) {
      try {
        activeViewTransition.skipTransition?.();
      } catch {
        // already finished or aborted
      }
      activeViewTransition = null;
    }

    try {
      const vt = doc.startViewTransition(() => {
        update();
      });
      activeViewTransition = vt;

      // Prevent unhandled promise rejections when viewport resizes mid-transition
      vt.ready?.catch(() => {});
      vt.updateCallbackDone?.catch(() => {});
      vt.finished
        ?.catch(() => {})
        .finally(() => {
          if (activeViewTransition === vt) {
            activeViewTransition = null;
          }
        });
      return;
    } catch {
      activeViewTransition = null;
      // fall through cleanly to direct update
    }
  }
  update();
}

const TOAST_EVENT_NAME = 'tm-visual-toast';

export interface VisualToastPayload {
  message: string;
  tone?: 'gold' | 'emerald' | 'info';
  durationMs?: number;
}

export function showVisualToast(payload: VisualToastPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<VisualToastPayload>(TOAST_EVENT_NAME, { detail: payload }));
}

/**
 * Obsidian-and-brass floating confirmation micro-toast (accessible role="status").
 * Positioned safely above the mobile bottom tab bar.
 */
export function VisualToastHost() {
  const [toast, setToast] = useState<(VisualToastPayload & { id: number }) | null>(null);

  useEffect(() => {
    let timer = 0;
    const onToast = (evt: Event) => {
      const detail = (evt as CustomEvent<VisualToastPayload>).detail;
      if (!detail?.message) return;
      const id = Date.now();
      setToast({ ...detail, id });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setToast((curr) => (curr && curr.id === id ? null : curr));
      }, detail.durationMs ?? 3600);
    };
    window.addEventListener(TOAST_EVENT_NAME, onToast);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(TOAST_EVENT_NAME, onToast);
    };
  }, []);

  if (!toast) return null;
  const tone = toast.tone ?? 'gold';
  const ringClass =
    tone === 'emerald'
      ? 'border-emerald-400/45 bg-[#071A15]/95 text-emerald-100'
      : tone === 'info'
      ? 'border-sky-400/45 bg-[#081526]/95 text-sky-100'
      : 'border-[#D4AF37]/45 bg-[#0A1020]/96 text-[#F8E8B0]';

  return (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      data-testid="visual-toast"
      className={`no-print animate-toast-in pointer-events-none fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom))] left-1/2 z-[65] flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium shadow-[0_20px_50px_rgba(0,0,0,0.75)] backdrop-blur-md lg:bottom-7 ${ringClass}`}
    >
      {tone === 'emerald' ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
      ) : tone === 'info' ? (
        <Info className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
      ) : (
        <Sparkles className="h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
      )}
      <span className="leading-snug">{toast.message}</span>
    </div>
  );
}

const BURST_EVENT_NAME = 'tm-golden-burst';

export interface GoldenBurstDetail {
  x?: number;
  y?: number;
  count?: number;
  tint?: 'gold' | 'emerald' | 'sky';
}

/**
 * Trigger a subtle, museum-grade radial champagne-gold sparkle burst at
 * viewport coordinates (e.g. from a check-in button or hexagram cast action).
 */
export function triggerGoldenBurst(detail: GoldenBurstDetail = {}): void {
  if (typeof window === 'undefined' || isMotionReduced()) return;
  window.dispatchEvent(new CustomEvent<GoldenBurstDetail>(BURST_EVENT_NAME, { detail }));
}

export function triggerGoldenBurstFromEvent(
  e?: React.MouseEvent<HTMLElement> | null,
  tint: GoldenBurstDetail['tint'] = 'gold',
  count = 20
): void {
  if (typeof window === 'undefined') return;
  const rect = e?.currentTarget?.getBoundingClientRect?.();
  if (rect) {
    triggerGoldenBurst({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      count,
      tint,
    });
  } else {
    triggerGoldenBurst({
      x: window.innerWidth / 2,
      y: window.innerHeight * 0.35,
      count,
      tint,
    });
  }
}

/**
 * On-demand GPU canvas particle burst. Idles at 0% CPU until triggered, then
 * plays a silky < 900ms champagne-gold spark bloom and clears itself completely.
 */
export function GoldenBurstCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      life: number;
      maxLife: number;
      color: string;
      ring?: boolean;
    }

    let particles: Particle[] = [];
    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const paletteMap: Record<NonNullable<GoldenBurstDetail['tint']>, string[]> = {
      gold: ['#F8E8B0', '#E5C76B', '#D4AF37', '#FFF8DC'],
      emerald: ['#A7F3D0', '#6EE7B7', '#E5C76B', '#ECFDF5'],
      sky: ['#BAE6FD', '#7DD3FC', '#E5C76B', '#F0F9FF'],
    };

    const render = () => {
      rafId = 0;
      ctx.clearRect(0, 0, width, height);
      const next: Particle[] = [];

      for (const p of particles) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        const progress = p.life / p.maxLife;
        const alpha = (1 - progress) * (1 - progress);

        if (p.ring) {
          const radius = 10 + progress * 72;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(229, 199, 107, ${(alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = 1.4 * (1 - progress) + 0.4;
          ctx.stroke();
        } else {
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.945;
          p.vy = p.vy * 0.945 + 0.045;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - progress * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        next.push(p);
      }

      particles = next;
      if (particles.length > 0 && !document.hidden) {
        rafId = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    const onBurst = (evt: Event) => {
      if (isMotionReduced()) return;
      const custom = evt as CustomEvent<GoldenBurstDetail>;
      const detail = custom.detail || {};
      const x = typeof detail.x === 'number' ? detail.x : window.innerWidth * 0.5;
      const y = typeof detail.y === 'number' ? detail.y : window.innerHeight * 0.35;
      const count = Math.min(28, Math.max(8, detail.count ?? 20));
      const colors = paletteMap[detail.tint ?? 'gold'];

      if (particles.length === 0) resize();

      // Delicate expanding golden ripple ring
      particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 1,
        life: 0,
        maxLife: 34,
        color: colors[0],
        ring: true,
      });

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.32;
        const speed = 1.6 + Math.random() * 3.4;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.75,
          size: 1.4 + Math.random() * 2.1,
          life: 0,
          maxLife: 32 + Math.floor(Math.random() * 20),
          color: colors[i % colors.length],
        });
      }

      if (!rafId) rafId = window.requestAnimationFrame(render);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener(BURST_EVENT_NAME, onBurst);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener(BURST_EVENT_NAME, onBurst);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-[70] h-full w-full"
    />
  );
}

/**
 * Iconic multi-ring champagne-gold Astrolabe loader replacing plain CSS spinners.
 */
export function AstrolabeLoader({
  size = 'md',
}: {
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim = size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-8 w-8' : 'h-12 w-12';
  return (
    <div className={`relative ${dim}`} aria-hidden="true">
      <svg viewBox="0 0 64 64" className="h-full w-full" fill="none">
        <circle
          cx="32"
          cy="32"
          r="28"
          stroke="rgba(212,175,55,0.18)"
          strokeWidth="1.25"
        />
        <g className="animate-astrolabe-fast" style={{ transformOrigin: '32px 32px' }}>
          <path
            d="M32 4 A28 28 0 0 1 60 32"
            stroke="url(#tm-loader-gold)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="60" cy="32" r="2.2" fill="#F8E8B0" />
        </g>
        <g className="animate-astrolabe-rev" style={{ transformOrigin: '32px 32px' }}>
          <ellipse
            cx="32"
            cy="32"
            rx="18"
            ry="8"
            stroke="rgba(229,199,107,0.55)"
            strokeWidth="1.1"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="18"
            ry="8"
            stroke="rgba(155,140,194,0.45)"
            strokeWidth="0.9"
            transform="rotate(60 32 32)"
          />
        </g>
        <circle
          cx="32"
          cy="32"
          r="3"
          fill="#E5C76B"
          className="animate-sacred-breathe"
          style={{ transformOrigin: '32px 32px' }}
        />
        <defs>
          <linearGradient id="tm-loader-gold" x1="32" y1="4" x2="60" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D4AF37" stopOpacity="0.25" />
            <stop offset="1" stopColor="#F8E8B0" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

/**
 * Luminous circular Meridian Energy Gauge with animated champagne-gold arc and
 * glowing leading orb showing real deterministic compositeScore (0–100).
 */
export function MeridianGauge({
  score,
  accentHex = '#E5C76B',
  label,
  size = 86,
}: {
  score: number;
  accentHex?: string;
  label?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const [displayed, setDisplayed] = React.useState<number>(() =>
    typeof window !== 'undefined' && isMotionReduced() ? clamped : 0
  );

  React.useEffect(() => {
    if (isMotionReduced()) {
      setDisplayed(clamped);
      return;
    }
    const raf = window.requestAnimationFrame(() => setDisplayed(clamped));
    return () => window.cancelAnimationFrame(raf);
  }, [clamped]);

  const r = 34;
  const cx = 44;
  const cy = 44;
  const circ = 2 * Math.PI * r;
  const targetOffset = circ * (1 - displayed / 100);
  const angleRad = ((displayed / 100) * 360 - 90) * (Math.PI / 180);
  const dotX = cx + r * Math.cos(angleRad);
  const dotY = cy + r * Math.sin(angleRad);
  const gradId = `tm-gauge-${accentHex.replace('#', '')}`;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={label ? `${label}: ${clamped}/100` : `${clamped}/100`}
    >
      <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90 overflow-visible" fill="none">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="88" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D4AF37" />
            <stop offset="60%" stopColor="#F8E8B0" />
            <stop offset="100%" stopColor={accentHex} />
          </linearGradient>
          <filter id={`${gradId}-glow`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {/* Outer tick meridian ring */}
        <circle
          cx={cx}
          cy={cy}
          r={40}
          stroke="rgba(212,175,55,0.16)"
          strokeWidth="0.8"
          strokeDasharray="1.5 4.5"
        />
        {/* Track */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          stroke="rgba(245,242,234,0.09)"
          strokeWidth="5"
        />
        {/* Animated arc */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          stroke={`url(#${gradId})`}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={targetOffset}
          filter={`url(#${gradId}-glow)`}
          className="transition-[stroke-dashoffset] duration-1000 ease-out"
        />
        {/* Leading celestial orb */}
        <circle
          cx={dotX}
          cy={dotY}
          r="3.2"
          fill="#FFF8DC"
          filter={`url(#${gradId}-glow)`}
          className="transition-all duration-1000 ease-out"
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-[20px] font-semibold leading-none tabular-nums text-[#F8E8B0]">
          {clamped}
        </span>
        <span className="mt-0.5 font-mono text-[9px] tracking-[0.14em] text-slate-400">
          /100
        </span>
      </div>
    </div>
  );
}

/**
 * Scroll-linked GPU parallax offset hook for hero media & sacred rings.
 */
export function useHeroParallax(
  ref: React.RefObject<HTMLElement | null>,
  factor = 0.16,
  maxPx = 90
) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined' || isMotionReduced()) return;

    let raf = 0;
    const update = () => {
      raf = 0;
      const y = Math.min(maxPx, Math.max(0, window.scrollY * factor));
      el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, [ref, factor, maxPx]);
}

