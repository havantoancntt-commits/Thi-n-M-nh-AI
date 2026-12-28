import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import type { Language } from '../../lib/types';
import { SUPPORTED_LOCALES, getLocaleMeta } from '../../lib/i18n/languages';

type SwitcherVariant = 'header' | 'sidebar' | 'drawer' | 'panel';

export function LanguageSwitcher({
  lang,
  onSelectLang,
  variant = 'header',
  popoverAlign = 'right',
  popoverSide = 'bottom',
}: {
  lang: Language;
  onSelectLang: (next: Language) => void;
  variant?: SwitcherVariant;
  popoverAlign?: 'left' | 'right';
  popoverSide?: 'top' | 'bottom';
}) {
  const isVi = lang === 'vi';
  const current = getLocaleMeta(lang);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (variant === 'panel') {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Globe className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
          <span>
            {isVi
              ? 'Tự động nhận diện theo trình duyệt & liên kết (?lang=vi|en). Bạn có thể chuyển đổi bất kỳ lúc nào.'
              : 'Auto-detected from browser or link (?lang=vi|en). Switch anytime without reloading.'}
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label={isVi ? 'Chọn ngôn ngữ hiển thị' : 'Select display language'}
          className="grid gap-2.5 sm:grid-cols-2"
        >
          {SUPPORTED_LOCALES.map((loc) => {
            const active = loc.code === lang;
            return (
              <button
                key={loc.code}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelectLang(loc.code)}
                className={`flex min-h-[56px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
                  active
                    ? 'border-[#D4AF37]/65 bg-[#D4AF37]/14 text-[#F8E8B0]'
                    : 'border-[#F5F2EA]/12 bg-[#060913]/70 text-slate-200 hover:border-[#D4AF37]/35'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold tracking-wider text-[#E5C76B]">
                      {loc.shortCode}
                    </span>
                    <span className="text-sm font-semibold">{loc.nativeName}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {isVi ? loc.regionHintVi : loc.regionHintEn}
                  </p>
                </div>
                {active && (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D4AF37] text-[#060913]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const popoverAlignClass =
    popoverAlign === 'left' ? 'left-0 right-auto' : 'right-0 left-auto';
  const popoverSideClass =
    popoverSide === 'top' ? 'bottom-full mb-2' : 'top-full mt-2';

  const triggerClass =
    variant === 'sidebar'
      ? 'flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 px-3 text-xs font-medium text-[#F5F2EA] transition hover:border-[#D4AF37]/50 cursor-pointer'
      : variant === 'drawer'
        ? 'flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/80 px-3 text-[13px] font-medium text-[#F5F2EA] transition hover:border-[#D4AF37]/50 cursor-pointer'
        : 'inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#D4AF37]/30 bg-[#0A1020]/90 px-2 text-xs font-semibold text-[#F5F2EA] transition hover:border-[#D4AF37]/60 hover:text-[#F8E8B0] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:px-2.5 cursor-pointer';

  return (
    <div ref={rootRef} className={`relative ${variant === 'header' ? 'shrink-0' : 'w-full'}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={isVi ? `Đổi ngôn ngữ (đang chọn ${current.nativeName})` : `Change language (current: ${current.nativeName})`}
        className={triggerClass}
      >
        <span className="inline-flex items-center gap-1 sm:gap-1.5 min-w-0">
          <Globe className="h-3.5 w-3.5 shrink-0 text-[#E5C76B]" aria-hidden="true" />
          {variant === 'header' ? (
            <span className="font-mono text-[11px] tracking-wide">{current.shortCode}</span>
          ) : (
            <span className="truncate">
              {isVi ? 'Ngôn ngữ' : 'Language'}: <strong className="font-semibold text-[#E5C76B]">{current.nativeName}</strong>
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            variant === 'header' ? 'hidden sm:block' : ''
          } ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={isVi ? 'Chọn ngôn ngữ' : 'Select language'}
          className={`absolute z-50 w-56 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#D4AF37]/35 bg-[#0A1020] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.75)] ${popoverAlignClass} ${popoverSideClass}`}
        >
          <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
            {isVi ? 'Ngôn ngữ · Language' : 'Language · Ngôn ngữ'}
          </p>
          {SUPPORTED_LOCALES.map((loc) => {
            const active = loc.code === lang;
            return (
              <button
                key={loc.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onSelectLang(loc.code);
                  setOpen(false);
                }}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                  active
                    ? 'bg-[#D4AF37]/16 text-[#F8E8B0]'
                    : 'text-slate-200 hover:bg-[#F5F2EA]/8'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10.5px] font-semibold text-[#E5C76B]">
                      {loc.shortCode}
                    </span>
                    <span className="truncate text-xs font-semibold">{loc.nativeName}</span>
                  </div>
                  <p className="truncate text-[10.5px] text-slate-400">
                    {isVi ? loc.regionHintVi : loc.regionHintEn}
                  </p>
                </div>
                {active && <Check className="h-4 w-4 shrink-0 text-[#E5C76B]" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
