import React from 'react';
import { Check, ShieldCheck, X } from 'lucide-react';
import { GoogleGIcon } from './GoogleBrand';
import type { Language, ScreenId } from '../../lib/types';
import {
  getGmailPrivacyLine,
  getGmailPromptContext,
} from '../../lib/auth/smartGmailPrompt';

export function SmartGmailPrompt({
  variant = 'inline',
  screen,
  lang,
  onOpenAuth,
  onDismiss,
  onLater,
}: {
  variant?: 'inline' | 'sidebar';
  screen: ScreenId;
  lang: Language;
  onOpenAuth: () => void;
  onDismiss?: () => void;
  onLater?: () => void;
}) {
  const isVi = lang === 'vi';
  const ctx = getGmailPromptContext(screen);
  const benefits = isVi ? ctx.benefitsVi : ctx.benefitsEn;
  const privacyLine = getGmailPrivacyLine(lang);

  if (variant === 'sidebar') {
    return (
      <div className="space-y-2.5 rounded-xl border border-[#D4AF37]/25 bg-gradient-to-br from-[#0F1830] to-[#080D1B] p-3">
        <div className="space-y-0.5">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#E5C76B]">
            {isVi ? 'Chế độ khách' : 'Guest Mode'}
          </p>
          <p className="text-[11.5px] font-medium leading-snug text-[#F5F2EA]">
            {isVi
              ? 'Đăng nhập Gmail để mở khóa trọn bộ 35 module & đồng bộ dữ liệu.'
              : 'Sign in with Google to unlock all 35 modules & cloud sync.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAuth}
          className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-white/80 bg-white px-3 text-[11.5px] font-semibold text-[#1F1F1F] shadow-sm transition hover:bg-[#F8FAFC] hover:shadow-[0_0_16px_rgba(212,175,55,0.22)] active:scale-[0.985] cursor-pointer"
        >
          <GoogleGIcon className="h-4 w-4" />
          <span>{isVi ? 'Đăng nhập Gmail' : 'Continue with Google'}</span>
        </button>
        <p className="flex items-start gap-1.5 text-[9.5px] leading-snug text-slate-400">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400/80" aria-hidden="true" />
          <span>{isVi ? 'Không đọc thư Gmail · Miễn phí' : 'Never reads Gmail · Free'}</span>
        </p>
      </div>
    );
  }

  return (
    <aside
      aria-label={isVi ? 'Gợi ý đăng nhập Gmail' : 'Google sign-in suggestion'}
      className="no-print mb-5 overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#0D162C]/95 via-[#091020]/95 to-[#060913]/95 shadow-[0_12px_36px_rgba(0,0,0,0.32)]"
    >
      <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#E5C76B]">
              {isVi ? ctx.eyebrowVi : ctx.eyebrowEn}
            </span>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label={isVi ? 'Ẩn gợi ý này' : 'Dismiss suggestion'}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition hover:border-white/25 hover:text-white lg:hidden cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <h3 className="font-display text-lg font-semibold leading-snug text-[#F5F2EA] sm:text-xl">
            {isVi ? ctx.titleVi : ctx.titleEn}
          </h3>
          <p className="max-w-2xl text-xs leading-relaxed text-slate-300">
            {isVi ? ctx.descriptionVi : ctx.descriptionEn}
          </p>

          <ul className="grid gap-1.5 pt-0.5 text-[11.5px] text-slate-200 sm:grid-cols-3">
            {benefits.map((item) => (
              <li key={item} className="flex items-start gap-1.5">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <p className="flex items-center gap-1.5 pt-0.5 text-[10.5px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400/85" aria-hidden="true" />
            <span>{privacyLine}</span>
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:w-60 lg:flex-col">
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/85 bg-white px-4 text-xs font-semibold text-[#1F1F1F] shadow-sm transition hover:bg-[#F8FAFC] hover:shadow-[0_0_20px_rgba(212,175,55,0.25)] active:scale-[0.985] cursor-pointer"
          >
            <GoogleGIcon className="h-4 w-4" />
            <span>{isVi ? 'Đăng nhập bằng Gmail' : 'Continue with Google'}</span>
          </button>

          <div className="flex items-center justify-center gap-2">
            {onLater && (
              <button
                type="button"
                onClick={onLater}
                className="min-h-[34px] flex-1 rounded-lg border border-white/10 px-3 text-[11px] text-slate-400 transition hover:border-white/25 hover:text-slate-200 cursor-pointer"
              >
                {isVi ? 'Để sau' : 'Maybe later'}
              </button>
            )}
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label={isVi ? 'Ẩn gợi ý này' : 'Dismiss suggestion'}
                className="hidden h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition hover:border-white/25 hover:text-white lg:inline-flex cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
