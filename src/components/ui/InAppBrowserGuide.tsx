import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  MoreHorizontal,
  MoreVertical,
  X,
} from 'lucide-react';
import type { Language } from '../../lib/types';
import {
  buildAndroidChromeIntentUrl,
  detectInAppBrowserInfo,
  type InAppBrowserInfo,
} from '../../lib/pwa/pwaCore';
import { AstrolabeCrestIcon } from './BrandMarks';

const DISMISS_SESSION_KEY = 'tm_inapp_banner_dismissed';
const OPEN_GUIDE_EVENT = 'tm:open-inapp-guide';

export type InAppGuideReason = 'auto' | 'google-auth' | 'pwa-install';

interface OpenGuideDetail {
  reason?: InAppGuideReason;
}

/**
 * Triggers the full-screen top-right 3-dot spotlight guide from any component
 * without prop-drilling.
 */
export function openInAppBrowserGuide(reason: InAppGuideReason = 'auto'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OpenGuideDetail>(OPEN_GUIDE_EVENT, { detail: { reason } }));
}

function readCurrentInApp(): { info: InAppBrowserInfo | null; isAndroid: boolean } {
  if (typeof navigator === 'undefined') return { info: null, isAndroid: false };
  const ua = navigator.userAgent || '';
  const info = detectInAppBrowserInfo(ua, navigator.maxTouchPoints || 0);
  const isAndroid = /android/i.test(ua);
  return { info, isAndroid };
}

/**
 * Clean visual replica of the host app's top toolbar (e.g. TikTok's "Trình duyệt web")
 * with a glowing champagne-gold ring around the exact ••• / ⋮ button users need to tap.
 */
export function InAppBrowserMockToolbar({
  info,
  lang = 'vi',
}: {
  info: InAppBrowserInfo;
  lang?: Language;
}) {
  const isVi = lang === 'vi';
  const MenuIcon = info.menuGlyph === 'horizontal' ? MoreHorizontal : MoreVertical;
  const headerTitle = isVi ? info.headerTitleVi : info.headerTitleEn;

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-[#D4AF37]/30 bg-[#F5F2EA] text-[#0F172A] shadow-inner"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2.5 text-slate-600">
          <ArrowLeft className="h-4 w-4" strokeWidth={2.2} />
          <X className="h-4 w-4" strokeWidth={2.2} />
        </div>
        <div className="min-w-0 text-center">
          <div className="truncate text-[13px] font-semibold leading-tight text-slate-900">
            {headerTitle}
          </div>
          <div className="truncate text-[10px] leading-tight text-slate-500">
            thienmenhai.vercel.app
          </div>
        </div>
        <div className="relative flex h-9 w-9 items-center justify-center">
          <span
            className="absolute inset-0 animate-ping rounded-full bg-[#D4AF37]/45"
            style={{ animationDuration: '2s' }}
          />
          <span className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-rose-500 bg-[#D4AF37]/20 text-slate-900 shadow-[0_0_0_3px_rgba(244,63,94,0.22)]">
            <MenuIcon className="h-5 w-5" strokeWidth={2.5} />
          </span>
        </div>
      </div>
      <div className="flex items-center justify-end gap-1.5 border-t border-slate-200 bg-[#FFF8E6] px-3 py-1.5 text-[11px] font-semibold text-[#7A5600]">
        <span>
          {isVi
            ? `Chạm đúng dấu ${info.menuSymbol} đang được khoanh đỏ`
            : `Tap the highlighted ${info.menuSymbol} button`}
        </span>
        <ArrowUp className="h-3.5 w-3.5 shrink-0 text-rose-600" strokeWidth={2.5} />
      </div>
    </div>
  );
}

export function InAppBrowserGuideModal({
  info,
  isAndroid,
  reason = 'auto',
  lang = 'vi',
  onClose,
}: {
  info: InAppBrowserInfo;
  isAndroid: boolean;
  reason?: InAppGuideReason;
  lang?: Language;
  onClose: () => void;
}) {
  const isVi = lang === 'vi';
  const [copied, setCopied] = useState(false);
  const MenuIcon = info.menuGlyph === 'horizontal' ? MoreHorizontal : MoreVertical;

  const currentUrl = typeof window !== 'undefined' ? window.location.href : 'https://thienmenhai.vercel.app/';
  const chromeIntentUrl = isAndroid ? buildAndroidChromeIntentUrl(currentUrl) : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      // Legacy fallback for restricted WebViews where Clipboard API is blocked
      try {
        const input = document.createElement('textarea');
        input.value = currentUrl;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.focus();
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2600);
      } catch {
        setCopied(false);
      }
    }
  };

  const subtitle =
    reason === 'google-auth'
      ? isVi
        ? `Google chặn đăng nhập Gmail bên trong ${info.appName}. Mở bằng ${info.targetBrowser} để đăng nhập an toàn chỉ với 2 chạm.`
        : `Google blocks Gmail sign-in inside ${info.appName}. Open in ${info.targetBrowser} for secure sign-in in 2 taps.`
      : reason === 'pwa-install'
      ? isVi
        ? `Trình duyệt trong ${info.appName} chưa hỗ trợ cài ứng dụng PWA. Mở bằng ${info.targetBrowser} để cài bản đầy đủ.`
        : `${info.appName}’s in-app browser cannot install PWAs. Open in ${info.targetBrowser} to install the full app.`
      : isVi
      ? `Mở bằng ${info.targetBrowser} để đăng nhập Gmail, cài ứng dụng lên màn hình chính và trải nghiệm mượt nhất.`
      : `Open in ${info.targetBrowser} to sign in with Gmail, install the app, and enjoy full speed.`;

  const modalNode = (
    <div
      className="fixed inset-0 z-[100] flex flex-col justify-end bg-[#040710]/85 p-4 pt-20 pb-safe backdrop-blur-md sm:items-center sm:justify-center sm:pt-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inapp-guide-title"
      onClick={onClose}
    >
      {/* Real animated pointer pointing STRAIGHT UP at the host app's top-right ••• button */}
      <div
        className="pointer-events-none fixed right-3 top-2 z-[101] flex flex-col items-end"
        aria-hidden="true"
      >
        <div className="flex flex-col items-center animate-bounce">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#F8E8B0] bg-gradient-to-b from-[#D4AF37] to-[#B88F1E] text-[#060913] shadow-[0_0_24px_rgba(212,175,55,0.65)]">
            <ArrowUp className="h-5 w-5" strokeWidth={3} />
          </div>
          <span className="mt-1.5 whitespace-nowrap rounded-lg border border-[#D4AF37]/60 bg-[#0A1020]/95 px-2.5 py-1 text-[11px] font-semibold text-[#F8E8B0] shadow-lg">
            {isVi ? `Chạm ${info.menuSymbol} góc này` : `Tap ${info.menuSymbol} here`}
          </span>
        </div>
      </div>

      <div
        className="relative max-h-[82dvh] w-full max-w-md overflow-y-auto scroll-touch rounded-2xl border border-[#D4AF37]/35 bg-[#080E1C] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.85)] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#E5C76B]">
              <AstrolabeCrestIcon className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="inapp-guide-title"
                className="font-display text-2xl font-semibold leading-tight text-[#F5F2EA]"
              >
                {isVi ? `Mở bằng ${info.targetBrowser}` : `Open in ${info.targetBrowser}`}
              </h2>
              <p className="mt-0.5 text-xs text-[#E5C76B]/85">
                {isVi ? `Bạn đang mở từ ${info.appName}` : `Viewing inside ${info.appName}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng hướng dẫn' : 'Close guide'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-[#F5F2EA] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-300">{subtitle}</p>

        {/* Visual toolbar match so non-technical users instantly locate the exact button */}
        <div className="mt-4">
          <InAppBrowserMockToolbar info={info} lang={lang} />
        </div>

        {/* Ultra-clear 3-step guide */}
        <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-200">
          <li className="flex items-start gap-3 rounded-xl border border-[#F5F2EA]/8 bg-white/[0.03] p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D4AF37] text-xs font-bold text-[#060913]">
              1
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#F5F2EA]">
                <span>{isVi ? 'Chạm dấu' : 'Tap the'}</span>
                <span className="inline-flex items-center rounded-md border border-rose-400/50 bg-rose-500/15 px-1.5 py-0.5 text-[#F8E8B0]">
                  <MenuIcon className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                <span>{isVi ? 'ở góc trên bên phải' : 'icon at the top-right corner'}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {isVi
                  ? `Ngay trên thanh trắng của ${info.appName}, cạnh phải màn hình.`
                  : `At the right end of ${info.appName}’s top toolbar.`}
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-[#F5F2EA]/8 bg-white/[0.03] p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D4AF37] text-xs font-bold text-[#060913]">
              2
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[#F5F2EA]">
                {isVi
                  ? `Chọn “${info.openActionVi}”`
                  : `Select “${info.openActionEn}”`}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {isVi
                  ? `Thường có biểu tượng la bàn hoặc quả địa cầu nhỏ. Trang sẽ chuyển sang ${info.targetBrowser}.`
                  : `Usually next to a compass or globe icon. The page will open in ${info.targetBrowser}.`}
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-[#F5F2EA]/8 bg-white/[0.03] p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D4AF37] text-xs font-bold text-[#060913]">
              3
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[#F5F2EA]">
                {isVi ? 'Đăng nhập Gmail & Cài ứng dụng' : 'Sign in with Gmail & Install app'}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {isVi
                  ? `Khi đã ở trong ${info.targetBrowser}, bạn dùng đầy đủ mọi tính năng mượt mà và lưu dữ liệu lâu dài.`
                  : `Once inside ${info.targetBrowser}, every feature works smoothly with full persistence.`}
              </p>
            </div>
          </li>
        </ol>

        {/* Action buttons: Android direct Chrome jump + Copy Link fallback */}
        <div className="mt-4 space-y-2">
          {chromeIntentUrl && (
            <a
              href={chromeIntentUrl}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-bold text-[#060913] transition hover:brightness-105"
            >
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isVi ? 'Thử mở thẳng bằng Chrome' : 'Try opening in Chrome'}
              </span>
            </a>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition cursor-pointer ${
              chromeIntentUrl
                ? 'border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#F8E8B0] hover:bg-[#D4AF37]/20'
                : 'bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] text-[#060913] hover:brightness-105'
            }`}
          >
            {copied ? (
              <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {copied
                ? isVi ? 'Đã sao chép — mở trình duyệt và dán vào' : 'Copied — paste into your browser'
                : isVi ? 'Sao chép liên kết (cách dự phòng)' : 'Copy link (backup option)'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[38px] w-full items-center justify-center rounded-xl text-xs font-medium text-slate-400 transition hover:text-[#F5F2EA] cursor-pointer"
          >
            {isVi ? 'Tiếp tục xem tạm tại đây' : 'Continue browsing here'}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

/**
 * Global smart top-edge helper mounted once in App.tsx.
 * Shows an unmistakable compact pointer strip below the host app's top-right ••• icon
 * whenever opened inside TikTok, Zalo, Facebook, Messenger, Instagram, LINE, or WebView.
 */
export function InAppBrowserGuide({ lang = 'vi' }: { lang?: Language }) {
  const isVi = lang === 'vi';
  const [{ info, isAndroid }, setDetected] = useState<{
    info: InAppBrowserInfo | null;
    isAndroid: boolean;
  }>(() => readCurrentInApp());
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [reason, setReason] = useState<InAppGuideReason>('auto');

  useEffect(() => {
    setDetected(readCurrentInApp());

    const handleOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<OpenGuideDetail>).detail;
      const latest = readCurrentInApp();
      setDetected(latest);
      if (latest.info) {
        setReason(detail?.reason || 'auto');
        setModalOpen(true);
      }
    };
    window.addEventListener(OPEN_GUIDE_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_GUIDE_EVENT, handleOpen);
  }, []);

  const showBanner = Boolean(info && !bannerDismissed && !modalOpen);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (showBanner) {
      document.body.style.paddingTop = '56px';
    } else {
      document.body.style.paddingTop = '';
    }
    return () => {
      document.body.style.paddingTop = '';
    };
  }, [showBanner]);

  if (!info) return null;

  const MenuIcon = info.menuGlyph === 'horizontal' ? MoreHorizontal : MoreVertical;

  const handleDismissBanner = () => {
    setBannerDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // ignore storage restrictions
    }
  };

  return (
    <>
      {showBanner && (
        <div
          role="region"
          aria-label={isVi ? 'Hướng dẫn mở bằng trình duyệt gốc' : 'Open in system browser guide'}
          className="fixed left-0 right-0 top-0 z-[60] border-b border-[#D4AF37]/40 bg-gradient-to-r from-[#0B1224]/97 via-[#101933]/97 to-[#1B1609]/97 px-3 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.65)] backdrop-blur-md pt-safe"
        >
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => {
                setReason('auto');
                setModalOpen(true);
              }}
              className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-rose-400/60 bg-rose-500/15 text-[#F8E8B0]">
                <MenuIcon className="h-4 w-4" strokeWidth={2.5} />
              </span>
              <span className="min-w-0 flex-1 text-[11.5px] leading-snug text-[#F5F2EA]">
                {isVi ? (
                  <>
                    Mở từ <strong className="text-[#F8E8B0]">{info.appName}</strong>? Chạm{' '}
                    <strong className="text-[#F8E8B0]">{info.menuSymbol}</strong> góc trên phải →{' '}
                    <span className="underline decoration-[#D4AF37]/70 underline-offset-2">
                      {info.openActionVi}
                    </span>
                  </>
                ) : (
                  <>
                    In <strong className="text-[#F8E8B0]">{info.appName}</strong>? Tap{' '}
                    <strong className="text-[#F8E8B0]">{info.menuSymbol}</strong> top-right →{' '}
                    <span className="underline decoration-[#D4AF37]/70 underline-offset-2">
                      {info.openActionEn}
                    </span>
                  </>
                )}
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setReason('auto');
                  setModalOpen(true);
                }}
                className="inline-flex min-h-[30px] items-center rounded-lg bg-[#D4AF37] px-2.5 text-[11px] font-bold text-[#060913] whitespace-nowrap cursor-pointer"
              >
                {isVi ? 'Hướng dẫn' : 'Guide'}
              </button>
              <span
                className="flex h-6 w-6 items-center justify-center text-[#F8E8B0] animate-bounce"
                aria-hidden="true"
              >
                <ArrowUp className="h-4 w-4" strokeWidth={2.75} />
              </span>
              <button
                type="button"
                onClick={handleDismissBanner}
                aria-label={isVi ? 'Ẩn thanh hướng dẫn' : 'Hide guide bar'}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-[#F5F2EA] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <InAppBrowserGuideModal
          info={info}
          isAndroid={isAndroid}
          reason={reason}
          lang={lang}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}
