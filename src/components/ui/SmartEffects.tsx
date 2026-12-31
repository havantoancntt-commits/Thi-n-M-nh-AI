import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Command, CornerDownLeft, Globe, Search, X } from 'lucide-react';
import { AstrolabeCrestIcon } from './BrandMarks';
import { NAV_LABELS } from '../../lib/i18n';
import type { Language, ScreenId } from '../../lib/types';
import { computeProximityAlpha, computeScrollProgress } from '../../lib/visual/motionMath';

function isReducedMotionActive(): boolean {
  if (typeof window === 'undefined') return true;
  if (document.documentElement.getAttribute('data-reduce-motion') === 'true') return true;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Lightweight, DPR-aware HTML5 canvas starfield with soft brass/ivory parallax
 * and delicate constellation threads. Automatically pauses off-tab and disables
 * animation under prefers-reduced-motion.
 */
export function StarfieldCanvas({
  className = '',
  density = 46,
}: {
  className?: string;
  density?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = isReducedMotionActive();

    let rafId = 0;
    let width = 0;
    let height = 0;
    let pointerX = 0;
    let pointerY = 0;
    let targetX = 0;
    let targetY = 0;
    let cursorClientX = -9999;
    let cursorClientY = -9999;
    let cursorActive = false;

    interface Star {
      x: number;
      y: number;
      r: number;
      alpha: number;
      vx: number;
      vy: number;
      gold: boolean;
      phase: number;
    }

    let stars: Star[] = [];
    interface Meteor {
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
      len: number;
    }
    let meteor: Meteor | null = null;
    let nextMeteorAt = 2800 + Math.random() * 4500;

    let cachedRect: DOMRect = canvas.getBoundingClientRect();

    const updateRect = () => {
      cachedRect = canvas.getBoundingClientRect();
    };

    const resize = () => {
      updateRect();
      width = Math.max(1, cachedRect.width);
      height = Math.max(1, cachedRect.height);
      const isMobile = width < 640;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = isMobile ? Math.min(14, density) : Math.min(30, density);
      stars = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.35 + 0.45,
        alpha: Math.random() * 0.45 + 0.2,
        vx: (Math.random() - 0.5) * 0.14,
        vy: (Math.random() - 0.5) * 0.11,
        gold: i % 3 === 0,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const drawFrame = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      pointerX += (targetX - pointerX) * 0.04;
      pointerY += (targetY - pointerY) * 0.04;

      const ox = pointerX * 14;
      const oy = pointerY * 10;

      // Delicate constellation links using fast squared-distance math
      const maxDistSq = 105 * 105;
      for (let i = 0; i < stars.length; i++) {
        const a = stars[i];
        const ax = a.x + ox * (a.r * 0.6);
        const ay = a.y + oy * (a.r * 0.6);
        for (let j = i + 1; j < stars.length; j++) {
          const b = stars[j];
          const bx = b.x + ox * (b.r * 0.6);
          const by = b.y + oy * (b.r * 0.6);
          const dx = ax - bx;
          const dy = ay - by;
          const distSq = dx * dx + dy * dy;
          if (distSq < maxDistSq) {
            const lineAlpha = (1 - Math.sqrt(distSq) / 105) * 0.085;
            ctx.strokeStyle = `rgba(212, 175, 55, ${lineAlpha.toFixed(3)})`;
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
        }
      }

      const hasCursorGlow = cursorActive && !prefersReduced && !isReducedMotionActive();
      const localCursorX = hasCursorGlow ? cursorClientX - cachedRect.left : -9999;
      const localCursorY = hasCursorGlow ? cursorClientY - cachedRect.top : -9999;

      for (const s of stars) {
        if (!prefersReduced) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < -10) s.x = width + 10;
          if (s.x > width + 10) s.x = -10;
          if (s.y < -10) s.y = height + 10;
          if (s.y > height + 10) s.y = -10;
        }

        const twinkle = prefersReduced
          ? 1
          : 0.72 + Math.sin(t * 0.0012 + s.phase) * 0.28;
        const px = s.x + ox * (s.r * 0.6);
        const py = s.y + oy * (s.r * 0.6);

        let boost = 0;
        if (hasCursorGlow) {
          const dx = px - localCursorX;
          const dy = py - localCursorY;
          const distSq = dx * dx + dy * dy;
          const lineAlpha = computeProximityAlpha(distSq, 148, 0.28);
          if (lineAlpha > 0.008) {
            boost = lineAlpha * 1.4;
            ctx.strokeStyle = `rgba(248, 232, 176, ${lineAlpha.toFixed(3)})`;
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(localCursorX, localCursorY);
            ctx.lineTo(px, py);
            ctx.stroke();
          }
        }

        ctx.beginPath();
        ctx.arc(px, py, s.r + (boost > 0 ? Math.min(1.1, boost * 2.2) : 0), 0, Math.PI * 2);
        const finalAlpha = Math.min(0.95, (s.alpha * twinkle) + boost * 0.9);
        ctx.fillStyle = s.gold || boost > 0.05
          ? `rgba(248, 232, 176, ${finalAlpha.toFixed(3)})`
          : `rgba(245, 242, 234, ${(finalAlpha * 0.78).toFixed(3)})`;
        ctx.fill();
      }

      // Rare, serene shooting star drifting gently across the sky
      if (!prefersReduced) {
        if (!meteor && t > nextMeteorAt) {
          const fromRight = Math.random() > 0.35;
          meteor = {
            x: fromRight ? width * (0.45 + Math.random() * 0.5) : Math.random() * width * 0.45,
            y: Math.random() * height * 0.28,
            vx: fromRight ? -4.2 : 4.2,
            vy: 1.85,
            life: 0,
            maxLife: 72,
            len: 78 + Math.random() * 44,
          };
        }
        if (meteor) {
          meteor.x += meteor.vx;
          meteor.y += meteor.vy;
          meteor.life += 1;
          const progress = meteor.life / meteor.maxLife;
          const alpha = Math.sin(progress * Math.PI) * 0.65;
          const norm = Math.hypot(meteor.vx, meteor.vy);
          const tailX = meteor.x - (meteor.vx / norm) * meteor.len;
          const tailY = meteor.y - (meteor.vy / norm) * meteor.len;

          const grad = ctx.createLinearGradient(tailX, tailY, meteor.x, meteor.y);
          grad.addColorStop(0, 'rgba(229, 199, 107, 0)');
          grad.addColorStop(0.7, `rgba(229, 199, 107, ${(alpha * 0.45).toFixed(3)})`);
          grad.addColorStop(1, `rgba(248, 240, 212, ${alpha.toFixed(3)})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(meteor.x, meteor.y);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(meteor.x, meteor.y, 1.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 248, 224, ${alpha.toFixed(3)})`;
          ctx.fill();

          if (meteor.life >= meteor.maxLife) {
            meteor = null;
            nextMeteorAt = t + 7500 + Math.random() * 5500;
          }
        }
      }
    };

    let inView = true;
    const visObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries.some((e) => e.isIntersecting);
            },
            { threshold: 0 }
          )
        : null;
    visObserver?.observe(canvas);

    let lastFrameTime = 0;
    const minInterval = () => (width < 640 ? 48 : 32);
    const loop = (t: number) => {
      rafId = 0;
      if (document.hidden) return;
      if (inView && t - lastFrameTime >= minInterval()) {
        lastFrameTime = t;
        drawFrame(t);
      }
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const startLoop = () => {
      if (!prefersReduced && !document.hidden && !rafId) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        startLoop();
      }
    };

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      targetX = e.clientX / window.innerWidth - 0.5;
      targetY = e.clientY / window.innerHeight - 0.5;
      cursorClientX = e.clientX;
      cursorClientY = e.clientY;
      cursorActive = true;
    };

    const handleLeave = () => {
      cursorActive = false;
    };

    resize();
    drawFrame(0);
    startLoop();

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('scroll', updateRect, { passive: true });
    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      visObserver?.disconnect();
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', updateRect);
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}

/** Ultra-thin 2px brushed-gold reading progress rail driven by GPU scaleX. */
export function ScrollProgressRail() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const progress = computeScrollProgress(window.scrollY, doc.scrollHeight, window.innerHeight);
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${progress})`;
      }
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full origin-left bg-gradient-to-r from-[#D4AF37]/70 via-[#F8E8B0] to-[#D4AF37]"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}

/** Smooth IntersectionObserver scroll reveal wrapper with optional stagger delay. */
export function Reveal({
  children,
  delay = 0,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined' || isReducedMotionActive()) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={`reveal ${visible ? 'reveal-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

/** Ease-out animated numerical readout preserving exact target value and formatting. */
export function AnimatedNumber({
  value,
  decimals = 0,
  padStart = 0,
  suffix = '',
  className = '',
}: {
  value: number | null | undefined;
  decimals?: number;
  padStart?: number;
  suffix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState<number>(
    typeof value === 'number' && Number.isFinite(value) ? value : 0
  );
  const prevRef = useRef<number>(
    typeof value === 'number' && Number.isFinite(value) ? value : 0
  );

  useEffect(() => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    if (isReducedMotionActive()) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }

    const start = prevRef.current;
    const diff = value - start;
    if (Math.abs(diff) < 1e-6) {
      setDisplay(value);
      return;
    }

    const duration = 720;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - startTime) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + diff * eased);
      if (progress < 1) {
        raf = window.requestAnimationFrame(tick);
      } else {
        setDisplay(value);
        prevRef.current = value;
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [value]);

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return <span className={className}>—</span>;
  }

  let text = decimals > 0 ? display.toFixed(decimals) : String(Math.round(display));
  if (padStart > 0 && decimals === 0) {
    text = text.padStart(padStart, '0');
  }
  return (
    <span className={`tabular-nums ${className}`}>
      {text}
      {suffix}
    </span>
  );
}

/** Floating brushed-gold Back-to-Top button positioned safely above mobile bottom tabs and hidden while typing. */
export function BackToTopButton({ lang = 'vi' }: { lang?: Language }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const isEditableFocused = () => {
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || (el as HTMLElement).isContentEditable;
    };

    const update = () => {
      const isMobile = window.innerWidth < 1024;
      const scrolledDown = window.scrollY > 420;
      const distToBottom =
        document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
      const nearBottomMobile = isMobile && distToBottom < 140;
      const typingMobile = isMobile && isEditableFocused();
      setShow(scrolledDown && !nearBottomMobile && !typingMobile);
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
    };
  }, []);

  if (!show) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label={lang === 'vi' ? 'Cuộn lên đầu trang' : 'Back to top'}
      data-testid="back-to-top-btn"
      className="no-print animate-modal-pop fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-2.5 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#0A1020]/85 text-[#E5C76B] opacity-85 shadow-[0_8px_22px_rgba(0,0,0,0.5)] backdrop-blur-md transition hover:scale-105 hover:border-[#E5C76B] hover:opacity-100 active:scale-95 lg:bottom-6 lg:right-6 lg:h-11 lg:w-11 lg:opacity-95 cursor-pointer"
    >
      <ArrowUp className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

const COMMAND_MODULES: { id: ScreenId; groupVi: string; groupEn: string; keywords: string }[] = [
  { id: 'dashboard', groupVi: 'Trung tâm', groupEn: 'Core', keywords: 'tong quan home overview brier' },
  { id: 'profile', groupVi: 'Trung tâm', groupEn: 'Core', keywords: 'ho so tai khoan account google' },
  { id: 'birth-input', groupVi: 'Trung tâm', groupEn: 'Core', keywords: 'ngay gio sinh du lieu birth' },
  { id: 'birth-chart', groupVi: 'Trung tâm', groupEn: 'Core', keywords: 'bieu do graph tri thuc knowledge' },
  { id: 'synthesis', groupVi: 'Trung tâm', groupEn: 'Core', keywords: '12 chuyen muc odf ban menh' },
  { id: 'tu-vi', groupVi: 'Phương Đông', groupEn: 'Eastern', keywords: 'tu vi 12 cung sao nam phai' },
  { id: 'bat-tu', groupVi: 'Phương Đông', groupEn: 'Eastern', keywords: 'bat tu tu tru ngu hanh thap than' },
  { id: 'kinh-dich', groupVi: 'Phương Đông', groupEn: 'Eastern', keywords: 'kinh dich 64 que gieo que hao' },
  { id: 'physiognomy', groupVi: 'Phương Đông', groupEn: 'Eastern', keywords: 'nhan tuong hoc khuon mat camera anh tam dinh ngu quan 12 cung' },
  { id: 'palmistry', groupVi: 'Phương Đông', groupEn: 'Eastern', keywords: 'chi tay hoc ban tay palmistry camera duong sinh dao tri dao tam dao go tay' },
  { id: 'numerology', groupVi: 'Phương Đông', groupEn: 'Eastern', keywords: 'than so hoc phong thuy bat trach' },
  { id: 'astrology', groupVi: 'Phương Tây & Tâm lý', groupEn: 'Western', keywords: 'chiem tinh natal wheel cung hoang dao' },
  { id: 'psychology', groupVi: 'Phương Tây & Tâm lý', groupEn: 'Psychology', keywords: 'tam ly big five hanh vi' },
  { id: 'career-wealth', groupVi: 'Phương Tây & Tâm lý', groupEn: 'Career', keywords: 'su nghiep tai van cong viec' },
  { id: 'relationships', groupVi: 'Phương Tây & Tâm lý', groupEn: 'Relations', keywords: 'quan he tinh duyen doi tac' },
  { id: 'council', groupVi: 'AI & Kiểm chứng', groupEn: 'AI', keywords: 'hoi dong ai 7 agent gemini debate' },
  { id: 'timing-radar', groupVi: 'AI & Kiểm chứng', groupEn: 'Timing', keywords: 'nhip 12 thang timing radar lich ics tiet khi transit' },
  { id: 'forecast', groupVi: 'AI & Kiểm chứng', groupEn: 'Forecast', keywords: 'du bao xac suat kich ban khoa' },
  { id: 'ledger', groupVi: 'AI & Kiểm chứng', groupEn: 'Ledger', keywords: 'so cai sha-256 brier calibration' },
  { id: 'calibration', groupVi: 'AI & Kiểm chứng', groupEn: 'Calibration', keywords: 'ho chieu hieu chuan calibration passport bias ece sharpness reliability' },
  { id: 'personal-codex', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'hien phap ca nhan song codex 5 dieu luat' },
  { id: 'decade-map', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'ban do the co 10 nam dai van mo phong decade map' },
  { id: 'bias-court', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'toa an thien kien phan bien kill switch bias court' },
  { id: 'astrolabe', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'thien cau co khi astrolabe qua canh transit tu vi hoang dao' },
  { id: 'life-chronicle', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'truc thoi gian ky uc life chronicle cot moc sha-256 dai van' },
  { id: 'annual-events', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'lich su kien dem nguoc countdown tet tiet khi trang tron sinh nhat ics' },
  { id: 'sanctuary', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'buong cong huong ngu hanh 432hz am thanh thien tho sau tap trung ngu sanctuary soundscape breathing' },
  { id: 'pattern-radar', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'radar quy luat ca nhan chu ky trang can ngay du lieu that pattern rhythm' },
  { id: 'meridian-atlas', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'ban do dia khi toan cau du lich dinh cu astrocartography bat trach kinh tuyen gio mat troi atlas city' },
  { id: 'solar-compass', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'la ban ar camera gps gio mat troi thuc binh minh hoang hon huong nang bat trach solar compass ar sunlight' },
  { id: 'bio-pulse', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'nhip tim bpm rppg camera hrv rmssd cang thang tinh tai hoi tho bio pulse heart rate' },
  { id: 'sky-dome', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'vom sao ar bau troi thien van transit hanh tinh hoang dao sky dome camera gps' },
  { id: 'element-lens', groupVi: 'Chiến lược độc quyền', groupEn: 'Exclusive Advisory', keywords: 'thau kinh ngu hanh mau sac trang phuc phu kien camera colorimetry dung than palette' },
  { id: 'report', groupVi: 'AI & Kiểm chứng', groupEn: 'Report', keywords: 'bao cao pdf in xuat master' },
  { id: 'settings', groupVi: 'AI & Kiểm chứng', groupEn: 'Settings', keywords: 'cai dat quyen rieng tu sql pwa' },
];

/** Instant Glassmorphic Command Palette (Ctrl/Cmd + K) across all workspace modules + quick actions. */
function foldViText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
}

export function CommandPalette({
  open,
  lang,
  onClose,
  onNavigate,
  onToggleLang,
}: {
  open: boolean;
  lang: Language;
  onClose: () => void;
  onNavigate: (id: ScreenId) => void;
  onToggleLang: () => void;
}) {
  const isVi = lang === 'vi';
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo(() => {
    const q = foldViText(query.trim());
    const list: {
      key: string;
      label: string;
      meta: string;
      action: () => void;
      icon: React.ReactNode;
    }[] = COMMAND_MODULES.filter((m) => {
      if (!q) return true;
      const title = foldViText(NAV_LABELS[m.id][lang]);
      return (
        title.includes(q) ||
        foldViText(m.keywords).includes(q) ||
        foldViText(m.groupVi).includes(q) ||
        foldViText(m.groupEn).includes(q)
      );
    }).map((m) => ({
      key: m.id,
      label: NAV_LABELS[m.id][lang],
      meta: isVi ? m.groupVi : m.groupEn,
      action: () => {
        onNavigate(m.id);
        onClose();
      },
      icon: <AstrolabeCrestIcon className="h-3.5 w-3.5 text-[#D4AF37]" />,
    }));

    if (
      !q ||
      'language'.includes(q) ||
      'ngon ngu'.includes(q) ||
      'english'.includes(q) ||
      'tieng viet'.includes(q)
    ) {
      list.push({
        key: '__toggle-lang',
        label: isVi ? 'Đổi ngôn ngữ sang English' : 'Switch language to Tiếng Việt',
        meta: isVi ? 'Thao tác nhanh' : 'Quick Action',
        action: () => {
          onToggleLang();
          onClose();
        },
        icon: <Globe className="h-3.5 w-3.5 text-[#7DD3FC]" aria-hidden="true" />,
      });
    }
    return list;
  }, [query, lang, isVi, onNavigate, onToggleLang, onClose]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].action();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-[#03050B]/75 px-4 pt-[12vh] backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Bảng điều khiển nhanh' : 'Quick Command Palette'}
    >
      <div
        className="animate-modal-pop w-full max-w-xl overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#0A1020]/95 shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#D4AF37]/15 px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isVi
                ? 'Tìm nhanh module (Tử Vi, Kinh Dịch, Hội đồng AI, Brier Score…)'
                : 'Jump to any module (Tu Vi, I Ching, AI Council, Ledger…)'
            }
            className="w-full bg-transparent text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#F5F2EA]/5 hover:text-[#F5F2EA] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="max-h-[52vh] overflow-y-auto p-2" role="listbox">
          {items.length === 0 ? (
            <li className="px-4 py-8 text-center text-xs text-slate-400">
              {isVi ? 'Không tìm thấy module phù hợp.' : 'No matching modules found.'}
            </li>
          ) : (
            items.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.action}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3.5 text-left text-xs transition cursor-pointer ${
                      active
                        ? 'bg-[#D4AF37]/15 text-[#F5F2EA]'
                        : 'text-slate-300 hover:bg-[#F5F2EA]/5'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate font-medium">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-[11px] text-slate-400">
                      <span>{item.meta}</span>
                      {active && <CornerDownLeft className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-[#F5F2EA]/10 bg-[#060913]/70 px-4 py-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3" aria-hidden="true" />
            <span>K · {isVi ? 'Điều hướng siêu tốc · Prof.TOAN' : 'Instant Jump · Prof.TOAN'}</span>
          </span>
          <span>↑↓ · Enter · Esc</span>
        </div>
      </div>
    </div>
  );
}
