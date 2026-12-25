import React, { useState } from 'react';
import { Save } from 'lucide-react';
import type { NatalChart } from '../../lib/calculations/astrology';
import type {
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  Language,
  ScreenId,
} from '../../lib/types';
import { NatalWheelSVG } from '../charts/CosmicCharts';
import { Panel, SectionHeader } from '../ui/Primitives';

export function AstrologyScreen({ lang, chart }: { lang: Language; chart: NatalChart }) {
  const isVi = lang === 'vi';
  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={`${chart.zodiacSystem} · ${chart.houseSystem}`}
        title={isVi ? 'Chiêm tinh học phương Tây' : 'Western Astrology'}
        subtitle={`Sun ${chart.sunSign.nameVi} · Moon ${chart.moonSign.nameVi} · ASC ${chart.ascendant.sign.nameVi} (${chart.ascendant.degreeInSign}°) · MC ${chart.midheaven.sign.nameVi}`}
        epistemic="SYMBOLIC"
        lang={lang}
      />

      <div className="grid gap-6 xl:grid-cols-12">
        <Panel className="xl:col-span-5">
          <NatalWheelSVG chart={natalOrChart(chart)} />
          <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400">
            {chart.ephemerisNote}
          </p>
        </Panel>

        <Panel className="xl:col-span-7 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Vị trí 10 thiên thể' : 'Planetary Positions'}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[#D4AF37]/20 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Thiên thể</th>
                  <th className="py-2 pr-3">Cung hoàng đạo</th>
                  <th className="py-2 pr-3">Độ</th>
                  <th className="py-2 pr-3">Nhà</th>
                  <th className="py-2">Chủ đề biểu tượng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F2EA]/5 text-slate-200">
                {chart.planets.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#F5F2EA] whitespace-nowrap">
                      {p.symbol} {isVi ? p.nameVi : p.nameEn}
                    </td>
                    <td className="py-2.5 pr-3 text-[#E5C76B] whitespace-nowrap">
                      {p.sign.symbol} {isVi ? p.sign.nameVi : p.sign.nameEn}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">{p.degreeInSign}°</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">H{p.house}</td>
                    <td className="py-2.5 text-slate-400">{p.meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Các góc chiếu chính (Aspects)' : 'Major Aspects'}
          </h2>
          <div className="divide-y divide-[#F5F2EA]/5 text-xs">
            {chart.aspects.map((a, idx) => (
              <div key={idx} className="flex items-center justify-between py-2">
                <span className="text-[#F5F2EA]">{a.planetA} — {a.planetB}</span>
                <span className="font-mono text-slate-400">
                  {a.typeVi} ({a.actualAngle}°, sai lệch {a.orb}°)
                </span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Quá cảnh hiện tại (Transits)' : 'Current Transits'}
          </h2>
          <div className="divide-y divide-[#F5F2EA]/5 text-xs">
            {chart.transitsNow.map((t) => (
              <div key={t.planet} className="py-2">
                <span className="font-medium text-[#E5C76B]">{t.planet}</span>
                <span className="text-slate-400"> · {t.note}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-[#F5F2EA]/10 pt-3 text-xs leading-relaxed text-slate-400">
            <strong className="text-slate-200">{isVi ? 'Module 07 — Nhân tướng học (Quy chuẩn đạo đức): ' : 'Physiognomy Policy: '}</strong>
            {isVi
              ? 'Chỉ xem là nội dung văn hóa và tự chiêm nghiệm về biểu cảm/giao tiếp quan sát được. Nền tảng không suy diễn đạo đức, tài vận, sức khỏe hay số phận từ đường nét khuôn mặt.'
              : 'Restricted strictly to cultural reflection on observable expressions; never infers morality, health, wealth, or fate from facial features.'}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function natalOrChart(c: NatalChart): NatalChart {
  return c;
}

const BIG_FIVE_ITEMS: { key: keyof Omit<BigFiveScores, 'completedAt' | 'itemCount'>; textVi: string; textEn: string; reverse?: boolean }[] = [
  { key: 'openness', textVi: 'Tôi thích khám phá ý tưởng mới và đặt câu hỏi "vì sao".', textEn: 'I enjoy exploring novel ideas and perspectives.' },
  { key: 'openness', textVi: 'Tôi thường bị thu hút bởi nghệ thuật, triết học hoặc mô hình trừu tượng.', textEn: 'I appreciate art, philosophy, or abstract models.' },
  { key: 'openness', textVi: 'Tôi sẵn sàng thử nghiệm cách làm việc khác với thói quen cũ.', textEn: 'I am willing to experiment beyond familiar routines.' },
  { key: 'conscientiousness', textVi: 'Tôi lập kế hoạch trước và giữ đúng cam kết thời hạn.', textEn: 'I plan ahead and reliably meet deadlines.' },
  { key: 'conscientiousness', textVi: 'Tôi chú ý đến chi tiết khi hoàn thiện công việc quan trọng.', textEn: 'I pay attention to detail on important tasks.' },
  { key: 'conscientiousness', textVi: 'Tôi duy trì thói quen làm việc ngay cả khi không còn hứng thú.', textEn: 'I maintain discipline even when motivation fades.' },
  { key: 'extraversion', textVi: 'Tôi cảm thấy có năng lượng khi trao đổi trong nhóm đông người.', textEn: 'I feel energized in group conversations.' },
  { key: 'extraversion', textVi: 'Tôi thường chủ động bắt chuyện với người mới.', textEn: 'I comfortably initiate conversations with new people.' },
  { key: 'extraversion', textVi: 'Tôi thích chia sẻ suy nghĩ ra bên ngoài để làm rõ vấn đề.', textEn: 'I like thinking out loud with others.' },
  { key: 'agreeableness', textVi: 'Tôi cố gắng hiểu góc nhìn của người khác trước khi phản biện.', textEn: 'I seek to understand others before debating.' },
  { key: 'agreeableness', textVi: 'Tôi ưu tiên hợp tác công bằng hơn là cạnh tranh gay gắt.', textEn: 'I value fair cooperation over harsh competition.' },
  { key: 'agreeableness', textVi: 'Người xung quanh thường tin cậy sự lắng nghe của tôi.', textEn: 'People often rely on my empathy and listening.' },
  { key: 'neuroticism', textVi: 'Tôi dễ lo lắng kéo dài khi có việc ngoài dự kiến.', textEn: 'I worry for long periods when plans shift.' },
  { key: 'neuroticism', textVi: 'Tâm trạng của tôi thay đổi nhanh trước lời phê bình.', textEn: 'My mood reacts sharply to criticism.' },
  { key: 'neuroticism', textVi: 'Tôi khó buông bỏ căng thẳng cuối ngày.', textEn: 'I find it difficult to unwind after stress.' },
];

export function PsychologyScreen({
  lang,
  bigFive,
  behavior,
  onSaveBigFive,
  onSaveBehavior,
}: {
  lang: Language;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  onSaveBigFive: (s: BigFiveScores) => Promise<void>;
  onSaveBehavior: (b: BehaviorProfile) => Promise<void>;
}) {
  const isVi = lang === 'vi';
  const [answers, setAnswers] = useState<number[]>(() => BIG_FIVE_ITEMS.map(() => 3));
  const [savingBF, setSavingBF] = useState(false);
  const [behForm, setBehForm] = useState<BehaviorProfile>(
    behavior ?? {
      decisionStyle: 'balanced',
      financialHabit: 'balanced',
      disciplineScore: 7,
      resilienceScore: 7,
      primarySkills: ['Phân tích', 'Giao tiếp'],
      socialBoundaryStyle: 'selective',
      updatedAt: new Date().toISOString(),
    }
  );
  const [skillsText, setSkillsText] = useState(behForm.primarySkills.join(', '));
  const [notice, setNotice] = useState('');

  const handleSubmitBF = async () => {
    setSavingBF(true);
    setNotice('');
    try {
      const sums: Record<string, number[]> = { openness: [], conscientiousness: [], extraversion: [], agreeableness: [], neuroticism: [] };
      BIG_FIVE_ITEMS.forEach((it, idx) => {
        const score0to100 = ((answers[idx] - 1) / 4) * 100;
        sums[it.key].push(score0to100);
      });
      const avg = (arr: number[]) => Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
      await onSaveBigFive({
        openness: avg(sums.openness),
        conscientiousness: avg(sums.conscientiousness),
        extraversion: avg(sums.extraversion),
        agreeableness: avg(sums.agreeableness),
        neuroticism: avg(sums.neuroticism),
        completedAt: new Date().toISOString(),
        itemCount: BIG_FIVE_ITEMS.length,
      });
      setNotice(isVi ? 'Đã cập nhật điểm sàng lọc Big Five.' : 'Updated Big Five screening profile.');
    } finally {
      setSavingBF(false);
    }
  };

  const handleSubmitBehavior = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveBehavior({
      ...behForm,
      primarySkills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
      updatedAt: new Date().toISOString(),
    });
    setNotice(isVi ? 'Đã lưu hồ sơ hành vi & năng lực.' : 'Saved behavior & capability profile.');
  };

  const traitRows = bigFive
    ? [
        { label: isVi ? 'Cởi mở trải nghiệm (O)' : 'Openness (O)', value: bigFive.openness },
        { label: isVi ? 'Tận tâm & Kỷ luật (C)' : 'Conscientiousness (C)', value: bigFive.conscientiousness },
        { label: isVi ? 'Hướng ngoại (E)' : 'Extraversion (E)', value: bigFive.extraversion },
        { label: isVi ? 'Dễ chịu & Hợp tác (A)' : 'Agreeableness (A)', value: bigFive.agreeableness },
        { label: isVi ? 'Nhạy cảm cảm xúc (N)' : 'Neuroticism (N)', value: bigFive.neuroticism },
      ]
    : [];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Modules 08 · 09 · 10 · 11"
        title={isVi ? 'Phân tích tâm lý, hành vi & năng lực' : 'Psychology, Behavior & Capabilities'}
        subtitle={
          isVi
            ? 'Bảng sàng lọc Big Five (mini-15 tự báo cáo) chỉ phục vụ tự nhận thức, không thay thế đánh giá tâm lý lâm sàng.'
            : 'Self-reported mini-15 Big Five screening for self-awareness; not a clinical assessment.'
        }
        epistemic="HYPOTHESIS"
        lang={lang}
      />

      {notice && (
        <p className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </p>
      )}

      {bigFive && (
        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Hồ sơ Big Five hiện tại' : 'Current Big Five Profile'}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {traitRows.map((tr) => (
              <div key={tr.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">{tr.label}</span>
                  <span className="font-mono tabular-nums text-[#E5C76B]">{tr.value}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800">
                  <div className="h-2 rounded-full bg-[#9B8CC2]" style={{ width: `${tr.value}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Khảo sát sàng lọc 15 câu (1 = Không đúng · 5 = Rất đúng)' : '15-Item Big Five Screening'}
          </h2>
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-2">
            {BIG_FIVE_ITEMS.map((item, idx) => (
              <div key={idx} className="border-b border-[#F5F2EA]/5 pb-3">
                <p className="text-xs text-slate-200">
                  {idx + 1}. {isVi ? item.textVi : item.textEn}
                </p>
                <div className="mt-2 flex gap-2">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => {
                        const copy = [...answers];
                        copy[idx] = score;
                        setAnswers(copy);
                      }}
                      className={`min-h-[36px] flex-1 rounded-lg border text-xs font-mono transition cursor-pointer ${
                        answers[idx] === score
                          ? 'border-[#D4AF37] bg-[#D4AF37] text-[#060913] font-semibold'
                          : 'border-[#F5F2EA]/10 bg-[#060913] text-slate-300 hover:border-[#D4AF37]/40'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={savingBF}
            onClick={handleSubmitBF}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-xs font-semibold text-[#060913] cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{isVi ? 'Tính & Lưu điểm Big Five' : 'Score & Save Big Five'}</span>
          </button>
        </Panel>

        <Panel className="lg:col-span-5">
          <form onSubmit={handleSubmitBehavior} className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Hành vi & Năng lực' : 'Behavior & Capability'}
            </h2>
            <div>
              <label htmlFor="bh-dec" className="mb-1 block text-xs text-slate-300">{isVi ? 'Phong cách ra quyết định' : 'Decision style'}</label>
              <select
                id="bh-dec"
                value={behForm.decisionStyle}
                onChange={(e) => setBehForm({ ...behForm, decisionStyle: e.target.value as BehaviorProfile['decisionStyle'] })}
                className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-sm text-[#F5F2EA]"
              >
                <option value="analytical">Phân tích dữ liệu</option>
                <option value="intuitive">Trực giác & kinh nghiệm</option>
                <option value="balanced">Cân bằng</option>
                <option value="cautious">Thận trọng / tránh rủi ro</option>
              </select>
            </div>
            <div>
              <label htmlFor="bh-fin" className="mb-1 block text-xs text-slate-300">{isVi ? 'Thói quen tài chính' : 'Financial habit'}</label>
              <select
                id="bh-fin"
                value={behForm.financialHabit}
                onChange={(e) => setBehForm({ ...behForm, financialHabit: e.target.value as BehaviorProfile['financialHabit'] })}
                className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-sm text-[#F5F2EA]"
              >
                <option value="conservative">Ưu tiên an toàn</option>
                <option value="balanced">Cân bằng tiết kiệm & tăng trưởng</option>
                <option value="growth">Ưu tiên tăng trưởng</option>
                <option value="opportunistic">Linh hoạt theo cơ hội</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bh-disc" className="mb-1 block text-xs text-slate-300">Kỷ luật (1–10)</label>
                <input id="bh-disc" type="number" min={1} max={10} value={behForm.disciplineScore} onChange={(e) => setBehForm({ ...behForm, disciplineScore: Number(e.target.value) })} className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 font-mono text-sm text-[#F5F2EA]" />
              </div>
              <div>
                <label htmlFor="bh-res" className="mb-1 block text-xs text-slate-300">Phục hồi (1–10)</label>
                <input id="bh-res" type="number" min={1} max={10} value={behForm.resilienceScore} onChange={(e) => setBehForm({ ...behForm, resilienceScore: Number(e.target.value) })} className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 font-mono text-sm text-[#F5F2EA]" />
              </div>
            </div>
            <div>
              <label htmlFor="bh-skills" className="mb-1 block text-xs text-slate-300">{isVi ? 'Kỹ năng nổi bật (phân cách bằng dấu phẩy)' : 'Key skills'}</label>
              <input id="bh-skills" type="text" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} className="min-h-[42px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3 text-sm text-[#F5F2EA]" />
            </div>
            <button type="submit" className="min-h-[44px] w-full rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-xs font-semibold text-[#E5C76B] cursor-pointer">
              {isVi ? 'Lưu hồ sơ hành vi' : 'Save Behavior Profile'}
            </button>
          </form>
        </Panel>
      </div>
    </div>
  );
}

export function CareerWealthScreen({
  lang,
  birth,
  behavior,
  onNavigate,
}: {
  lang: Language;
  birth: BirthProfile;
  behavior: BehaviorProfile | null;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={isVi ? 'Phân tích thực tế (tách biệt khỏi huyền học)' : 'Empirical Focus'}
        title={isVi ? 'Tài vận & Sự nghiệp' : 'Career & Wealth'}
        subtitle={
          isVi
            ? 'Không dùng ngày sinh để dự đoán lợi nhuận hay khuyên vay nợ. Tập trung vào kỹ năng, kỷ luật tích lũy và quản trị rủi ro.'
            : 'Focuses strictly on verifiable skills, savings habits, and risk management.'
        }
        epistemic="HYPOTHESIS"
        lang={lang}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">{isVi ? 'Biến số thực tế hiện có' : 'Active Empirical Variables'}</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>• {isVi ? 'Kỹ năng lõi: ' : 'Skills: '}{behavior?.primarySkills.join(', ') || 'Chưa cập nhật'}</li>
            <li>• {isVi ? 'Thói quen tài chính: ' : 'Financial habit: '}{behavior?.financialHabit ?? 'Chưa cập nhật'}</li>
            <li>• {isVi ? 'Mức kỷ luật cá nhân: ' : 'Discipline: '}{behavior ? `${behavior.disciplineScore}/10` : 'Chưa cập nhật'}</li>
            <li>• {isVi ? 'Mục tiêu khai báo: ' : 'Goals: '}{birth.currentGoals.length}</li>
          </ul>
          <button type="button" onClick={() => onNavigate('forecast')} className="mt-2 min-h-[42px] rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] cursor-pointer">
            {isVi ? 'Lập kịch bản dự báo sự nghiệp' : 'Create Career Forecast'}
          </button>
        </Panel>

        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">{isVi ? 'Nguyên tắc phòng ngừa rủi ro' : 'Risk Guardrails'}</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>• Duy trì quỹ dự phòng khẩn cấp 6 tháng chi phí sinh hoạt.</li>
            <li>• Không đưa ra quyết định đầu tư đòn bẩy hoặc vay nợ dựa trên lá số.</li>
            <li>• Chuyển hóa mọi mục tiêu quý tới thành dự báo cụ thể trong Prediction Ledger.</li>
            <li>• Đối với quyết định pháp lý hoặc thuế, tham khảo chuyên gia có chứng chỉ.</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}

export function RelationshipsScreen({
  lang,
  behavior,
  natal,
}: {
  lang: Language;
  behavior: BehaviorProfile | null;
  natal: NatalChart;
}) {
  const isVi = lang === 'vi';
  const venus = natal.planets.find((p) => p.id === 'venus');
  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Module 12 · Social Relationship Intelligence"
        title={isVi ? 'Tình duyên & Quan hệ xã hội' : 'Relationships & Boundaries'}
        subtitle={
          isVi
            ? 'Không gán nhãn người khác là "tiểu nhân" hay dự đoán phản bội từ ngày sinh. Tập trung vào giao tiếp và ranh giới lành mạnh.'
            : 'Focuses on healthy communication and observable boundaries rather than zodiac stereotypes.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">{isVi ? 'Phong cách kết nối & Ranh giới' : 'Connection & Boundary Style'}</h2>
          <p className="text-sm text-slate-300">
            {isVi ? 'Ranh giới xã hội tự khai: ' : 'Self-reported boundary style: '}
            <strong className="text-[#E5C76B]">{behavior?.socialBoundaryStyle ?? 'chưa cập nhật'}</strong>
          </p>
          <p className="text-sm text-slate-300">
            {isVi ? 'Biểu tượng Sao Kim (Venus): ' : 'Venus (symbolic): '}
            {venus ? `${venus.sign.nameVi} (Nhà ${venus.house})` : '—'}
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            {isVi
              ? 'Độ tương thích bền vững đến từ sự minh bạch giá trị, tôn trọng ranh giới, giữ lời hứa và cách xử lý bất đồng — những yếu tố có thể quan sát trực tiếp theo thời gian.'
              : 'Lasting compatibility comes from shared values, mutual respect for boundaries, reliability, and conflict resolution.'}
          </p>
        </Panel>

        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">{isVi ? 'Checklist đánh giá quan hệ dựa trên hành vi' : 'Observable Relationship Checklist'}</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>• Nhất quán giữa lời nói và hành động khi có áp lực?</li>
            <li>• Tôn trọng quyền từ chối và ranh giới thời gian cá nhân?</li>
            <li>• Minh bạch rõ ràng khi liên quan đến tiền bạc hoặc cam kết chung?</li>
            <li>• Sẵn sàng lắng nghe phản hồi mà không quy chụp cá nhân?</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
