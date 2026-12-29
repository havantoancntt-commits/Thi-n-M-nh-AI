import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import { AstrolabeCrestIcon } from './BrandMarks';
import type { BirthProfile, Language } from '../../lib/types';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { TuViChart } from '../../lib/calculations/tuvi';
import type { NatalChart } from '../../lib/calculations/astrology';
import type { NumerologyReport } from '../../lib/calculations/numerology';
import { formatDailyShareText, type DailyPulseReport } from '../../lib/calculations/dailyPulse';
import { renderDestinyCardToCanvas, type ShareCardVariant } from '../../lib/share/destinyCard';

export function DestinyCardModal({
  open,
  initialVariant = 'signature',
  lang,
  birth,
  batTu,
  tuVi,
  natal,
  numerology,
  dailyPulse,
  verifiedCount = 0,
  brierScore = null,
  onClose,
}: {
  open: boolean;
  initialVariant?: ShareCardVariant;
  lang: Language;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  tuVi: TuViChart | null;
  natal: NatalChart | null;
  numerology: NumerologyReport | null;
  dailyPulse: DailyPulseReport;
  verifiedCount?: number;
  brierScore?: number | null;
  onClose: () => void;
}) {
  const isVi = lang === 'vi';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [variant, setVariant] = useState<ShareCardVariant>(initialVariant);
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    setVariant(initialVariant);
  }, [initialVariant, open]);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    let active = true;
    const draw = () => {
      if (!active || !canvasRef.current) return;
      renderDestinyCardToCanvas(canvasRef.current, {
        variant,
        lang,
        birth,
        batTu,
        tuVi,
        natal,
        numerology,
        dailyPulse,
        verifiedCount,
        brierScore,
      });
    };
    draw();
    if (document.fonts?.ready) {
      document.fonts.ready.then(draw).catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [open, variant, lang, birth, batTu, tuVi, natal, numerology, dailyPulse, verifiedCount, brierScore]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const getFileName = () =>
    variant === 'daily'
      ? `thien-menh-daily-${dailyPulse.dateIso}.png`
      : `thien-menh-signature-${(birth?.fullName || 'odf').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = getFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2800);
  };

  const buildShareText = () => {
    if (variant === 'daily') {
      return formatDailyShareText(dailyPulse, lang, birth?.fullName);
    }
    const name = birth?.fullName || (isVi ? 'Bản mệnh cá nhân' : 'Personal Signature');
    const dm = batTu ? `${batTu.dayMaster.stemName} (${batTu.dayMaster.element})` : '—';
    const sun = natal ? `${natal.sunSign.symbol} ${isVi ? natal.sunSign.nameVi : natal.sunSign.nameEn}` : '—';
    const lp = numerology ? `#${numerology.lifePath}` : '—';
    return isVi
      ? `Thiên Mệnh AI — ${name}\nBát Tự Nhật chủ: ${dm} · Mặt Trời: ${sun} · Đường đời: ${lp}\nKhám phá miễn phí tại https://thienmenhai.vercel.app`
      : `Thiên Mệnh AI — ${name}\nDay Master: ${dm} · Sun: ${sun} · Life Path: ${lp}\nExplore free at https://thienmenhai.vercel.app`;
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      setShareNote(isVi ? 'Trình duyệt chặn sao chép tự động.' : 'Clipboard access blocked.');
    }
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    const text = buildShareText();
    if (!navigator.share) {
      handleDownload();
      setShareNote(isVi ? 'Đã tải ảnh PNG để bạn chia sẻ.' : 'PNG downloaded for sharing.');
      return;
    }
    try {
      if (canvas && 'canShare' in navigator) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (blob) {
          const file = new File([blob], getFileName(), { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ title: 'Thiên Mệnh AI', text, files: [file] });
            return;
          }
        }
      }
      await navigator.share({ title: 'Thiên Mệnh AI', text, url: 'https://thienmenhai.vercel.app' });
    } catch {
      // user dismissed share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Studio Thẻ Chia Sẻ Thiên Mệnh' : 'Destiny Card Share Studio'}
    >
      <div className="fixed inset-0 bg-black/78 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-modal-pop relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#D4AF37]/35 bg-[#0A1020] shadow-[0_32px_80px_-20px_rgba(0,0,0,0.9)]">
        <div className="flex items-center justify-between border-b border-[#D4AF37]/15 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <AstrolabeCrestIcon className="h-4.5 w-4.5 text-[#E5C76B]" />
            <div>
              <h2 className="font-display text-2xl font-semibold leading-[1.2] text-[#F5F2EA]">
                {isVi ? 'Thẻ Bản Mệnh & Nhịp Ngày' : 'Signature Card Studio'}
              </h2>
              <p className="mt-1 text-[11px] text-slate-400">
                1080×1350 PNG · {isVi ? 'Tối ưu Instagram, TikTok, Threads, LinkedIn & Zalo' : 'Ready for Stories, LinkedIn, X & Threads'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-300 transition hover:bg-[#F5F2EA]/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto p-5 sm:flex-row sm:items-start">
          {/* Canvas Preview */}
          <div className="mx-auto w-full max-w-[270px] shrink-0 overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#060913] shadow-xl">
            <canvas
              ref={canvasRef}
              data-testid="destiny-card-canvas"
              className="block h-auto w-full"
            />
          </div>

          {/* Controls */}
          <div className="flex flex-1 flex-col gap-4">
            <div className="space-y-2">
              <p className="text-[11px] font-medium text-slate-400">
                {isVi ? 'Chọn mẫu thẻ' : 'Select card template'}
              </p>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#D4AF37]/20 bg-[#060913] p-1">
                <button
                  type="button"
                  onClick={() => setVariant('signature')}
                  className={`seg-tab min-h-[38px] rounded-lg px-3 cursor-pointer ${
                    variant === 'signature' ? 'seg-tab-active' : 'text-slate-300 hover:text-[#F8E8B0]'
                  }`}
                >
                  {isVi ? 'Bản mệnh' : 'Signature'}
                </button>
                <button
                  type="button"
                  onClick={() => setVariant('daily')}
                  className={`seg-tab min-h-[38px] rounded-lg px-3 cursor-pointer ${
                    variant === 'daily' ? 'seg-tab-active' : 'text-slate-300 hover:text-[#F8E8B0]'
                  }`}
                >
                  {isVi ? 'Nhịp hôm nay' : 'Daily Pulse'}
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleShare}
                className="btn-sheen flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Chia sẻ ngay' : 'Share Card'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/8 px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/15 cursor-pointer"
              >
                {downloaded ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{isVi ? 'Đã tải PNG' : 'Downloaded PNG'}</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{isVi ? 'Tải ảnh HD (1080×1350)' : 'Download HD PNG'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyText}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#F5F2EA]/12 px-4 text-xs font-medium text-slate-200 transition hover:bg-[#F5F2EA]/5 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                    <span>{isVi ? 'Đã sao chép nội dung' : 'Copied summary'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>{isVi ? 'Sao chép chú thích chia sẻ' : 'Copy share caption'}</span>
                  </>
                )}
              </button>
            </div>

            {shareNote && <p className="text-[11px] text-[#E5C76B]">{shareNote}</p>}

            <p className="text-[11px] leading-relaxed text-slate-400">
              {isVi
                ? 'Ảnh được kết xuất trực tiếp trên thiết bị của bạn — không gửi dữ liệu sinh lên máy chủ ngoài.'
                : 'Rendered privately on your device — no birth data leaves your browser.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
