import React, { useEffect, useState } from 'react';
import { FileText, Heart, Scale, ShieldCheck, X } from 'lucide-react';
import type { Language } from '../../lib/types';
import { DONATE_INFO } from '../../lib/support/donateConfig';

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
            { id: 'privacy' as LegalTab, icon: <ShieldCheck className="h-3.5 w-3.5 shrink-0" />, label: isVi ? 'Dữ liệu cá nhân' : 'Privacy' },
            { id: 'donation' as LegalTab, icon: <Heart className="h-3.5 w-3.5 shrink-0" />, label: isVi ? 'Ủng hộ minh bạch' : 'Donations' },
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
                  ? '1. Bản chất dịch vụ & Khung pháp lý áp dụng'
                  : '1. Service Nature & Applicable Legal Framework'}
              </p>
              <p>
                {isVi
                  ? 'Thiên Mệnh AI – Omni Destiny Intelligence là nền tảng tham khảo văn hóa truyền thống phương Đông – phương Tây, tự nhận thức tâm lý học (Big Five), thư giãn âm thanh và mô hình hóa dự báo xác suất có kiểm chứng. Nền tảng vận hành tuân thủ Luật An ninh mạng 2018, Nghị định 147/2024/NĐ-CP, Luật Giao dịch điện tử 2023, Luật Bảo vệ quyền lợi người tiêu dùng 2023, Điều 14 Nghị định 38/2021/NĐ-CP và Điều 320 Bộ luật Hình sự 2015 (sửa đổi, bổ sung 2017).'
                  : 'Thiên Mệnh AI is an educational, cultural-reflection, relaxation, and verifiable probabilistic forecasting platform. It strictly avoids superstition, fear-based claims, and paid fortune-fixing.'}
              </p>

              <p className="font-semibold text-[#F5F2EA]">
                {isVi ? '2. Nghiêm cấm hành vi mê tín dị đoan & Miễn trừ chuyên môn' : '2. Strict Prohibitions & Disclaimers'}
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  {isVi
                    ? 'Không tuyên bố tiên tri chắc chắn tương lai, số phận, tuổi thọ, bệnh tật, tai họa hay lợi nhuận.'
                    : 'No claims of certainty over fate, lifespan, illness, disaster, or guaranteed returns.'}
                </li>
                <li>
                  {isVi
                    ? 'Không cung cấp, môi giới, quảng cáo hay hướng dẫn bất kỳ hình thức mê tín dị đoan nào (cúng sao, giải hạn, bùa ngải, trừ tà, xem bói thu phí).'
                    : 'No rituals, talismans, exorcism, or paid fortune-telling services.'}
                </li>
                <li>
                  {isVi
                    ? 'Không thay thế khám/chẩn đoán/điều trị y khoa, tư vấn tâm lý lâm sàng, tư vấn đầu tư tài chính – chứng khoán hay tư vấn pháp lý chuyên nghiệp. Các tính năng đo nhịp tim (rPPG) và âm thanh cộng hưởng chỉ phục vụ theo dõi thư giãn.'
                    : 'Does not replace medical, clinical psychological, financial, or legal advice. Heart-rate (rPPG) and soundscapes are strictly for relaxation.'}
                </li>
                <li>
                  {isVi
                    ? 'Không gán nhãn tiêu cực, kỳ thị hay suy diễn đạo đức người khác dựa trên ngày sinh, cung hoàng đạo, khuôn mặt hoặc đường chỉ tay.'
                    : 'Never labels individuals negatively based on birth dates, zodiac signs, face, or palm.'}
                </li>
                <li>
                  {isVi
                    ? 'Âm thanh chuông, khánh, sóng biển hoặc hình tượng quẻ Dịch chỉ nhằm tạo trải nghiệm văn hóa và tập trung yên tĩnh — không mang ý nghĩa linh ứng hay tôn giáo.'
                    : 'Chimes, nature soundscapes, and I Ching visual cues are strictly cultural and mindfulness aids.'}
                </li>
              </ul>

              <p className="font-semibold text-[#F5F2EA]">
                {isVi ? '3. Độ tuổi sử dụng & Minh bạch thuật toán' : '3. Age Guidance & Algorithmic Transparency'}
              </p>
              <p>
                {isVi
                  ? 'Nền tảng hướng tới người dùng từ đủ 18 tuổi trở lên (người dưới 18 tuổi cần có sự đồng ý và hướng dẫn của phụ huynh/người giám hộ). Hệ thống không bịa số liệu hay tỷ lệ chính xác; mọi phép tính lịch pháp/thiên văn chạy xác định theo công thức chuẩn, còn chỉ số Brier Score/Log Loss chỉ tính trên các dự báo thực tế đã đến hạn xác minh.'
                  : 'Designed for users aged 18+ (minors require parental guidance). No fabricated data or accuracy percentages are used; astronomical formulas run deterministically and scoring metrics compute solely from verified records.'}
              </p>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <p className="font-semibold text-[#F5F2EA]">
                {isVi
                  ? 'Bảo vệ Dữ liệu Cá nhân (Luật 91/2025/QH15 & Nghị định 13/2023/NĐ-CP)'
                  : 'Personal Data Protection Policy'}
              </p>
              <p>
                {isVi
                  ? 'Chính sách này tuân thủ Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (có hiệu lực từ 01/01/2026) và Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân tại Việt Nam.'
                  : 'Aligned with Vietnam Personal Data Protection Law No. 91/2025/QH15 (effective Jan 1, 2026) and Decree 13/2023/NĐ-CP.'}
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  {isVi
                    ? 'Đồng ý chủ động (Opt-in): Ứng dụng không mặc định bật lưu dữ liệu nhạy cảm hay gửi dữ liệu cho AI khi chưa có sự xác nhận chủ động của bạn trong phần Đăng ký hoặc Cài đặt & Riêng tư.'
                    : 'Explicit opt-in: sensitive data storage and AI processing remain off until explicitly enabled by you.'}
                </li>
                <li>
                  {isVi
                    ? 'Xử lý hình ảnh & sinh trắc học cục bộ: Ảnh khuôn mặt, bàn tay, dữ liệu camera đo nhịp tim (rPPG) và quét màu ngũ hành được xử lý trực tiếp trên RAM thiết bị để phân tích tức thời. Nền tảng không lưu trữ cơ sở dữ liệu sinh trắc học nhận diện danh tính và không bán dữ liệu cho bên thứ ba.'
                    : 'On-device RAM processing: camera frames for physiognomy, palmistry, rPPG heart rate, and colorimetry are processed ephemerally with zero biometric identity database and zero data sales.'}
                </li>
                <li>
                  {isVi
                    ? 'Tối thiểu hóa dữ liệu khi đăng nhập Google: Hệ thống chỉ xác thực email, tên hiển thị và ảnh đại diện cơ bản — tuyệt đối không đọc hộp thư Gmail, Google Drive hay danh bạ.'
                    : 'Data minimization: Google Sign-In only verifies email, display name, and avatar — zero inbox, Drive, or contact access.'}
                </li>
                <li>
                  {isVi
                    ? 'Chế độ Khách cục bộ: Nếu không đăng nhập, bạn vẫn sử dụng được phần lớn tính năng công cộng; dữ liệu cục bộ chỉ lưu trên trình duyệt của chính bạn (có thể xóa bất kỳ lúc nào).'
                    : 'Local guest sessions keep preferences strictly on your browser storage, clearable at any time.'}
                </li>
                <li>
                  {isVi
                    ? 'Quyền của chủ thể dữ liệu: Bạn có quyền được biết, truy cập, chỉnh sửa, rút lại sự đồng ý, yêu cầu xuất toàn bộ dữ liệu (JSON), xóa vĩnh viễn tài khoản/dữ liệu tại Cài đặt & Riêng tư, hoặc phản ánh khiếu nại qua các kênh chính thức của dự án.'
                    : 'Data subject rights: access, rectify, withdraw consent, export JSON, permanently delete your account in Settings, or submit complaints via official channels.'}
                </li>
              </ul>
            </>
          )}

          {tab === 'donation' && (
            <>
              <p className="font-semibold text-[#F5F2EA]">
                {isVi ? '1. Ủng hộ tự nguyện hạ tầng công nghệ (Phi thương mại)' : '1. Voluntary Infrastructure Support'}
              </p>
              <p>
                {isVi
                  ? `Toàn bộ 35 tính năng cốt lõi của Thiên Mệnh AI đều mở miễn phí, không quảng cáo và không yêu cầu trả phí để xem kết quả. Khoản ủng hộ qua Vietcombank (STK: ${DONATE_INFO.accountNumber} – ${DONATE_INFO.accountName}) hoặc ZaloPay (${DONATE_INFO.zalopayPhone} – ${DONATE_INFO.zalopayName}) hoàn toàn mang tính tự nguyện để chi trả chi phí máy chủ, tên miền, API tính toán AI và nghiên cứu thuật toán mở.`
                  : 'All 35 core features remain free, ad-free, and unlocked. Voluntary contributions strictly help cover hosting, domains, compute APIs, and ongoing open research.'}
              </p>
              <p className="font-semibold text-[#F5F2EA]">
                {isVi ? '2. Phân biệt rõ với quyên góp từ thiện & dịch vụ tâm linh' : '2. Distinction from Charity & Spiritual Fees'}
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  {isVi
                    ? 'Không phải vận động từ thiện nhân đạo: Dự án do cá nhân vận hành và không kêu gọi quyên góp cứu trợ theo Nghị định 93/2021/NĐ-CP.'
                    : 'Not humanitarian charity fundraising; operated independently to sustain software infrastructure.'}
                </li>
                <li>
                  {isVi
                    ? 'Không phải phí dịch vụ tâm linh: Khoản ủng hộ không mua bán kết quả vận mệnh, không thay đổi nội dung phân tích, không mở khóa tính năng đặc quyền và không kèm bất kỳ cam kết may rủi nào.'
                    : 'Not a spiritual service fee; does not buy outcomes, alter analyses, or unlock gated predictions.'}
                </li>
                <li>
                  {isVi
                    ? 'Hỗ trợ chuyển nhầm & nghĩa vụ thuế: Người nhận là cá nhân HA VAN TOAN (tự thực hiện nghĩa vụ thuế theo quy định pháp luật hiện hành nếu phát sinh). Nếu bạn chuyển nhầm số tiền, vui lòng liên hệ kênh Facebook/TikTok chính thức của Thiên Mệnh AI kèm biên lai giao dịch trong vòng 07 ngày để được đối soát và hoàn trả.'
                    : 'If you transfer an incorrect amount by mistake, please contact the official Thiên Mệnh AI channel with your receipt within 7 days for verification and refund.'}
                </li>
              </ul>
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
