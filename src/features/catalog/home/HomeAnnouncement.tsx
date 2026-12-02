import { ArrowRight, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../../lib/i18n';

const DISMISSED = 'sc.home-announcement.new-arrivals.v1';

const copy = {
  en: { message: 'Fresh kits, boots and more', dismiss: 'Dismiss shop announcement' },
  km: { message: 'អាវកីឡា ស្បែកជើង និងទំនិញថ្មីៗ', dismiss: 'បិទសេចក្ដីជូនដំណឹងរបស់ហាង' },
};

export function HomeAnnouncement() {
  const { lang, t } = useI18n();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISSED) === '1';
    } catch {
      return false;
    }
  });
  if (dismissed) return null;

  const close = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISSED, '1');
    } catch {
      // The banner can still be dismissed when browser storage is unavailable.
    }
  };

  return (
    <aside aria-label={copy[lang].message} className="bg-obsidian text-white">
      <div className="mx-auto grid min-h-11 max-w-[1320px] grid-cols-[minmax(0,1fr)_2.75rem] items-center pl-3 pr-1 sm:grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] sm:px-4">
        <p className="flex flex-wrap items-center justify-center gap-x-3 py-2 text-center text-xs leading-snug sm:col-start-2 sm:text-sm">
          <span className="font-medium">{copy[lang].message}</span>
          <Link to="/collections/new-arrivals" className="inline-flex items-center justify-center gap-1 font-bold underline decoration-white/50 underline-offset-4 hover:decoration-white focus-visible:outline-white">
            {t('home.shopNew')} <ArrowRight aria-hidden className="size-3.5 shrink-0" />
          </Link>
        </p>
        <button type="button" aria-label={copy[lang].dismiss} onClick={close} className="grid size-11 place-items-center rounded-md transition-colors hover:bg-white/15 active:bg-white/20 focus-visible:outline-white">
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </aside>
  );
}
