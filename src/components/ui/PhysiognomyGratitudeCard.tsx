import React, { useEffect, useState } from 'react';
import { Check, Copy, Heart, Landmark, QrCode, Smartphone, X } from 'lucide-react';
import type { Language } from '../../lib/types';
import { DONATE_INFO } from './SupportDonate';

const GRATITUDE_AMOUNTS = [
  { value: 20000, labelVi: '20.000₫', subVi: 'Mời ly trà', labelEn: '20k₫', subEn: 'Cup of tea' },
  { value: 50000, labelVi: '50.000₫', subVi: 'Duy trì API ảnh', labelEn: '50k₫', subEn: 'Cover vision API' },
  { value: 100000, labelVi: '100.000₫', subVi: 'Đồng hành nghiên cứu', labelEn: '100k₫', subEn: 'Research patron' },
] as const;

const PHYSIO_MEMO = 'UNG HO NHAN TUONG AI';

function buildGratitudeVietQrUrl(amount: number, memo: string): string {
  const params = new URLSearchParams();
  params.set('amount', String(Math.round(amount)));
  params.set('addInfo', memo);
  params.set('accountName', DONATE_INFO.accountName);
  return `https://img.vietqr.io/image/${DONATE_INFO.bankShort}-${DONATE_INFO.accountNumber}-compact2.png?${params.toString()}`;
}

export function PhysiognomyGratitudeCard({
  lang,
  onOpenFullModal,
  id,
  memo = PHYSIO_MEMO,
  headingVi = 'Gieo duyên đồng hành duy trì máy chủ thị giác AI',
  headingEn = 'Help keep AI Physiognomy open & ad-free',
  bodyVi = 'Mỗi lượt phân tích ảnh đa góc đều sử dụng tài nguyên máy chủ AI thực tế. Thiên Mệnh AI giữ mục này hoàn toàn miễn phí, không quảng cáo và không lưu ảnh chân dung của bạn. Nếu bài phân tích mang lại góc nhìn hữu ích, bạn có thể gửi chút tri ân tùy tâm.',
  bodyEn = 'Each multi-angle portrait analysis uses real vision compute on our server. We keep this tool open, ad-free, and strictly zero-retention. If this reflection was helpful, any voluntary support helps sustain our infrastructure.',
  ariaLabelVi = 'Đồng hành duy trì Nhân tướng học AI',
  ariaLabelEn = 'Voluntary support for AI Physiognomy',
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
  const [dismissed, setDismissed] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const qrUrl = buildGratitudeVietQrUrl(selectedAmount, memo);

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

  if (dismissed) {
    return (
      <div id={id} className="no-print flex items-center justify-end border-t border-slate-800/70 pt-4 text-xs">
        <button
          type="button"
          onClick={() => setDismissed(false)}
          className="inline-flex items-center gap-1.5 text-slate-400 transition hover:text-[#E5C76B] cursor-pointer"
        >
          <Heart className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isVi ? 'Ủng hộ duy trì máy chủ mở' : 'Support open research'}</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      id={id}
      aria-label={isVi ? ariaLabelVi : ariaLabelEn}
      className="no-print rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020] p-6 transition-colors"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        {/* Left: Calm, honest gratitude note */}
        <div className="max-w-xl space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] text-[#E5C76B]">
            <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{isVi ? 'Tự nguyện · Không khóa tính năng' : 'Voluntary · Always Free'}</span>
          </div>
          <h3 className="font-display text-2xl font-semibold leading-[1.2] text-[#F5F2EA] [text-wrap:balance]">
            {isVi ? headingVi : headingEn}
          </h3>
          <p className="text-xs leading-relaxed text-slate-300">
            {isVi ? bodyVi : bodyEn}
          </p>

          {/* 3 tasteful amount anchors */}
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

        {/* Right: Primary trigger & subtle dismiss */}
        <div className="flex flex-col items-stretch gap-2.5 lg:min-w-[230px] lg:items-end">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setDismissed(true)}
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
                ? isVi
                  ? 'Ẩn mã QR'
                  : 'Hide QR'
                : isVi
                ? 'Hiện mã VietQR nhanh'
                : 'Show Quick VietQR'}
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

      {/* Expandable Inline VietQR & Copy Details */}
      {expanded && (
        <div className="mt-5 grid grid-cols-1 gap-5 border-t border-[#D4AF37]/20 pt-5 sm:grid-cols-12 items-center">
          <div className="sm:col-span-4 flex flex-col items-center gap-2">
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
                ? `${DONATE_INFO.bankName} · ${new Intl.NumberFormat('vi-VN').format(selectedAmount)}₫`
                : `ZaloPay · ${DONATE_INFO.zalopayPhone}`}
            </p>
          </div>

          <div className="sm:col-span-8 space-y-3">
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
                      ? isVi
                        ? 'Số tài khoản Vietcombank'
                        : 'Vietcombank Account'
                      : isVi
                      ? 'Số điện thoại ZaloPay'
                      : 'ZaloPay Phone'}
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
                  <p className="font-mono text-xs text-[#E5C76B]">{memo}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy('memo', memo)}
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
              <div className="py-2 text-[11px] text-slate-400">
                {isVi ? 'Chủ tài khoản: ' : 'Account holder: '}
                <strong className="text-slate-200">{DONATE_INFO.accountName}</strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
