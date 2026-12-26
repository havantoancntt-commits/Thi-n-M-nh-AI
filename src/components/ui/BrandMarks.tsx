import React from 'react';

interface MarkProps {
  className?: string;
}

/**
 * Bespoke Thiên Mệnh AI Armillary Astrolabe Emblem.
 * Echoes the app's antique-gold meridian sphere (/public/icon.svg) —
 * strictly zero generic AI sparkles or magic-star clichés.
 */
export function AstrolabeCrestIcon({ className = 'h-4 w-4' }: MarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.25" />
      <ellipse cx="12" cy="12" rx="8.25" ry="3.25" transform="rotate(-28 12 12)" />
      <line x1="12" y1="1.75" x2="12" y2="4.25" />
      <line x1="12" y1="19.75" x2="12" y2="22.25" />
      <line x1="1.75" y1="12" x2="4.25" y2="12" />
      <line x1="19.75" y1="12" x2="22.25" y2="12" />
      <circle cx="12" cy="12" r="1.75" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * Bespoke 7-Pillar Council Conclave Emblem (Hội đồng).
 * Represents six independent disciplines converging on one verified synthesis hub
 * around a dignified imperial meridian ring.
 */
export function CouncilConclaveIcon({ className = 'h-5 w-5' }: MarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <polygon points="12,2.75 20,7.35 20,16.65 12,21.25 4,16.65 4,7.35" />
      <circle cx="12" cy="12" r="2.2" />
      <line x1="12" y1="6.4" x2="12" y2="9.8" />
      <line x1="12" y1="14.2" x2="12" y2="17.6" />
      <line x1="7.15" y1="9.2" x2="10.05" y2="10.9" />
      <line x1="13.95" y1="13.1" x2="16.85" y2="14.8" />
      <line x1="16.85" y1="9.2" x2="13.95" y2="10.9" />
      <line x1="10.05" y1="13.1" x2="7.15" y2="14.8" />
    </svg>
  );
}

/**
 * Bespoke Horological Solar-Meridian Dial Emblem.
 * Used for Daily Executive Briefings, Golden Window indicators, and precision status marks.
 */
export function MeridianPulseIcon({ className = 'h-4 w-4' }: MarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" />
      <line x1="12" y1="5.75" x2="12" y2="7.5" />
      <line x1="12" y1="16.5" x2="12" y2="18.25" />
      <line x1="5.75" y1="12" x2="18.25" y2="12" strokeOpacity="0.45" />
      <path d="M12 12L15.4 8.6" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}
