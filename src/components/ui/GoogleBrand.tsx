import React, { useState } from 'react';
import type { UserAccount } from '../../lib/types';

/** Official 4-color Google "G" emblem for compliant Sign in with Google buttons. */
export function GoogleGIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className={`block shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

/**
 * Official-style "Sign in with Google" Material button tuned for our dark cosmic surface.
 */
export function GoogleSignInButton({
  label,
  loadingLabel,
  loading,
  disabled,
  onClick,
  size = 'lg',
  className = '',
}: {
  label: string;
  loadingLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
  size?: 'md' | 'lg';
  className?: string;
}) {
  const sizeClass =
    size === 'lg'
      ? 'min-h-[50px] px-4 py-2.5 text-[13.5px] sm:min-h-[52px] sm:px-5 sm:text-sm rounded-xl'
      : 'min-h-[40px] px-3.5 py-2 text-xs rounded-xl';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={`group relative inline-flex w-full max-w-full min-w-0 items-center justify-center gap-2.5 sm:gap-3 border border-[#E5E7EB] bg-white font-semibold leading-snug text-[#1F1F1F] shadow-sm transition-all duration-200 hover:bg-[#F8FAFC] hover:shadow-[0_0_24px_rgba(212,175,55,0.22)] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2 focus:ring-offset-[#060913] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-65 cursor-pointer ${sizeClass} ${className}`}
    >
      {loading ? (
        <span
          className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[#4285F4]/25 border-t-[#4285F4]"
          aria-hidden="true"
        />
      ) : (
        <GoogleGIcon className={size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'} />
      )}
      <span className="min-w-0 text-center break-words">
        {loading ? loadingLabel || label : label}
      </span>
    </button>
  );
}

/** Validates HTTPS-only avatar URL with clean monogram fallback for privacy & resilience. */
export function UserAvatar({
  user,
  size = 'sm',
  className = '',
}: {
  user: Pick<UserAccount, 'fullName' | 'email' | 'avatarUrl' | 'authProvider'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const safeUrl = (() => {
    if (!user.avatarUrl || imgFailed) return null;
    try {
      const parsed = new URL(user.avatarUrl);
      return parsed.protocol === 'https:' ? parsed.toString() : null;
    } catch {
      return null;
    }
  })();

  const initials = (user.fullName || user.email || 'TM')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const sizeMap = {
    xs: 'h-7 w-7 text-[10px]',
    sm: 'h-9 w-9 text-xs',
    md: 'h-11 w-11 text-sm',
    lg: 'h-14 w-14 text-base',
  };

  if (safeUrl) {
    return (
      <img
        src={safeUrl}
        alt={user.fullName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeMap[size]} shrink-0 rounded-full border border-[#D4AF37]/35 object-cover ${className}`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeMap[size]} flex shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/15 font-semibold text-[#E5C76B] ${className}`}
    >
      {initials || 'TM'}
    </div>
  );
}
