import { MapPin, Package, Star, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { cx } from '../../ui';

const KEY = 'sh:signin-nudge-hidden-until';
const HIDE_DAYS = 7;

const hiddenNow = () => {
  try {
    return Number(localStorage.getItem(KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
};

const PERKS = [
  { key: 'signIn.perk.points', Icon: Star },
  { key: 'signIn.perk.orders', Icon: Package },
  { key: 'signIn.perk.addresses', Icon: MapPin },
] as const;

/**
 * Reminds guests what an account gives them, with a way to sign in or create one (one phone number does both).
 * Members never see it; "Not now" hides it for a week on this device.
 */
export function SignInNudge({ className, variant = 'home' }: { className?: string; variant?: 'home' | 'order' }) {
  const { t } = useI18n();
  const { status } = useAuth();
  const { pathname, search } = useLocation();
  const [hidden, setHidden] = useState(hiddenNow);
  if (status !== 'guest' || hidden) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, String(Date.now() + HIDE_DAYS * 86_400_000));
    } catch {
      /* private mode: hidden for this visit only */
    }
    setHidden(true);
  };
  return (
    <section aria-labelledby="nudge-title" className={cx('relative overflow-hidden rounded-[16px] bg-obsidian p-5 text-paper sm:p-6', className)}>
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-vermilion/25 blur-2xl" />
      <button type="button" onClick={close} aria-label={t('nudge.notNow')} className="absolute right-2 top-2 grid size-11 place-items-center rounded-full text-paper/70 hover:bg-paper/10 hover:text-paper">
        <X className="size-5" aria-hidden />
      </button>
      <h2 id="nudge-title" className="pr-10 font-display text-[26px] font-bold leading-tight sm:text-[30px]">
        {variant === 'order' ? t('nudge.orderTitle') : t('nudge.title')}
      </h2>
      <ul className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-5">
        {PERKS.map(({ key, Icon }) => (
          <li key={key} className="flex items-center gap-2 text-[15px] text-paper/85">
            <Icon className="size-4 shrink-0 text-brass" aria-hidden />
            {t(key)}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Link
          to="/sign-in"
          state={{ from: pathname + search }}
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-paper px-6 text-[15px] font-semibold text-obsidian hover:bg-chalk"
        >
          {t('nudge.cta')}
        </Link>
        <button type="button" onClick={close} className="min-h-11 px-2 text-[15px] font-medium text-paper/75 underline-offset-4 hover:text-paper hover:underline">
          {t('nudge.notNow')}
        </button>
      </div>
      <p className="mt-2 text-xs text-paper/60">{t('nudge.note')}</p>
    </section>
  );
}
