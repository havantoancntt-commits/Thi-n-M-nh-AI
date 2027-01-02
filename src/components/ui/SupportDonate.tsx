import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Heart,
  Landmark,
  QrCode,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { Language } from '../../lib/types';
import {
  DEFAULT_DONATED_SNOOZE_DAYS,
  DONATE_INFO,
  DONATE_TIERS,
  SUPPORT_COST_CATEGORIES,
  buildVietQrUrl,
  findDonateTier,
  formatFullTransferSummary,
  formatVnd,
  sanitizeAmountVnd,
  sanitizeTransferMemo,
  saveSupportSnoozeDays,
  type DonateChannel,
} from '../../lib/support/donateConfig';
import {
  SETTINGS_VAULT_RESTORED_EVENT,
  loadSupportPrefs,
  saveSupportPrefs,
} from '../../lib/pwa/appPrefs';
import type { LegalTab } from './LegalModal';

export { DONATE_INFO };

function CopyButton({
  value,
  label,
  lang,
  fullText,
}: {
  value: string;
  label: string;
  lang: Language;
  fullText?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`${lang === 'vi' ? 'Sao chép' : 'Copy'} ${label}`}
      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition cursor-pointer ${
        copied
          ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-300'
          : 'border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#E5C76B] hover:border-[#D4AF37]/60 hover:bg-[#D4AF37]/20'
      }`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{lang === 'vi' ? 'Đã chép' : 'Copied'}</span>
        </>
      ) : (
        <>
          {fullText ? (
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{fullText ?? (lang === 'vi' ? 'Sao chép' : 'Copy')}</span>
        </>
      )}
    </button>
  );
}

export function SupportPanel({
  lang,
  contextMemo = DONATE_INFO.transferMemo,
  onOpenLegal,
}: {
  lang: Language;
  contextMemo?: string;
  onOpenLegal?: (tab: LegalTab) => void;
}) {
  const isVi = lang === 'vi';
  const [channel, setChannel] = useState<DonateChannel>(() => loadSupportPrefs().channel);
  const [selectedPreset, setSelectedPreset] = useState<number>(() => loadSupportPrefs().selectedPreset);
  const [customAmount, setCustomAmount] = useState<string>(() => loadSupportPrefs().customAmount);
  const [senderNote, setSenderNote] = useState<string>(() => loadSupportPrefs().senderNote);
  const [qrFailed, setQrFailed] = useState(false);
  const [savingQr, setSavingQr] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string>('');
  const [thanked, setThanked] = useState(false);

  useEffect(() => {
    const onVaultRestored = () => {
      const saved = loadSupportPrefs();
      setChannel(saved.channel);
      setSelectedPreset(saved.selectedPreset);
      setCustomAmount(saved.customAmount);
      setSenderNote(saved.senderNote);
    };
    window.addEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
    return () => window.removeEventListener(SETTINGS_VAULT_RESTORED_EVENT, onVaultRestored);
  }, []);

  const numericCustom = sanitizeAmountVnd(customAmount);
  const effectiveAmount = customAmount.trim() !== '' ? numericCustom : selectedPreset;
  const activeTier = findDonateTier(effectiveAmount);
  const effectiveMemo = sanitizeTransferMemo(contextMemo, senderNote);
  const qrUrl = buildVietQrUrl({ amount: effectiveAmount, memo: contextMemo, optionalNote: senderNote });
  const fullSummary = formatFullTransferSummary({
    channel,
    amount: effectiveAmount,
    memo: effectiveMemo,
    lang,
  });

  useEffect(() => {
    setQrFailed(false);
    setDownloadNote('');
  }, [qrUrl]);

  const handleDownloadQr = async () => {
    setSavingQr(true);
    setDownloadNote('');
    try {
      const res = await fetch(qrUrl, { mode: 'cors' });
      if (!res.ok) throw new Error('QR fetch failed');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `vietqr-thien-menh-ai-${effectiveAmount || 'custom'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objectUrl);
      setDownloadNote(isVi ? 'Đã tải ảnh VietQR — mở app ngân hàng và chọn ảnh để quét.' : 'QR saved — open your bank app and scan from gallery.');
    } catch {
      setDownloadNote(
        isVi
          ? 'Trình duyệt hạn chế tải trực tiếp — bạn có thể nhấn giữ ảnh QR để lưu hoặc sao chép STK.'
          : 'Direct save blocked — press and hold the QR image to save, or copy the account number.'
      );
    } finally {
      setSavingQr(false);
    }
  };

  const handleMarkSupported = () => {
    saveSupportSnoozeDays('global', DEFAULT_DONATED_SNOOZE_DAYS);
    saveSupportSnoozeDays('physio-gratitude-card', DEFAULT_DONATED_SNOOZE_DAYS);
    saveSupportSnoozeDays('palm-gratitude-card', DEFAULT_DONATED_SNOOZE_DAYS);
    saveSupportSnoozeDays('iching-gratitude-card', DEFAULT_DONATED_SNOOZE_DAYS);
    saveSupportSnoozeDays('sanctuary-gratitude-card', DEFAULT_DONATED_SNOOZE_DAYS);
    setThanked(true);
  };

  if (thanked) {
    return (
      <div className="space-y-4 rounded-2xl border border-emerald-400/30 bg-emerald-950/20 p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="font-display text-2xl font-semibold text-[#F5F2EA]">
          {isVi ? 'Cảm ơn bạn đã đồng hành!' : 'Thank you for supporting open research!'}
        </h3>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-300">
          {isVi
            ? 'Mọi đóng góp tự nguyện giúp Thiên Mệnh AI duy trì máy chủ, giữ trọn 35 module miễn phí và không quảng cáo. Gợi ý ủng hộ sẽ tự động tạm ẩn trên thiết bị này trong 30 ngày.'
            : 'Your voluntary support helps keep all 35 modules free and ad-free. Support reminders are paused on this device for 30 days.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setThanked(false)}
            className="min-h-[38px] rounded-xl border border-[#F5F2EA]/15 bg-[#060913]/70 px-4 text-xs font-medium text-slate-200 transition hover:border-[#D4AF37]/40 cursor-pointer"
          >
            {isVi ? 'Xem lại thông tin chuyển khoản' : 'View transfer details'}
          </button>
          {onOpenLegal && (
            <button
              type="button"
              onClick={() => onOpenLegal('donation')}
              className="text-xs text-[#E5C76B] underline underline-offset-4 cursor-pointer"
            >
              {isVi ? 'Chính sách minh bạch & hoàn nhầm' : 'Transparency policy'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Intro */}
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[#E5C76B]">
          <Heart className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
          <span>{isVi ? 'Hạ tầng mở · Không quảng cáo · Không bán dữ liệu' : 'Open Hosting · Ad-Free · Zero Data Sales'}</span>
        </div>
        <h3 className="font-display text-2xl font-semibold text-[#F5F2EA] sm:text-3xl">
          {isVi ? 'Ủng hộ phát triển Thiên Mệnh AI' : 'Support Thiên Mệnh AI'}
        </h3>
        <p className="text-xs leading-relaxed text-slate-300">
          {isVi
            ? 'Toàn bộ 35 tính năng đều mở miễn phí cho cộng đồng. Đóng góp tự nguyện của bạn giúp chi trả trực tiếp máy chủ, API tính toán AI và nghiên cứu thuật toán minh bạch.'
            : 'All 35 modules remain open and free. Voluntary contributions help sustain hosting, compute APIs, and transparent research.'}
        </p>
      </div>

      {/* 3 Transparent Cost Allocation Buckets (zero fabricated VND numbers) */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        {SUPPORT_COST_CATEGORIES.map((c) => (
          <div
            key={c.titleEn}
            className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3"
          >
            <p className="text-xs font-semibold text-[#F8E8B0]">
              {isVi ? c.titleVi : c.titleEn}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {isVi ? c.descVi : c.descEn}
            </p>
          </div>
        ))}
      </div>

      {/* Payment Channel Tabs */}
      <div
        role="tablist"
        aria-label={isVi ? 'Kênh ủng hộ' : 'Support channel'}
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/85 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={channel === 'vcb'}
          onClick={() => {
            setChannel('vcb');
            saveSupportPrefs({ channel: 'vcb' });
          }}
          className={`seg-tab flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 cursor-pointer ${
            channel === 'vcb'
              ? 'seg-tab-active'
              : 'text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F8E8B0]'
          }`}
        >
          <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Vietcombank (VietQR)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={channel === 'zalopay'}
          onClick={() => {
            setChannel('zalopay');
            saveSupportPrefs({ channel: 'zalopay' });
          }}
          className={`seg-tab flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 cursor-pointer ${
            channel === 'zalopay'
              ? 'seg-tab-active'
              : 'text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F8E8B0]'
          }`}
        >
          <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">ZaloPay</span>
        </button>
      </div>

      {/* Amount Selection + Transparent Impact Line */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-medium tracking-[0.04em] text-slate-300">
            {isVi ? 'Chọn mức đóng góp tự nguyện (không bắt buộc)' : 'Optional voluntary contribution'}
          </p>
          {effectiveAmount > 0 && (
            <span className="font-mono text-xs font-semibold tabular-nums text-[#E5C76B]">
              {formatVnd(effectiveAmount)}
            </span>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {DONATE_TIERS.map((p) => {
            const isActive = customAmount.trim() === '' && selectedPreset === p.value;
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => {
                  setSelectedPreset(p.value);
                  setCustomAmount('');
                  saveSupportPrefs({ selectedPreset: p.value, customAmount: '' });
                }}
                className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 font-mono text-[11.5px] tabular-nums tracking-tight transition cursor-pointer ${
                  isActive
                    ? 'border-[#D4AF37] bg-[#D4AF37]/20 font-semibold text-[#F8E8B0] shadow-[0_0_16px_rgba(212,175,55,0.18)]'
                    : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-300 hover:border-[#D4AF37]/40'
                }`}
              >
                <span>{isVi ? p.labelVi : p.labelEn}</span>
                <span className="font-sans text-[10px] font-normal text-slate-400">
                  {isVi ? p.shortVi : p.shortEn}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] leading-relaxed text-[#E5C76B]/90">
          {isVi ? activeTier.impactVi : activeTier.impactEn}
        </p>

        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="text"
            inputMode="numeric"
            value={customAmount}
            onChange={(e) => {
              const next = e.target.value.replace(/[^\d]/g, '').slice(0, 9);
              setCustomAmount(next);
              saveSupportPrefs({ customAmount: next });
            }}
            placeholder={isVi ? 'Hoặc nhập số tiền VND khác (vd: 150000)' : 'Or enter custom VND amount'}
            aria-label={isVi ? 'Số tiền ủng hộ tùy chọn (VND)' : 'Custom amount (VND)'}
            className="min-h-[40px] rounded-xl border border-[#F5F2EA]/12 bg-[#060913] px-3.5 font-mono text-xs text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
          />
          <input
            type="text"
            value={senderNote}
            maxLength={24}
            onChange={(e) => {
              const next = e.target.value;
              setSenderNote(next);
              saveSupportPrefs({ senderNote: next });
            }}
            placeholder={isVi ? 'Tên / lời nhắn ngắn (không bắt buộc)' : 'Optional name or short note'}
            aria-label={isVi ? 'Lời nhắn chuyển khoản tùy chọn' : 'Optional transfer note'}
            className="min-h-[40px] rounded-xl border border-[#F5F2EA]/12 bg-[#060913] px-3.5 text-xs text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
          />
        </div>
      </div>

      {/* Channel Details */}
      {channel === 'vcb' ? (
        <div className="grid gap-5 rounded-2xl border border-[#D4AF37]/25 bg-[#060913]/75 p-4 sm:grid-cols-12 sm:p-5">
          <div className="flex flex-col items-center justify-center sm:col-span-5">
            {!qrFailed ? (
              <div className="overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-white p-2 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                <img
                  src={qrUrl}
                  alt={`Mã VietQR Vietcombank ${DONATE_INFO.accountNumber} - ${DONATE_INFO.accountName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setQrFailed(true)}
                  className="h-44 w-44 object-contain sm:h-48 sm:w-48"
                />
              </div>
            ) : (
              <div className="flex h-44 w-44 flex-col items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/35 bg-[#0A1020] p-4 text-center sm:h-48 sm:w-48">
                <QrCode className="h-10 w-10 text-[#E5C76B]/80" aria-hidden="true" />
                <p className="font-mono text-xs font-semibold text-[#F5F2EA]">
                  {DONATE_INFO.bankShort} · {DONATE_INFO.accountNumber}
                </p>
                <p className="text-[10px] leading-snug text-slate-400">
                  {isVi
                    ? 'Không tải được ảnh VietQR. Vui lòng sao chép số tài khoản bên cạnh.'
                    : 'VietQR unavailable offline. Please copy the account number.'}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => void handleDownloadQr()}
              disabled={savingQr || qrFailed}
              className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-[11px] font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {savingQr
                  ? isVi ? 'Đang lưu...' : 'Saving...'
                  : isVi ? 'Tải ảnh VietQR' : 'Save VietQR'}
              </span>
            </button>
            <p className="mt-1.5 text-center text-[10px] text-slate-400">
              {downloadNote || (isVi ? 'Quét bằng mọi app ngân hàng (Napas 24/7)' : 'Scan with any Vietnamese banking app')}
            </p>
          </div>

          <div className="flex flex-col justify-center space-y-2.5 sm:col-span-7">
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#0A1020]/90 p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                {isVi ? 'Ngân hàng' : 'Bank'}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#F5F2EA]">
                {DONATE_INFO.bankName} (VCB)
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/25 bg-[#0A1020]/90 p-3">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  {isVi ? 'Số tài khoản (STK)' : 'Account Number'}
                </p>
                <p className="mt-0.5 truncate font-mono text-base font-semibold tracking-wider text-[#E5C76B] tabular-nums">
                  {DONATE_INFO.accountNumber}
                </p>
              </div>
              <CopyButton value={DONATE_INFO.accountNumber} label="STK Vietcombank" lang={lang} />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#0A1020]/90 p-3">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  {isVi ? 'Chủ tài khoản' : 'Account Name'}
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-[#F5F2EA]">
                  {DONATE_INFO.accountName}
                </p>
              </div>
              <CopyButton value={DONATE_INFO.accountName} label="Tên chủ tài khoản" lang={lang} />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#0A1020]/90 p-3">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  {isVi ? 'Nội dung chuyển khoản (Napas chuẩn)' : 'Transfer Memo'}
                </p>
                <p className="mt-0.5 truncate font-mono text-xs text-slate-200">
                  {effectiveMemo}
                </p>
              </div>
              <CopyButton value={effectiveMemo} label="Nội dung chuyển khoản" lang={lang} />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-[#D4AF37]/25 bg-[#060913]/75 p-4 sm:p-5">
          <div className="flex items-center gap-3 border-b border-[#F5F2EA]/10 pb-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-950/50">
              <Smartphone className="h-5 w-5 text-sky-300" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#F5F2EA]">Ví điện tử ZaloPay</p>
              <p className="text-xs text-slate-400">
                {isVi ? 'Chuyển nhanh miễn phí qua số điện thoại chính chủ' : 'Instant transfer via phone number'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/25 bg-[#0A1020]/90 p-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                {isVi ? 'Số điện thoại ZaloPay' : 'ZaloPay Phone'}
              </p>
              <p className="mt-0.5 font-mono text-lg font-semibold tracking-wider text-[#E5C76B] tabular-nums">
                {DONATE_INFO.zalopayPhone}
              </p>
            </div>
            <CopyButton value={DONATE_INFO.zalopayPhone} label="Số điện thoại ZaloPay" lang={lang} />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#0A1020]/90 p-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                {isVi ? 'Người nhận' : 'Recipient'}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-[#F5F2EA]">
                {DONATE_INFO.zalopayName}
              </p>
            </div>
            <CopyButton value={DONATE_INFO.zalopayName} label="Tên người nhận" lang={lang} />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#0A1020]/90 p-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                {isVi ? 'Lời nhắn gợi ý' : 'Suggested Note'}
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-slate-200">
                {effectiveMemo}
                {effectiveAmount > 0 ? ` (${formatVnd(effectiveAmount)})` : ''}
              </p>
            </div>
            <CopyButton value={effectiveMemo} label="Lời nhắn ZaloPay" lang={lang} />
          </div>

          <ol className="space-y-1 pt-1 text-[11px] leading-relaxed text-slate-400">
            <li>1. {isVi ? 'Mở ứng dụng ZaloPay hoặc Zalo trên điện thoại.' : 'Open ZaloPay or Zalo on your phone.'}</li>
            <li>2. {isVi ? `Chọn "Chuyển tiền" → nhập số ${DONATE_INFO.zalopayPhone} (${DONATE_INFO.zalopayName}).` : `Tap Transfer → enter ${DONATE_INFO.zalopayPhone} (${DONATE_INFO.zalopayName}).`}</li>
            <li>3. {isVi ? 'Nhập số tiền tự nguyện và lời nhắn ủng hộ hạ tầng.' : 'Enter any optional amount and note.'}</li>
          </ol>
        </div>
      )}

      {/* Action Row: 1-tap Copy All + Already Sent */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <CopyButton
          value={fullSummary}
          label={isVi ? 'toàn bộ thông tin chuyển khoản' : 'full transfer details'}
          lang={lang}
          fullText={isVi ? 'Chép trọn bộ thông tin' : 'Copy all details'}
        />
        <button
          type="button"
          onClick={handleMarkSupported}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] transition hover:brightness-110 cursor-pointer"
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isVi ? 'Tôi đã gửi ủng hộ' : "I've sent support"}</span>
        </button>
      </div>

      {/* Legal Transparency Footer */}
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-3 text-[11px] leading-relaxed text-emerald-100/90">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
        <p>
          {isVi ? (
            <>
              Ủng hộ tự nguyện để duy trì máy chủ và nghiên cứu công nghệ mở (cá nhân nhận: {DONATE_INFO.accountName}). Không phải vận động từ thiện (NĐ 93/2021), không phải phí dịch vụ tâm linh hay mở khóa tính năng. Chuyển nhầm được đối soát hoàn trả trong 07 ngày.{' '}
              {onOpenLegal && (
                <button
                  type="button"
                  onClick={() => onOpenLegal('donation')}
                  className="font-semibold text-[#F8E8B0] underline underline-offset-2 cursor-pointer"
                >
                  Xem chính sách minh bạch
                </button>
              )}
            </>
          ) : (
            <>
              Strictly voluntary support for hosting and open tech research. Not charity fundraising, spiritual service fees, or paywalled features. Erroneous transfers are reviewed within 7 days.{' '}
              {onOpenLegal && (
                <button
                  type="button"
                  onClick={() => onOpenLegal('donation')}
                  className="font-semibold text-[#F8E8B0] underline underline-offset-2 cursor-pointer"
                >
                  Transparency policy
                </button>
              )}
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export function SupportModal({
  open,
  lang,
  onClose,
  onOpenLegal,
}: {
  open: boolean;
  lang: Language;
  onClose: () => void;
  onOpenLegal?: (tab: LegalTab) => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'vi' ? 'Ủng hộ phát triển Thiên Mệnh AI' : 'Support Thiên Mệnh AI'}
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="animate-modal-pop relative z-10 max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D4AF37]/30 bg-[#0A1020] p-5 shadow-[0_28px_80px_rgba(0,0,0,0.75)] sm:rounded-3xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === 'vi' ? 'Đóng cửa sổ ủng hộ' : 'Close support dialog'}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/80 text-slate-300 transition hover:border-[#D4AF37]/40 hover:text-[#F5F2EA] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="pr-8">
          <SupportPanel lang={lang} onOpenLegal={onOpenLegal} />
        </div>
      </div>
    </div>
  );
}
