import React from 'react';
import {
  ArrowRight,
  Compass,
  Heart,
  Layers,
  Lock,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { AstrolabeCrestIcon } from '../ui/BrandMarks';
import { CosmicImage, PWAInstallButton } from '../ui/Primitives';
import {
  AnimatedNumber,
  BackToTopButton,
  Reveal,
  ScrollProgressRail,
  StarfieldCanvas,
} from '../ui/SmartEffects';
import {
  AmbientCursorHalo,
  MeridianHeaderLine,
  SacredAudioToggle,
  SacredMandala,
} from '../ui/SacredEffects';
import { GoogleGIcon } from '../ui/GoogleBrand';
import type { InstantBirthDraft } from '../ui/InstantDestinyPreview';
import { LiveStatsBar } from '../ui/LiveStatsBar';

const InstantDestinyPreview = React.lazy(() =>
  import('../ui/InstantDestinyPreview').then((m) => ({ default: m.InstantDestinyPreview }))
);
import { AccessibilityQuickButton } from '../ui/AccessibilityControl';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { SocialChannels } from '../ui/SocialChannels';
import { useHeroParallax } from '../ui/LuxuryEffects';
import type { Language } from '../../lib/types';

export function LandingScreen({
  lang,
  onToggleLang,
  onSelectLang,
  onStartFree,
  onStartWithBirth,
  onOpenAuth,
  onOpenSupport,
  onOpenLegal,
}: {
  lang: Language;
  onToggleLang: () => void;
  onSelectLang?: (next: Language) => void;
  onStartFree: () => void;
  onStartWithBirth: (draft: InstantBirthDraft) => void;
  onOpenAuth: () => void;
  onOpenSupport: () => void;
  onOpenLegal: (tab?: 'terms' | 'privacy' | 'donation') => void;
}) {
  const isVi = lang === 'vi';
  const heroBgRef = React.useRef<HTMLDivElement | null>(null);
  const mandalaRef = React.useRef<HTMLDivElement | null>(null);
  useHeroParallax(heroBgRef, 0.16, 96);
  useHeroParallax(mandalaRef, -0.1, 60);
  const handleSelectLang = (next: Language) => {
    if (onSelectLang) onSelectLang(next);
    else if (next !== lang) onToggleLang();
  };

  return (
    <div className="sacred-sky-canvas relative min-h-screen text-[#F5F2EA]">
      <AmbientCursorHalo />
      <ScrollProgressRail />
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#D4AF37]/15 bg-[#060913]/92 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-6 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="flex min-w-0 shrink-0 items-baseline gap-2.5 whitespace-nowrap group"
          >
            <span className="font-display text-[17px] font-semibold leading-[1.2] tracking-[0.005em] text-[#F5F2EA] transition group-hover:text-[#E5C76B] sm:text-xl">
              Thiên Mệnh AI
            </span>
            <span className="hidden font-mono text-[10px] tracking-[0.18em] text-[#D4AF37]/80 sm:inline">
              PROF.TOAN
            </span>
          </a>

          <nav
            className="hidden items-center gap-7 md:flex"
            aria-label="Điều hướng chính"
          >
            <a href="#instant-preview" className="header-nav-link whitespace-nowrap shrink-0">
              {isVi ? 'Xem nhanh' : 'Live Preview'}
            </a>
            <a href="#odf" className="header-nav-link whitespace-nowrap shrink-0">
              {isVi ? 'Phương pháp ODF' : 'ODF Method'}
            </a>
            <a href="#modules" className="header-nav-link whitespace-nowrap shrink-0">
              {isVi ? '35 Module' : '35 Modules'}
            </a>
            <a href="#verification" className="header-nav-link whitespace-nowrap shrink-0">
              {isVi ? 'Kiểm chứng' : 'Verification'}
            </a>
            <a href="/cam-nang/" className="header-nav-link whitespace-nowrap shrink-0 text-[#E5C76B]/90 hover:text-[#F8E8B0]">
              {isVi ? 'Cẩm nang' : 'Guides'}
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher lang={lang} onSelectLang={handleSelectLang} variant="header" popoverAlign="right" />
            <AccessibilityQuickButton lang={lang} variant="header" popoverAlign="right" />
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#E5E7EB]/90 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#1F1F1F] transition duration-200 hover:bg-[#F8FAFC] hover:shadow-[0_0_20px_rgba(212,175,55,0.28)] active:scale-[0.98] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-2 sm:px-3.5 sm:py-2 sm:text-xs cursor-pointer"
            >
              <GoogleGIcon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="sm:hidden">{isVi ? 'Đăng nhập' : 'Sign in'}</span>
              <span className="hidden sm:inline">{isVi ? 'Đăng nhập Gmail' : 'Google Sign In'}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero with Generated Brass Armillary Sphere & Atmospheric Motion */}
        <section className="relative overflow-hidden border-b border-[#D4AF37]/15">
          <div className="absolute inset-0">
            <div ref={heroBgRef} className="h-full w-full will-change-transform">
              <CosmicImage
                src="/src/assets/images/cosmic_astrolabe_hero_1798168386535.jpg"
                alt="Quả cầu thiên văn bằng đồng vàng cổ điển trên nền vũ trụ xanh đêm"
                className="h-full w-full"
                imgClassName="object-right opacity-85 scale-[1.06]"
                priority
              />
            </div>
            <div className="absolute inset-0 bg-gradient-to-r from-[#060913] via-[#060913]/88 to-[#060913]/25" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060913] via-transparent to-[#060913]/40" />
            {/* Ambient cosmic aura glow (zero-blur radial gradient for 60fps Android) */}
            <div
              aria-hidden="true"
              className="animate-aura-drift pointer-events-none absolute -top-24 left-0 h-[440px] w-[620px] bg-[radial-gradient(ellipse_at_center,rgba(212,175,55,0.13),transparent_68%)]"
            />
            <StarfieldCanvas className="absolute inset-0 h-full w-full opacity-80" density={38} />
            {/* Counter-rotating antique-gold sacred astrolabe mandala */}
            <div ref={mandalaRef} className="pointer-events-none absolute -right-24 top-1/2 hidden h-[640px] w-[640px] -translate-y-1/2 will-change-transform lg:block">
              <SacredMandala className="h-full w-full" subtle />
            </div>
          </div>

          <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8 lg:py-32">
            <div className="max-w-2xl">
              <p className="animate-fade-up inline-flex items-start gap-2.5 text-xs font-medium tracking-[0.14em] uppercase text-[#E5C76B] sm:items-center">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#F8E8B0] sm:mt-0">
                  <AstrolabeCrestIcon className="h-3.5 w-3.5" />
                </span>
                <span className="leading-relaxed sm:leading-normal">
                  {isVi
                    ? 'Tác phẩm của Giáo Sư - Prof.TOAN · Omni Destiny Fusion'
                    : 'Created by Prof.TOAN · Omni Destiny Fusion'}
                </span>
              </p>

              <h1 className="animate-fade-up-delay-1 mt-5 font-display text-5xl font-semibold leading-[1.06] tracking-[-0.01em] text-[#F5F2EA] sm:text-6xl lg:text-[68px] text-balance">
                {isVi ? (
                  <>
                    Thấu hiểu bản thân.{' '}
                    <span className="gold-gradient-text italic">Kiến tạo tương lai</span>{' '}
                    bằng trí tuệ kiểm chứng.
                  </>
                ) : (
                  <>
                    Master yourself.{' '}
                    <span className="gold-gradient-text italic">Design your future</span>{' '}
                    with verifiable intelligence.
                  </>
                )}
              </h1>

              <p className="animate-fade-up-delay-2 mt-6 max-w-xl text-[15px] leading-[1.75] text-slate-300">
                {isVi
                  ? 'Được nghiên cứu và kiến trúc bởi Giáo Sư - Prof.TOAN, Thiên Mệnh AI nâng tầm huyền học cổ truyền thành một nền tảng trí tuệ hiện đại: kết hợp Tử Vi, Bát Tự, Kinh Dịch, Chiêm tinh, Tâm lý học Big Five, Hội đồng 7 AI Agent phản biện và Sổ cái dự báo xác suất bất biến SHA-256.'
                  : 'Architected by Prof.TOAN, Thiên Mệnh AI elevates classical Eastern & Western wisdom into a modern intelligence platform: uniting deterministic engines, Big Five psychology, a 7-Agent AI Council, and an immutable SHA-256 verification ledger.'}
              </p>

              <div className="animate-fade-up-delay-3 mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={onStartFree}
                  className="btn-sheen btn-magnetic inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-6 py-3 text-sm font-semibold text-[#060913] shadow-[0_10px_30px_-10px_rgba(212,175,55,0.5)] transition duration-200 hover:brightness-105 hover:shadow-[0_14px_36px_-10px_rgba(212,175,55,0.65)] active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  <span>{isVi ? 'Bắt đầu phân tích ngay' : 'Start Analysis Free'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex min-h-[50px] w-full max-w-full min-w-0 items-center justify-center gap-2.5 rounded-xl border border-[#E5E7EB]/90 bg-white/95 px-4 py-3 text-center text-[13.5px] font-semibold leading-snug text-[#1F1F1F] transition duration-200 hover:bg-white hover:shadow-[0_0_24px_rgba(212,175,55,0.28)] active:scale-[0.98] sm:w-auto sm:px-6 sm:text-sm sm:whitespace-nowrap cursor-pointer"
                >
                  <GoogleGIcon className="h-4 w-4 shrink-0" />
                  <span>{isVi ? 'Đăng nhập bằng Gmail' : 'Continue with Google'}</span>
                </button>
              </div>

              <div className="animate-fade-up-delay-3 mt-6 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={onToggleLang}
                  className="underline decoration-[#D4AF37]/40 underline-offset-4 transition hover:text-[#E5C76B] cursor-pointer"
                >
                  {isVi ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
                </button>
                <SacredAudioToggle lang={lang} />
                <PWAInstallButton lang={lang} />
              </div>
              <MeridianHeaderLine lang={lang} className="mt-4 opacity-80" />
            </div>

            {/* Clean Architectural Specs Strip (real product numbers with smooth count-up) */}
            <div className="mt-14 grid grid-cols-2 gap-6 border-t border-[#D4AF37]/20 pt-8 sm:grid-cols-4 lg:max-w-4xl">
              <div className="space-y-1">
                <p className="font-mono text-2xl font-semibold tracking-tight text-[#E5C76B] sm:text-[26px]">
                  <AnimatedNumber value={35} padStart={2} />
                </p>
                <p className="text-xs text-slate-400">{isVi ? 'Module Trí tuệ' : 'Intelligence Modules'}</p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-2xl font-semibold tracking-tight text-[#E5C76B] sm:text-[26px]">
                  <AnimatedNumber value={7} padStart={2} />
                </p>
                <p className="text-xs text-slate-400">{isVi ? 'AI Agent phản biện' : 'Debating AI Agents'}</p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-2xl font-semibold tracking-tight text-[#E5C76B] sm:text-[26px]">
                  <AnimatedNumber value={64} />
                </p>
                <p className="text-xs text-slate-400">{isVi ? 'Quẻ Kinh Dịch & 12 cung' : 'I Ching Hexagrams'}</p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-[#E5C76B] sm:text-[26px]">
                  SHA-256
                </p>
                <p className="text-xs text-slate-400">{isVi ? 'Sổ cái kiểm chứng bất biến' : 'Immutable Ledger'}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Zero-Friction Live Interactive Preview (lazy-loaded to keep initial boot blazing fast) */}
        <React.Suspense
          fallback={
            <section
              id="instant-preview"
              className="min-h-[420px] border-b border-[#D4AF37]/15 bg-[#080D1B]/90"
              aria-hidden="true"
            />
          }
        >
          <InstantDestinyPreview lang={lang} onOpenFullWorkspace={onStartWithBirth} />
        </React.Suspense>

        {/* Founder Vision Section — Giáo Sư - Prof.TOAN */}
        <section
          id="founder"
          className="cosmic-grid-bg relative overflow-hidden border-b border-[#D4AF37]/15"
        >
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
            <Reveal>
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              {/* Signature Monogram Emblem */}
              <div className="flex flex-col items-start lg:col-span-4">
                <div className="relative flex h-28 w-28 items-center justify-center">
                  <svg
                    viewBox="0 0 120 120"
                    className="animate-gentle-orbit absolute inset-0 h-full w-full text-[#D4AF37]/35"
                    fill="none"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <circle cx="60" cy="60" r="54" strokeWidth="1" strokeDasharray="4 6" />
                    <circle cx="60" cy="60" r="42" strokeWidth="0.75" />
                  </svg>
                  <div className="flex h-20 w-20 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#0A1020] shadow-[0_0_40px_rgba(212,175,55,0.18)]">
                    <span className="font-display text-3xl font-semibold tracking-wider text-[#E5C76B]">
                      PT
                    </span>
                  </div>
                </div>

                <p className="mt-6 text-xs font-medium uppercase tracking-[0.18em] text-[#D4AF37]">
                  {isVi ? 'Nhà sáng lập & Kiến trúc sư trưởng' : 'Founder & Chief Architect'}
                </p>
                <h2 className="mt-2 font-display text-4xl font-semibold text-[#F5F2EA]">
                  Giáo Sư – Prof.TOAN
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  {isVi
                    ? 'Người khởi xướng kiến trúc Omni Destiny Fusion (ODF) — kết nối chiều sâu triết học Á Đông, tâm lý học hành vi và chuẩn mực xác suất hiện đại.'
                    : 'Initiator of the Omni Destiny Fusion (ODF) architecture — bridging Eastern philosophical depth, behavioral science, and modern probability rigor.'}
                </p>
              </div>

              {/* Editorial Manifesto Block */}
              <div className="panel-luxury border-beam rounded-3xl border border-[#D4AF37]/25 bg-[#0A1020]/90 p-7 sm:p-10 lg:col-span-8">
                <Scale className="h-8 w-8 text-[#D4AF37]/60" aria-hidden="true" />
                <blockquote className="mt-4 font-display text-2xl font-medium italic leading-[1.45] text-[#F5F2EA] sm:text-[30px] text-balance">
                  {isVi
                    ? '“Đỉnh cao của trí tuệ dự báo không phải là nói trước điều chắc chắn sẽ xảy ra — mà là giúp con người nhìn thấy quy luật, đo lường sự bất định và tự tay chọn lấy tương lai sáng suốt nhất.”'
                    : '“The pinnacle of forecasting intelligence is not claiming certainty over fate — it is empowering people to see patterns, quantify uncertainty, and choose their wisest path forward.”'}
                </blockquote>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#D4AF37]/15 pt-5">
                  <div>
                    <p className="text-sm font-semibold text-[#E5C76B]">
                      Giáo Sư – Prof.TOAN
                    </p>
                    <p className="text-xs text-slate-400">
                      {isVi
                        ? 'Tác giả kiến trúc Thiên Mệnh AI · Omni Destiny Intelligence'
                        : 'Creator of Thiên Mệnh AI · Omni Destiny Intelligence'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Lock className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                    <span>
                      {isVi ? 'Khoa học · Minh bạch · Nhân văn' : 'Rigorous · Transparent · Human-first'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            </Reveal>
          </div>
        </section>

        {/* ODF 5-Layer Methodology */}
        <section id="odf" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <Reveal>
          <div className="grid gap-12 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#E5C76B]">
                {isVi ? 'Kiến trúc phương pháp luận ODF' : 'Core ODF Methodology'}
              </p>
              <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.12] text-[#F5F2EA] sm:text-[42px] text-balance">
                {isVi
                  ? 'Năm lớp tri thức tách bạch tuyệt đối'
                  : 'Five Strictly Separated Knowledge Layers'}
              </h2>
              <p className="mt-4 text-sm leading-[1.75] text-slate-300">
                {isVi
                  ? 'Dưới tư duy hệ thống của Giáo Sư - Prof.TOAN, mọi nhận định đều mang nhãn nhận thức luận rõ ràng: VERIFIED (đã xác minh), PROBABILISTIC (xác suất), SYMBOLIC (biểu tượng), HYPOTHESIS (giả thuyết) hoặc UNKNOWN (chưa đủ cơ sở). Huyền học không bao giờ bị ngụy trang thành dữ liệu thực nghiệm.'
                  : 'Under Prof.TOAN’s systems thinking, every output carries an explicit epistemic classification: VERIFIED, PROBABILISTIC, SYMBOLIC, HYPOTHESIS, or UNKNOWN. Metaphysical symbols are never disguised as empirical fact.'}
              </p>
              <ol className="mt-8 space-y-4 border-t border-[#D4AF37]/15 pt-6 text-sm">
                {[
                  ['01', 'Symbolic Destiny Map', isVi ? 'Tử Vi, Bát Tự, Kinh Dịch, Chiêm tinh & Thần số học.' : 'Eastern & Western symbolic traditions.'],
                  ['02', 'Human Intelligence Map', isVi ? 'Tâm lý học Big Five, hành vi, năng lực & quan hệ.' : 'Big Five traits, behavior, and capabilities.'],
                  ['03', 'Life Cycle Map', isVi ? 'Đại vận, lưu niên, transits & chu kỳ 9 năm.' : 'Major cycles, transits, and personal years.'],
                  ['04', 'Future Scenario Map', isVi ? '3 kịch bản Optimistic / Baseline / Adverse.' : 'Conditional P(Y|X,C,M) scenarios.'],
                  ['05', 'Empirical Verification Map', isVi ? 'Sổ cái bất biến SHA-256, Brier Score & Log Loss.' : 'Immutable SHA-256 ledger & calibration math.'],
                ].map(([num, name, desc]) => (
                  <li
                    key={num}
                    className="group flex items-baseline gap-4 border-b border-[#F5F2EA]/5 pb-3 transition hover:border-[#D4AF37]/25"
                  >
                    <span className="font-mono text-xs tabular-nums text-[#E5C76B]">{num}</span>
                    <div>
                      <span className="font-medium text-[#F5F2EA] transition group-hover:text-[#E5C76B]">
                        {name}
                      </span>
                      <span className="ml-2 text-xs text-slate-400">{desc}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="lg:col-span-6">
              <div className="group relative h-full min-h-[360px] overflow-hidden rounded-3xl border border-[#D4AF37]/25 bg-[#0A1020] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
                <CosmicImage
                  src="/src/assets/images/celestial_synthesis_art_1798168386649.jpg"
                  alt="Bản đồ quỹ đạo hoàng đạo và vòng nguyệt lịch phương Đông vẽ mực vàng trên đá xanh đêm"
                  className="h-full w-full"
                  imgClassName="scale-110 transition-transform duration-700 group-hover:scale-[1.14]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#060913]/90 via-[#060913]/35 to-transparent p-6">
                  <p className="font-mono text-[11px] tracking-[0.14em] text-[#E5C76B]">
                    OMNI DESTINY FUSION · ARCHITECTURE BY PROF.TOAN
                  </p>
                </div>
              </div>
            </div>
          </div>
          </Reveal>
        </section>

        {/* Three Core Architectural Pillars */}
        <section id="modules" className="border-y border-[#D4AF37]/15 bg-[#0A1020]/55">
          <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
            <div className="mb-12 max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#E5C76B]">
                {isVi ? 'Nền tảng kỹ thuật cốt lõi' : 'Core Engineering Pillars'}
              </p>
              <h2 className="mt-3 font-display text-4xl font-semibold text-[#F5F2EA]">
                {isVi
                  ? 'Ba trụ cột tạo nên đẳng cấp khác biệt'
                  : 'Three Pillars Built for Serious Analysis'}
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <Reveal delay={0} className="h-full">
              <div className="panel-luxury tilt-luxury h-full space-y-4 rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/75 p-7">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10">
                  <Compass className="h-5 w-5 text-[#E5C76B]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                  {isVi ? '35 Module Trí tuệ' : '35 Intelligence Modules'}
                </h3>
                <p className="text-sm leading-[1.7] text-slate-300">
                  {isVi
                    ? 'Thuật toán thiên văn xác định cho lịch âm UTC+7, Tử Vi Nam Phái, Bát Tự Tiết Khí, đủ 64 quẻ Kinh Dịch, Chiêm tinh Tropical và Thần số học Pythagorean — có unit test kiểm tra.'
                    : 'Deterministic calculations with unit tests covering lunar calendar conversion, Tu Vi, Four Pillars, all 64 I Ching hexagrams, Tropical Astrology, and Pythagorean Numerology.'}
                </p>
              </div>
              </Reveal>
              <Reveal delay={90} className="h-full">
              <div
                id="council"
                className="panel-luxury tilt-luxury h-full space-y-4 rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/75 p-7"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10">
                  <Layers className="h-5 w-5 text-[#E5C76B]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                  {isVi ? 'Hội đồng 7 AI Agent' : '7-Agent AI Council'}
                </h3>
                <p className="text-sm leading-[1.7] text-slate-300">
                  {isVi
                    ? 'Phân tích độc lập, đối chiếu mâu thuẫn, phát hiện thiên kiến xác nhận (Critical Thinking Agent) và tách biệt nguồn dữ liệu. Chạy ngay với ODF Expert Engine nội bộ (0 API Key) hoặc AI Gateway đa nhà cung cấp.'
                    : 'Independent domain specialists debate assumptions, detect confirmation bias, and separate evidence from symbolism. Runs instantly via zero-key ODF Expert Engine or optional multi-provider AI Gateway.'}
                </p>
              </div>
              </Reveal>
              <Reveal delay={180} className="h-full">
              <div
                id="verification"
                className="panel-luxury tilt-luxury h-full space-y-4 rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/75 p-7"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10">
                  <ShieldCheck className="h-5 w-5 text-[#E5C76B]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                  {isVi ? 'Sổ cái dự báo bất biến' : 'Immutable Prediction Ledger'}
                </h3>
                <p className="text-sm leading-[1.7] text-slate-300">
                  {isVi
                    ? 'Khóa dự báo với mã băm SHA-256, không cho phép chỉnh sửa hoặc xóa dự báo sai. Chỉ tính Brier Score, Log Loss và Calibration trên các dự báo đã đến hạn xác minh.'
                    : 'SHA-256 locked forecasts cannot be edited or deleted. Brier Score, Log Loss, ECE, and Wilson confidence intervals compute strictly on verified outcomes.'}
                </p>
              </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* Ethical Charter & Closing CTA */}
        <section className="relative overflow-hidden mx-auto max-w-4xl px-4 py-24 text-center sm:px-6 lg:px-8">
          <SacredMandala
            className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2"
            subtle
          />
          <Reveal className="relative z-10">
          <div
            aria-hidden="true"
            className="mx-auto mb-6 h-px w-24 bg-gradient-to-r from-transparent via-[#D4AF37]/65 to-transparent"
          />
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#E5C76B]">
            {isVi ? 'Cam kết đạo đức & minh bạch' : 'Ethics & Transparency Charter'}
          </p>
          <p className="mt-4 font-display text-3xl font-medium leading-[1.28] text-[#F5F2EA] sm:text-4xl text-balance">
            {isVi
              ? 'Không bịa tỷ lệ chính xác. Không dự đoán tuổi thọ hay tai họa. Không tạo nỗi sợ hãi hoặc sự lệ thuộc.'
              : 'No fabricated accuracy rates. No lifespan or disaster claims. Zero fear-based persuasion.'}
          </p>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-400">
            {isVi
              ? 'Mỗi tính năng trong Thiên Mệnh AI đều được Giáo Sư - Prof.TOAN định hướng theo một nguyên tắc duy nhất: tôn trọng tự do lựa chọn, bảo vệ quyền riêng tư và nâng cao chất lượng quyết định của con người.'
              : 'Every feature in Thiên Mệnh AI is guided by Prof.TOAN’s single principle: respect human agency, protect privacy, and elevate decision quality.'}
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onStartFree}
              className="btn-sheen btn-magnetic inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-7 py-3 text-sm font-semibold text-[#060913] shadow-[0_10px_30px_-10px_rgba(212,175,55,0.45)] transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
            >
              <span>{isVi ? 'Mở không gian phân tích thật' : 'Open Analysis Workspace'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#0A1020] px-6 py-3 text-sm font-medium text-[#E5C76B] transition hover:border-[#D4AF37]/60 hover:bg-[#D4AF37]/10 cursor-pointer"
            >
              <GoogleGIcon className="h-4 w-4" />
              <span>{isVi ? 'Đăng nhập Gmail' : 'Google Sign In'}</span>
            </button>
          </div>
          </Reveal>
        </section>

        {/* Official Community & Social Channels */}
        <section
          aria-labelledby="community-heading"
          className="cv-auto border-t border-[#D4AF37]/15 bg-[#060913] px-4 py-16 text-center sm:px-6 lg:px-8"
        >
          <Reveal className="mx-auto max-w-4xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E5C76B]">
              {isVi ? 'Kênh Cộng đồng Chính thức' : 'Official Community Channels'}
            </p>
            <h2
              id="community-heading"
              className="mt-3 font-display text-3xl font-semibold text-[#F5F2EA] sm:text-4xl text-balance"
            >
              {isVi
                ? 'Đồng hành mỗi ngày trên Facebook & TikTok'
                : 'Stay Connected on Facebook & TikTok'}
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
              {isVi
                ? 'Đón xem bài viết chiêm nghiệm chuyên sâu, video ngắn dễ hiểu và cập nhật mới nhất trực tiếp từ các kênh chính thức.'
                : 'Explore daily short reflections, thoughtful essays, and official updates directly from our verified channels.'}
            </p>
            <SocialChannels lang={lang} variant="showcase" />
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-[#D4AF37]/15 bg-[#050810] px-4 pt-10 pb-24 text-center sm:py-10">
        <p className="font-display text-xl font-semibold text-[#F5F2EA]">
          Thiên Mệnh AI <span className="text-[#D4AF37]">·</span> Omni Destiny Intelligence
        </p>
        <p className="mt-2 text-xs text-slate-400">
          {isVi ? 'Sáng lập & Kiến trúc bởi ' : 'Founded & Architected by '}
          <span className="font-semibold text-[#E5C76B]">Giáo Sư – Prof.TOAN</span>
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-300">
          <a
            href="/cam-nang/"
            className="font-medium text-[#E5C76B] hover:text-[#F8E8B0] underline decoration-[#D4AF37]/40 underline-offset-4"
          >
            {isVi ? 'Cẩm nang Tri thức Đông – Tây' : 'Knowledge Hub'}
          </a>
          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="hover:text-[#E5C76B] underline decoration-[#D4AF37]/30 underline-offset-4 cursor-pointer"
          >
            {isVi ? 'Điều khoản & Miễn trừ (NĐ 147/2024)' : 'Terms & Disclaimer'}
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="hover:text-[#E5C76B] underline decoration-[#D4AF37]/30 underline-offset-4 cursor-pointer"
          >
            {isVi ? 'Bảo vệ dữ liệu (Luật 91/2025 & NĐ 13)' : 'Privacy Policy'}
          </button>
          <button
            type="button"
            onClick={onOpenSupport}
            className="inline-flex items-center gap-1.5 font-medium text-[#E5C76B] hover:text-[#F8E8B0] cursor-pointer"
          >
            <Heart className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVi ? 'Ủng hộ nghiên cứu' : 'Support Research'}</span>
          </button>
        </div>
        <SocialChannels lang={lang} variant="footer" />
        <div className="flex justify-center">
          <LiveStatsBar lang={lang} screen="landing" />
        </div>
        <p className="mt-4 text-[11px] text-slate-500">
          © 2026 Thiên Mệnh AI · {isVi ? 'Nền tảng nghiên cứu văn hóa, tự chiêm nghiệm & dự báo xác suất có kiểm chứng — không mê tín dị đoan.' : 'Cultural reflection & verifiable probabilistic forecasting.'}
        </p>
      </footer>

      <BackToTopButton lang={lang} />
    </div>
  );
}
