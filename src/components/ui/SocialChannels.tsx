import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SOCIAL_CHANNELS, type SocialChannelId } from '../../lib/config/socialLinks';
import type { Language } from '../../lib/types';

export function FacebookMarkIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M13.5 21.75v-8.4h2.82l.42-3.27H13.5V8c0-.95.26-1.6 1.63-1.6h1.74V3.48a23.3 23.3 0 0 0-2.53-.13c-2.51 0-4.23 1.53-4.23 4.34v2.39H7.27v3.27h2.84v8.4h3.39Z" />
    </svg>
  );
}

export function TikTokMarkIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.4a6.33 6.33 0 0 0-.86-.06A6.34 6.34 0 0 0 3.14 15.68a6.34 6.34 0 0 0 10.86 4.44 6.28 6.28 0 0 0 1.82-4.44V8.81a8.25 8.25 0 0 0 4.84 1.56V6.94a4.85 4.85 0 0 1-1.07-.25Z" />
    </svg>
  );
}

function ChannelIcon({ id, className }: { id: SocialChannelId; className?: string }) {
  return id === 'facebook' ? (
    <FacebookMarkIcon className={className} />
  ) : (
    <TikTokMarkIcon className={className} />
  );
}

/**
 * Refined, obsidian-and-gold social channel integration across Landing, Footer,
 * Workspace sidebar/drawer, and Settings. Zero jarring neon colors or popup JS.
 */
export function SocialChannels({
  lang,
  variant = 'footer',
}: {
  lang: Language;
  variant?: 'showcase' | 'footer' | 'compact' | 'settings';
}) {
  const isVi = lang === 'vi';

  if (variant === 'footer') {
    return (
      <div
        data-testid="social-footer-links"
        aria-label={isVi ? 'Kênh mạng xã hội chính thức' : 'Official social channels'}
        className="mt-5 flex flex-wrap items-center justify-center gap-3"
      >
        {SOCIAL_CHANNELS.map((ch) => (
          <a
            key={ch.id}
            href={ch.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={isVi ? ch.ariaLabelVi : ch.ariaLabelEn}
            className="group inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#D4AF37]/25 bg-[#0A1020]/90 px-4 py-2 text-xs font-medium text-[#F5F2EA] transition duration-200 hover:border-[#E5C76B]/60 hover:bg-[#D4AF37]/12 hover:text-[#F8E8B0]"
          >
            <ChannelIcon
              id={ch.id}
              className="h-4 w-4 shrink-0 text-[#E5C76B] transition group-hover:scale-105"
            />
            <span>{ch.id === 'tiktok' ? ch.handle : ch.name}</span>
            <ArrowUpRight
              className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F8E8B0]"
              aria-hidden="true"
            />
          </a>
        ))}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div
        data-testid="social-compact-links"
        aria-label={isVi ? 'Kênh cộng đồng chính thức' : 'Official community channels'}
        className="grid grid-cols-2 gap-1.5"
      >
        {SOCIAL_CHANNELS.map((ch) => (
          <a
            key={ch.id}
            href={ch.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={isVi ? ch.ariaLabelVi : ch.ariaLabelEn}
            title={isVi ? ch.labelVi : ch.labelEn}
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37]/20 bg-[#060913]/70 px-2 text-[11px] font-medium text-slate-200 transition hover:border-[#E5C76B]/50 hover:bg-[#D4AF37]/12 hover:text-[#F8E8B0] whitespace-nowrap"
          >
            <ChannelIcon id={ch.id} className="h-3.5 w-3.5 shrink-0 text-[#E5C76B]" />
            <span>{ch.name}</span>
          </a>
        ))}
      </div>
    );
  }

  if (variant === 'settings') {
    return (
      <div
        data-testid="social-settings-panel"
        className="panel-luxury rounded-2xl border border-[#D4AF37]/20 bg-[#0A1020]/85 p-5 space-y-4"
      >
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
            {isVi ? 'Cộng đồng chính thức' : 'Official Community'}
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Kết nối cùng Thiên Mệnh AI' : 'Connect with Thiên Mệnh AI'}
          </h2>
          <p className="text-xs leading-relaxed text-slate-300">
            {isVi
              ? 'Theo dõi các kênh chính thức để đón xem bài viết chiêm nghiệm, video ngắn hằng ngày và trao đổi trực tiếp.'
              : 'Follow our official channels for reflective essays, daily short videos, and direct community updates.'}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {SOCIAL_CHANNELS.map((ch) => (
            <a
              key={ch.id}
              href={ch.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={isVi ? ch.ariaLabelVi : ch.ariaLabelEn}
              className="group flex min-h-[68px] items-center gap-3.5 rounded-xl border border-[#D4AF37]/25 bg-[#060913]/75 px-4 py-3 transition hover:border-[#E5C76B]/60 hover:bg-[#D4AF37]/10"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#D4AF37]/18 to-[#0A1020] text-[#F8E8B0] transition group-hover:scale-105">
                <ChannelIcon id={ch.id} className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F5F2EA] group-hover:text-[#F8E8B0]">
                    {ch.name}
                  </span>
                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F8E8B0]"
                    aria-hidden="true"
                  />
                </div>
                <p className="truncate font-mono text-[11px] text-[#E5C76B]/90">
                  {ch.handle}
                </p>
              </div>
            </a>
          ))}
        </div>
      </div>
    );
  }

  // Default luxury showcase grid for LandingScreen
  return (
    <div
      data-testid="social-showcase-grid"
      className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-2 text-left"
    >
      {SOCIAL_CHANNELS.map((ch) => (
        <a
          key={ch.id}
          href={ch.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={isVi ? ch.ariaLabelVi : ch.ariaLabelEn}
          className="panel-luxury group flex flex-col justify-between gap-5 rounded-2xl border border-[#D4AF37]/25 bg-gradient-to-br from-[#0E162B]/90 via-[#0A1020]/95 to-[#060913] p-6 transition duration-300 hover:border-[#E5C76B]/60 hover:-translate-y-0.5"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/12 text-[#F8E8B0] shadow-[inset_0_1px_0_rgba(248,232,176,0.22)] transition duration-300 group-hover:bg-[#D4AF37]/20 group-hover:scale-105">
                  <ChannelIcon id={ch.id} className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-2xl font-semibold leading-tight text-[#F5F2EA]">
                    {ch.name}
                  </h3>
                  <p className="font-mono text-xs text-[#E5C76B]">{ch.handle}</p>
                </div>
              </div>
              <ArrowUpRight
                className="h-5 w-5 shrink-0 text-slate-400 transition duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F8E8B0]"
                aria-hidden="true"
              />
            </div>

            <p className="text-sm leading-relaxed text-slate-300">
              {isVi ? ch.descriptionVi : ch.descriptionEn}
            </p>
          </div>

          <span className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-4 text-xs font-semibold text-[#F8E8B0] transition group-hover:bg-[#D4AF37] group-hover:text-[#060913]">
            <ChannelIcon id={ch.id} className="h-4 w-4" />
            <span>{isVi ? ch.ctaVi : ch.ctaEn}</span>
          </span>
        </a>
      ))}
    </div>
  );
}
