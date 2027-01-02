import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Laptop,
  PlusSquare,
  RefreshCw,
  Share,
  ShieldCheck,
  Smartphone,
  Upload,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { Language, UserConsent } from '../../lib/types';
import { detectInAppBrowserInfo, type DevicePlatform } from '../../lib/pwa/pwaCore';
import {
  STARTUP_SCREEN_OPTIONS,
  buildSettingsBackupSnapshot,
  formatStorageBytes,
  inspectStoragePersistence,
  loadLastScreenLocal,
  loadNotifPrefsDraft,
  parseSettingsBackupSnapshot,
  requestPersistentStorage,
  saveLastScreenLocal,
  saveNotifPrefsDraft,
  type PWAStartupScreenMode,
  type StoragePersistenceInfo,
} from '../../lib/pwa/appPrefs';
import { useAppPrefs } from '../../hooks/useAppPrefs';
import { useDisplayPrefs } from '../../hooks/useDisplayPrefs';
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

export function PWASettingsCard({
  lang = 'vi',
  consentDraft = null,
  onRestoreLang,
  onRestoreConsent,
}: {
  lang?: Language;
  consentDraft?: Omit<UserConsent, 'updatedAt'> | null;
  onRestoreLang?: (next: Language) => void;
  onRestoreConsent?: (next: Omit<UserConsent, 'updatedAt'>) => void;
}) {
  const isVi = lang === 'vi';
  const online = useOnlineStatus();
  const { isInstallable, isInstalled, platformInfo, install } = usePWAInstall();
  const { checking, needRefresh, supported, checkForUpdate, applyUpdate } = useSWUpdate();
  const { appPrefs, updateAppPrefs } = useAppPrefs();
  const { prefs: displayPrefs, updatePrefs: updateDisplayPrefs } = useDisplayPrefs();
  const [showGuide, setShowGuide] = useState(false);
  const [checkMsg, setCheckMsg] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [storageInfo, setStorageInfo] = useState<StoragePersistenceInfo | null>(null);
  const [requestingPersist, setRequestingPersist] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    void inspectStoragePersistence().then((info) => {
      if (active) setStorageInfo(info);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleRequestPersist = async () => {
    setRequestingPersist(true);
    try {
      const granted = await requestPersistentStorage();
      const updated = await inspectStoragePersistence();
      setStorageInfo(updated);
      setBackupMsg({
        text: granted
          ? isVi
            ? 'Đã bật bảo vệ lưu trữ bền vững — tùy chọn được khóa an toàn trên thiết bị.'
            : 'Persistent storage enabled — your options are protected on this device.'
          : isVi
            ? 'Đã sao lưu kép cục bộ (localStorage + IndexedDB). Trình duyệt sẽ tự cấp thêm quyền bảo vệ khi bạn cài PWA.'
            : 'Dual-layer backup active (localStorage + IndexedDB). Browser grants OS lock automatically after install.',
        tone: 'ok',
      });
    } finally {
      setRequestingPersist(false);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckMsg(null);
    const result = await checkForUpdate();
    if (result === 'update-available') {
      setCheckMsg(isVi ? 'Đã phát hiện bản mới — nhấn Cập nhật ngay.' : 'Update available — tap Update now.');
    } else if (result === 'unsupported') {
      setCheckMsg(isVi ? 'Trình duyệt này chưa hỗ trợ Service Worker.' : 'Service Worker not supported here.');
    } else {
      setCheckMsg(
        appPrefs.autoCheckUpdates
          ? isVi
            ? 'Bạn đang dùng phiên bản mới nhất (tự kiểm tra ngầm mỗi 20 phút, không tự tải lại giữa phiên).'
            : 'You are on the latest version (auto-checks every 20 min, never reloads mid-session).'
          : isVi
            ? 'Bạn đang dùng phiên bản mới nhất.'
            : 'You are on the latest version.'
      );
    }
  };

  const handleExportSettings = () => {
    const snapshot = buildSettingsBackupSnapshot({
      lang,
      displayPrefs,
      appPrefs,
      lastScreen: loadLastScreenLocal(),
      consentDraft,
      notifPrefs: loadNotifPrefsDraft(),
    });
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'thien-menh-pwa-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg({
      text: isVi ? 'Đã xuất tệp sao lưu tùy chọn (không chứa mật khẩu hay token).' : 'Settings backup exported (zero secrets/tokens).',
      tone: 'ok',
    });
  };

  const handleImportSettings = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSettingsBackupSnapshot(text);
      if (!parsed) {
        setBackupMsg({
          text: isVi ? 'Tệp không hợp lệ. Vui lòng chọn đúng bản sao lưu của Thiên Mệnh AI.' : 'Invalid file. Please choose a Thiên Mệnh AI settings backup.',
          tone: 'err',
        });
        return;
      }
      updateAppPrefs(parsed.appPrefs);
      updateDisplayPrefs(parsed.displayPrefs);
      if (parsed.lastScreen) saveLastScreenLocal(parsed.lastScreen);
      if (parsed.notifPrefs) {
        saveNotifPrefsDraft(parsed.notifPrefs, {
          updatedAt: new Date().toISOString(),
          dirty: true,
        });
      }
      if (onRestoreLang) onRestoreLang(parsed.lang);
      if (parsed.consentDraft && onRestoreConsent) onRestoreConsent(parsed.consentDraft);
      setBackupMsg({
        text: isVi ? 'Đã khôi phục toàn bộ tùy chọn hiển thị, thông báo và PWA.' : 'All display, notification, and PWA preferences restored.',
        tone: 'ok',
      });
    } catch {
      setBackupMsg({
        text: isVi ? 'Không thể đọc tệp sao lưu.' : 'Could not read backup file.',
        tone: 'err',
      });
    }
  };

  return (
    <div
      data-testid="pwa-settings-card"
      className="space-y-4 rounded-xl border border-[#D4AF37]/20 bg-[#070D1B]/85 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#E5C76B]">
            <AstrolabeCrestIcon className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#F5F2EA]">
              {isVi ? 'Ứng dụng PWA & Lưu trữ bền vững' : 'PWA App & Persistent Preferences'}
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

      {/* Persistent Storage Health Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F5F2EA]/10 bg-[#060913]/75 px-3 py-2 text-xs">
        <div className="flex items-center gap-2 text-slate-200">
          {storageInfo?.persisted ? (
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
          ) : (
            <HardDrive className="h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
          )}
          <div>
            <span className="font-medium text-[#F5F2EA]">
              {storageInfo?.persisted
                ? isVi ? 'Lưu trữ bền vững đã bật' : 'Persistent storage active'
                : isVi ? 'Lưu kép (localStorage + IndexedDB)' : 'Dual-layer vault active'}
            </span>
            {storageInfo?.usageBytes !== null && storageInfo?.usageBytes !== undefined && (
              <span className="ml-2 font-mono text-[10px] text-slate-400">
                {formatStorageBytes(storageInfo.usageBytes)}
              </span>
            )}
          </div>
        </div>
        {storageInfo?.supported && !storageInfo.persisted && (
          <button
            type="button"
            data-testid="pwa-request-persist-btn"
            disabled={requestingPersist}
            onClick={() => void handleRequestPersist()}
            className="min-h-[30px] rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/12 px-2.5 text-[11px] font-semibold text-[#F8E8B0] transition hover:bg-[#D4AF37]/22 disabled:opacity-60 cursor-pointer"
          >
            {requestingPersist
              ? isVi ? 'Đang bật…' : 'Enabling…'
              : isVi ? 'Khóa bảo vệ' : 'Protect storage'}
          </button>
        )}
      </div>

      {/* Startup Screen & Durable Behavior Preferences */}
      <div className="space-y-3 border-t border-[#F5F2EA]/10 pt-3">
        <label className="block space-y-1.5">
          <span className="block text-xs font-medium text-[#F5F2EA]">
            {isVi ? 'Màn hình khi mở lại ứng dụng PWA' : 'Screen on PWA reopen'}
          </span>
          <select
            data-testid="pwa-startup-select"
            value={appPrefs.startupScreen}
            onChange={(e) =>
              updateAppPrefs({ startupScreen: e.target.value as PWAStartupScreenMode })
            }
            className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-xs font-medium text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none cursor-pointer"
          >
            {STARTUP_SCREEN_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {isVi ? opt.labelVi : opt.labelEn}
              </option>
            ))}
          </select>
          <span className="block text-[11px] leading-relaxed text-slate-400">
            {(() => {
              const activeOpt = STARTUP_SCREEN_OPTIONS.find((o) => o.id === appPrefs.startupScreen);
              if (!activeOpt) return '';
              return isVi ? activeOpt.descVi : activeOpt.descEn;
            })()}
          </span>
        </label>

        <div className="grid gap-2">
          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 px-3.5 py-2 transition hover:border-[#D4AF37]/30">
            <div className="space-y-0.5">
              <span className="block text-xs font-medium text-[#F5F2EA]">
                {isVi ? 'Tự kiểm tra cập nhật ngầm' : 'Auto-check for updates'}
              </span>
              <span className="block text-[11px] text-slate-400">
                {isVi
                  ? 'Chỉ báo khi có bản mới, không bao giờ tự tải lại giữa chừng'
                  : 'Notify only — never reloads while you are using the app'}
              </span>
            </div>
            <input
              type="checkbox"
              data-testid="pwa-autoupdate-toggle"
              checked={appPrefs.autoCheckUpdates}
              onChange={(e) => updateAppPrefs({ autoCheckUpdates: e.target.checked })}
              className="h-4 w-4 shrink-0 accent-[#D4AF37] cursor-pointer"
            />
          </label>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 px-3.5 py-2 transition hover:border-[#D4AF37]/30">
            <div className="space-y-0.5">
              <span className="block text-xs font-medium text-[#F5F2EA]">
                {isVi ? 'Phản hồi rung xúc giác' : 'Haptic feedback'}
              </span>
              <span className="block text-[11px] text-slate-400">
                {isVi
                  ? 'Rung nhẹ khi xoay la bàn qua các hướng chính'
                  : 'Subtle tick across cardinal compass points'}
              </span>
            </div>
            <input
              type="checkbox"
              data-testid="pwa-haptics-toggle"
              checked={appPrefs.hapticsEnabled}
              onChange={(e) => updateAppPrefs({ hapticsEnabled: e.target.checked })}
              className="h-4 w-4 shrink-0 accent-[#D4AF37] cursor-pointer"
            />
          </label>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 px-3.5 py-2 transition hover:border-[#D4AF37]/30">
            <div className="space-y-0.5">
              <span className="block text-xs font-medium text-[#F5F2EA]">
                {isVi ? 'Giữ màn hình sáng khi đo / thiền' : 'Keep screen awake during sessions'}
              </span>
              <span className="block text-[11px] text-slate-400">
                {isVi
                  ? 'Hữu ích cho La bàn, Nhịp tim quang học và Tĩnh tâm'
                  : 'Helpful for Compass, Pulse Check, and Sanctuary'}
              </span>
            </div>
            <input
              type="checkbox"
              data-testid="pwa-wakelock-toggle"
              checked={appPrefs.keepScreenAwake}
              onChange={(e) => updateAppPrefs({ keepScreenAwake: e.target.checked })}
              className="h-4 w-4 shrink-0 accent-[#D4AF37] cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Install & Update Actions */}
      <div className="flex flex-wrap items-center gap-2 border-t border-[#F5F2EA]/10 pt-3">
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

      {/* Portable Preferences Backup / Restore */}
      <div className="flex flex-wrap items-center gap-2 border-t border-[#F5F2EA]/10 pt-3">
        <button
          type="button"
          data-testid="pwa-export-prefs-btn"
          onClick={handleExportSettings}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/65 px-3 text-[11px] font-medium text-slate-200 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isVi ? 'Sao lưu tùy chọn' : 'Export settings'}</span>
        </button>
        <button
          type="button"
          data-testid="pwa-import-prefs-btn"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F5F2EA]/12 bg-[#060913]/65 px-3 text-[11px] font-medium text-slate-200 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isVi ? 'Khôi phục từ tệp' : 'Restore backup'}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void handleImportSettings(e)}
        />
      </div>

      <p className="text-[11px] leading-relaxed text-slate-400">
        {isVi
          ? 'Mọi tùy chọn được tự động giữ nguyên khi bạn đóng hoặc mở lại ứng dụng.'
          : 'All preferences stay intact automatically whenever you close and reopen the app.'}
      </p>

      {checkMsg && <p className="text-xs leading-relaxed text-[#E5C76B]/90">{checkMsg}</p>}
      {backupMsg && (
        <p
          className={`text-xs leading-relaxed ${
            backupMsg.tone === 'ok' ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {backupMsg.text}
        </p>
      )}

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
