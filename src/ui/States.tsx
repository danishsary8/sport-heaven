import { AlertCircle, CloudOff, RotateCw, WifiOff } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { isApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { Button } from './Button';
import { cx } from './cx';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('skeleton rounded-[6px]', className)} />;
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/**
 * A calm, centred "couldn't load" panel: icon, title, one line of help and a clear Try again button
 * that spins while it retries. Says "You're offline" when the device has no connection.
 */
export function ErrorState({ message, onRetry, className }: { message?: string; onRetry?: () => unknown; className?: string }) {
  const { t } = useI18n();
  const online = useOnline();
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    const started = Date.now();
    try {
      await onRetry?.();
    } finally {
      // Keep the spinner up briefly so a fast answer still reads as "it tried".
      const wait = Math.max(0, 500 - (Date.now() - started));
      setTimeout(() => setRetrying(false), wait);
    }
  };
  // No retry: a form or action message, shown as a compact inline alert.
  if (!onRetry) {
    return (
      <div role="alert" className={cx('flex items-start gap-2.5 rounded-[8px] border border-vermilion/30 bg-vermilion/[0.06] px-3.5 py-3 text-[15px] text-obsidian', className)}>
        <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-vermilion" />
        <p>{message ?? t('common.error')}</p>
      </div>
    );
  }
  const Icon = online ? CloudOff : WifiOff;
  return (
    <div role="alert" className={cx('mx-auto flex w-full max-w-[420px] flex-col items-center px-6 py-12 text-center', className)}>
      <span aria-hidden className="grid size-16 place-items-center rounded-full bg-stone/60 text-obsidian">
        <Icon className="size-7" strokeWidth={1.75} />
      </span>
      <h2 className="mt-5 font-display text-2xl font-bold leading-tight">{online ? t('common.errorTitle') : t('common.offlineTitle')}</h2>
      <p className="mt-2 text-[15px] text-graphite">{online ? (message ?? t('common.errorBody')) : t('common.offlineBody')}</p>
      <Button variant="primary" onClick={() => void retry()} disabled={retrying} className="mt-6 min-w-[180px]">
        <RotateCw aria-hidden className={cx('size-4', retrying && 'animate-spin')} />
        {retrying ? t('common.retrying') : t('common.retry')}
      </Button>
    </div>
  );
}

export function EmptyState({ title, body, action, className }: { title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-start gap-2 py-10', className)}>
      <h2 className="font-display text-3xl font-bold leading-tight">{title}</h2>
      {body && <p className="max-w-prose text-graphite">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** The parts of a TanStack Query result that QueryView reads. */
export interface QueryLike<T> {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data: T | undefined;
  refetch: () => unknown;
}

const SLOW_MS = 10_000;

/**
 * Loading → skeleton (and after 10 s a "still loading" note with Retry, never an endless skeleton);
 * error → the API's message with Retry; empty → `empty`; otherwise `children(data)`.
 */
export function QueryView<T>({
  query,
  skeleton,
  empty,
  isEmpty,
  children,
}: {
  query: QueryLike<T>;
  skeleton: ReactNode;
  empty?: ReactNode;
  isEmpty?: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  const { t } = useI18n();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!query.isPending) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [query.isPending]);

  if (query.isPending) {
    return (
      <div aria-busy="true">
        <span className="sr-only">{t('common.loading')}</span>
        {slow ? <ErrorState message={t('common.stillLoading')} onRetry={() => query.refetch()} /> : skeleton}
      </div>
    );
  }
  // A failed background refetch keeps the data it already has on screen.
  if (query.data === undefined) {
    const message = isApiError(query.error) ? query.error.message : undefined;
    return <ErrorState message={message} onRetry={() => query.refetch()} />;
  }
  if (empty !== undefined && isEmpty?.(query.data)) return <>{empty}</>;
  return <>{children(query.data)}</>;
}
