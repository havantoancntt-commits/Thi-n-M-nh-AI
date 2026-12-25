import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../lib/types';
import { useSacredAudio } from '../../lib/audio/sacredAudio';

/**
 * Whisper-thin antique-gold astronomical mandala with counter-rotating
 * celestial rings (12 zodiac/branch divisions, 8 trigram arcs, sacred core).
 * GPU-composited transform rotation only; zero blur filters for 60fps Android.
 */
export function SacredMandala({
  className = '',
  subtle = false,
}: {
  className?: string;
  subtle?: boolean;
}) {
  const strokeOpacity = subtle ? 0.22 : 0.34;
  const ticks12 = Array.from({ length: 12 }, (_, i) => i * 30);
  const ticks24 = Array.from({ length: 24 }, (_, i) => i * 15);
  const petals = Array.from({ length: 8 }, (_, i) => i * 45);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      style={{ opacity: strokeOpacity }}
    >
      <svg
        viewBox="0 0 400 400"
        className="h-full w-full text-[#D4AF37]"
        fill="none"
        stroke="currentColor"
      >
        {/* Outer slowly rotating celestial meridian (12 Địa Chi / Zodiac divisions) */}
        <g className="animate-orbit-cw" style={{ transformOrigin: '200px 200px' }}>
          <circle cx="200" cy="200" r="192" strokeWidth="0.6" strokeOpacity="0.55" />
          <circle cx="200" cy="200" r="184" strokeWidth="0.5" strokeDasharray="2 5" strokeOpacity="0.7" />
          {ticks24.map((deg) => (
            <line
              key={deg}
              x1="200"
              y1={deg % 30 === 0 ? '8' : '14'}
              x2="200"
              y2="24"
              strokeWidth={deg % 30 === 0 ? '0.9' : '0.45'}
              strokeOpacity={deg % 30 === 0 ? '0.85' : '0.45'}
              transform={`rotate(${deg} 200 200)`}
            />
          ))}
          {ticks12.map((deg) => (
            <circle
              key={`dot-${deg}`}
              cx="200"
              cy="19"
              r="1.4"
              fill="currentColor"
              fillOpacity="0.65"
              stroke="none"
              transform={`rotate(${deg + 15} 200 200)`}
            />
          ))}
        </g>

        {/* Middle counter-rotating Bát Quái / Eight-Wind geometry */}
        <g className="animate-orbit-ccw" style={{ transformOrigin: '200px 200px' }}>
          <circle cx="200" cy="200" r="154" strokeWidth="0.7" strokeOpacity="0.6" />
          <circle
            cx="200"
            cy="200"
            r="142"
            strokeWidth="0.9"
            strokeDasharray="18 14"
            strokeOpacity="0.5"
          />
          {petals.map((deg) => (
            <g key={`p-${deg}`} transform={`rotate(${deg} 200 200)`}>
              <rect
                x="130"
                y="130"
                width="140"
                height="140"
                strokeWidth="0.45"
                strokeOpacity="0.35"
              />
            </g>
          ))}
        </g>

        {/* Inner golden-ratio astrolabe ellipses & breathing sacred core */}
        <g className="animate-sacred-breathe" style={{ transformOrigin: '200px 200px' }}>
          <circle cx="200" cy="200" r="96" strokeWidth="0.7" strokeOpacity="0.65" />
          <ellipse cx="200" cy="200" rx="96" ry="38" strokeWidth="0.55" strokeOpacity="0.55" />
          <ellipse
            cx="200"
            cy="200"
            rx="96"
            ry="38"
            strokeWidth="0.55"
            strokeOpacity="0.45"
            transform="rotate(60 200 200)"
          />
          <ellipse
            cx="200"
            cy="200"
            rx="96"
            ry="38"
            strokeWidth="0.55"
            strokeOpacity="0.45"
            transform="rotate(-60 200 200)"
          />
          <circle cx="200" cy="200" r="24" strokeWidth="0.8" strokeOpacity="0.8" />
          <circle cx="200" cy="200" r="3.5" fill="currentColor" stroke="none" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Silky desktop-only brass ambient light halo gliding behind the cursor.
 * Automatically disabled on touch devices and prefers-reduced-motion.
 */
export function AmbientCursorHalo() {
  const haloRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isFinePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!isFinePointer || prefersReduced) return;

    const el = haloRef.current;
    if (!el) return;

    let tx = window.innerWidth * 0.5;
    let ty = window.innerHeight * 0.3;
    let cx = tx;
    let cy = ty;
    let active = false;
    let raf = 0;

    const tick = () => {
      cx += (tx - cx) * 0.085;
      cy += (ty - cy) * 0.085;
      el.style.transform = `translate3d(${(cx - 210).toFixed(1)}px, ${(cy - 210).toFixed(1)}px, 0)`;
      if (active && !document.hidden) {
        raf = window.requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX;
      ty = e.clientY;
      if (!active) {
        active = true;
        el.style.opacity = '1';
      }
      if (!raf) raf = window.requestAnimationFrame(tick);
    };

    const onLeave = () => {
      active = false;
      el.style.opacity = '0';
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return (
    <div
      ref={haloRef}
      aria-hidden="true"
      className="no-print pointer-events-none fixed left-0 top-0 z-0 h-[420px] w-[420px] rounded-full opacity-0 transition-opacity duration-700"
      style={{
        background:
          'radial-gradient(circle, rgba(212, 175, 55, 0.085) 0%, rgba(155, 140, 194, 0.03) 38%, transparent 68%)',
        willChange: 'transform, opacity',
      }}
    />
  );
}

/** Optional synthesized harmonic sound toggle (strictly off until clicked). */
export function SacredAudioToggle({
  lang = 'vi',
  compact = false,
}: {
  lang?: Language;
  compact?: boolean;
}) {
  const { enabled, toggle } = useSacredAudio();
  const isVi = lang === 'vi';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      aria-label={
        isVi
          ? enabled
            ? 'Tắt âm thanh chuông thiền'
            : 'Bật âm thanh chuông thiền 432Hz'
          : enabled
          ? 'Mute sacred ambient chime'
          : 'Enable 432Hz sacred ambient chime'
      }
      className={`inline-flex items-center gap-2 transition cursor-pointer ${
        compact
          ? `min-h-[36px] rounded-lg border px-2.5 text-[11px] font-medium ${
              enabled
                ? 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#E5C76B]'
                : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-400 hover:border-[#D4AF37]/30 hover:text-[#E5C76B]'
            }`
          : `min-h-[36px] rounded-lg text-xs underline decoration-[#D4AF37]/35 underline-offset-4 ${
              enabled ? 'text-[#E5C76B]' : 'text-slate-400 hover:text-[#E5C76B]'
            }`
      }`}
    >
      {enabled ? (
        <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
          <span className="animate-sound-bar-1 h-2 w-[2px] rounded-full bg-[#E5C76B]" />
          <span className="animate-sound-bar-2 h-3 w-[2px] rounded-full bg-[#E5C76B]" />
          <span className="animate-sound-bar-3 h-2 w-[2px] rounded-full bg-[#E5C76B]" />
        </span>
      ) : compact ? (
        <VolumeX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="whitespace-nowrap">
        {compact
          ? isVi
            ? enabled
              ? 'Chuông 432Hz · Bật'
              : 'Chuông 432Hz'
            : enabled
            ? '432Hz · On'
            : '432Hz Chime'
          : isVi
          ? enabled
            ? 'Chuông thiền 432Hz · Đang bật'
            : 'Âm thanh thiền 432Hz'
          : enabled
          ? '432Hz Chime · On'
          : 'Sacred Audio 432Hz'}
      </span>
    </button>
  );
}

const BRANCH_HOURS_VI = [
  'Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ',
  'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi',
];
const BRANCH_HOURS_EN = [
  'Zi (Rat)', 'Chou (Ox)', 'Yin (Tiger)', 'Mao (Rabbit)',
  'Chen (Dragon)', 'Si (Snake)', 'Wu (Horse)', 'Wei (Goat)',
  'Shen (Monkey)', 'You (Rooster)', 'Xu (Dog)', 'Hai (Pig)',
];

/**
 * Unboxed real-time astronomical meridian line computed strictly from the user's
 * local clock (solar time + traditional 12 Earthly Branch hour).
 */
export function MeridianHeaderLine({
  lang = 'vi',
  className = '',
}: {
  lang?: Language;
  className?: string;
}) {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const hour = now.getHours();
  const min = String(now.getMinutes()).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  // Traditional 2-hour Earthly Branch index: 23:00–00:59 is Tý (0)
  const branchIndex = Math.floor(((hour + 1) % 24) / 2);
  const offsetHours = -now.getTimezoneOffset() / 60;
  const tzLabel = `UTC${offsetHours >= 0 ? '+' : ''}${offsetHours}`;
  const branch = lang === 'vi' ? BRANCH_HOURS_VI[branchIndex] : BRANCH_HOURS_EN[branchIndex];

  return (
    <p className={`text-[11px] font-mono tabular-nums tracking-wide text-slate-400 ${className}`}>
      {lang === 'vi'
        ? `Giờ thiên văn ${hh}:${min} · Giờ ${branch} · ${tzLabel}`
        : `Local Meridian ${hh}:${min} · ${branch} · ${tzLabel}`}
    </p>
  );
}
