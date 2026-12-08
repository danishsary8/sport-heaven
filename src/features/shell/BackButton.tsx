import { ChevronLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { useI18n } from '../../lib/i18n';
import { cx } from '../../ui';
import { parentOf } from './BackButton.helpers';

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
