import React, { useEffect } from 'react';
import { Loader2, LogOut, ShieldCheck, X } from 'lucide-react';
import type { Language, UserAccount } from '../../lib/types';
import { UserAvatar } from './GoogleBrand';

export function LogoutConfirmModal({
  open,
  lang,
  user,
  loading,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  lang: Language;
  user: UserAccount | null;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const isVi = lang === 'vi';

  useEffect(() => {
    if (!open || loading) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  if (!open || !user) return null;

  const isGoogle = user.authProvider === 'google';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        onClick={() => {
          if (!loading) onCancel();
        }}
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#D4AF37]/30 bg-[#0A1020] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/10 text-[#E5C76B]">
              <LogOut className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="logout-modal-title" className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {isVi
                  ? isGoogle
                    ? 'Đăng xuất tài khoản Gmail?'
                    : 'Đăng xuất khỏi tài khoản?'
                  : 'Sign out of your account?'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isVi ? 'Thiên Mệnh AI · Phiên bảo mật' : 'Thiên Mệnh AI · Secure Session'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#F5F2EA]/5 hover:text-[#F5F2EA] disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/80 p-3">
          <UserAvatar user={user} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[#F5F2EA]">{user.fullName}</p>
            <p className="truncate font-mono text-[11px] text-slate-400">{user.email}</p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 text-xs leading-relaxed text-slate-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <p>
            {isVi
              ? isGoogle
                ? 'Phiên làm việc sẽ được thu hồi an toàn và đăng xuất khỏi Google trên trình duyệt này. Toàn bộ hồ sơ, Sổ cái dự báo và cài đặt của bạn trên máy chủ vẫn được giữ nguyên.'
                : 'Phiên làm việc hiện tại sẽ bị thu hồi an toàn. Dữ liệu đã lưu trên máy chủ vẫn được giữ nguyên.'
              : 'Your active session will be securely revoked on this device. All data saved on the server stays intact.'}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-h-[44px] rounded-xl border border-[#F5F2EA]/15 px-4 text-xs font-medium text-slate-200 transition hover:bg-[#F5F2EA]/5 disabled:opacity-50 cursor-pointer"
          >
            {isVi ? 'Giữ đăng nhập' : 'Stay signed in'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/20 px-4 text-xs font-semibold text-rose-100 transition hover:bg-rose-500/30 disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{isVi ? 'Đang đăng xuất…' : 'Signing out…'}</span>
              </>
            ) : (
              <>
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{isVi ? 'Đăng xuất' : 'Sign out'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
