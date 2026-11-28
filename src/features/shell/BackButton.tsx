import { ChevronLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { useI18n } from '../../lib/i18n';
import { cx } from '../../ui';

/** Where "back" goes when the app was opened straight on this page (no history yet). */
export function parentOf(pathname: string): string {
  if (/^\/(p|c|brands|collections)\//.test(pathname)) return '/shop';
  if (/^\/(order|pay)\//.test(pathname)) return '/account/orders';
  if (pathname.startsWith('/help/')) return '/help';
  const parts = pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  return parts.length > 1 ? `/${parts.slice(0, -1).join('/')}` : '/';
}

/** The app's back button: the previous page, or the page above this one when there is none. */
export function BackButton({ className }: { className?: string }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <button
      type="button"
      className={cx('relative grid size-11 place-items-center rounded-full hover:bg-stone', className)}
      aria-label={t('nav.back')}
      onClick={() => {
        const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
        if (idx > 0) void navigate(-1);
        else void navigate(parentOf(pathname), { replace: true });
      }}
    >
      <ChevronLeft className="size-7" aria-hidden />
    </button>
  );
}
