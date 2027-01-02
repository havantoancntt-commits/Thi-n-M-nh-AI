import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Calendar, CheckCircle2, ChevronDown, ChevronUp, Sparkles, UserCheck } from 'lucide-react';
import { AstrolabeCrestIcon } from './BrandMarks';
import { CITY_PRESETS, validateBirthInput } from '../../lib/calculations/birthValidation';
import type { BirthProfile, Language, ScreenId } from '../../lib/types';

export type BirthSaveSyncStatus =
  | 'synced'
  | 'local-guest'
  | 'local-consent-needed'
  | 'local-offline';

export interface BirthSaveResult {
  syncStatus: BirthSaveSyncStatus;
}

export type BirthPayloadInput = Omit<BirthProfile, 'id' | 'userId' | 'updatedAt'>;

export interface BirthActionContextValue {
  defaultFullName?: string;
  guestDraft?: BirthProfile | null;
  onQuickSaveBirth?: (payload: BirthPayloadInput) => Promise<BirthSaveResult | void>;
  onApplyGuestDraft?: () => Promise<void> | void;
  onOpenFullBirthEntry?: () => void;
}

const BirthActionContext = createContext<BirthActionContextValue>({});

export function BirthActionProvider({
  value,
  children,
}: {
  value: BirthActionContextValue;
  children: React.ReactNode;
}) {
  return <BirthActionContext.Provider value={value}>{children}</BirthActionContext.Provider>;
}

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
  const { defaultFullName, guestDraft, onQuickSaveBirth, onApplyGuestDraft, onOpenFullBirthEntry } =
    useContext(BirthActionContext);

  const [expanded, setExpanded] = useState(false);
  const [fullName, setFullName] = useState(() => defaultFullName?.trim() || '');
  const [inputType, setInputType] = useState<'solar' | 'lunar'>('solar');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [hour, setHour] = useState('09');
  const [minute, setMinute] = useState('00');
  const [unknownTime, setUnknownTime] = useState(false);
  const [isLunarLeapMonth, setIsLunarLeapMonth] = useState(false);
  const [genderConvention, setGenderConvention] = useState<'male' | 'female'>('male');
  const [cityLabel, setCityLabel] = useState(CITY_PRESETS[0].label);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (!expanded) return;
    const t = window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    return () => window.clearTimeout(t);
  }, [expanded]);

  const handleOpenPrimary = () => {
    if (onQuickSaveBirth) {
      if (!expanded && !fullName && defaultFullName?.trim()) {
        setFullName(defaultFullName.trim());
      }
      setExpanded((prev) => !prev);
      setError('');
      return;
    }
    if (onOpenFullBirthEntry) onOpenFullBirthEntry();
    else onNavigate('birth-input');
  };

  const handleOpenFull = () => {
    if (onOpenFullBirthEntry) onOpenFullBirthEntry();
    else onNavigate('birth-input');
  };

  const handleApplyGuest = async () => {
    if (!onApplyGuestDraft) return;
    setSaving(true);
    setError('');
    try {
      await onApplyGuestDraft();
    } catch (err) {
      setError((err as Error).message || (isVi ? 'Không thể áp dụng hồ sơ.' : 'Could not apply profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQuickSaveBirth) return;
    setError('');

    const d = Number(day);
    const m = Number(month);
    const y = Number(year);
    const h = unknownTime ? 12 : Math.max(0, Math.min(23, Number(hour)));
    const min = unknownTime ? 0 : Math.max(0, Math.min(59, Number(minute)));
    const city = CITY_PRESETS.find((c) => c.label === cityLabel) ?? CITY_PRESETS[0];

    if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(y)) {
      setError(isVi ? 'Vui lòng nhập đủ Ngày / Tháng / Năm sinh.' : 'Please enter valid Day / Month / Year.');
      return;
    }

    const validation = validateBirthInput({
      inputType,
      year: y,
      month: m,
      day: d,
      hour: h,
      minute: min,
      isLunarLeapMonth: inputType === 'lunar' ? isLunarLeapMonth : false,
      latitude: city.lat,
      longitude: city.lon,
      timezoneOffsetHours: city.tz,
    });
    if (!validation.valid) {
      setError(
        isVi
          ? validation.errorVi || 'Ngày giờ sinh chưa hợp lệ.'
          : validation.errorEn || 'Invalid birth details.'
      );
      return;
    }

    setSaving(true);
    try {
      await onQuickSaveBirth({
        label: isVi ? 'Hồ sơ chính' : 'Primary profile',
        fullName: fullName.trim() || (isVi ? 'Bản mệnh' : 'Profile'),
        inputType,
        year: y,
        month: m,
        day: d,
        hour: h,
        minute: min,
        isLunarLeapMonth: inputType === 'lunar' ? isLunarLeapMonth : false,
        timeCertainty: unknownTime ? 'unknown' : 'exact',
        genderConvention,
        birthPlace: city.label,
        latitude: city.lat,
        longitude: city.lon,
        timezoneOffsetHours: city.tz,
        timezoneIana: city.iana,
        currentGoals: [],
      });
    } catch (err) {
      setError(
        (err as Error).message ||
          (isVi ? 'Không thể lưu dữ liệu sinh. Vui lòng thử lại.' : 'Failed to save birth details.')
      );
    } finally {
      setSaving(false);
    }
  };

  const guestSummary = guestDraft
    ? `${guestDraft.fullName ? `${guestDraft.fullName} · ` : ''}${String(guestDraft.day).padStart(2, '0')}/${String(guestDraft.month).padStart(2, '0')}/${guestDraft.year}`
    : null;

  return (
    <div className="panel-luxury mx-auto flex max-w-2xl flex-col items-center justify-center space-y-5 rounded-3xl border border-[#D4AF37]/25 bg-[#0A1020]/88 p-6 text-center sm:p-10">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/10">
        <Calendar className="h-6 w-6 text-[#E5C76B]" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[#E5C76B]">
          <AstrolabeCrestIcon className="h-3.5 w-3.5" />
          <span>{isVi ? 'Nhập 1 lần · Đồng bộ toàn ứng dụng' : 'Enter Once · Syncs Everywhere'}</span>
        </p>
        <h2 className="font-display text-3xl font-semibold text-[#F5F2EA]">
          {isVi
            ? titleVi || 'Nhập thông tin sinh của bạn để tính toán'
            : titleEn || 'Enter your birth details to calculate'}
        </h2>
        <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-300">
          {isVi
            ? 'Thiên Mệnh AI không dùng hồ sơ giả lập. Chỉ cần nhập 1 lần tại đây — toàn bộ Tử Vi, Bát Tự, Chiêm tinh, Biểu đồ & Graph sẽ tự động mở khóa và lưu bền vững.'
            : 'Zero fake profiles. Enter once here to unlock and persist every Eastern & Western chart across the app.'}
        </p>
      </div>

      {/* 1-tap reuse when a local guest birth profile already exists on this device */}
      {guestDraft && onApplyGuestDraft && (
        <button
          type="button"
          onClick={() => void handleApplyGuest()}
          disabled={saving}
          data-testid="apply-guest-birth-btn"
          className="inline-flex min-h-[44px] w-full max-w-md items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-60 cursor-pointer"
        >
          <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {isVi
              ? `Dùng ngay hồ sơ đã nhập trên máy (${guestSummary})`
              : `Use saved device profile (${guestSummary})`}
          </span>
        </button>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleOpenPrimary}
          aria-expanded={onQuickSaveBirth ? expanded : undefined}
          data-testid="birth-required-primary-btn"
          className="btn-sheen inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-6 text-xs font-semibold text-[#060913] transition hover:brightness-105 cursor-pointer"
        >
          <span>{isVi ? 'Nhập ngày giờ sinh ngay' : 'Enter Birth Data'}</span>
          {onQuickSaveBirth &&
            (expanded ? (
              <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
            ))}
        </button>
        <button
          type="button"
          onClick={() => onNavigate('kinh-dich')}
          className="min-h-[46px] rounded-xl border border-[#D4AF37]/35 px-5 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer"
        >
          {isVi ? 'Mở Kinh Dịch 64 quẻ' : 'Open I Ching'}
        </button>
      </div>

      {/* Inline 1-step quick birth entry — zero page jump, unlocks current screen instantly */}
      {expanded && onQuickSaveBirth && (
        <form
          ref={formRef}
          onSubmit={handleQuickSubmit}
          data-testid="inline-birth-form"
          className="w-full max-w-lg space-y-4 rounded-2xl border border-[#D4AF37]/30 bg-[#060913]/85 p-4 text-left sm:p-5 scroll-mt-20"
        >
          <div className="flex flex-col items-start gap-2.5 border-b border-[#F5F2EA]/10 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E5C76B]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{isVi ? 'Nhập nhanh 1 lần · Mở ngay trang này' : 'Quick One-Time Entry'}</span>
            </span>
            <div className="inline-flex shrink-0 rounded-lg border border-[#F5F2EA]/12 bg-[#0A1020] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setInputType('solar');
                  setIsLunarLeapMonth(false);
                }}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition cursor-pointer ${
                  inputType === 'solar'
                    ? 'bg-[#D4AF37] text-[#060913]'
                    : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                {isVi ? 'Dương lịch' : 'Solar'}
              </button>
              <button
                type="button"
                onClick={() => setInputType('lunar')}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition cursor-pointer ${
                  inputType === 'lunar'
                    ? 'bg-[#D4AF37] text-[#060913]'
                    : 'text-slate-300 hover:text-[#F5F2EA]'
                }`}
              >
                {isVi ? 'Âm lịch' : 'Lunar'}
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="qb-name" className="mb-1 block text-[11px] font-medium text-slate-300">
                {isVi ? 'Họ và tên (Thần số học)' : 'Full name'}
              </label>
              <input
                id="qb-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={isVi ? 'Ví dụ: Nguyễn Minh Anh' : 'e.g. Alex Mercer'}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-slate-300">
                {isVi ? 'Giới tính (Âm/Dương nam nữ)' : 'Gender convention'}
              </span>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] p-1">
                <button
                  type="button"
                  onClick={() => setGenderConvention('male')}
                  className={`min-h-[34px] rounded-lg text-xs font-medium transition cursor-pointer ${
                    genderConvention === 'male'
                      ? 'bg-[#D4AF37]/20 text-[#E5C76B] border border-[#D4AF37]/45'
                      : 'text-slate-400 hover:text-[#F5F2EA]'
                  }`}
                >
                  {isVi ? 'Nam' : 'Male'}
                </button>
                <button
                  type="button"
                  onClick={() => setGenderConvention('female')}
                  className={`min-h-[34px] rounded-lg text-xs font-medium transition cursor-pointer ${
                    genderConvention === 'female'
                      ? 'bg-[#D4AF37]/20 text-[#E5C76B] border border-[#D4AF37]/45'
                      : 'text-slate-400 hover:text-[#F5F2EA]'
                  }`}
                >
                  {isVi ? 'Nữ' : 'Female'}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="qb-day" className="mb-1 block text-[11px] font-medium text-slate-300">
                {isVi ? 'Ngày' : 'Day'}
              </label>
              <input
                id="qb-day"
                type="number"
                inputMode="numeric"
                required
                min={1}
                max={31}
                placeholder="16"
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3 font-mono text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="qb-month" className="mb-1 block text-[11px] font-medium text-slate-300">
                {isVi ? 'Tháng' : 'Month'}
              </label>
              <input
                id="qb-month"
                type="number"
                inputMode="numeric"
                required
                min={1}
                max={12}
                placeholder="08"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3 font-mono text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="qb-year" className="mb-1 block text-[11px] font-medium text-slate-300">
                {isVi ? 'Năm' : 'Year'}
              </label>
              <input
                id="qb-year"
                type="number"
                inputMode="numeric"
                required
                min={1900}
                max={2100}
                placeholder="1995"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3 font-mono text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>

          {inputType === 'lunar' && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isLunarLeapMonth}
                onChange={(e) => setIsLunarLeapMonth(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37]"
              />
              <span>{isVi ? 'Tháng nhuận âm lịch' : 'Lunar leap month'}</span>
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="qb-hour" className="text-[11px] font-medium text-slate-300">
                  {isVi ? 'Giờ : Phút' : 'Hour : Min'}
                </label>
                <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={unknownTime}
                    onChange={(e) => setUnknownTime(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#D4AF37]"
                  />
                  <span>{isVi ? 'Không rõ giờ' : 'Unknown'}</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="qb-hour"
                  type="number"
                  inputMode="numeric"
                  disabled={unknownTime}
                  min={0}
                  max={23}
                  value={unknownTime ? '12' : hour}
                  onChange={(e) => setHour(e.target.value)}
                  aria-label={isVi ? 'Giờ sinh' : 'Birth hour'}
                  className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3 font-mono text-sm text-[#F5F2EA] disabled:opacity-45 focus:border-[#D4AF37] focus:outline-none"
                />
                <input
                  id="qb-min"
                  type="number"
                  inputMode="numeric"
                  disabled={unknownTime}
                  min={0}
                  max={59}
                  value={unknownTime ? '00' : minute}
                  onChange={(e) => setMinute(e.target.value)}
                  aria-label={isVi ? 'Phút sinh' : 'Birth minute'}
                  className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3 font-mono text-sm text-[#F5F2EA] disabled:opacity-45 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>
            <div className="sm:col-span-7">
              <label htmlFor="qb-city" className="mb-1 block text-[11px] font-medium text-slate-300">
                {isVi ? 'Nơi sinh (tự tính múi giờ & tọa độ)' : 'Birth city'}
              </label>
              <select
                id="qb-city"
                value={cityLabel}
                onChange={(e) => setCityLabel(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#0A1020] px-3 text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
              >
                {CITY_PRESETS.map((c) => (
                  <option key={c.label} value={c.label}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="submit"
              disabled={saving}
              data-testid="inline-birth-submit-btn"
              className="btn-sheen inline-flex min-h-[46px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-xs font-semibold text-[#060913] transition hover:brightness-105 disabled:opacity-60 cursor-pointer sm:w-auto"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {saving
                  ? isVi
                    ? 'Đang mở khóa…'
                    : 'Unlocking…'
                  : isVi
                    ? 'Lưu 1 lần & xem ngay'
                    : 'Save Once & Open'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleOpenFull}
              className="min-h-[38px] whitespace-nowrap text-center text-[11px] font-medium text-slate-400 underline-offset-4 transition hover:text-[#E5C76B] hover:underline cursor-pointer sm:text-right"
            >
              {isVi ? 'Nhập chi tiết (tọa độ, mục tiêu)' : 'Detailed entry (coords, goals)'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
