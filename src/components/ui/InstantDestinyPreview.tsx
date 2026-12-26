import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass } from 'lucide-react';
import { AstrolabeCrestIcon } from './BrandMarks';
import type { BirthProfile, Language } from '../../lib/types';
import { calculateBatTu } from '../../lib/calculations/battu';
import { calculateNatalChart } from '../../lib/calculations/astrology';
import { calculateNumerology } from '../../lib/calculations/numerology';
import { DAILY_MODE_META, computeDailyPulse } from '../../lib/calculations/dailyPulse';

export type InstantBirthDraft = Omit<BirthProfile, 'id' | 'userId' | 'updatedAt'>;

export function InstantDestinyPreview({
  lang,
  onOpenFullWorkspace,
}: {
  lang: Language;
  onOpenFullWorkspace: (draft: InstantBirthDraft) => void;
}) {
  const isVi = lang === 'vi';
  const [name, setName] = useState('');
  const [dateStr, setDateStr] = useState('1995-05-14');
  const [hourStr, setHourStr] = useState('09');

  const preview = useMemo(() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (year < 1920 || year > 2026 || month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }
    const hour = Math.max(0, Math.min(23, Number(hourStr) || 9));
    const profile: BirthProfile = {
      id: 'preview-draft',
      userId: 'preview-guest',
      label: isVi ? 'Xem nhanh' : 'Quick Preview',
      fullName: name.trim(),
      inputType: 'solar',
      year,
      month,
      day,
      hour,
      minute: 0,
      timeCertainty: 'approximate',
      genderConvention: 'male',
      birthPlace: isVi ? 'TP. Hồ Chí Minh, Việt Nam' : 'Global Default (UTC+7)',
      latitude: 10.7769,
      longitude: 106.7009,
      timezoneOffsetHours: 7,
      timezoneIana: 'Asia/Ho_Chi_Minh',
      currentGoals: [],
      updatedAt: new Date().toISOString(),
    };
    try {
      const batTu = calculateBatTu(profile);
      const natal = calculateNatalChart(profile);
      const numerology = calculateNumerology(profile);
      const pulse = computeDailyPulse({ birth: profile, batTu, natal });
      const draft: InstantBirthDraft = {
        label: profile.label,
        fullName: profile.fullName,
        inputType: profile.inputType,
        year: profile.year,
        month: profile.month,
        day: profile.day,
        hour: profile.hour,
        minute: profile.minute,
        timeCertainty: profile.timeCertainty,
        genderConvention: profile.genderConvention,
        birthPlace: profile.birthPlace,
        latitude: profile.latitude,
        longitude: profile.longitude,
        timezoneOffsetHours: profile.timezoneOffsetHours,
        timezoneIana: profile.timezoneIana,
        currentGoals: [],
      };
      return { batTu, natal, numerology, pulse, draft };
    } catch {
      return null;
    }
  }, [dateStr, hourStr, name, isVi]);

  const modeMeta = preview ? DAILY_MODE_META[preview.pulse.mode] : null;

  return (
    <section
      id="instant-preview"
      className="relative overflow-hidden border-b border-[#D4AF37]/15 bg-[#080D1B]/90"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch">
          {/* Left: Fast zero-friction form */}
          <div className="flex flex-col justify-center space-y-5 lg:col-span-5">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-[#E5C76B]">
                <AstrolabeCrestIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{isVi ? 'Trải nghiệm trong 5 giây · Không cần đăng nhập' : '5-Second Live Preview · No Login Needed'}</span>
              </p>
              <h2 className="mt-3 font-display text-3xl font-semibold leading-[1.12] text-[#F5F2EA] sm:text-4xl text-balance">
                {isVi ? 'Khám phá chữ ký đa hệ thống của riêng bạn' : 'Reveal Your Cross-System Signature'}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                {isVi
                  ? 'Tính toán tức thời bằng công thức thiên văn xác định: Bát Tự Tiết Khí, Chiêm tinh Tropical, Thần số học và nhịp năng lượng hôm nay.'
                  : 'Computed instantaneously on your device using deterministic formulas: Four Pillars, Western Astrology, Numerology, and today’s rhythm.'}
              </p>
            </div>

            <div className="space-y-3.5 rounded-2xl border border-[#D4AF37]/20 bg-[#060913]/80 p-5">
              <div>
                <label htmlFor="preview-name" className="block text-xs font-medium text-slate-300">
                  {isVi ? 'Tên của bạn (tùy chọn)' : 'Your Name (optional)'}
                </label>
                <input
                  id="preview-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isVi ? 'Ví dụ: Minh Anh' : 'e.g. Alex Mercer'}
                  maxLength={60}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#0A1020] px-3.5 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="preview-date" className="block text-xs font-medium text-slate-300">
                    {isVi ? 'Ngày sinh dương lịch' : 'Birth Date (Solar)'}
                  </label>
                  <input
                    id="preview-date"
                    type="date"
                    min="1920-01-01"
                    max="2026-12-31"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#0A1020] px-3.5 font-mono text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60"
                  />
                </div>
                <div>
                  <label htmlFor="preview-hour" className="block text-xs font-medium text-slate-300">
                    {isVi ? 'Giờ sinh' : 'Hour'}
                  </label>
                  <select
                    id="preview-hour"
                    value={hourStr}
                    onChange={(e) => setHourStr(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/12 bg-[#0A1020] px-3 font-mono text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={String(h).padStart(2, '0')}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={!preview}
                onClick={() => preview && onOpenFullWorkspace(preview.draft)}
                className="btn-sheen inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-sm font-semibold text-[#060913] transition hover:brightness-105 disabled:opacity-50 cursor-pointer"
              >
                <span>{isVi ? 'Mở lá số đầy đủ & Hội đồng 7 AI' : 'Unlock Full Chart & 7-Agent Council'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Right: Live Museum-Grade Preview Card */}
          <div className="flex flex-col justify-between rounded-3xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#0E162B] via-[#090F1E] to-[#050811] p-6 sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/15 pb-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E5C76B]">
                  {isVi ? 'Bản xem trước trực tiếp · Omni Destiny Fusion' : 'Live Computed Signature · ODF'}
                </p>
                <h3 className="mt-1 font-display text-2xl font-semibold text-[#F5F2EA] sm:text-3xl">
                  {name.trim() || (isVi ? 'Hồ sơ của bạn' : 'Your Personal Blueprint')}
                </h3>
              </div>
              {preview && modeMeta && (
                <div className="text-right">
                  <p className="font-mono text-xs tabular-nums text-slate-400">
                    {isVi ? 'Nhịp hôm nay' : 'Today’s Rhythm'}
                  </p>
                  <p className={`text-sm font-semibold ${modeMeta.textClass}`}>
                    {isVi ? modeMeta.shortVi : modeMeta.shortEn} · <span className="font-mono tabular-nums">{preview.pulse.compositeScore}/100</span>
                  </p>
                </div>
              )}
            </div>

            {preview ? (
              <div className="my-6 grid gap-4 sm:grid-cols-2">
                <div className="space-y-1 rounded-2xl border border-[#F5F2EA]/8 bg-[#060913]/65 p-4">
                  <p className="text-[11px] text-slate-400">{isVi ? 'Bát Tự Nhật Chủ' : 'Four Pillars Day Master'}</p>
                  <p className="font-display text-2xl font-semibold text-[#F8E8B0]">
                    {preview.batTu.dayMaster.stemName} · {preview.batTu.dayMaster.element}
                  </p>
                  <p className="text-xs text-slate-400">
                    {preview.batTu.dayMaster.strengthEstimate} · {preview.batTu.solarTermAtBirth}
                  </p>
                </div>

                <div className="space-y-1 rounded-2xl border border-[#F5F2EA]/8 bg-[#060913]/65 p-4">
                  <p className="text-[11px] text-slate-400">{isVi ? 'Chiêm tinh (Mặt Trời · Trăng)' : 'Western Sun & Moon'}</p>
                  <p className="font-display text-2xl font-semibold text-[#F5F2EA]">
                    {preview.natal.sunSign.symbol} {isVi ? preview.natal.sunSign.nameVi : preview.natal.sunSign.nameEn}
                  </p>
                  <p className="text-xs text-slate-400">
                    ☽ {isVi ? preview.natal.moonSign.nameVi : preview.natal.moonSign.nameEn} · ↑ {isVi ? preview.natal.ascendant.sign.nameVi : preview.natal.ascendant.sign.nameEn}
                  </p>
                </div>

                <div className="space-y-1 rounded-2xl border border-[#F5F2EA]/8 bg-[#060913]/65 p-4">
                  <p className="text-[11px] text-slate-400">{isVi ? 'Thần số Đường đời' : 'Pythagorean Life Path'}</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#E5C76B]">
                    #{preview.numerology.lifePath}
                  </p>
                  <p className="text-xs text-slate-400">
                    {isVi
                      ? `Năm cá nhân ${preview.numerology.personalYear} · Ngày số ${preview.pulse.personalDay ?? preview.pulse.universalDay}`
                      : `Personal Year ${preview.numerology.personalYear} · Day #${preview.pulse.personalDay ?? preview.pulse.universalDay}`}
                  </p>
                </div>

                <div className="space-y-1 rounded-2xl border border-[#F5F2EA]/8 bg-[#060913]/65 p-4">
                  <p className="text-[11px] text-slate-400">{isVi ? 'Khung giờ vàng hôm nay' : 'Today’s Golden Windows'}</p>
                  <p className="font-mono text-base font-semibold tabular-nums text-sky-200">
                    {preview.pulse.goldenWindows[0].timeRange}
                  </p>
                  <p className="font-mono text-xs tabular-nums text-slate-400">
                    & {preview.pulse.goldenWindows[1].timeRange}
                  </p>
                </div>
              </div>
            ) : (
              <div className="my-10 text-center text-sm text-slate-400">
                {isVi ? 'Chọn một ngày sinh hợp lệ (1920–2026) để xem kết quả ngay.' : 'Enter a valid birth date (1920–2026) to compute your live preview.'}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F5F2EA]/8 pt-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                <span>
                  {isVi
                    ? 'Xử lý hoàn toàn trên trình duyệt · Bảo mật tuyệt đối · Lớp SYMBOLIC'
                    : 'Computed privately in-browser · Zero tracking · SYMBOLIC layer'}
                </span>
              </span>
              {preview && (
                <span className="font-mono text-[11px] text-[#E5C76B]">
                  {preview.pulse.dayPillarCanChi}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
