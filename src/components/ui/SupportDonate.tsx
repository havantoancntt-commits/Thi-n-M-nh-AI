import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Heart,
  Landmark,
  QrCode,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { Language } from '../../lib/types';

export const DONATE_INFO = {
  bankName: 'Vietcombank',
  bankShort: 'VCB',
  accountNumber: '0501000160764',
  accountName: 'HA VAN TOAN',
  zalopayPhone: '0974313633',
  zalopayName: 'HA VAN TOAN',
  transferMemo: 'UNG HO THIEN MENH AI',
} as const;

const AMOUNT_PRESETS = [
  { value: 0, labelVi: 'Tùy chọn', labelEn: 'Custom' },
  { value: 20000, labelVi: '20.000₫', labelEn: '20k₫' },
  { value: 50000, labelVi: '50.000₫', labelEn: '50k₫' },
  { value: 100000, labelVi: '100.000₫', labelEn: '100k₫' },
  { value: 200000, labelVi: '200.000₫', labelEn: '200k₫' },
  { value: 500000, labelVi: '500.000₫', labelEn: '500k₫' },
];

function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(amount) + '₫';
}

function buildVietQrUrl(amount: number): string {
  const params = new URLSearchParams();
  if (amount > 0) {
    params.set('amount', String(Math.round(amount)));
  }
  params.set('addInfo', DONATE_INFO.transferMemo);
  params.set('accountName', DONATE_INFO.accountName);
  return `https://img.vietqr.io/image/${DONATE_INFO.bankShort}-${DONATE_INFO.accountNumber}-compact2.png?${params.toString()}`;
}

function CopyButton({
  value,
  label,
  lang,
}: {
  value: string;
  label: string;
  lang: Language;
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
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{lang === 'vi' ? 'Sao chép' : 'Copy'}</span>
        </>
      )}
    </button>
  );
}

export function SupportPanel({ lang }: { lang: Language }) {
  const isVi = lang === 'vi';
  const [channel, setChannel] = useState<'vcb' | 'zalopay'>('vcb');
  const [selectedPreset, setSelectedPreset] = useState<number>(50000);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [qrFailed, setQrFailed] = useState(false);

  const numericCustom = Number(customAmount.replace(/\D/g, '')) || 0;
  const effectiveAmount = customAmount.trim() !== '' ? numericCustom : selectedPreset;
  const qrUrl = buildVietQrUrl(effectiveAmount);

  useEffect(() => {
    setQrFailed(false);
  }, [qrUrl]);

  return (
    <div className="space-y-5">
      {/* Header Intro */}
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[#E5C76B]">
          <Heart className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
          <span>{isVi ? 'Đồng hành nghiên cứu mở' : 'Open Research Support'}</span>
        </div>
        <h3 className="font-display text-2xl font-semibold text-[#F5F2EA] sm:text-3xl">
          {isVi ? 'Ủng hộ phát triển Thiên Mệnh AI' : 'Support Thiên Mệnh AI'}
        </h3>
        <p className="text-xs leading-relaxed text-slate-300">
          {isVi
            ? 'Mọi đóng góp tự nguyện giúp Giáo Sư – Prof.TOAN duy trì máy chủ, API tính toán và nghiên cứu thuật toán minh bạch phục vụ cộng đồng.'
            : 'Voluntary contributions help Prof.TOAN maintain servers, compute APIs, and transparent research for the community.'}
        </p>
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
          onClick={() => setChannel('vcb')}
          className={`seg-tab flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 cursor-pointer ${
            channel === 'vcb'
              ? 'seg-tab-active'
              : 'text-slate-300 hover:bg-[#F5F2EA]/5 hover:text-[#F8E8B0]'
          }`}
        >
          <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Vietcombank</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={channel === 'zalopay'}
          onClick={() => setChannel('zalopay')}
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

      {/* Amount Selection */}
      <div className="space-y-2.5">
        <p className="text-[11px] font-medium tracking-[0.04em] text-slate-400">
          {isVi ? 'Chọn mức ủng hộ tùy tâm (không bắt buộc)' : 'Optional contribution amount'}
        </p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {AMOUNT_PRESETS.map((p) => {
            const isActive = customAmount.trim() === '' && selectedPreset === p.value;
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => {
                  setSelectedPreset(p.value);
                  setCustomAmount('');
                }}
                className={`min-h-[40px] rounded-xl border px-2 font-mono text-[11.5px] tabular-nums tracking-tight transition cursor-pointer ${
                  isActive
                    ? 'border-[#D4AF37] bg-[#D4AF37]/20 font-semibold text-[#F8E8B0]'
                    : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-300 hover:border-[#D4AF37]/40'
                }`}
              >
                {isVi ? p.labelVi : p.labelEn}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={customAmount}
            onChange={(e) => setCustomAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 9))}
            placeholder={isVi ? 'Hoặc nhập số tiền VND khác (ví dụ: 150000)' : 'Or enter custom VND amount'}
            aria-label={isVi ? 'Số tiền ủng hộ tùy chọn (VND)' : 'Custom amount (VND)'}
            className="min-h-[40px] flex-1 rounded-xl border border-[#F5F2EA]/12 bg-[#060913] px-3.5 font-mono text-xs text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
          />
          {effectiveAmount > 0 && (
            <span className="shrink-0 font-mono text-xs font-semibold text-[#E5C76B]">
              {formatVnd(effectiveAmount)}
            </span>
          )}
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
            <p className="mt-2.5 text-center text-[10px] text-slate-400">
              {isVi
                ? 'Quét bằng mọi ứng dụng ngân hàng (Napas 24/7)'
                : 'Scan with any Vietnamese banking app'}
            </p>
          </div>

          <div className="flex flex-col justify-center space-y-3 sm:col-span-7">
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
                <p className="mt-0.5 truncate font-mono text-base font-semibold tracking-wider text-[#E5C76B]">
                  {DONATE_INFO.accountNumber}
                </p>
              </div>
              <CopyButton value={DONATE_INFO.accountNumber} label="STK Vietcombank" lang={lang} />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#0A1020]/90 p-3">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  {isVi ? 'Tên chủ tài khoản' : 'Account Name'}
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
                  {isVi ? 'Nội dung chuyển khoản' : 'Transfer Memo'}
                </p>
                <p className="mt-0.5 truncate font-mono text-xs text-slate-200">
                  {DONATE_INFO.transferMemo}
                </p>
              </div>
              <CopyButton value={DONATE_INFO.transferMemo} label="Nội dung chuyển khoản" lang={lang} />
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
                {isVi ? 'Chuyển tiền nhanh không mất phí qua số điện thoại' : 'Instant transfer via phone number'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/25 bg-[#0A1020]/90 p-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                {isVi ? 'Số điện thoại ZaloPay' : 'ZaloPay Phone'}
              </p>
              <p className="mt-0.5 font-mono text-lg font-semibold tracking-wider text-[#E5C76B]">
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
              <p className="mt-0.5 font-mono text-xs text-slate-200">
                {DONATE_INFO.transferMemo}
                {effectiveAmount > 0 ? ` (${formatVnd(effectiveAmount)})` : ''}
              </p>
            </div>
            <CopyButton value={DONATE_INFO.transferMemo} label="Lời nhắn ZaloPay" lang={lang} />
          </div>

          <ol className="space-y-1 pt-1 text-[11px] leading-relaxed text-slate-400">
            <li>1. {isVi ? 'Mở ứng dụng ZaloPay hoặc Zalo trên điện thoại.' : 'Open ZaloPay or Zalo on your phone.'}</li>
            <li>2. {isVi ? 'Chọn "Chuyển tiền" → nhập số 0974313633 (HA VAN TOAN).' : 'Tap Transfer → enter 0974313633 (HA VAN TOAN).'}</li>
            <li>3. {isVi ? 'Nhập số tiền tùy tâm và lời nhắn ủng hộ nghiên cứu.' : 'Enter any optional amount and transfer note.'}</li>
          </ol>
        </div>
      )}

      {/* Legal Transparency Footer */}
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-3 text-[11px] leading-relaxed text-emerald-100/90">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
        <p>
          {isVi
            ? 'Ủng hộ hoàn toàn tự nguyện nhằm duy trì máy chủ và nghiên cứu mở. Đây KHÔNG phải phí dịch vụ bói toán, KHÔNG dùng để giải hạn hay mở khóa tính năng dự báo.'
            : 'Strictly voluntary support for hosting and open research. Not a fee for fortune-telling, rituals, or unlocking predictions.'}
        </p>
      </div>
    </div>
  );
}

export function SupportModal({
  open,
  lang,
  onClose,
}: {
  open: boolean;
  lang: Language;
  onClose: () => void;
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
          <SupportPanel lang={lang} />
        </div>
      </div>
    </div>
  );
}
