import React from 'react';
import { Calendar } from 'lucide-react';
import { AstrolabeCrestIcon } from './BrandMarks';
import type { Language, ScreenId } from '../../lib/types';

export function BirthRequiredCard({
  lang,
  titleVi,
  titleEn,
  onNavigate,
}: {
  lang: Language;
  titleVi?: string;
  titleEn?: string;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  return (
    <div className="panel-luxury mx-auto flex max-w-2xl flex-col items-center justify-center space-y-4 rounded-3xl border border-[#D4AF37]/25 bg-[#0A1020]/85 p-8 text-center sm:p-12">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/10">
        <Calendar className="h-6 w-6 text-[#E5C76B]" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[#E5C76B]">
          <AstrolabeCrestIcon className="h-3.5 w-3.5" />
          <span>{isVi ? 'Không dùng dữ liệu giả' : 'Zero Fake Data'}</span>
        </p>
        <h2 className="font-display text-3xl font-semibold text-[#F5F2EA]">
          {isVi
            ? titleVi || 'Nhập thông tin sinh của bạn để tính toán'
            : titleEn || 'Enter your birth details to calculate'}
        </h2>
        <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-300">
          {isVi
            ? 'Thiên Mệnh AI không hiển thị hồ sơ mẫu giả lập. Mọi phép tính Tử Vi, Bát Tự, Chiêm tinh và Thần số học chỉ chạy trực tiếp trên dữ liệu thật do bạn cung cấp.'
            : 'Thiên Mệnh AI does not display fabricated profiles. All calculations run deterministically on real data you enter.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('birth-input')}
          className="btn-sheen min-h-[46px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-6 text-xs font-semibold text-[#060913] transition hover:brightness-105 cursor-pointer"
        >
          {isVi ? 'Nhập ngày giờ sinh ngay' : 'Enter Birth Data'}
        </button>
        <button
          type="button"
          onClick={() => onNavigate('kinh-dich')}
          className="min-h-[46px] rounded-xl border border-[#D4AF37]/35 px-5 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer"
        >
          {isVi ? 'Mở Kinh Dịch 64 quẻ' : 'Open I Ching'}
        </button>
      </div>
    </div>
  );
}
