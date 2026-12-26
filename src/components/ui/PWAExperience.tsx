import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  PlusSquare,
  RefreshCw,
  Share,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { Language } from '../../lib/types';
import { detectInAppBrowserInfo, type DevicePlatform } from '../../lib/pwa/pwaCore';
import { useOnlineStatus, usePWAInstall, useSWUpdate } from '../../hooks/usePWAInstall';
import { AstrolabeCrestIcon } from './BrandMarks';
import { InAppBrowserMockToolbar, openInAppBrowserGuide } from './InAppBrowserGuide';

function getPlatformLabel(platform: DevicePlatform, isVi: boolean): string {
  switch (platform) {
    case 'standalone':
      return isVi ? 'Ứng dụng PWA đang chạy' : 'Running as installed PWA';
    case 'ios-safari':
      return isVi ? 'iPhone / iPad · Safari' : 'iPhone / iPad · Safari';
    case 'ios-other':
      return isVi ? 'iPhone / iPad · Trình duyệt khác' : 'iPhone / iPad · In-app / Alt browser';
    case 'android-chrome':
      return isVi ? 'Android · Chrome / Edge' : 'Android · Chrome / Edge';
    case 'android-webview':
      return isVi ? 'Android · Trình duyệt nội bộ' : 'Android · In-app browser';
    case 'desktop-chromium':
      return isVi ? 'Máy tính · Chrome / Edge' : 'Desktop · Chrome / Edge';
    case 'desktop-safari':
      return isVi ? 'macOS · Safari' : 'macOS · Safari';
    case 'desktop-firefox':
      return isVi ? 'Máy tính · Firefox' : 'Desktop · Firefox';
    default:
      return isVi ? 'Trình duyệt web hiện đại' : 'Modern web browser';
  }
}

export function PWAInstallGuideModal({
  lang = 'vi',
  platform,
  onClose,
}: {
  lang?: Language;
  platform: DevicePlatform;
  onClose: () => void;
}) {
  const isVi = lang === 'vi';
  const [copied, setCopied] = useState(false);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const isInApp = platform === 'ios-other' || platform === 'android-webview';
  const isMacSafari = platform === 'desktop-safari';
  const isFirefoxOrOther = platform === 'desktop-firefox' || platform === 'other';

  const modalNode = (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/75 p-4 pb-safe backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#D4AF37]/30 bg-[#080E1C] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.7)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#E5C76B]">
              <AstrolabeCrestIcon className="h-6 w-6" />
            </div>
            <div>
              <h3 id="pwa-guide-title" className="font-display text-2xl font-semibold leading-tight text-[#F5F2EA]">
                {isVi ? 'Cài đặt Thiên Mệnh AI' : 'Install Thiên Mệnh AI'}
              </h3>
              <p className="mt-0.5 text-xs text-[#E5C76B]/80">
                {getPlatformLabel(platform, isVi)}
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

        <div className="mt-5 space-y-3 text-sm leading-relaxed text-slate-200">
          {platform === 'ios-safari' && (
            <ol className="space-y-3">
              <li className="flex items-start gap-3 rounded-xl border border-[#F5F2EA]/8 bg-white/[0.03] p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D4AF37]/20 text-xs font-semibold text-[#F8E8B0]">
                  1
                </span>
                <div className="flex-1">
                  <div className="flex items-center gap-1.5 font-medium text-[#F5F2EA]">
                    <Share className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
                    <span>{isVi ? 'Chạm nút Chia sẻ' : 'Tap the Share button'}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {isVi
                      ? 'Biểu tượng ô vuông có mũi tên hướng lên ở thanh công cụ Safari.'
                      : 'Square with upward arrow on Safari’s toolbar.'}
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-xl border border-[#F5F2EA]/8 bg-white/[0.03] p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D4AF37]/20 text-xs font-semibold text-[#F8E8B0]">
                  2
                </span>
                <div className="flex-1">
                  <div className="flex items-center gap-1.5 font-medium text-[#F5F2EA]">
                    <PlusSquare className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
                    <span>{isVi ? 'Chọn “Thêm vào Màn hình chính”' : 'Select “Add to Home Screen”'}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {isVi
                      ? 'Cuộn xuống trong menu chia sẻ để thấy tùy chọn này.'
                      : 'Scroll down inside the share sheet if needed.'}
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-xl border border-[#F5F2EA]/8 bg-white/[0.03] p-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D4AF37]/20 text-xs font-semibold text-[#F8E8B0]">
                  3
                </span>
                <div className="flex-1">
                  <div className="font-medium text-[#F5F2EA]">
                    {isVi ? 'Nhấn “Thêm” ở góc trên bên phải' : 'Tap “Add” in the top-right corner'}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {isVi
                      ? 'Mở toàn màn hình không thanh trình duyệt, tự cập nhật ngầm và dùng mượt ngoại tuyến.'
                      : 'Launches full-screen, auto-updates silently, and works offline.'}
                  </p>
                </div>
              </li>
            </ol>
          )}

          {isInApp && (() => {
            const detected =
              typeof navigator !== 'undefined'
                ? detectInAppBrowserInfo(navigator.userAgent || '', navigator.maxTouchPoints || 0)
                : null;
            return (
              <div className="space-y-3">
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-100">
                  <div className="flex items-center gap-2 font-semibold text-amber-200">
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isVi
                        ? detected
                          ? `Bạn đang mở từ ${detected.appName}`
                          : 'Bạn đang mở trong trình duyệt nội bộ'
                        : detected
                        ? `Opened inside ${detected.appName}`
                        : 'You are inside an in-app browser'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-amber-100/90">
                    {isVi
                      ? detected
                        ? `Chạm dấu ${detected.menuSymbol} góc trên bên phải → chọn “${detected.openActionVi}” để mở bằng ${detected.targetBrowser}, cài đặt PWA và đăng nhập Gmail mượt nhất.`
                        : 'Chạm dấu ••• hoặc ⋮ góc trên bên phải → Mở bằng trình duyệt gốc (Chrome / Safari) để cài đặt ứng dụng.'
                      : detected
                      ? `Tap ${detected.menuSymbol} at the top-right → select “${detected.openActionEn}” to open in ${detected.targetBrowser}.`
                      : 'Tap the top-right menu icon → Open in Chrome or Safari to install the app.'}
                  </p>
                </div>

                {detected && (
                  <>
                    <InAppBrowserMockToolbar info={detected} lang={lang} />
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        openInAppBrowserGuide('pwa-install');
                      }}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-bold text-[#060913] transition hover:brightness-105 cursor-pointer"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isVi
                          ? `Xem mũi tên chỉ dấu ${detected.menuSymbol}`
                          : `Show top-right ${detected.menuSymbol} pointer`}
                      </span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-4 text-xs font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/25 cursor-pointer"
                >
                  {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  <span>
                    {copied
                      ? isVi ? 'Đã sao chép liên kết' : 'Link copied'
                      : isVi ? 'Sao chép liên kết để mở bằng trình duyệt gốc' : 'Copy link to open in system browser'}
                  </span>
                </button>
              </div>
            );
          })()}

          {isMacSafari && (
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-white/[0.03] p-4 text-xs leading-relaxed text-slate-300">
              <div className="mb-2 flex items-center gap-2 font-medium text-[#F5F2EA]">
                <Laptop className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
                <span>{isVi ? 'Cài vào Dock trên macOS Safari' : 'Add to Dock in macOS Safari'}</span>
              </div>
              <p>
                {isVi
                  ? 'Trên thanh menu Safari, chọn Tệp (File) → “Thêm vào Dock…” (Add to Dock…). Thiên Mệnh AI sẽ chạy như ứng dụng gốc riêng biệt với cửa sổ tối ưu.'
                  : 'From Safari’s menu bar, choose File → “Add to Dock…” to run Thiên Mệnh AI as a dedicated desktop app.'}
              </p>
            </div>
          )}

          {(isFirefoxOrOther || platform === 'android-chrome' || platform === 'desktop-chromium') && (
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-white/[0.03] p-4 text-xs leading-relaxed text-slate-300">
              <div className="mb-2 flex items-center gap-2 font-medium text-[#F5F2EA]">
                <Smartphone className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
                <span>
                  {isFirefoxOrOther
                    ? isVi ? 'Trình duyệt chưa hỗ trợ hộp cài đặt tự động' : 'Automatic install prompt unavailable'
                    : isVi ? 'Cài đặt thủ công từ thanh địa chỉ' : 'Install from your browser address bar'}
                </span>
              </div>
              <p>
                {isFirefoxOrOther
                  ? isVi
                    ? 'Hãy mở Thiên Mệnh AI bằng Chrome hoặc Edge (Android / Windows / macOS) hoặc Safari (iPhone / iPad) để cài đặt PWA toàn màn hình và tự động cập nhật.'
                    : 'Open Thiên Mệnh AI in Chrome or Edge (Android / desktop) or Safari (iOS) for full-screen PWA installation.'
                  : isVi
                  ? 'Nhấn biểu tượng cài đặt (màn hình có mũi tên tải xuống) ở góc phải thanh địa chỉ hoặc menu ⋮ → “Cài đặt ứng dụng”.'
                  : 'Click the install icon in your address bar or open the browser menu ⋮ → “Install app”.'}
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-[44px] w-full rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-sm font-semibold text-[#060913] transition hover:brightness-105 cursor-pointer"
        >
          {isVi ? 'Đã hiểu' : 'Got it'}
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

export function PWAUpdateToast({ lang = 'vi' }: { lang?: Language }) {
  const isVi = lang === 'vi';
  const { needRefresh, offlineReady, applyUpdate, dismissRefresh, dismissOffline } = useSWUpdate();
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!offlineReady || needRefresh) return;
    const t = setTimeout(() => dismissOffline(), 5000);
    return () => clearTimeout(t);
  }, [offlineReady, needRefresh, dismissOffline]);

  if (needRefresh) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 left-4 right-4 z-[65] mx-auto max-w-md rounded-2xl border border-[#D4AF37]/45 bg-[#091124]/95 p-4 shadow-[0_18px_60px_rgba(0,0,0,0.75)] backdrop-blur-md lg:bottom-6 lg:left-auto lg:right-6"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/12 text-[#F8E8B0]">
            <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#F5F2EA]">
              {isVi ? 'Đã có phiên bản mới sẵn sàng' : 'A new version is ready'}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
              {isVi
                ? 'Cập nhật nhanh để nhận tối ưu hiệu năng và tính năng mới nhất — dữ liệu của bạn được giữ nguyên.'
                : 'Reload for the latest speed and feature upgrades — your data stays safe.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={updating}
                onClick={() => {
                  setUpdating(true);
                  void applyUpdate();
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${updating ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>
                  {updating
                    ? isVi ? 'Đang cập nhật…' : 'Updating…'
                    : isVi ? 'Cập nhật ngay' : 'Update now'}
                </span>
              </button>
              <button
                type="button"
                onClick={dismissRefresh}
                className="inline-flex min-h-[38px] items-center rounded-lg px-3 text-xs font-medium text-slate-300 transition hover:bg-white/5 hover:text-[#F5F2EA] cursor-pointer"
              >
                {isVi ? 'Để sau' : 'Later'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (offlineReady) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 left-4 right-4 z-[65] mx-auto flex max-w-sm items-center gap-2.5 rounded-xl border border-emerald-400/35 bg-[#071A15]/95 px-4 py-3 text-xs font-medium text-emerald-100 shadow-lg backdrop-blur-md lg:bottom-6 lg:left-auto lg:right-6"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
        <span className="flex-1">
          {isVi
            ? 'Đã lưu bộ nhớ đệm — dùng mượt ngay cả khi ngoại tuyến.'
            : 'Cached for offline — ready anytime.'}
        </span>
        <button
          type="button"
          onClick={dismissOffline}
          aria-label={isVi ? 'Đóng thông báo' : 'Dismiss'}
          className="text-emerald-200/70 hover:text-emerald-100 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return null;
}

export function PWASettingsCard({ lang = 'vi' }: { lang?: Language }) {
  const isVi = lang === 'vi';
  const online = useOnlineStatus();
  const { isInstallable, isInstalled, platformInfo, install } = usePWAInstall();
  const { checking, needRefresh, supported, checkForUpdate, applyUpdate } = useSWUpdate();
  const [showGuide, setShowGuide] = useState(false);
  const [checkMsg, setCheckMsg] = useState<string | null>(null);

  const handleCheckUpdate = async () => {
    setCheckMsg(null);
    const result = await checkForUpdate();
    if (result === 'update-available') {
      setCheckMsg(isVi ? 'Đã phát hiện bản mới — nhấn Cập nhật ngay.' : 'Update available — tap Update now.');
    } else if (result === 'unsupported') {
      setCheckMsg(isVi ? 'Trình duyệt này chưa hỗ trợ Service Worker.' : 'Service Worker not supported here.');
    } else {
      setCheckMsg(
        isVi
          ? 'Bạn đang dùng phiên bản mới nhất (tự động kiểm tra ngầm mỗi 20 phút).'
          : 'You are on the latest version (auto-checks every 20 min).'
      );
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-[#D4AF37]/20 bg-[#070D1B]/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#E5C76B]">
            <AstrolabeCrestIcon className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#F5F2EA]">
              {isVi ? 'Ứng dụng PWA & Cập nhật tự động' : 'PWA App & Smart Auto-Update'}
            </p>
            <p className="text-xs text-slate-400">
              {getPlatformLabel(platformInfo.platform, isVi)}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
            online ? 'text-emerald-300' : 'text-amber-300'
          }`}
        >
          {online ? <Wifi className="h-3.5 w-3.5" aria-hidden="true" /> : <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{online ? (isVi ? 'Trực tuyến' : 'Online') : isVi ? 'Ngoại tuyến' : 'Offline'}</span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {isInstalled ? (
          <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 text-xs font-medium text-emerald-200">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{isVi ? 'Đã cài trên thiết bị' : 'Installed on device'}</span>
          </span>
        ) : isInstallable ? (
          <button
            type="button"
            onClick={() => void install()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/15 px-4 text-xs font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/25 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{isVi ? 'Cài đặt ngay (1 chạm)' : 'Install now (1-tap)'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/20 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {platformInfo.isIOS
                ? isVi ? 'Hướng dẫn cài trên iPhone' : 'How to install on iOS'
                : isVi ? 'Hướng dẫn cài ứng dụng' : 'Installation guide'}
            </span>
          </button>
        )}

        {needRefresh ? (
          <button
            type="button"
            onClick={() => void applyUpdate()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{isVi ? 'Cập nhật ngay' : 'Update now'}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={checking || !supported}
            onClick={() => void handleCheckUpdate()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#F5F2EA]/15 px-3.5 text-xs font-medium text-[#F5F2EA] transition hover:border-[#D4AF37]/40 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>
              {checking
                ? isVi ? 'Đang kiểm tra…' : 'Checking…'
                : isVi ? 'Kiểm tra cập nhật' : 'Check for updates'}
            </span>
          </button>
        )}
      </div>

      {checkMsg && <p className="text-xs leading-relaxed text-[#E5C76B]/90">{checkMsg}</p>}

      {showGuide && (
        <PWAInstallGuideModal
          lang={lang}
          platform={platformInfo.platform}
          onClose={() => setShowGuide(false)}
        />
      )}
    </div>
  );
}
