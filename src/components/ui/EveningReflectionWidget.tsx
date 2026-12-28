import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Heart,
  Mic,
  MicOff,
  Moon,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { BirthProfile, Language, UserAccount } from '../../lib/types';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { NatalChart } from '../../lib/calculations/astrology';
import { computeDailyPulse } from '../../lib/calculations/dailyPulse';
import {
  REFLECTION_MIN_DAYS_FOR_PATTERNS,
  buildWisdomShareText,
  buildWisdomSpeechText,
  computeAdaptiveRhythmInsights,
  computeDailyWisdomCard,
  computeGracefulStreak,
  computeReflectionStorageKey,
  formatElementLabel,
  formatModeLabel,
  loadReflectionEntries,
  saveReflectionEntries,
  toDateIsoLocal,
  type EveningReflectionEntry,
  type GuidanceMatch,
} from '../../lib/calculations/eveningReflection';
import { downloadWisdomCardPng } from '../../lib/share/wisdomCardImage';
import {
  computeRitualScheduleKey,
  describeQuietHoursSuppression,
  evaluateDueRitualReminder,
  formatLocalDateIso,
  generateRitualHabitICS,
  loadRitualSchedule,
  normalizeTimeHHMM,
  saveRitualSchedule,
  type DailyRitualSchedule,
} from '../../lib/notifications/dailyRitualReminder';
import { downloadIcsFile } from '../../lib/notifications/dailyBriefing';
import { ReadAloudButton } from './ReadAloudButton';

type RitualTab = 'reflect' | 'patterns' | 'wisdom';

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const MOOD_OPTIONS: { val: 1 | 2 | 3 | 4 | 5; vi: string; en: string }[] = [
  { val: 1, vi: 'Mệt', en: 'Drained' },
  { val: 2, vi: 'Trầm', en: 'Low' },
  { val: 3, vi: 'Ổn', en: 'Steady' },
  { val: 4, vi: 'Tốt', en: 'Good' },
  { val: 5, vi: 'Rất an', en: 'Peaceful' },
];

const MATCH_OPTIONS: { val: GuidanceMatch; vi: string; en: string; descVi: string; descEn: string }[] = [
  { val: 'exact', vi: 'Đúng lắm', en: 'Spot on', descVi: 'Sát thực tế', descEn: 'Closely matched' },
  { val: 'partial', vi: 'Một phần', en: 'Partially', descVi: 'Đúng ý chính', descEn: 'Mostly aligned' },
  { val: 'different', vi: 'Khác đi', en: 'Different', descVi: 'Học lại cho sát', descEn: 'Refines future tips' },
];

export function EveningReflectionWidget({
  lang,
  user,
  birth,
  batTu,
  natal,
}: {
  lang: Language;
  user: UserAccount | null;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  natal: NatalChart | null;
}) {
  const isVi = lang === 'vi';
  const storageKey = useMemo(() => computeReflectionStorageKey(user?.id ?? null), [user?.id]);

  const [entries, setEntries] = useState<EveningReflectionEntry[]>(() =>
    typeof window !== 'undefined' ? loadReflectionEntries(storageKey) : []
  );
  const [tab, setTab] = useState<RitualTab>('reflect');
  const [editing, setEditing] = useState(false);

  const [moodEnergy, setMoodEnergy] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [guidanceMatch, setGuidanceMatch] = useState<GuidanceMatch | null>(null);
  const [gratitude, setGratitude] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  // Voice dictation for effortless senior-friendly journaling
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Wisdom card actions
  const [copiedWisdom, setCopiedWisdom] = useState(false);
  const [downloadedCard, setDownloadedCard] = useState(false);

  // Morning (07:30) & Evening (21:00) ritual reminder schedule
  const scheduleKey = useMemo(() => computeRitualScheduleKey(user?.id ?? null), [user?.id]);
  const [schedule, setSchedule] = useState<DailyRitualSchedule>(() =>
    loadRitualSchedule(scheduleKey)
  );
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderBanner, setReminderBanner] = useState<'morning' | 'evening' | null>(null);
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);

  useEffect(() => {
    setVoiceSupported(Boolean(getSpeechRecognitionCtor()));
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore cleanup error
      }
    };
  }, []);

  useEffect(() => {
    setEntries(loadReflectionEntries(storageKey));
    setSchedule(loadRitualSchedule(scheduleKey));
    setEditing(false);
    setFormError(null);
  }, [storageKey, scheduleKey]);

  // Smooth-scroll directly to this section when opened via #evening-reflection reminder link
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hash === '#evening-reflection') {
      const el = document.getElementById('evening-reflection');
      if (el) {
        window.setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
      }
    }
  }, []);

  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toDateIsoLocal(now), [now]);
  const isEveningHour = now.getHours() >= 18;

  const pulse = useMemo(
    () => computeDailyPulse({ date: now, birth, batTu, natal }),
    [now, birth, batTu, natal]
  );

  const todayEntry = useMemo(
    () => entries.find((e) => e.dateIso === todayIso) ?? null,
    [entries, todayIso]
  );

  const streak = useMemo(() => computeGracefulStreak(entries, now), [entries, now]);
  const insights = useMemo(() => computeAdaptiveRhythmInsights(entries), [entries]);
  const wisdomCard = useMemo(
    () =>
      computeDailyWisdomCard(
        todayIso,
        pulse.dayStemElement,
        pulse.personalDay ?? pulse.universalDay
      ),
    [todayIso, pulse.dayStemElement, pulse.personalDay, pulse.universalDay]
  );

  const startEditToday = () => {
    if (!todayEntry) return;
    setMoodEnergy(todayEntry.moodEnergy);
    setGuidanceMatch(todayEntry.guidanceMatch);
    setGratitude(todayEntry.gratitudeOrLesson);
    setFormError(null);
    setEditing(true);
  };

  const handleToggleVoice = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = isVi ? 'vi-VN' : 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setGratitude((prev) =>
            prev.trim() ? `${prev.trim()} ${transcript}`.slice(0, 220) : transcript.slice(0, 220)
          );
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleSaveReflection = (e: React.FormEvent) => {
    e.preventDefault();
    if (moodEnergy === null || guidanceMatch === null) {
      setFormError(
        isVi
          ? 'Vui lòng chạm chọn tâm trạng hôm nay và mức độ gợi ý sáng nay khớp thực tế.'
          : 'Please select today’s mood and how well morning guidance matched your day.'
      );
      return;
    }

    const next: EveningReflectionEntry = {
      dateIso: todayIso,
      moodEnergy,
      guidanceMatch,
      gratitudeOrLesson: gratitude.trim().slice(0, 220),
      elementAtDay: pulse.dayStemElement,
      dayPillarCanChi: pulse.dayPillarCanChi,
      mode: pulse.mode,
      compositeScore: pulse.compositeScore,
      savedAt: new Date().toISOString(),
    };

    const updated = [next, ...entries.filter((item) => item.dateIso !== todayIso)];
    setEntries(updated);
    saveReflectionEntries(storageKey, updated);
    setEditing(false);
    setFormError(null);
    setSavedToast(true);
    void import('./LuxuryEffects').then((m) => m.triggerGoldenBurst({ tint: 'gold', count: 20 }));
    window.setTimeout(() => setSavedToast(false), 2600);
  };

  const handleDeleteEntry = (dateIso: string) => {
    const updated = entries.filter((item) => item.dateIso !== dateIso);
    setEntries(updated);
    saveReflectionEntries(storageKey, updated);
  };

  const handleCopyWisdom = async () => {
    const text = buildWisdomShareText(wisdomCard, pulse.dayPillarCanChi, lang);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWisdom(true);
      window.setTimeout(() => setCopiedWisdom(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadWisdomPng = () => {
    const ok = downloadWisdomCardPng(wisdomCard, pulse.dayPillarCanChi, lang);
    if (ok) {
      setDownloadedCard(true);
      window.setTimeout(() => setDownloadedCard(false), 2400);
    }
  };

  const progressPct = Math.min(
    100,
    Math.round((insights.totalEntries / REFLECTION_MIN_DAYS_FOR_PATTERNS) * 100)
  );
  const showForm = !todayEntry || editing;
  const quietWarning = useMemo(
    () => describeQuietHoursSuppression(schedule, lang),
    [schedule, lang]
  );

  // Check every 60s if a morning/evening ritual reminder is due while app is open
  useEffect(() => {
    if (!schedule.enabled) {
      setReminderBanner(null);
      return;
    }
    const checkDue = () => {
      const currentNow = new Date();
      const due = evaluateDueRitualReminder({
        now: currentNow,
        schedule,
        eveningCompletedToday: Boolean(todayEntry),
      });
      if (!due) return;

      const dateStr = formatLocalDateIso(currentNow);
      const nextSchedule: DailyRitualSchedule =
        due === 'morning'
          ? { ...schedule, lastMorningSentDate: dateStr }
          : { ...schedule, lastEveningSentDate: dateStr };
      setSchedule(nextSchedule);
      saveRitualSchedule(scheduleKey, nextSchedule);
      setReminderBanner(due);

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        try {
          new window.Notification(
            due === 'morning'
              ? isVi
                ? 'Chào buổi sáng — Bản tin Thiên Mệnh'
                : 'Good morning — Daily Briefing'
              : isVi
              ? 'Tới giờ Khép ngày 30 giây'
              : 'Time for your 30s Evening Reflection',
            {
              body:
                due === 'morning'
                  ? isVi
                    ? 'Xem Giờ Vàng và lời khuyên ngắn cho hôm nay.'
                    : 'Check your Golden Hours and daily focus tip.'
                  : isVi
                  ? 'Dành 30 giây lưu tâm trạng & điều biết ơn để giữ Chuỗi Bình An.'
                  : 'Log mood & gratitude to keep your Graceful Streak alive.',
              icon: '/pwa-192x192.png',
            }
          );
        } catch {
          // ignore notification API errors in restricted contexts
        }
      }
    };
    checkDue();
    const id = window.setInterval(checkDue, 60_000);
    return () => window.clearInterval(id);
  }, [schedule, todayEntry, scheduleKey, isVi]);

  const handleToggleReminder = async () => {
    const nextEnabled = !schedule.enabled;
    const next: DailyRitualSchedule = { ...schedule, enabled: nextEnabled };
    setSchedule(next);
    saveRitualSchedule(scheduleKey, next);
    setReminderFeedback(null);

    if (nextEnabled) {
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'default'
      ) {
        try {
          await window.Notification.requestPermission();
        } catch {
          // permission prompt may be blocked; in-app + .ics still work
        }
      }
      setReminderFeedback(
        isVi
          ? `Đã bật nhắc lúc ${next.morningTime} sáng & ${next.eveningTime} tối (tự nghỉ ${String(next.quietStartHour).padStart(2, '0')}:00–${String(next.quietEndHour).padStart(2, '0')}:00).`
          : `Reminders active for ${next.morningTime} & ${next.eveningTime} (quiet ${String(next.quietStartHour).padStart(2, '0')}:00–${String(next.quietEndHour).padStart(2, '0')}:00).`
      );
    } else {
      setReminderBanner(null);
      setReminderFeedback(isVi ? 'Đã tạm tắt nhắc lịch Sáng & Tối.' : 'Daily reminders paused.');
    }
  };

  const handleUpdateReminderTime = (field: 'morningTime' | 'eveningTime', value: string) => {
    const fallback = field === 'morningTime' ? '07:30' : '21:00';
    const next: DailyRitualSchedule = {
      ...schedule,
      [field]: normalizeTimeHHMM(value, fallback),
      lastMorningSentDate: field === 'morningTime' ? null : schedule.lastMorningSentDate,
      lastEveningSentDate: field === 'eveningTime' ? null : schedule.lastEveningSentDate,
    };
    setSchedule(next);
    saveRitualSchedule(scheduleKey, next);
    setReminderFeedback(null);
  };

  const handleDownloadHabitIcs = () => {
    const ics = generateRitualHabitICS(schedule, lang, new Date());
    downloadIcsFile('thien-menh-nhac-sang-toi.ics', ics);
    setReminderFeedback(
      isVi
        ? 'Đã tải lịch lặp hàng ngày (.ics) — mở tệp để thêm vào Lịch điện thoại (iOS/Android).'
        : 'Downloaded recurring daily calendar (.ics) — open to add to your phone calendar.'
    );
  };

  return (
    <section
      id="evening-reflection"
      data-testid="evening-reflection-widget"
      aria-label={isVi ? 'Khép ngày 30 giây và Tự học nhịp mệnh' : '30-Second Evening Reflection'}
      className="panel-luxury relative space-y-5 overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-gradient-to-br from-[#0A1020] via-[#080D1A] to-[#060913] p-5 sm:p-6 scroll-mt-20"
    >
      {/* Active in-app due reminder banner */}
      {reminderBanner && (
        <div
          data-testid="ritual-due-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5C76B]/40 bg-[#D4AF37]/12 px-4 py-2.5 text-xs text-[#F8E8B0]"
        >
          <span>
            {reminderBanner === 'morning'
              ? isVi
                ? 'Chào buổi sáng! Hãy xem lại Giờ Vàng hôm nay và chọn 1 việc trọng tâm.'
                : 'Good morning! Review today’s Golden Windows and pick one key focus.'
              : isVi
              ? 'Đã tới giờ Khép ngày 30 giây — ghi lại 1 dòng biết ơn để giữ Chuỗi Bình An.'
              : 'Time for your 30-second evening reflection to preserve your Graceful Streak.'}
          </span>
          <button
            type="button"
            onClick={() => {
              setReminderBanner(null);
              if (reminderBanner === 'evening') setTab('reflect');
            }}
            className="font-semibold text-[#F8E8B0] underline underline-offset-4 hover:text-white cursor-pointer whitespace-nowrap"
          >
            {isVi ? 'Đã hiểu' : 'Got it'}
          </button>
        </div>
      )}
      {/* Header Row */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <Moon className="h-3.5 w-3.5 shrink-0 text-[#E5C76B]" aria-hidden="true" />
            <span className="font-medium text-[#E5C76B]">
              {isVi ? 'Nghi thức Khép ngày 30 giây' : '30-Second Evening Ritual'}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              {isVi
                ? `Chuỗi Bình An ${streak.currentStreak} ngày`
                : `Graceful Streak ${streak.currentStreak}d`}
            </span>
            {isEveningHour && !todayEntry && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-amber-300">
                  {isVi ? 'Đã tới giờ lắng lại buổi tối' : 'Good time to close today'}
                </span>
              </>
            )}
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA] sm:text-3xl">
            {isVi ? 'Khép ngày an yên & Tự học nhịp mệnh' : 'Evening Closure & Rhythm Memory'}
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-400">
            {isVi
              ? 'Chỉ 3 chạm nhẹ mỗi tối (có đọc to & thu giọng nói) giúp ứng dụng tự nhớ quy luật thật của riêng bạn.'
              : 'Three calm taps each evening (with voice dictation & read-aloud) help the app learn your real rhythm.'}
          </p>
        </div>

        {/* Clean 3-tab segmented switch */}
        <div
          role="tablist"
          aria-label={isVi ? 'Chế độ khép ngày' : 'Evening ritual tabs'}
          className="inline-flex shrink-0 self-start rounded-xl border border-[#D4AF37]/20 bg-[#060913]/85 p-1"
        >
          {(
            [
              ['reflect', isVi ? 'Khép ngày' : 'Reflect'],
              [
                'patterns',
                isVi
                  ? `Quy luật (${Math.min(insights.totalEntries, REFLECTION_MIN_DAYS_FOR_PATTERNS)}/${REFLECTION_MIN_DAYS_FOR_PATTERNS})`
                  : `Patterns (${Math.min(insights.totalEntries, REFLECTION_MIN_DAYS_FOR_PATTERNS)}/${REFLECTION_MIN_DAYS_FOR_PATTERNS})`,
              ],
              ['wisdom', isVi ? 'Thông điệp' : 'Wisdom'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              data-testid={`reflection-tab-${key}`}
              onClick={() => setTab(key)}
              className={`min-h-[40px] rounded-lg px-3.5 text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                tab === key
                  ? 'bg-[#D4AF37] text-[#060913] font-semibold'
                  : 'text-slate-300 hover:text-[#F8E8B0]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Daily Reminder Controls (Morning 07:30 & Evening 21:00) */}
      <div className="space-y-3 rounded-xl border border-[#D4AF37]/15 bg-[#060913]/65 px-3.5 py-2.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Bell
              className={`h-3.5 w-3.5 shrink-0 ${
                schedule.enabled ? 'text-[#E5C76B]' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span className="leading-snug text-slate-300">
              {schedule.enabled
                ? isVi
                  ? `Đang nhắc: ${schedule.morningTime} sáng · ${schedule.eveningTime} tối`
                  : `Daily reminders on: ${schedule.morningTime} · ${schedule.eveningTime}`
                : isVi
                ? `Nhắc nhẹ Sáng (${schedule.morningTime}) & Tối (${schedule.eveningTime}) — tự nghỉ giờ yên lặng`
                : `Gentle reminders: ${schedule.morningTime} & ${schedule.eveningTime} — quiet hours respected`}
            </span>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="ritual-reminder-toggle"
              aria-pressed={schedule.enabled}
              onClick={handleToggleReminder}
              className={`inline-flex min-h-[38px] items-center justify-center rounded-lg border px-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                schedule.enabled
                  ? 'border-[#E5C76B] bg-[#D4AF37] text-[#060913]'
                  : 'border-[#D4AF37]/30 bg-[#0A1020] text-[#E5C76B] hover:border-[#E5C76B]/60'
              }`}
            >
              {schedule.enabled
                ? isVi
                  ? 'Đang bật'
                  : 'Enabled'
                : isVi
                ? 'Bật nhắc lịch'
                : 'Enable'}
            </button>
            <button
              type="button"
              data-testid="ritual-reminder-config-btn"
              aria-expanded={reminderOpen}
              onClick={() => setReminderOpen((prev) => !prev)}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[#F5F2EA]/15 bg-[#0A1020] px-3 text-xs font-medium text-slate-200 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer whitespace-nowrap"
            >
              {reminderOpen
                ? isVi
                  ? 'Thu gọn'
                  : 'Hide'
                : isVi
                ? 'Chỉnh giờ & Lịch'
                : 'Time & Calendar'}
            </button>
          </div>
        </div>

        {reminderOpen && (
          <div
            data-testid="ritual-reminder-panel"
            className="space-y-3 border-t border-[#F5F2EA]/10 pt-3"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
              <label className="space-y-1 text-xs text-slate-300">
                <span className="block font-medium text-[#E5C76B]">
                  {isVi ? 'Nhắc buổi sáng' : 'Morning reminder'}
                </span>
                <input
                  type="time"
                  data-testid="ritual-morning-time"
                  value={schedule.morningTime}
                  onChange={(e) => handleUpdateReminderTime('morningTime', e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-[#F5F2EA]/15 bg-[#060913] px-3 font-mono text-sm tabular-nums text-[#F5F2EA] focus:border-[#E5C76B] focus:outline-none [color-scheme:dark]"
                />
              </label>

              <label className="space-y-1 text-xs text-slate-300">
                <span className="block font-medium text-[#E5C76B]">
                  {isVi ? 'Nhắc khép ngày tối' : 'Evening reminder'}
                </span>
                <input
                  type="time"
                  data-testid="ritual-evening-time"
                  value={schedule.eveningTime}
                  onChange={(e) => handleUpdateReminderTime('eveningTime', e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-[#F5F2EA]/15 bg-[#060913] px-3 font-mono text-sm tabular-nums text-[#F5F2EA] focus:border-[#E5C76B] focus:outline-none [color-scheme:dark]"
                />
              </label>

              <button
                type="button"
                data-testid="ritual-download-ics-btn"
                onClick={handleDownloadHabitIcs}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
              >
                <CalendarPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isVi ? 'Tải lịch lặp (.ics)' : 'Add to Calendar (.ics)'}</span>
              </button>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-400">
              {isVi
                ? `Tự tôn trọng giờ yên lặng (${String(schedule.quietStartHour).padStart(2, '0')}:00–${String(schedule.quietEndHour).padStart(2, '0')}:00), tự bỏ qua nhắc tối nếu hôm nay bạn đã khép ngày. Tải tệp .ics để điện thoại (iOS/Android) báo đúng giờ cả khi tắt trình duyệt.`
                : `Respects quiet hours (${String(schedule.quietStartHour).padStart(2, '0')}:00–${String(schedule.quietEndHour).padStart(2, '0')}:00) and skips evening alerts once logged today. Export .ics for native OS reminders even when the tab is closed.`}
            </p>

            {quietWarning && (
              <p
                role="status"
                data-testid="ritual-quiet-warning"
                className="text-xs leading-relaxed text-amber-300"
              >
                {quietWarning}
              </p>
            )}
          </div>
        )}

        {reminderFeedback && (
          <p
            role="status"
            data-testid="ritual-reminder-feedback"
            className="text-xs leading-relaxed text-emerald-300"
          >
            {reminderFeedback}
          </p>
        )}
      </div>

      {/* TAB 1: 30-SECOND EVENING REFLECTION */}
      {tab === 'reflect' && showForm && (
        <form onSubmit={handleSaveReflection} className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Step 1: Mood / Energy */}
            <div className="space-y-2.5">
              <p className="text-sm font-medium text-[#F5F2EA]">
                {isVi ? '1. Cuối ngày hôm nay, bạn thấy thế nào?' : '1. How do you feel at day’s end?'}
              </p>
              <div className="grid grid-cols-5 gap-2">
                {MOOD_OPTIONS.map((opt) => {
                  const active = moodEnergy === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      data-testid={`reflection-mood-${opt.val}`}
                      aria-pressed={active}
                      onClick={() => {
                        setMoodEnergy(opt.val);
                        if (formError) setFormError(null);
                      }}
                      className={`flex min-h-[64px] flex-col items-center justify-center rounded-xl border px-1 text-center transition cursor-pointer ${
                        active
                          ? 'border-[#E5C76B] bg-[#D4AF37] text-[#060913] font-semibold'
                          : 'border-[#F5F2EA]/12 bg-[#060913]/70 text-slate-200 hover:border-[#D4AF37]/45'
                      }`}
                    >
                      <span className="font-mono text-base font-semibold tabular-nums leading-none">
                        {opt.val}
                      </span>
                      <span className="mt-1 text-[11px] leading-tight">
                        {isVi ? opt.vi : opt.en}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Guidance Match */}
            <div className="space-y-2.5">
              <p className="text-sm font-medium text-[#F5F2EA]">
                {isVi
                  ? '2. Gợi ý sáng nay khớp thực tế đến đâu?'
                  : '2. Did today’s morning guidance fit reality?'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {MATCH_OPTIONS.map((opt) => {
                  const active = guidanceMatch === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      data-testid={`reflection-match-${opt.val}`}
                      aria-pressed={active}
                      onClick={() => {
                        setGuidanceMatch(opt.val);
                        if (formError) setFormError(null);
                      }}
                      className={`flex min-h-[64px] flex-col items-center justify-center rounded-xl border px-1.5 text-center transition cursor-pointer ${
                        active
                          ? 'border-[#E5C76B] bg-[#D4AF37] text-[#060913] font-semibold'
                          : 'border-[#F5F2EA]/12 bg-[#060913]/70 text-slate-200 hover:border-[#D4AF37]/45'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">
                        {isVi ? opt.vi : opt.en}
                      </span>
                      <span
                        className={`mt-1 text-[10.5px] leading-tight ${
                          active ? 'text-[#060913]/80' : 'text-slate-400'
                        }`}
                      >
                        {isVi ? opt.descVi : opt.descEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Step 3: Gratitude / Lesson + Senior-friendly Voice Input */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="evening-gratitude-input"
                className="text-sm font-medium text-[#F5F2EA]"
              >
                {isVi
                  ? '3. Một điều biết ơn hoặc bài học hôm nay (tùy chọn)'
                  : '3. One gratitude or lesson from today (optional)'}
              </label>
              {voiceSupported && (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  aria-pressed={listening}
                  data-testid="reflection-voice-btn"
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                    listening
                      ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                      : 'border-[#D4AF37]/30 bg-[#060913]/70 text-[#E5C76B] hover:border-[#E5C76B]/60'
                  }`}
                >
                  {listening ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isVi ? 'Dừng ghi âm' : 'Stop voice'}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isVi ? 'Nói để nhập' : 'Speak note'}</span>
                    </>
                  )}
                </button>
              )}
            </div>
            <input
              id="evening-gratitude-input"
              data-testid="reflection-gratitude-input"
              type="text"
              maxLength={220}
              value={gratitude}
              onChange={(e) => setGratitude(e.target.value)}
              placeholder={
                isVi
                  ? 'Ví dụ: Bữa cơm tối ấm cúng cùng gia đình, hoặc giữ được bình tĩnh lúc bận rộn...'
                  : 'e.g., Quiet dinner with family, or staying calm during a busy afternoon...'
              }
              className="min-h-[48px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913]/85 px-4 text-sm text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#E5C76B] focus:outline-none"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs text-rose-300">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F5F2EA]/8 pt-4">
            <p className="text-xs text-slate-400">
              {isVi
                ? `${pulse.dayPillarCanChi} · ${formatElementLabel(pulse.dayStemElement, lang)} · Lưu riêng tư trên thiết bị này`
                : `${pulse.dayPillarCanChi} · ${formatElementLabel(pulse.dayStemElement, lang)} · Saved privately on this device`}
            </p>
            <div className="flex items-center gap-2">
              {editing && (
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="min-h-[44px] rounded-xl border border-[#F5F2EA]/15 px-4 text-xs font-medium text-slate-300 hover:text-[#F5F2EA] cursor-pointer whitespace-nowrap"
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
              )}
              <button
                type="submit"
                data-testid="reflection-save-btn"
                className="btn-sheen inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-6 text-sm font-semibold text-[#060913] cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Lưu khép ngày' : 'Save Reflection'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 1 SAVED SUMMARY */}
      {tab === 'reflect' && todayEntry && !editing && (
        <div
          data-testid="reflection-saved-summary"
          className="space-y-5 border-t border-[#F5F2EA]/10 pt-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="font-semibold">
                  {isVi ? 'Đã khép ngày hôm nay' : 'Today’s reflection saved'}
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="font-mono tabular-nums text-[#F8E8B0]">
                  {todayEntry.moodEnergy}/5
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-slate-300">
                  {isVi
                    ? MATCH_OPTIONS.find((m) => m.val === todayEntry.guidanceMatch)?.vi
                    : MATCH_OPTIONS.find((m) => m.val === todayEntry.guidanceMatch)?.en}
                </span>
              </div>
              {todayEntry.gratitudeOrLesson ? (
                <p className="font-display text-xl italic text-[#F5F2EA]">
                  “{todayEntry.gratitudeOrLesson}”
                </p>
              ) : (
                <p className="text-sm text-slate-300">
                  {isVi
                    ? 'Chúc bạn một buổi tối êm ả và giấc ngủ thật sâu.'
                    : 'Wishing you a calm evening and deeply restful sleep.'}
                </p>
              )}
              {savedToast && (
                <p className="text-xs text-emerald-300">
                  {isVi
                    ? 'Đã ghi nhận vào bộ nhớ nhịp mệnh cá nhân của bạn.'
                    : 'Saved to your personal rhythm memory.'}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={startEditToday}
                className="min-h-[42px] rounded-xl border border-[#F5F2EA]/15 px-4 text-xs font-medium text-slate-200 hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer whitespace-nowrap"
              >
                {isVi ? 'Sửa lại' : 'Edit'}
              </button>
              <button
                type="button"
                onClick={() => setTab('wisdom')}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 text-xs font-medium text-[#F8E8B0] hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Mở Thông điệp ngày' : 'Open Wisdom Card'}</span>
              </button>
            </div>
          </div>

          {/* 14-Day Graceful Streak Strip */}
          <div className="space-y-2 border-t border-[#F5F2EA]/8 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-200">
                {isVi
                  ? `Chuỗi Bình An 14 ngày · ${streak.graceDayAvailable ? 'Còn 1 ngày nghỉ giữ chuỗi tuần này' : 'Đã dùng ngày nghỉ bảo toàn tuần này'}`
                  : `14-Day Graceful Streak · ${streak.graceDayAvailable ? '1 rest day available this week' : 'Weekly rest day used'}`}
              </span>
              <span className="font-mono tabular-nums text-[#E5C76B]">
                {isVi
                  ? `${streak.currentStreak} ngày · Kỷ lục ${streak.longestStreak}`
                  : `${streak.currentStreak}d · Best ${streak.longestStreak}d`}
              </span>
            </div>
            <div className="grid grid-cols-14 gap-1 sm:gap-1.5">
              {streak.last14Days.map((cell) => (
                <div
                  key={cell.dateIso}
                  title={`${cell.dateIso}${
                    cell.entry
                      ? ` · ${cell.entry.moodEnergy}/5`
                      : cell.state === 'grace'
                      ? isVi
                        ? ' · Ngày nghỉ giữ chuỗi'
                        : ' · Grace rest day'
                      : ''
                  }`}
                  className={`h-6 rounded-md transition ${
                    cell.state === 'done'
                      ? 'bg-gradient-to-t from-[#D4AF37] to-[#F8E8B0]'
                      : cell.state === 'grace'
                      ? 'border border-[#D4AF37]/45 bg-[#D4AF37]/20'
                      : cell.state === 'today'
                      ? 'border border-dashed border-[#D4AF37]/60 bg-[#D4AF37]/10'
                      : 'bg-[#F5F2EA]/8'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ADAPTIVE SELF-LEARNING PATTERNS */}
      {tab === 'patterns' && (
        <div className="space-y-5 border-t border-[#F5F2EA]/10 pt-5">
          {/* Honest Factual Totals */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label: isVi ? 'Ngày đã khép' : 'Days Logged',
                val: String(insights.totalEntries),
              },
              {
                label: isVi ? 'Chuỗi Bình An' : 'Graceful Streak',
                val: `${streak.currentStreak} ${isVi ? 'ngày' : 'd'}`,
              },
              {
                label: isVi ? 'Tỷ lệ gợi ý khớp' : 'Guidance Match',
                val: insights.matchRatePct !== null ? `${insights.matchRatePct}%` : '—',
              },
              {
                label: isVi ? 'Tâm trạng TB' : 'Avg Mood',
                val: insights.avgMood !== null ? `${insights.avgMood}/5` : '—',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5"
              >
                <p className="text-xs text-slate-400">{item.label}</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F8E8B0]">
                  {item.val}
                </p>
              </div>
            ))}
          </div>

          {!insights.readyForPatterns ? (
            <div data-testid="reflection-patterns-locked" className="space-y-3 rounded-xl border border-[#D4AF37]/20 bg-[#060913]/65 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-[#F8E8B0]">
                  {isVi
                    ? `Tiến độ học nhịp riêng: ${insights.totalEntries}/${REFLECTION_MIN_DAYS_FOR_PATTERNS} ngày`
                    : `Personal pattern progress: ${insights.totalEntries}/${REFLECTION_MIN_DAYS_FOR_PATTERNS} days`}
                </span>
                <span className="font-mono text-xs tabular-nums text-[#E5C76B]">
                  {progressPct}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#F5F2EA]/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F8E8B0] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                {isVi
                  ? 'Ứng dụng chỉ rút ra quy luật Ngũ hành & nhịp ngày phù hợp nhất khi có tối thiểu 5 ngày bạn tự ghi nhận thật — tuyệt đối không suy đoán hay dùng số liệu giả.'
                  : 'Element and rhythm insights unlock strictly after 5 real evening logs — zero guesswork or fabricated numbers.'}
              </p>
            </div>
          ) : (
            <div data-testid="reflection-patterns-unlocked" className="space-y-4">
              {(isVi ? insights.personalizedTipVi : insights.personalizedTipEn) && (
                <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.07] p-4">
                  <p className="text-xs font-medium text-[#E5C76B]">
                    {isVi ? 'Nhận định tự học từ chính dữ liệu của bạn' : 'Learned strictly from your logs'}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#F5F2EA]">
                    {isVi ? insights.personalizedTipVi : insights.personalizedTipEn}
                  </p>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5">
                  <p className="text-xs text-slate-400">
                    {isVi ? 'Hành tiếp sức nhất' : 'Most Supportive Element'}
                  </p>
                  <p className="mt-1 font-display text-2xl font-semibold text-emerald-300">
                    {insights.bestElement
                      ? formatElementLabel(insights.bestElement.element, lang)
                      : '—'}
                  </p>
                  {insights.bestElement && (
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">
                      {insights.bestElement.avgMood}/5 · {insights.bestElement.count} {isVi ? 'ngày' : 'd'}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5">
                  <p className="text-xs text-slate-400">
                    {isVi ? 'Nhịp ngày hợp nhất' : 'Best Day Rhythm'}
                  </p>
                  <p className="mt-1 text-base font-semibold text-[#F8E8B0]">
                    {insights.bestMode ? formatModeLabel(insights.bestMode.mode, lang) : '—'}
                  </p>
                  {insights.bestMode && (
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">
                      {insights.bestMode.avgMood}/5 · {insights.bestMode.count} {isVi ? 'ngày' : 'd'}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 p-3.5">
                  <p className="text-xs text-slate-400">
                    {isVi ? 'Hành cần dưỡng sức' : 'Element to Pace Gently'}
                  </p>
                  <p className="mt-1 font-display text-2xl font-semibold text-amber-300">
                    {insights.lowestElement
                      ? formatElementLabel(insights.lowestElement.element, lang)
                      : '—'}
                  </p>
                  {insights.lowestElement && (
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">
                      {insights.lowestElement.avgMood}/5 · {insights.lowestElement.count} {isVi ? 'ngày' : 'd'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Recent Journal History */}
          {entries.length > 0 && (
            <div className="space-y-2 border-t border-[#F5F2EA]/8 pt-4">
              <h3 className="text-xs font-semibold text-slate-300">
                {isVi ? 'Ghi nhận gần đây' : 'Recent Reflections'}
              </h3>
              <ul className="divide-y divide-[#F5F2EA]/8">
                {entries.slice(0, 7).map((item) => (
                  <li
                    key={item.dateIso}
                    className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-slate-300">
                        <span className="font-mono tabular-nums text-[#E5C76B]">{item.dateIso}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span>{formatElementLabel(item.elementAtDay, lang)}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="font-mono tabular-nums text-[#F5F2EA]">
                          {item.moodEnergy}/5
                        </span>
                      </div>
                      {item.gratitudeOrLesson && (
                        <p className="text-slate-400">“{item.gratitudeOrLesson}”</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(item.dateIso)}
                      aria-label={isVi ? `Xóa ghi nhận ${item.dateIso}` : `Delete ${item.dateIso}`}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DAILY MINDFULNESS WISDOM CARD */}
      {tab === 'wisdom' && (
        <div
          data-testid="daily-wisdom-card"
          className="space-y-5 border-t border-[#F5F2EA]/10 pt-5"
        >
          <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-b from-[#0E162B]/90 to-[#060913] px-6 py-7 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
              <Heart className="h-3.5 w-3.5 text-[#E5C76B]" aria-hidden="true" />
              <span>{pulse.dayPillarCanChi}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>{formatElementLabel(wisdomCard.element, lang)}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono tabular-nums">{wisdomCard.dateIso}</span>
            </div>

            <h3 className="font-display text-3xl font-semibold text-[#F8E8B0] sm:text-4xl">
              {isVi ? wisdomCard.titleVi : wisdomCard.titleEn}
            </h3>

            <p className="text-base leading-relaxed text-[#F5F2EA]">
              {isVi ? wisdomCard.messageVi : wisdomCard.messageEn}
            </p>

            <div className="mx-auto max-w-lg border-t border-[#D4AF37]/20 pt-4 text-sm text-slate-300">
              <p className="font-medium text-[#E5C76B]">
                {isVi ? 'Thực hành 1 phút' : 'One-minute practice'}
              </p>
              <p className="mt-1 leading-relaxed">
                {isVi ? wisdomCard.practiceVi : wisdomCard.practiceEn}
              </p>
            </div>

            <p className="font-display text-lg italic text-[#F8E8B0]/90">
              {isVi ? wisdomCard.blessingVi : wisdomCard.blessingEn}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <ReadAloudButton
              text={buildWisdomSpeechText(wisdomCard, pulse.dayPillarCanChi, lang)}
              lang={lang}
              labelVi="Nghe đọc lời khuyên"
              labelEn="Listen to message"
              className="min-h-[44px] px-4"
            />
            <button
              type="button"
              onClick={handleCopyWisdom}
              data-testid="wisdom-copy-btn"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/30 bg-[#060913]/70 px-4 text-xs font-medium text-[#E5C76B] transition hover:border-[#E5C76B]/60 hover:bg-[#D4AF37]/12 cursor-pointer whitespace-nowrap"
            >
              {copiedWisdom ? (
                <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {copiedWisdom
                  ? isVi
                    ? 'Đã sao chép'
                    : 'Copied'
                  : isVi
                  ? 'Chép gửi Zalo / FB'
                  : 'Copy to Share'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDownloadWisdomPng}
              data-testid="wisdom-download-btn"
              className="btn-sheen inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C76B] px-5 text-xs font-semibold text-[#060913] cursor-pointer whitespace-nowrap"
            >
              {downloadedCard ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {downloadedCard
                  ? isVi
                    ? 'Đã tải ảnh thẻ'
                    : 'Saved PNG'
                  : isVi
                  ? 'Tải ảnh đẹp (.png)'
                  : 'Download Card (.png)'}
              </span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
