import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  EyeOff,
  Lock,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { CouncilConclaveIcon } from '../ui/BrandMarks';
import type { Language, UserAccount } from '../../lib/types';
import {
  detectInAppBrowser,
  extractGoogleAuthErrorInfo,
  isTopLevelWindow,
  signInWithGooglePopup,
  startGoogleRedirectSignIn,
  type GoogleAuthErrorInfo,
} from '../../lib/auth/googleAuth';
import { CosmicImage } from '../ui/Primitives';
import { GoogleSignInButton } from '../ui/GoogleBrand';
import { StarfieldCanvas } from '../ui/SmartEffects';
import { SacredMandala } from '../ui/SacredEffects';
import { InAppBrowserMockToolbar, openInAppBrowserGuide } from '../ui/InAppBrowserGuide';
import { detectInAppBrowserInfo, type InAppBrowserInfo } from '../../lib/pwa/pwaCore';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';

export function AuthScreen({
  lang,
  onSelectLang,
  onBack,
  onAuthenticated,
  onStartGuest,
  onOpenLegal,
}: {
  lang: Language;
  onSelectLang?: (next: Language) => void;
  onBack: () => void;
  onAuthenticated: (user: UserAccount, token: string) => void;
  onStartGuest: () => void;
  onOpenLegal: (tab?: 'terms' | 'privacy' | 'donation') => void;
}) {
  const isVi = lang === 'vi';
  const [googleLoading, setGoogleLoading] = useState(false);
  const [redirectLoading, setRedirectLoading] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [googleErrorInfo, setGoogleErrorInfo] = useState<GoogleAuthErrorInfo | null>(null);
  const [statusNote, setStatusNote] = useState('');
  const [copiedKey, setCopiedKey] = useState<'domain' | 'url' | null>(null);
  const [inAppName, setInAppName] = useState<string | null>(null);
  const [inAppInfo, setInAppInfo] = useState<InAppBrowserInfo | null>(null);
  const [topLevel, setTopLevel] = useState(true);

  useEffect(() => {
    setInAppName(detectInAppBrowser());
    if (typeof navigator !== 'undefined') {
      setInAppInfo(detectInAppBrowserInfo(navigator.userAgent || '', navigator.maxTouchPoints || 0));
    }
    setTopLevel(isTopLevelWindow());
  }, []);

  const copyText = async (text: string, key: 'domain' | 'url') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // Fallback selection-free copy hint
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleErrorInfo(null);
    setStatusNote(
      isVi ? 'Đang mở cửa sổ chọn tài khoản Google…' : 'Opening Google account selector…'
    );
    setGoogleLoading(true);
    try {
      const { idToken } = await signInWithGooglePopup(lang);
      setStatusNote(
        isVi ? 'Đang xác minh danh tính an toàn với máy chủ…' : 'Verifying identity securely…'
      );
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.user || !data?.token) {
        setError(
          data?.message ||
            (isVi
              ? `Không thể xác minh tài khoản Google (HTTP ${res.status}).`
              : `Unable to verify Google account (HTTP ${res.status}).`)
        );
        setStatusNote('');
        return;
      }
      setStatusNote('');
      onAuthenticated(data.user, data.token);
    } catch (err) {
      setStatusNote('');
      const info = extractGoogleAuthErrorInfo(err, lang);
      setGoogleErrorInfo(info);
      setError(info.message);
      if (info.isInAppBrowser) {
        openInAppBrowserGuide('google-auth');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleRedirect = async () => {
    setError('');
    setGoogleErrorInfo(null);
    setRedirectLoading(true);
    setStatusNote(
      isVi ? 'Đang chuyển tới trang đăng nhập chính thức của Google…' : 'Redirecting to Google sign-in…'
    );
    try {
      await startGoogleRedirectSignIn(lang);
    } catch (err) {
      setRedirectLoading(false);
      setStatusNote('');
      const info = extractGoogleAuthErrorInfo(err, lang);
      setGoogleErrorInfo(info);
      setError(info.message);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setGoogleErrorInfo(null);
    setStatusNote('');
    if (mode === 'register' && !consentAccepted) {
      setError(
        isVi
          ? 'Vui lòng đánh dấu đồng ý Chính sách bảo vệ dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP) để tạo tài khoản.'
          : 'Please accept the Privacy Policy to create an account.'
      );
      return;
    }
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { email, password }
          : { fullName, email, password, consentAccepted: true };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.user || !data?.token) {
        setError(
          data?.message ||
            (isVi ? 'Không thể xác thực tài khoản.' : 'Authentication failed.')
        );
        return;
      }
      onAuthenticated(data.user, data.token);
    } catch {
      setError(
        isVi ? 'Không kết nối được tới máy chủ.' : 'Unable to reach server.'
      );
    } finally {
      setLoading(false);
    }
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : 'https://thienmenhai.vercel.app/';
  const busyGoogle = googleLoading || redirectLoading;

  return (
    <div className="sacred-sky-canvas relative flex min-h-dvh w-full flex-col items-center justify-start overflow-x-clip px-3.5 py-4 sm:justify-center sm:px-6 sm:py-8 lg:px-8">
      {/* Ambient subtle cosmic gold glow & starfield */}
      <StarfieldCanvas className="pointer-events-none fixed inset-0 h-full w-full opacity-55" density={28} />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-28 left-1/2 h-[420px] w-[140vw] max-w-[860px] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgba(212,175,55,0.12),transparent_68%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-32 right-0 h-[360px] w-[100vw] max-w-[600px] bg-[radial-gradient(ellipse_at_center,rgba(109,92,166,0.12),transparent_68%)]"
      />

      <div className="relative z-10 w-full max-w-5xl min-w-0 pb-10 sm:pb-0">
        <div className="mb-3 flex items-center justify-between gap-3 sm:mb-5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-1 text-xs font-medium text-slate-300 transition hover:text-[#E5C76B] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{isVi ? 'Quay lại trang chủ' : 'Back to home'}</span>
          </button>
          {onSelectLang && (
            <LanguageSwitcher lang={lang} onSelectLang={onSelectLang} variant="header" popoverAlign="right" />
          )}
        </div>

        <div className="panel-luxury grid w-full min-w-0 overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020]/92 shadow-[0_24px_80px_rgba(0,0,0,0.62)] backdrop-blur-md sm:rounded-3xl lg:grid-cols-12">
          {/* Left Editorial Identity Panel (Desktop) */}
          <div className="relative hidden flex-col justify-between overflow-hidden border-r border-[#D4AF37]/15 bg-gradient-to-br from-[#0A1020] via-[#070C1A] to-[#060913] p-10 lg:col-span-6 lg:flex">
            <SacredMandala
              className="absolute -bottom-24 -right-24 h-[380px] w-[380px]"
              subtle
            />
            <div className="relative z-10 space-y-6">
              <div className="flex items-center gap-4">
                <CosmicImage
                  src="/src/assets/images/oracle_hexagram_emblem_1798168386195.jpg"
                  alt="Biểu tượng Thiên Mệnh AI"
                  className="h-14 w-14 shrink-0 rounded-2xl border border-[#D4AF37]/30"
                />
                <div>
                  <p className="font-display text-2xl font-semibold text-[#F5F2EA]">
                    Thiên Mệnh AI
                  </p>
                  <p className="text-[11px] tracking-wider text-[#E5C76B]">
                    OMNI DESTINY INTELLIGENCE · PROF.TOAN
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-4">
                <h2 className="font-display text-4xl font-semibold leading-[1.12] text-[#F5F2EA] text-balance">
                  {isVi
                    ? 'Đăng nhập một chạm. Không gian bản mệnh riêng tư tuyệt đối.'
                    : 'One-tap access. Strictly private destiny workspace.'}
                </h2>
                <p className="max-w-md text-sm leading-[1.7] text-slate-300">
                  {isVi
                    ? 'Công trình của Giáo Sư - Prof.TOAN — kết nối trực tiếp Gmail để đồng bộ hồ sơ sinh, khảo sát Big Five, Hội đồng 7 AI Agent và Sổ cái dự báo bất biến SHA-256.'
                    : 'Created by Prof.TOAN — connect your Google account to keep your birth chart, Big Five profile, 7-Agent AI Council, and immutable SHA-256 ledger strictly private.'}
                </p>
              </div>
            </div>

            <div className="relative z-10 space-y-4 border-t border-[#D4AF37]/15 pt-6">
              {[
                {
                  icon: <EyeOff className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />,
                  title: isVi ? 'Không đọc nội dung Gmail' : 'Zero inbox access',
                  desc: isVi
                    ? 'Chỉ xác thực địa chỉ email, tên hiển thị và ảnh đại diện cơ bản.'
                    : 'Only verifies email address, display name, and profile photo.',
                },
                {
                  icon: <ShieldCheck className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />,
                  title: isVi ? 'Xác minh danh tính phía máy chủ' : 'Server-verified identity',
                  desc: isVi
                    ? 'Hỗ trợ cả pop-up và toàn màn hình trên PWA, Chrome & Safari.'
                    : 'Supports both pop-up and full-screen redirect on PWA, Chrome & Safari.',
                },
                {
                  icon: <CouncilConclaveIcon className="h-4 w-4 text-[#E5C76B]" />,
                  title: isVi ? 'Mở khóa Hội đồng 7 AI Agent' : 'Unlock Live 7-Agent AI Council',
                  desc: isVi
                    ? 'Chạy phân tích chuyên sâu và lưu lịch sử kiểm chứng có sự đồng ý của bạn.'
                    : 'Run multi-agent analyses and store verification history with consent.',
                },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/20 bg-[#D4AF37]/10">
                    {item.icon}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#F5F2EA]">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Auth Action Panel */}
          <div className="flex w-full min-w-0 flex-col justify-center p-4 sm:p-10 lg:col-span-6">
            {/* Compact Brand Header on Mobile */}
            <div className="mb-4 flex min-w-0 items-center gap-3 border-b border-[#D4AF37]/15 pb-3.5 lg:hidden">
              <CosmicImage
                src="/src/assets/images/oracle_hexagram_emblem_1798168386195.jpg"
                alt="Biểu tượng Thiên Mệnh AI"
                className="h-11 w-11 shrink-0 rounded-xl border border-[#D4AF37]/35 shadow-[0_0_20px_rgba(212,175,55,0.2)]"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[22px] font-semibold leading-tight text-[#F5F2EA]">
                  Thiên Mệnh AI
                </p>
                <p className="truncate text-[10px] font-medium tracking-[0.12em] uppercase text-[#E5C76B]">
                  Omni Destiny · Prof.TOAN
                </p>
              </div>
            </div>

            <div className="space-y-1 min-w-0">
              <h1 className="font-display text-[28px] font-semibold leading-tight text-[#F5F2EA] sm:text-4xl">
                {isVi ? 'Chào mừng trở lại' : 'Welcome back'}
              </h1>
              <p className="text-[13px] leading-relaxed text-slate-300/90 sm:text-sm text-balance">
                {isVi
                  ? 'Chọn Gmail để mở không gian phân tích riêng tư của bạn.'
                  : 'Choose your Google account to enter your private workspace.'}
              </p>
            </div>

            {/* Proactive In-App Browser Guidance (TikTok, Zalo, Facebook, Instagram) */}
            {inAppName && (
              <div
                role="note"
                className="mt-4 space-y-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 p-3.5 text-xs leading-relaxed text-[#F8E8B0]"
              >
                <div className="flex items-start gap-2">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />
                  <p>
                    {isVi
                      ? `Bạn đang mở từ ${inAppName}. Google chặn đăng nhập Gmail tại đây — chạm dấu ${inAppInfo?.menuSymbol ?? '•••'} góc trên phải để mở bằng ${inAppInfo?.targetBrowser ?? 'Chrome / Safari'}.`
                      : `You are inside ${inAppName}'s in-app browser. Google blocks sign-in here — tap ${inAppInfo?.menuSymbol ?? '•••'} top-right to open in ${inAppInfo?.targetBrowser ?? 'Chrome or Safari'}.`}
                  </p>
                </div>
                {inAppInfo && <InAppBrowserMockToolbar info={inAppInfo} lang={lang} />}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openInAppBrowserGuide('google-auth')}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 text-[11px] font-bold text-[#060913] transition hover:bg-[#E5C76B] whitespace-nowrap cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {isVi
                        ? `Hướng dẫn chạm ${inAppInfo?.menuSymbol ?? '•••'}`
                        : `Show ${inAppInfo?.menuSymbol ?? '•••'} guide`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(currentUrl, 'url')}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#060913]/60 px-3 text-[11px] font-semibold text-[#F8E8B0] hover:bg-[#060913]/90 whitespace-nowrap cursor-pointer"
                  >
                    {copiedKey === 'url' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {copiedKey === 'url'
                        ? isVi ? 'Đã chép' : 'Copied'
                        : isVi ? 'Sao chép link' : 'Copy link'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Primary Hero Action: Direct Google / Gmail Sign-In */}
            <div className="mt-5 w-full min-w-0 space-y-2.5">
              <GoogleSignInButton
                size="lg"
                loading={busyGoogle}
                label={
                  isVi
                    ? 'Tiếp tục với Google (Gmail)'
                    : 'Continue with Google (Gmail)'
                }
                loadingLabel={
                  redirectLoading
                    ? isVi ? 'Đang chuyển sang Google…' : 'Redirecting to Google…'
                    : isVi ? 'Đang xác thực với Google…' : 'Authenticating with Google…'
                }
                onClick={handleGoogleSignIn}
              />

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[11px] leading-snug text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span>
                    {isVi
                      ? 'Chỉ xác thực email & tên · Không đọc hộp thư'
                      : 'Email & name only · Zero inbox access'}
                  </span>
                </span>
              </div>

              {topLevel && !googleErrorInfo?.isUnauthorizedDomain && (
                <div className="pt-0.5 text-center">
                  <button
                    type="button"
                    disabled={busyGoogle}
                    onClick={handleGoogleRedirect}
                    className="text-[11px] font-medium text-slate-400 underline decoration-slate-600 underline-offset-4 transition hover:text-[#E5C76B] hover:decoration-[#E5C76B] disabled:opacity-50 cursor-pointer"
                  >
                    {isVi
                      ? 'Cửa sổ pop-up không mở? Đăng nhập toàn màn hình (PWA / Mobile)'
                      : 'Pop-up blocked? Use full-screen sign-in (PWA / Mobile)'}
                  </button>
                </div>
              )}
            </div>

            {statusNote && !error && (
              <p
                role="status"
                className="mt-3.5 rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs text-[#E5C76B]"
              >
                {statusNote}
              </p>
            )}

            {/* Specialized Domain Authorization Assistant (for https://thienmenhai.vercel.app/) */}
            {error && googleErrorInfo?.isUnauthorizedDomain && (
              <div
                role="alert"
                className="mt-3.5 space-y-3 rounded-2xl border border-[#D4AF37]/40 bg-[#120F0A]/90 p-3.5 text-xs leading-relaxed text-[#F5F2EA]"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-[#F8E8B0]">
                    {isVi
                      ? 'Cần cấp phép tên miền trong Firebase (10 giây)'
                      : 'Domain authorization needed in Firebase (10s)'}
                  </p>
                  <p className="text-[11.5px] text-slate-300">
                    {googleErrorInfo.message}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 px-3 py-2">
                  <code className="truncate font-mono text-[12px] font-medium text-[#E5C76B]">
                    {googleErrorInfo.hostname || 'thienmenhai.vercel.app'}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(googleErrorInfo.hostname || 'thienmenhai.vercel.app', 'domain')}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 text-[11px] font-semibold text-[#F8E8B0] hover:bg-[#D4AF37]/20 cursor-pointer"
                  >
                    {copiedKey === 'domain' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedKey === 'domain' ? (isVi ? 'Đã chép' : 'Copied') : (isVi ? 'Sao chép' : 'Copy')}</span>
                  </button>
                </div>

                <ol className="list-decimal space-y-1 pl-4 text-[11.5px] text-slate-300">
                  <li>
                    {isVi
                      ? 'Mở Firebase Console → Authentication → Settings → Authorized domains.'
                      : 'Open Firebase Console → Authentication → Settings → Authorized domains.'}
                  </li>
                  <li>
                    {isVi
                      ? 'Nhấn Add domain, dán tên miền phía trên rồi lưu lại.'
                      : 'Click Add domain, paste the domain above, and save.'}
                  </li>
                </ol>

                <div className="flex flex-wrap gap-2 pt-0.5">
                  <a
                    href={googleErrorInfo.authorizedDomainsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#D4AF37] px-3.5 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B]"
                  >
                    <span>{isVi ? 'Mở Firebase Console' : 'Open Firebase Console'}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={busyGoogle}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#F5F2EA]/20 px-3.5 text-xs font-medium text-[#F5F2EA] hover:border-[#D4AF37]/45 disabled:opacity-50 cursor-pointer"
                  >
                    {isVi ? 'Kiểm tra lại' : 'Retry'}
                  </button>
                </div>
              </div>
            )}

            {/* Standard Error Card (with Smart Full-Screen Redirect Fallback & Real Error Code) */}
            {error && !googleErrorInfo?.isUnauthorizedDomain && (
              <div
                role="alert"
                className="mt-3.5 space-y-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3.5 text-xs text-rose-100"
              >
                <p className="leading-relaxed">{error}</p>
                {googleErrorInfo?.code && googleErrorInfo.code !== 'unknown' && (
                  <p className="font-mono text-[10.5px] text-rose-300/80">
                    {isVi ? `Mã chẩn đoán: ${googleErrorInfo.code}` : `Diagnostic code: ${googleErrorInfo.code}`}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                  {googleErrorInfo?.shouldOfferRedirectFallback && topLevel && (
                    <button
                      type="button"
                      onClick={handleGoogleRedirect}
                      disabled={busyGoogle}
                      className="min-h-[38px] rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] disabled:opacity-50 cursor-pointer"
                    >
                      {isVi ? 'Đăng nhập toàn màn hình (Khuyên dùng trên điện thoại)' : 'Full-screen sign-in (Recommended on mobile)'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={busyGoogle}
                    className="min-h-[38px] px-1 text-xs font-semibold text-[#E5C76B] underline underline-offset-4 hover:text-[#F5F2EA] disabled:opacity-50 cursor-pointer"
                  >
                    {isVi ? 'Thử đăng nhập pop-up lại' : 'Retry pop-up'}
                  </button>
                </div>
                {googleErrorInfo?.isSamsungInternet && (
                  <p className="border-t border-rose-400/20 pt-2 text-[11px] leading-relaxed text-amber-200/90">
                    {isVi
                      ? 'Mẹo cho Samsung Internet: chạm nút Đăng nhập toàn màn hình phía trên, hoặc mở trang bằng Google Chrome để đăng nhập Gmail ổn định nhất.'
                      : 'Tip for Samsung Internet: tap Full-screen sign-in above, or open in Google Chrome for the smoothest Gmail sign-in.'}
                  </p>
                )}
              </div>
            )}

            {/* Quick Mobile Trust Signals */}
            <div className="mt-4 grid w-full min-w-0 grid-cols-3 border-y border-[#F5F2EA]/10 py-3 text-center lg:hidden">
              <div className="min-w-0 px-1">
                <p className="text-[11px] font-semibold leading-tight text-[#F5F2EA]">
                  {isVi ? 'An toàn' : 'Secure'}
                </p>
                <p className="mt-0.5 text-[10px] leading-tight text-slate-400">
                  {isVi ? '1 chạm Gmail' : '1-tap sign-in'}
                </p>
              </div>
              <div className="min-w-0 border-x border-[#F5F2EA]/10 px-1">
                <p className="text-[11px] font-semibold leading-tight text-[#F5F2EA]">
                  {isVi ? 'Riêng tư' : 'Private'}
                </p>
                <p className="mt-0.5 text-[10px] leading-tight text-slate-400">
                  {isVi ? 'Không đọc mail' : 'No mail read'}
                </p>
              </div>
              <div className="min-w-0 px-1">
                <p className="text-[11px] font-semibold leading-tight text-[#F5F2EA]">
                  {isVi ? 'Minh bạch' : 'Clear'}
                </p>
                <p className="mt-0.5 text-[10px] leading-tight text-slate-400">
                  {isVi ? 'Xóa dễ dàng' : 'Delete anytime'}
                </p>
              </div>
            </div>

            {/* Secondary Option: Collapsible Email & Password */}
            <div className="mt-4 space-y-3.5">
              <button
                type="button"
                onClick={() => {
                  setShowEmailForm((v) => !v);
                  setError('');
                  setGoogleErrorInfo(null);
                }}
                className="flex min-h-[44px] w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/65 px-3.5 py-2.5 text-left text-[12.5px] font-medium leading-snug text-slate-200 transition hover:border-[#D4AF37]/35 hover:text-[#F5F2EA] cursor-pointer"
              >
                <span className="min-w-0">
                  {isVi
                    ? 'Hoặc dùng Email & Mật khẩu'
                    : 'Or use Email & Password'}
                </span>
                {showEmailForm ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
              </button>

              {showEmailForm && (
                <div className="space-y-4 rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/70 p-4">
                  <div
                    role="tablist"
                    aria-label={isVi ? 'Chế độ tài khoản' : 'Account mode'}
                    className="grid grid-cols-2 gap-1 rounded-xl border border-[#D4AF37]/15 bg-[#0A1020] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'login'}
                      onClick={() => {
                        setMode('login');
                        setError('');
                      }}
                      className={`seg-tab min-h-[40px] rounded-lg cursor-pointer ${
                        mode === 'login'
                          ? 'seg-tab-active'
                          : 'text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F8E8B0]'
                      }`}
                    >
                      {isVi ? 'Đăng nhập' : 'Sign In'}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'register'}
                      onClick={() => {
                        setMode('register');
                        setError('');
                      }}
                      className={`seg-tab min-h-[40px] rounded-lg cursor-pointer ${
                        mode === 'register'
                          ? 'seg-tab-active'
                          : 'text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F8E8B0]'
                      }`}
                    >
                      {isVi ? 'Đăng ký' : 'Register'}
                    </button>
                  </div>

                  <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                    {mode === 'register' && (
                      <div>
                        <label
                          htmlFor="auth-fullname"
                          className="mb-1.5 block text-xs font-medium text-slate-300"
                        >
                          {isVi ? 'Họ và tên' : 'Full name'}
                        </label>
                        <input
                          id="auth-fullname"
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={isVi ? 'Nhập họ và tên của bạn' : 'Enter your full name'}
                          className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="auth-email"
                        className="mb-1.5 block text-xs font-medium text-slate-300"
                      >
                        Email
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="ban@example.com"
                        className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="auth-password"
                        className="mb-1.5 block text-xs font-medium text-slate-300"
                      >
                        {isVi ? 'Mật khẩu (tối thiểu 8 ký tự)' : 'Password (min 8 chars)'}
                      </label>
                      <input
                        id="auth-password"
                        type="password"
                        required
                        minLength={mode === 'register' ? 8 : 1}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
                      />
                    </div>

                    {mode === 'register' && (
                      <label className="flex items-start gap-2.5 text-[11px] leading-relaxed text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={consentAccepted}
                          onChange={(e) => setConsentAccepted(e.target.checked)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[#D4AF37]"
                        />
                        <span>
                          {isVi ? 'Tôi đồng ý xử lý dữ liệu cá nhân theo ' : 'I consent to data processing under the '}
                          <button
                            type="button"
                            onClick={() => onOpenLegal('privacy')}
                            className="font-medium text-[#E5C76B] underline underline-offset-2 cursor-pointer"
                          >
                            {isVi ? 'Nghị định 13/2023/NĐ-CP' : 'Privacy Policy'}
                          </button>
                          {isVi ? ' và ' : ' and '}
                          <button
                            type="button"
                            onClick={() => onOpenLegal('terms')}
                            className="font-medium text-[#E5C76B] underline underline-offset-2 cursor-pointer"
                          >
                            {isVi ? 'Điều khoản sử dụng' : 'Terms'}
                          </button>
                          .
                        </span>
                      </label>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] disabled:opacity-60 cursor-pointer"
                    >
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {loading
                          ? isVi
                            ? 'Đang xử lý…'
                            : 'Submitting…'
                          : mode === 'login'
                          ? isVi
                            ? 'Đăng nhập an toàn'
                            : 'Sign In Securely'
                          : isVi
                          ? 'Tạo tài khoản mới'
                          : 'Create Account'}
                      </span>
                    </button>
                  </form>
                </div>
              )}
            </div>

            <div className="my-4 flex items-center gap-3 text-xs text-slate-500">
              <div className="h-px flex-1 bg-[#F5F2EA]/10" />
              <span>{isVi ? 'hoặc tiếp tục nhanh' : 'or continue'}</span>
              <div className="h-px flex-1 bg-[#F5F2EA]/10" />
            </div>

            <button
              type="button"
              onClick={onStartGuest}
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/[0.04] px-3.5 py-2.5 text-center text-xs font-medium leading-snug text-[#E5C76B] transition hover:bg-[#D4AF37]/10 active:scale-[0.985] cursor-pointer"
            >
              {isVi
                ? 'Vào không gian tạm (tự nhập dữ liệu)'
                : 'Continue as guest (local only)'}
            </button>

            <p className="mt-3.5 px-1 text-center text-[11px] leading-relaxed text-slate-400/90 text-balance">
              {isVi ? 'Tuân thủ Nghị định 13/2023/NĐ-CP & 147/2024/NĐ-CP. ' : 'Privacy-first design. '}
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="text-[#E5C76B] underline underline-offset-2 cursor-pointer"
              >
                {isVi ? 'Xem chính sách' : 'View policy'}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
