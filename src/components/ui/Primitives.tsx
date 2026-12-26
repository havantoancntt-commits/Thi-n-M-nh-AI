import React, { useState } from 'react';
import { Download, Wifi, WifiOff } from 'lucide-react';
import { EPISTEMIC_META } from '../../lib/i18n';
import type { EpistemicClass, Language } from '../../lib/types';
import { useConnectionStatus, usePWAInstall } from '../../hooks/usePWAInstall';
import { PWAInstallGuideModal } from './PWAExperience';

export function EpistemicText({
  kind,
  lang = 'vi',
}: {
  kind: EpistemicClass;
  lang?: Language;
}) {
  const meta = EPISTEMIC_META[kind];
  return (
    <span
      className={`text-xs font-medium tracking-wide ${meta.textClass} whitespace-nowrap`}
      title={lang === 'vi' ? meta.descVi : meta.descEn}
    >
      {lang === 'vi' ? meta.vi : meta.en}
    </span>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  epistemic,
  lang = 'vi',
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  epistemic?: EpistemicClass;
  lang?: Language;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-[#D4AF37]/15 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {(eyebrow || epistemic) && (
          <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            {eyebrow && <span>{eyebrow}</span>}
            {eyebrow && epistemic && <span aria-hidden="true">·</span>}
            {epistemic && <EpistemicText kind={epistemic} lang={lang} />}
          </div>
        )}
        <h1 className="font-display text-3xl font-semibold leading-tight text-[#F5F2EA] sm:text-4xl text-balance">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Panel({
  id,
  children,
  className = '',
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <section
      id={id}
      onPointerMove={handlePointerMove}
      className={`panel-luxury rounded-2xl border border-[#F5F2EA]/10 bg-[#0A1020]/88 p-5 sm:p-6 backdrop-blur-sm print-surface ${className}`}
    >
      {children}
    </section>
  );
}

export function CosmicImage({
  src,
  alt,
  className = '',
  imgClassName = '',
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-[#0A1020] via-[#0F172A] to-[#060913] text-[#D4AF37]/60 ${className}`}
        role="img"
        aria-label={alt}
      >
        <svg viewBox="0 0 120 120" className="h-16 w-16 opacity-60" fill="none" stroke="currentColor">
          <circle cx="60" cy="60" r="44" strokeWidth="1" />
          <ellipse cx="60" cy="60" rx="44" ry="18" strokeWidth="1" />
          <circle cx="60" cy="60" r="6" fill="currentColor" />
        </svg>
      </div>
    );
  }
  return (
    <div className={`overflow-hidden ${className}`}>
      <img
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover ${imgClassName}`}
      />
    </div>
  );
}

export function PWAInstallButton({ lang = 'vi' }: { lang?: Language }) {
  const { isInstallable, isInstalled, platformInfo, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const isVi = lang === 'vi';
  const label = isInstallable
    ? isVi ? 'Cài ứng dụng PWA' : 'Install App'
    : platformInfo.isIOS
    ? isVi ? 'Cài trên iPhone' : 'Install on iOS'
    : isVi ? 'Cài ứng dụng' : 'Install App';

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            void install();
          } else {
            setShowGuide(true);
          }
        }}
        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
          isInstallable
            ? 'border-[#D4AF37]/45 bg-[#D4AF37]/12 text-[#F8E8B0] hover:bg-[#D4AF37]/22'
            : 'border-[#F5F2EA]/18 bg-white/[0.03] text-[#F5F2EA] hover:border-[#D4AF37]/40 hover:text-[#F8E8B0]'
        }`}
      >
        <Download className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
        <span>{label}</span>
      </button>
      {showGuide && (
        <PWAInstallGuideModal
          lang={lang}
          platform={platformInfo.platform}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
}

export function OfflineBanner({ lang = 'vi' }: { lang?: Language }) {
  const { isOnline, justReconnected } = useConnectionStatus();
  if (isOnline && !justReconnected) return null;

  if (justReconnected) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 left-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-[#071A15]/95 px-4 py-3 text-xs font-medium text-emerald-100 backdrop-blur-md lg:bottom-6 lg:left-auto lg:right-6 lg:w-auto"
      >
        <Wifi className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
        <span>
          {lang === 'vi'
            ? 'Đã kết nối lại mạng — sẵn sàng đồng bộ.'
            : 'Back online — ready to sync.'}
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-[#1B1609]/95 px-4 py-3 text-xs font-medium text-amber-200 backdrop-blur-md lg:bottom-6 lg:left-auto lg:right-6 lg:w-auto"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        {lang === 'vi'
          ? 'Chế độ ngoại tuyến — Đang dùng dữ liệu đã lưu cục bộ.'
          : 'Offline mode — Using cached local data.'}
      </span>
    </div>
  );
}
