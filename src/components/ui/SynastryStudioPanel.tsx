import React, { useMemo, useState } from 'react';
import { CheckCircle2, HeartHandshake, RotateCcw, Users } from 'lucide-react';
import type { BirthProfile, Language } from '../../lib/types';
import {
  computeSynastry,
  type SynastryLens,
  type SynastryReport,
} from '../../lib/calculations/synastry';
import { isValidSolarDate } from '../../lib/calculations/birthValidation';
import { Panel } from './Primitives';

const HISTORY_KEY = 'tm_synastry_history_v1';

interface SavedSynastryItem {
  id: string;
  nameB: string;
  dateB: string;
  hourB: number;
  lens: SynastryLens;
  score: number;
  archetypeVi: string;
  archetypeEn: string;
}

function loadHistory(): SavedSynastryItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(items: SavedSynastryItem[]): void {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 6)));
  } catch {
    // ignore storage errors
  }
}

export function SynastryStudioPanel({
  lang,
  birthA,
}: {
  lang: Language;
  birthA: BirthProfile;
}) {
  const isVi = lang === 'vi';
  const [nameB, setNameB] = useState('');
  const [dateB, setDateB] = useState('');
  const [hourB, setHourB] = useState('10');
  const [lens, setLens] = useState<SynastryLens>('partner');
  const [report, setReport] = useState<SynastryReport | null>(null);
  const [history, setHistory] = useState<SavedSynastryItem[]>(() =>
    typeof window !== 'undefined' ? loadHistory() : []
  );
  const [error, setError] = useState<string | null>(null);

  const lensOptions: { id: SynastryLens; vi: string; en: string }[] = [
    { id: 'partner', vi: 'Tình duyên & Hôn nhân', en: 'Partner' },
    { id: 'cofounder', vi: 'Đồng sáng lập', en: 'Co-founder' },
    { id: 'team', vi: 'Đồng đội & Cố vấn', en: 'Team / Mentor' },
  ];

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = nameB.trim();
    if (!trimmedName) {
      setError(isVi ? 'Vui lòng nhập tên người bạn muốn đối chiếu.' : 'Please enter the other person’s name.');
      return;
    }
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateB);
    if (!match) {
      setError(isVi ? 'Ngày sinh chưa hợp lệ.' : 'Please select a valid birth date.');
      return;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!isValidSolarDate(year, month, day)) {
      setError(
        isVi
          ? `Ngày dương lịch ${day}/${month}/${year} không tồn tại (hỗ trợ 1900–2100).`
          : `Solar date ${dateB} is invalid (1900–2100).`
      );
      return;
    }
    const hour = Math.max(0, Math.min(23, Number(hourB) || 10));

    const profileB: BirthProfile = {
      id: `syn-${Date.now()}`,
      userId: birthA.userId,
      label: trimmedName,
      fullName: trimmedName,
      inputType: 'solar',
      year,
      month,
      day,
      hour,
      minute: 0,
      timeCertainty: 'approximate',
      genderConvention: 'male',
      birthPlace: birthA.birthPlace,
      latitude: birthA.latitude,
      longitude: birthA.longitude,
      timezoneOffsetHours: birthA.timezoneOffsetHours,
      timezoneIana: birthA.timezoneIana,
      currentGoals: [],
      updatedAt: new Date().toISOString(),
    };

    const computed = computeSynastry(birthA, profileB, lens);
    setReport(computed);

    const entry: SavedSynastryItem = {
      id: `${trimmedName}-${dateB}-${lens}`,
      nameB: trimmedName,
      dateB,
      hourB: hour,
      lens,
      score: computed.compositeScore,
      archetypeVi: computed.archetypeVi,
      archetypeEn: computed.archetypeEn,
    };
    const next = [entry, ...history.filter((h) => h.id !== entry.id)];
    setHistory(next);
    saveHistory(next);
  };

  const activeLensLabel = useMemo(
    () => lensOptions.find((l) => l.id === lens)?.[isVi ? 'vi' : 'en'] ?? '',
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lens, isVi]
  );

  return (
    <Panel className="space-y-6 border-[#D4AF37]/30 bg-gradient-to-br from-[#0E162B] via-[#090F1E] to-[#060913]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D4AF37]/15 pb-4">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5C76B]">
            <HeartHandshake className="h-4 w-4" aria-hidden="true" />
            <span>{isVi ? 'Phòng thí nghiệm Tương hợp Đa hệ thống' : 'Cross-System Synastry Studio'}</span>
          </p>
          <h2 className="font-display text-3xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Đối chiếu Bản mệnh Đôi (Đông – Tây – Số học)' : 'Dual-Chart Synergy Analysis'}
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-slate-400">
            {isVi
              ? `So sánh hồ sơ của bạn (${birthA.fullName || 'Bạn'}) với người đồng hành, đồng sáng lập hoặc đồng đội. Mọi nhận định phục vụ giao tiếp lành mạnh (lớp SYMBOLIC), không phán xét hay gán nhãn cá nhân.`
              : `Compare your profile (${birthA.fullName || 'You'}) with a partner, co-founder, or teammate across Four Pillars, Western Sun/Moon, and Numerology.`}
          </p>
        </div>
        {report && (
          <button
            type="button"
            onClick={() => setReport(null)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#F5F2EA]/12 px-3 text-xs text-slate-300 transition hover:bg-[#F5F2EA]/5 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVi ? 'Đối chiếu người khác' : 'New comparison'}</span>
          </button>
        )}
      </div>

      {/* Form */}
      <form onSubmit={handleAnalyze} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label htmlFor="syn-name" className="block text-xs font-medium text-slate-300">
              {isVi ? 'Họ tên người đối chiếu' : 'Second Person’s Name'}
            </label>
            <input
              id="syn-name"
              type="text"
              value={nameB}
              onChange={(e) => setNameB(e.target.value)}
              placeholder={isVi ? 'Ví dụ: Thảo Nguyên' : 'e.g. Jordan Lee'}
              maxLength={60}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913] px-3.5 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/60"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="syn-date" className="block text-xs font-medium text-slate-300">
              {isVi ? 'Ngày sinh dương lịch' : 'Birth Date (Solar)'}
            </label>
            <input
              id="syn-date"
              type="date"
              min="1920-01-01"
              max="2026-12-31"
              value={dateB}
              onChange={(e) => setDateB(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913] px-3.5 font-mono text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="syn-hour" className="block text-xs font-medium text-slate-300">
              {isVi ? 'Giờ sinh (ước lượng)' : 'Birth Hour'}
            </label>
            <select
              id="syn-hour"
              value={hourB}
              onChange={(e) => setHourB(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913] px-3 font-mono text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60"
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={String(h)}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={isVi ? 'Chọn góc nhìn mối quan hệ' : 'Select relationship lens'}
            className="flex flex-wrap gap-1 rounded-xl border border-[#D4AF37]/20 bg-[#060913] p-1"
          >
            {lensOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={lens === opt.id}
                onClick={() => setLens(opt.id)}
                className={`seg-tab min-h-[38px] rounded-lg px-3.5 whitespace-nowrap cursor-pointer ${
                  lens === opt.id ? 'seg-tab-active' : 'text-slate-300 hover:text-[#F8E8B0]'
                }`}
              >
                {isVi ? opt.vi : opt.en}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="btn-sheen inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-xs font-semibold text-[#060913] cursor-pointer whitespace-nowrap"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>{isVi ? 'Phân tích độ cộng hưởng' : 'Run Synergy Analysis'}</span>
          </button>
        </div>

        {error && <p className="text-xs text-rose-300">{error}</p>}
      </form>

      {/* Live Result */}
      {report && (
        <div className="space-y-5 border-t border-[#D4AF37]/15 pt-5" data-testid="synastry-result">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-400">
                {report.personAName} <span className="text-[#D4AF37]">×</span> {report.personBName} · {activeLensLabel}
              </p>
              <h3 className="mt-1 font-display text-3xl font-semibold text-[#F8E8B0]">
                {isVi ? report.archetypeVi : report.archetypeEn}
              </h3>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-400">{isVi ? 'Chỉ số cộng hưởng' : 'Synergy Index'}</p>
              <p className="font-mono text-4xl font-semibold tabular-nums text-[#E5C76B]">
                {report.compositeScore}%
              </p>
            </div>
          </div>

          {/* 3 Cross-System Bars */}
          <div className="grid gap-4 md:grid-cols-3">
            {report.dimensions.map((d) => (
              <div key={d.id} className="space-y-2 rounded-2xl border border-[#F5F2EA]/10 bg-[#060913]/70 p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#F5F2EA]">{isVi ? d.labelVi : d.labelEn}</span>
                  <span className="font-mono font-semibold tabular-nums text-[#E5C76B]">{d.score}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F5F2EA]/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F8E8B0] transition-all duration-500"
                    style={{ width: `${d.score}%` }}
                  />
                </div>
                <p className="font-mono text-[11px] text-sky-200">{d.pairLabel}</p>
                <p className="text-xs leading-relaxed text-slate-300">{isVi ? d.summaryVi : d.summaryEn}</p>
              </div>
            ))}
          </div>

          {/* Strengths / Friction / Actionable Playbook */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-emerald-300">
                {isVi ? 'Điểm cộng hưởng tự nhiên' : 'Natural Strengths'}
              </h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                {(isVi ? report.strengthsVi : report.strengthsEn).map((s, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-amber-200">
                {isVi ? 'Điểm cần lưu ý khi áp lực' : 'Watch-outs Under Stress'}
              </h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                {(isVi ? report.frictionPointsVi : report.frictionPointsEn).map((s, i) => (
                  <li key={i}>· {s}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[#E5C76B]">
                {isVi ? 'Kế hoạch giao tiếp thực tế' : 'Practical Playbook'}
              </h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                {(isVi ? report.playbookVi : report.playbookEn).map((s, i) => (
                  <li key={i}>· {s}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Recent Comparisons */}
      {history.length > 0 && (
        <div className="space-y-2 border-t border-[#F5F2EA]/8 pt-4">
          <p className="text-[11px] font-medium text-slate-400">
            {isVi ? 'Lịch sử đối chiếu gần đây (lưu cục bộ)' : 'Recent comparisons (local)'}
          </p>
          <div className="flex flex-wrap gap-2">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setNameB(item.nameB);
                  setDateB(item.dateB);
                  setHourB(String(item.hourB));
                  setLens(item.lens);
                }}
                className="inline-flex min-h-[34px] items-center gap-2 rounded-lg border border-[#F5F2EA]/10 bg-[#060913]/60 px-3 text-xs text-slate-200 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
              >
                <span>{item.nameB}</span>
                <span className="font-mono text-[11px] text-[#E5C76B]">{item.score}%</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}
