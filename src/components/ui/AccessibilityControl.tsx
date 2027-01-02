import React, { useEffect, useRef, useState } from 'react';
import { Eye, RotateCcw, SlidersHorizontal, Type, X } from 'lucide-react';
import {
  TEXT_SCALE_META,
  TEXT_SCALE_ORDER,
  isDefaultDisplayPrefs,
} from '../../lib/accessibility/displayPrefs';
import { useDisplayPrefs } from '../../hooks/useDisplayPrefs';
import type { Language } from '../../lib/types';

/**
 * Full settings card for older adults & universal readability.
 * Appears inside SettingsScreen so every user can comfortably customize reading size,
 * text contrast, and motion.
 */
export function DisplayPreferencesPanel({ lang }: { lang: Language }) {
  const isVi = lang === 'vi';
  const { prefs, setTextScale, updatePrefs, resetPrefs } = useDisplayPrefs();
  const isCustom = !isDefaultDisplayPrefs(prefs);

  return (
    <div
      data-testid="a11y-settings-panel"
      className="panel-luxury rounded-2xl border border-[#D4AF37]/25 bg-[#0A1020]/85 p-5 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVi ? 'Dễ đọc cho mọi lứa tuổi' : 'Universal Readability'}</span>
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Chế độ Đọc Rõ & Người Lớn Tuổi' : 'Clear Reading & Comfort Mode'}
          </h2>
          <p className="max-w-xl text-xs leading-relaxed text-slate-300">
            {isVi
              ? 'Tăng cỡ chữ toàn ứng dụng, làm chữ sáng rõ hơn và giảm hiệu ứng chuyển động. Cài đặt được lưu tự động trên thiết bị này.'
              : 'Scale text across the entire app, boost contrast, and calm animations. Saved automatically on this device.'}
          </p>
        </div>
        {isCustom && (
          <button
            type="button"
            onClick={resetPrefs}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#F5F2EA]/15 px-3 text-xs font-medium text-slate-200 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVi ? 'Mặc định' : 'Reset'}</span>
          </button>
        )}
      </div>

      {/* Text Scale Picker */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#F5F2EA]">
          {isVi ? 'Cỡ chữ hiển thị' : 'Text size'}
        </p>
        <div className="grid grid-cols-3 gap-2.5">
          {TEXT_SCALE_ORDER.map((id) => {
            const meta = TEXT_SCALE_META[id];
            const active = prefs.textScale === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                data-testid={`a11y-scale-${id}`}
                onClick={() => setTextScale(id)}
                className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition cursor-pointer ${
                  active
                    ? 'border-[#E5C76B] bg-[#D4AF37] text-[#060913] font-semibold shadow-[0_6px_18px_-8px_rgba(212,175,55,0.65)]'
                    : 'border-[#F5F2EA]/12 bg-[#060913]/75 text-slate-200 hover:border-[#D4AF37]/45 hover:text-[#F8E8B0]'
                }`}
              >
                <span className="font-display text-lg font-semibold leading-[1.2]">
                  {meta.badge}
                </span>
                <span className="mt-1 text-xs leading-none">
                  {isVi ? meta.labelVi : meta.labelEn}
                </span>
                <span
                  className={`mt-0.5 font-mono text-[10px] leading-none ${
                    active ? 'text-[#060913]/80' : 'text-slate-400'
                  }`}
                >
                  {meta.pctLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Contrast & Motion Toggles */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 px-4 py-2.5 transition hover:border-[#D4AF37]/35">
          <div className="space-y-0.5">
            <span className="block text-xs font-semibold text-[#F5F2EA]">
              {isVi ? 'Tăng tương phản chữ' : 'High contrast text'}
            </span>
            <span className="block text-[11px] text-slate-400">
              {isVi ? 'Chữ sáng rõ hơn, viền sắc nét hơn' : 'Brighter text and crisper borders'}
            </span>
          </div>
          <input
            type="checkbox"
            checked={prefs.highContrast}
            data-testid="a11y-contrast-toggle"
            onChange={(e) => updatePrefs({ highContrast: e.target.checked })}
            className="h-5 w-5 shrink-0 accent-[#D4AF37] cursor-pointer"
          />
        </label>

        <label className="flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/65 px-4 py-2.5 transition hover:border-[#D4AF37]/35">
          <div className="space-y-0.5">
            <span className="block text-xs font-semibold text-[#F5F2EA]">
              {isVi ? 'Giảm chuyển động' : 'Reduce motion'}
            </span>
            <span className="block text-[11px] text-slate-400">
              {isVi ? 'Bớt hiệu ứng xoay và nhấp nháy' : 'Calmer screen, fewer animations'}
            </span>
          </div>
          <input
            type="checkbox"
            checked={prefs.reduceMotion}
            data-testid="a11y-motion-toggle"
            onChange={(e) => updatePrefs({ reduceMotion: e.target.checked })}
            className="h-5 w-5 shrink-0 accent-[#D4AF37] cursor-pointer"
          />
        </label>
      </div>

      {/* Live Preview Sentence */}
      <div className="space-y-1.5 rounded-xl border border-[#D4AF37]/20 bg-[#060913]/80 px-4 py-3">
        <p className="text-sm leading-relaxed text-[#F5F2EA]">
          {isVi
            ? 'Xem trước: Chúc bạn một ngày bình an, sáng suốt và nhiều năng lượng tốt lành.'
            : 'Preview: Wishing you a calm, clear, and energized day ahead.'}
        </p>
        <p className="text-[11px] text-emerald-300/90">
          {isVi
            ? 'Đã tự động khóa lưu kép (localStorage + IndexedDB) — đóng ứng dụng không bị reset.'
            : 'Auto-saved in dual-layer vault (localStorage + IndexedDB) — persists after closing.'}
        </p>
      </div>
    </div>
  );
}

/**
 * Compact header button ("A / A+ / A++") with an accessible popover menu so older adults
 * can enlarge text or boost contrast immediately from any screen without hunting in Settings.
 */
export function AccessibilityQuickButton({
  lang,
  variant = 'header',
  popoverAlign = 'right',
  popoverSide = 'bottom',
}: {
  lang: Language;
  variant?: 'header' | 'sidebar' | 'drawer';
  popoverAlign?: 'left' | 'right';
  popoverSide?: 'bottom' | 'top';
}) {
  const isVi = lang === 'vi';
  const { prefs, setTextScale, updatePrefs, resetPrefs } = useDisplayPrefs();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const currentMeta = TEXT_SCALE_META[prefs.textScale];
  const isCustom = !isDefaultDisplayPrefs(prefs);

  if (variant === 'drawer') {
    return (
      <div className="rounded-xl border border-[#D4AF37]/25 bg-[#060913]/75 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#E5C76B]">
          <span className="inline-flex items-center gap-1.5">
            <Type className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isVi ? 'Cỡ chữ & Dễ đọc' : 'Text Size'}</span>
          </span>
          <span className="font-mono text-[10px] text-slate-300">{currentMeta.pctLabel}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {TEXT_SCALE_ORDER.map((id) => {
            const m = TEXT_SCALE_META[id];
            const active = prefs.textScale === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setTextScale(id)}
                className={`min-h-[38px] rounded-lg border text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-[#E5C76B] bg-[#D4AF37] text-[#060913]'
                    : 'border-[#F5F2EA]/12 bg-[#0A1020] text-slate-200 hover:border-[#D4AF37]/40'
                }`}
              >
                {m.badge}
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-slate-200">
          <label className="flex flex-1 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={prefs.highContrast}
              onChange={(e) => updatePrefs({ highContrast: e.target.checked })}
              className="h-4 w-4 accent-[#D4AF37]"
            />
            <span>{isVi ? 'Tương phản cao' : 'High contrast'}</span>
          </label>
        </div>
      </div>
    );
  }

  const triggerClass =
    variant === 'sidebar'
      ? `flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
          isCustom
            ? 'border-[#E5C76B]/60 bg-[#D4AF37]/15 text-[#F8E8B0]'
            : 'border-[#D4AF37]/25 bg-[#060913]/70 text-slate-200 hover:border-[#D4AF37]/50 hover:text-[#F8E8B0]'
        }`
      : `flex min-h-[38px] items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 sm:min-h-[40px] sm:px-2.5 ${
          isCustom
            ? 'border-[#E5C76B] bg-[#D4AF37]/18 text-[#F8E8B0]'
            : 'border-[#D4AF37]/30 bg-[#0A1020]/90 text-[#F5F2EA] hover:border-[#E5C76B]/60 hover:text-[#F8E8B0]'
        }`;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="a11y-quick-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={isVi ? 'Chỉnh cỡ chữ và độ rõ' : 'Adjust text size and contrast'}
        title={isVi ? 'Chỉnh cỡ chữ & độ rõ' : 'Text size & contrast'}
        onClick={() => setOpen((v) => !v)}
        className={triggerClass}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-[#E5C76B] sm:hidden" aria-hidden="true" />
        <span className="font-mono leading-none">{currentMeta.badge}</span>
        {variant === 'sidebar' && (
          <span className="text-[11px] font-medium">
            {isVi ? 'Cỡ chữ' : 'Text'}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={isVi ? 'Tùy chỉnh hiển thị dễ đọc' : 'Display readability settings'}
          data-testid="a11y-popover"
          className={`fixed left-4 right-4 z-50 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#D4AF37]/45 bg-[#0A1020] p-4 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.95)] sm:absolute sm:w-72 ${
            popoverSide === 'top'
              ? 'bottom-16 sm:bottom-full sm:top-auto sm:mb-2'
              : 'top-16 sm:top-full sm:bottom-auto sm:mt-2'
          } ${
            popoverAlign === 'left'
              ? 'sm:left-0 sm:right-auto'
              : 'sm:right-0 sm:left-auto'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F5F2EA]/10">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F8E8B0]">
              <Eye className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
              <span>{isVi ? 'Chế độ Đọc Rõ' : 'Clear Reading'}</span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={isVi ? 'Đóng' : 'Close'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-[#F5F2EA]/10 hover:text-[#F5F2EA] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#F5F2EA]">
                {isVi ? 'Chọn cỡ chữ' : 'Text size'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {TEXT_SCALE_ORDER.map((id) => {
                  const m = TEXT_SCALE_META[id];
                  const active = prefs.textScale === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      data-testid={`a11y-pop-scale-${id}`}
                      onClick={() => setTextScale(id)}
                      className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 transition cursor-pointer ${
                        active
                          ? 'border-[#E5C76B] bg-[#D4AF37] text-[#060913] font-semibold'
                          : 'border-[#F5F2EA]/12 bg-[#060913] text-slate-200 hover:border-[#D4AF37]/45'
                      }`}
                    >
                      <span className="font-display text-base font-semibold leading-[1.2]">
                        {m.badge}
                      </span>
                      <span className="mt-1 text-[11px] leading-none">
                        {isVi ? m.labelVi : m.labelEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#F5F2EA]/10 pt-2.5">
              <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 text-xs text-[#F5F2EA]">
                <span>{isVi ? 'Tăng độ tương phản chữ' : 'High contrast text'}</span>
                <input
                  type="checkbox"
                  checked={prefs.highContrast}
                  onChange={(e) => updatePrefs({ highContrast: e.target.checked })}
                  className="h-5 w-5 accent-[#D4AF37] cursor-pointer"
                />
              </label>
              <label className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 text-xs text-[#F5F2EA]">
                <span>{isVi ? 'Giảm hiệu ứng chuyển động' : 'Reduce motion'}</span>
                <input
                  type="checkbox"
                  checked={prefs.reduceMotion}
                  onChange={(e) => updatePrefs({ reduceMotion: e.target.checked })}
                  className="h-5 w-5 accent-[#D4AF37] cursor-pointer"
                />
              </label>
            </div>

            {isCustom && (
              <button
                type="button"
                onClick={resetPrefs}
                className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#F5F2EA]/12 text-xs font-medium text-slate-300 transition hover:border-[#D4AF37]/40 hover:text-[#F8E8B0] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isVi ? 'Đặt lại mặc định (100%)' : 'Reset to default (100%)'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
