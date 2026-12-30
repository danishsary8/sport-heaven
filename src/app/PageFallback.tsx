import { RefreshCw } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useI18n } from '../lib/i18n';

/** How long a page may take before the skeleton shows: most cached pages arrive sooner, so nothing flashes. */
const SHOW_AFTER_MS = 200;

const RouteSkeleton = lazy(() => import('./RouteSkeleton'));

/** Shown while a page's code loads (lazy routes). */
export function PageFallback({ insideShell = false }: { insideShell?: boolean }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setShow(true), SHOW_AFTER_MS);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="min-h-[60vh]" aria-busy="true">
      <span role="status" className="sr-only">{t('common.loading')}</span>
      {show && (
        <div aria-hidden="true">
          <Suspense fallback={null}><RouteSkeleton insideShell={insideShell} /></Suspense>
        </div>
      )}
    </div>
  );
}

/** A route failed to render or its code could not be fetched (often an old tab after a new release). */
export function RouteError() {
  const { t } = useI18n();
  return (
    <section role="alert" className="mx-auto flex min-h-[70dvh] max-w-[420px] flex-col items-center justify-center px-6 py-16 text-center">
      <span aria-hidden className="grid size-16 place-items-center rounded-full bg-stone/60 text-obsidian">
        <RefreshCw className="size-7" strokeWidth={1.75} />
      </span>
      <h1 className="mt-5 font-display text-3xl font-bold leading-tight">{t('routeError.title')}</h1>
      <p className="mt-2 text-[15px] text-graphite">{t('routeError.body')}</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-6 inline-flex h-11 min-w-[180px] items-center justify-center gap-2 rounded-[8px] bg-obsidian px-5 font-semibold text-paper transition-transform active:scale-[0.985]"
      >
        <RefreshCw aria-hidden className="size-4" />
        {t('routeError.reload')}
      </button>
      <a href="/" className="mt-4 text-sm font-semibold text-graphite underline underline-offset-4">{t('notFound.home')}</a>
    </section>
  );
}
