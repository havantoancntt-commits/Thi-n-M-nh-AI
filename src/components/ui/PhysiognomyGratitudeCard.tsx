import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, Download, Heart, Landmark, QrCode, Smartphone, X } from 'lucide-react';
import type { Language } from '../../lib/types';
import {
  DEFAULT_DISMISS_SNOOZE_DAYS,
  DEFAULT_DONATED_SNOOZE_DAYS,
  DONATE_INFO,
  buildVietQrUrl,
  formatVnd,
  isSupportSnoozed,
  loadSupportSnoozeUntil,
  sanitizeTransferMemo,
  saveSupportSnoozeDays,
} from '../../lib/support/donateConfig';

const GRATITUDE_AMOUNTS = [
  { value: 20000, labelVi: '20.000₫', subVi: 'Băng thông', labelEn: '20k₫', subEn: 'Bandwidth' },
  { value: 50000, labelVi: '50.000₫', subVi: 'API & máy chủ', labelEn: '50k₫', subEn: 'API & hosting' },
  { value: 100000, labelVi: '100.000₫', subVi: 'Duy trì mở', labelEn: '100k₫', subEn: 'Keep it open' },
] as const;

const PHYSIO_MEMO = 'UNG HO NHAN TUONG AI';

export function PhysiognomyGratitudeCard({
  lang,
  onOpenFullModal,
  id = 'physio-gratitude-card',
  memo = PHYSIO_MEMO,
  headingVi = 'Đồng hành duy trì máy chủ thị giác AI mở',
  headingEn = 'Help keep AI Physiognomy open & ad-free',
  bodyVi = 'Mỗi lượt phân tích ảnh đa góc đều sử dụng tài nguyên máy chủ thực tế. Thiên Mệnh AI giữ mục này hoàn toàn miễn phí, không quảng cáo và không lưu ảnh sinh trắc học. Nếu thấy hữu ích, bạn có thể đóng góp tự nguyện để duy trì hạ tầng mở.',
  bodyEn = 'Each multi-angle portrait analysis uses real compute on our server. We keep this tool open, ad-free, and strictly zero-retention. Any voluntary support helps sustain our infrastructure.',
  ariaLabelVi = 'Ủng hộ tự nguyện duy trì hạ tầng Thiên Mệnh AI',
  ariaLabelEn = 'Voluntary infrastructure support for Thiên Mệnh AI',
}: {
  lang: Language;
  onOpenFullModal?: () => void;
  id?: string;
  memo?: string;
  headingVi?: string;
  headingEn?: string;
  bodyVi?: string;
  bodyEn?: string;
  ariaLabelVi?: string;
  ariaLabelEn?: string;
}) {
  const isVi = lang === 'vi';
  const [selectedAmount, setSelectedAmount] = useState<number>(50000);
  const [channel, setChannel] = useState<'vcb' | 'zalopay'>('vcb');
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => isSupportSnoozed(loadSupportSnoozeUntil(id)));
  const [thanked, setThanked] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const [savingQr, setSavingQr] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const safeMemo = sanitizeTransferMemo(memo);
  const qrUrl = buildVietQrUrl({ amount: selectedAmount, memo: safeMemo });

  useEffect(() => {
    setQrFailed(false);
  }, [qrUrl]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopiedField(key);
        window.setTimeout(() => setCopiedField(null), 1800);
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  const handleDismiss = () => {
    saveSupportSnoozeDays(id, DEFAULT_DISMISS_SNOOZE_DAYS);
    setDismissed(true);
  };

  const handleSent = () => {
    saveSupportSnoozeDays(id, DEFAULT_DONATED_SNOOZE_DAYS);
    setThanked(true);
  };

  const handleDownloadQr = async () => {
    setSavingQr(true);
    try {
      const res = await fetch(qrUrl, { mode: 'cors' });
      if (!res.ok) throw new Error('QR fetch failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vietqr-${safeMemo.toLowerCase().replace(/\s+/g, '-')}-${selectedAmount}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Fallback silent; user still has QR on screen and copy buttons
    } finally {
      setSavingQr(false);
    }
  };

  if (dismissed) {
    return (
      <div id={id} className="no-print flex items-center justify-end border-t border-slate-800/70 pt-4 text-xs">
        <button
          type="button"
          onClick={() => {
            saveSupportSnoozeDays(id, 0);
            setDismissed(false);
          }}
          className="inline-flex items-center gap-1.5 text-slate-400 transition hover:text-[#E5C76B] cursor-pointer"
        >
          <Heart className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isVi ? 'Ủng hộ duy trì máy chủ mở' : 'Support open research'}</span>
        </button>
      </div>
    );
  }

  if (thanked) {
    return (
      <aside
        id={id}
        className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-950/20 px-5 py-4 text-xs text-emerald-100"
      >
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
          <span>
            {isVi
              ? 'Cảm ơn bạn đã đồng hành! Thẻ này sẽ tự động tạm ẩn trên thiết bị của bạn trong 30 ngày.'
              : 'Thank you for your support! This card is paused on this device for 30 days.'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setThanked(false)}
          className="text-[#E5C76B] underline underline-offset-4 cursor-pointer"
        >
          {isVi ? 'Xem lại QR' : 'View QR'}
        </button>
      </aside>
    );
  }

  return (
    <aside
      id={id}
      aria-label={isVi ? ariaLabelVi : ariaLabelEn}
      className="no-print rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020] p-5 transition-colors sm:p-6"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-xl space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] text-[#E5C76B]">
            <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{isVi ? 'Tự nguyện · Không quảng cáo · Không khóa tính năng' : 'Voluntary · Ad-Free · Always Free'}</span>
          </div>
          <h3 className="font-display text-2xl font-semibold leading-[1.2] text-[#F5F2EA] [text-wrap:balance]">
            {isVi ? headingVi : headingEn}
          </h3>
          <p className="text-xs leading-relaxed text-slate-300">
            {isVi ? bodyVi : bodyEn}
          </p>

          <div className="grid grid-cols-3 gap-2 pt-2">
            {GRATITUDE_AMOUNTS.map((preset) => {
              const active = selectedAmount === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setSelectedAmount(preset.value);
                    setExpanded(true);
                  }}
                  className={`flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                    active
                      ? 'border-[#D4AF37]/75 bg-[#D4AF37]/15 text-[#F5F2EA]'
                      : 'border-slate-700/75 bg-[#060913]/60 text-slate-300 hover:border-[#D4AF37]/40'
                  }`}
                >
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {isVi ? preset.labelVi : preset.labelEn}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {isVi ? preset.subVi : preset.subEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col items-stretch gap-2.5 lg:min-w-[230px] lg:items-end">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={handleDismiss}
              className="inline-flex min-h-[32px] items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <span>{isVi ? 'Để lần sau' : 'Maybe later'}</span>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer whitespace-nowrap"
          >
            <QrCode className="h-4 w-4" aria-hidden="true" />
            <span>
              {expanded
                ? isVi ? 'Ẩn mã QR' : 'Hide QR'
                : isVi ? 'Hiện mã VietQR nhanh' : 'Show Quick VietQR'}
            </span>
          </button>
          {onOpenFullModal && (
            <button
              type="button"
              onClick={onOpenFullModal}
              className="text-center text-xs text-[#E5C76B] underline underline-offset-4 transition hover:text-[#F5F2EA] cursor-pointer"
            >
              {isVi ? 'Mở khung ủng hộ đầy đủ (mức tùy chỉnh)' : 'Open full support dialog'}
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="mt-5 grid grid-cols-1 items-center gap-5 border-t border-[#D4AF37]/20 pt-5 sm:grid-cols-12">
          <div className="flex flex-col items-center gap-2 sm:col-span-4">
            <div className="flex h-44 w-44 items-center justify-center overflow-hidden rounded-xl border border-[#D4AF37]/30 bg-white p-2">
              {channel === 'vcb' && !qrFailed ? (
                <img
                  src={qrUrl}
                  alt={isVi ? 'Mã VietQR ủng hộ Thiên Mệnh AI' : 'VietQR support code'}
                  referrerPolicy="no-referrer"
                  onError={() => setQrFailed(true)}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-1.5 text-center text-[#060913]">
                  <Smartphone className="h-7 w-7 text-[#D4AF37]" aria-hidden="true" />
                  <p className="font-mono text-xs font-semibold tabular-nums">
                    {channel === 'zalopay' ? DONATE_INFO.zalopayPhone : DONATE_INFO.accountNumber}
                  </p>
                  <p className="text-[10px] text-slate-600">{DONATE_INFO.accountName}</p>
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {channel === 'vcb'
                ? `${DONATE_INFO.bankName} · ${formatVnd(selectedAmount)}`
                : `ZaloPay · ${DONATE_INFO.zalopayPhone}`}
            </p>
            {channel === 'vcb' && !qrFailed && (
              <button
                type="button"
                onClick={() => void handleDownloadQr()}
                disabled={savingQr}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 text-[11px] text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{savingQr ? (isVi ? 'Đang lưu...' : 'Saving...') : isVi ? 'Tải ảnh QR' : 'Save QR'}</span>
              </button>
            )}
          </div>

          <div className="space-y-3 sm:col-span-8">
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-700/75 bg-[#060913] p-1 text-xs">
              <button
                type="button"
                onClick={() => setChannel('vcb')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 transition cursor-pointer ${
                  channel === 'vcb' ? 'bg-[#D4AF37] font-medium text-[#060913]' : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Vietcombank</span>
              </button>
              <button
                type="button"
                onClick={() => setChannel('zalopay')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 transition cursor-pointer ${
                  channel === 'zalopay' ? 'bg-[#D4AF37] font-medium text-[#060913]' : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ZaloPay</span>
              </button>
            </div>

            <div className="divide-y divide-slate-800/80 text-xs">
              <div className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="text-[11px] text-slate-400">
                    {channel === 'vcb'
                      ? isVi ? 'Số tài khoản Vietcombank' : 'Vietcombank Account'
                      : isVi ? 'Số điện thoại ZaloPay' : 'ZaloPay Phone'}
                  </p>
                  <p className="font-mono text-sm font-semibold text-[#F5F2EA] tabular-nums">
                    {channel === 'vcb' ? DONATE_INFO.accountNumber : DONATE_INFO.zalopayPhone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      'account',
                      channel === 'vcb' ? DONATE_INFO.accountNumber : DONATE_INFO.zalopayPhone
                    )
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 text-[11px] font-medium text-[#E5C76B] hover:border-[#D4AF37]/60 cursor-pointer"
                >
                  {copiedField === 'account' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedField === 'account' ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Sao chép' : 'Copy'}</span>
                </button>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="text-[11px] text-slate-400">
                    {isVi ? 'Nội dung chuyển khoản' : 'Transfer note'}
                  </p>
                  <p className="font-mono text-xs text-[#E5C76B]">{safeMemo}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy('memo', safeMemo)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 text-[11px] font-medium text-[#E5C76B] hover:border-[#D4AF37]/60 cursor-pointer"
                >
                  {copiedField === 'memo' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedField === 'memo' ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Sao chép' : 'Copy'}</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[11px] text-slate-400">
                <span>
                  {isVi ? 'Chủ tài khoản: ' : 'Account holder: '}
                  <strong className="text-slate-200">{DONATE_INFO.accountName}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleSent}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#D4AF37]/15 px-3 font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/25 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isVi ? 'Tôi đã gửi ủng hộ' : "I've sent support"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
