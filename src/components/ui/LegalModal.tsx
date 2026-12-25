import React, { useEffect, useState } from 'react';
import { FileText, Heart, Scale, ShieldCheck, X } from 'lucide-react';
import type { Language } from '../../lib/types';

export type LegalTab = 'terms' | 'privacy' | 'donation';

export function LegalModal({
  open,
  lang,
  initialTab = 'terms',
  onClose,
}: {
  open: boolean;
  lang: Language;
  initialTab?: LegalTab;
  onClose: () => void;
}) {
  const isVi = lang === 'vi';
  const [tab, setTab] = useState<LegalTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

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
      aria-label={isVi ? 'Thông tin pháp lý & Bảo vệ dữ liệu' : 'Legal & Privacy Notice'}
    >
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-modal-pop relative z-10 flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#0A1020] shadow-[0_28px_80px_rgba(0,0,0,0.75)] sm:rounded-3xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#D4AF37]/15 px-5 py-4 sm:px-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.15em] text-[#E5C76B]">
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'Tuân thủ pháp luật Việt Nam' : 'Legal Compliance Notice'}</span>
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Điều khoản, Quyền riêng tư & Minh bạch' : 'Terms, Privacy & Transparency'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/80 text-slate-300 transition hover:border-[#D4AF37]/40 hover:text-[#F5F2EA] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label={isVi ? 'Mục pháp lý' : 'Legal sections'}
          className="grid grid-cols-3 gap-1 border-b border-[#D4AF37]/20 bg-[#060913]/65 p-1.5"
        >
          {[
            { id: 'terms' as LegalTab, icon: <FileText className="h-3.5 w-3.5 shrink-0" />, label: isVi ? 'Điều khoản' : 'Terms' },
            { id: 'privacy' as LegalTab, icon: <ShieldCheck className="h-3.5 w-3.5 shrink-0" />, label: isVi ? 'Dữ liệu (NĐ 13)' : 'Privacy' },
            { id: 'donation' as LegalTab, icon: <Heart className="h-3.5 w-3.5 shrink-0" />, label: isVi ? 'Ủng hộ tự nguyện' : 'Donations' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className="seg-tab-underline flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 cursor-pointer"
            >
              {t.icon}
              <span className="truncate">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-xs leading-relaxed text-slate-300 sm:px-6 sm:text-[13px]">
          {tab === 'terms' && (
            <>
              <p className="font-semibold text-[#F5F2EA]">
                {isVi
                  ? '1. Bản chất dịch vụ & Định hướng văn hóa – khoa học'
                  : '1. Service Nature & Cultural-Scientific Scope'}
              </p>
              <p>
                {isVi
                  ? 'Thiên Mệnh AI – Omni Destiny Intelligence là nền tảng nghiên cứu văn hóa truyền thống phương Đông – phương Tây, tự chiêm nghiệm tâm lý học (Big Five) và mô hình hóa dự báo xác suất có thể kiểm chứng. Ứng dụng tuân thủ nguyên tắc thông tin lành mạnh theo Luật An ninh mạng 2018, Nghị định 147/2024/NĐ-CP và Điều 320 Bộ luật Hình sự (nghiêm cấm hoạt động mê tín dị đoan trục lợi).'
                  : 'Thiên Mệnh AI is an educational, cultural-reflection, and verifiable probabilistic forecasting platform. It strictly avoids superstition, fear-based claims, and paid fortune-fixing.'}
              </p>
              <p className="font-semibold text-[#F5F2EA]">
                {isVi ? '2. Các giới hạn nghiêm ngặt (Không mê tín dị đoan)' : '2. Strict Prohibitions'}
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  {isVi
                    ? 'Không tuyên bố biết chắc chắn tương lai, số phận, tuổi thọ, bệnh tật hay tai họa.'
                    : 'No claims of certainty over fate, lifespan, illness, or disaster.'}
                </li>
                <li>
                  {isVi
                    ? 'Không cung cấp, môi giới hay hướng dẫn các dịch vụ cúng sao, giải hạn, bùa ngải, trừ tà hoặc thu phí xem bói.'
                    : 'No rituals, talismans, or paid fortune-telling services.'}
                </li>
                <li>
                  {isVi
                    ? 'Không thay thế chẩn đoán y khoa, tư vấn tâm lý lâm sàng, tư vấn đầu tư tài chính hay tư vấn pháp lý.'
                    : 'Does not replace medical, clinical psychological, financial, or legal advice.'}
                </li>
                <li>
                  {isVi
                    ? 'Không gán nhãn tiêu cực hoặc suy diễn đạo đức người khác dựa trên ngày sinh, cung hoàng đạo hay nhân tướng.'
                    : 'Never labels individuals negatively based on birth dates or zodiac signs.'}
                </li>
              </ul>
              <p className="font-semibold text-[#F5F2EA]">
                {isVi ? '3. Minh bạch thuật toán & Dữ liệu thật' : '3. Algorithmic Transparency'}
              </p>
              <p>
                {isVi
                  ? 'Hệ thống không sử dụng dữ liệu giả hoặc bịa tỷ lệ chính xác. Mọi phép tính thiên văn/lịch pháp đều chạy xác định theo công thức chuẩn, và chỉ số Brier Score/Log Loss chỉ hiển thị khi người dùng có dự báo thực tế đã đến hạn xác minh.'
                  : 'No fabricated data or accuracy percentages are used. Astronomical formulas run deterministically and scoring metrics compute solely from verified user records.'}
              </p>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <p className="font-semibold text-[#F5F2EA]">
                {isVi
                  ? 'Chính sách Bảo vệ Dữ liệu Cá nhân (theo Nghị định 13/2023/NĐ-CP)'
                  : 'Personal Data Protection Policy'}
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  {isVi
                    ? 'Nguyên tắc đồng ý rõ ràng (Opt-in): Ứng dụng KHÔNG mặc định bật lưu dữ liệu nhạy cảm hay gửi dữ liệu cho AI khi chưa có sự xác nhận chủ động của bạn trong phần Đăng ký hoặc Cài đặt & Riêng tư.'
                    : 'Explicit opt-in: sensitive data storage and AI processing remain off until explicitly enabled by you.'}
                </li>
                <li>
                  {isVi
                    ? 'Dữ liệu tối thiểu: Khi đăng nhập Google (Gmail), hệ thống chỉ xác thực email, tên hiển thị và ảnh đại diện cơ bản — tuyệt đối không đọc hộp thư hay danh bạ.'
                    : 'Data minimization: Google Sign-In only verifies email, display name, and avatar — zero inbox access.'}
                </li>
                <li>
                  {isVi
                    ? 'Chế độ Khách cục bộ: Nếu bạn không đăng nhập, thông tin bạn tự nhập chỉ nằm tạm trong bộ nhớ trình duyệt của phiên hiện tại và sẽ xóa khi tải lại trang.'
                    : 'Local guest sessions keep entered values strictly in temporary memory.'}
                </li>
                <li>
                  {isVi
                    ? 'Quyền của chủ thể dữ liệu: Bạn có toàn quyền xem, rút lại sự đồng ý, xuất toàn bộ dữ liệu dạng JSON, hoặc xóa vĩnh viễn tài khoản và dữ liệu bất kỳ lúc nào tại mục Cài đặt & Riêng tư.'
                    : 'Data subject rights: withdraw consent, export JSON, or permanently delete your account at any time in Settings.'}
                </li>
              </ul>
            </>
          )}

          {tab === 'donation' && (
            <>
              <p className="font-semibold text-[#F5F2EA]">
                {isVi ? 'Nguyên tắc ủng hộ tự nguyện & phi thương mại' : 'Voluntary Support Principles'}
              </p>
              <p>
                {isVi
                  ? 'Tất cả tính năng cốt lõi của Thiên Mệnh AI đều mở minh bạch không yêu cầu trả phí xem bói. Khoản ủng hộ qua Vietcombank (STK: 0501000160764 – HA VAN TOAN) hoặc ZaloPay (0974313633 – HA VAN TOAN) hoàn toàn mang tính tự nguyện để chi trả chi phí máy chủ, API tính toán và nghiên cứu thuật toán mở.'
                  : 'All core features remain open without fortune-telling fees. Voluntary support helps cover hosting, compute APIs, and ongoing open research.'}
              </p>
              <p>
                {isVi
                  ? 'Việc ủng hộ không tạo thành giao dịch mua bán dịch vụ tâm linh, không cam kết kết quả vận mệnh, và không làm thay đổi nội dung phân tích của hệ thống.'
                  : 'Contributions do not constitute spiritual service transactions, guarantee outcomes, or alter system outputs.'}
              </p>
            </>
          )}
        </div>

        <div className="border-t border-[#F5F2EA]/10 px-5 py-3.5 text-right sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-[#D4AF37] px-5 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer"
          >
            {isVi ? 'Đã hiểu & Đóng' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
