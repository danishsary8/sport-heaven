import { CircleAlert, Clock, RotateCw, ServerCrash, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { isApiError } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { Button } from './Button';
import { cx } from './cx';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx('skeleton rounded-[6px]', className)} />;
}

/** Whether the browser has a connection (it updates as Wi-Fi or mobile data come and go). */
const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
export const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);

type ErrorKind = 'offline' | 'server' | 'slow' | 'other';

/** What kind of failure an error is: no connection, the server, or something the API explained. */
export function errorKind(error: unknown, online: boolean): ErrorKind {
  if (!online || isApiError(error, 'offline')) return 'offline';
  if (isApiError(error, 'network') || (isApiError(error) && error.status >= 500)) return 'server';
  return 'other';
}

const ICONS = { offline: WifiOff, server: ServerCrash, slow: Clock, other: CircleAlert } as const;

/**
 * A request failed (or is taking too long): what happened in plain words and a Try again button. Without a
 * connection it says so, and tries again by itself when the phone is back online. `compact` fits drawers and
 * small panels.
 */
export function ErrorState({
  message,
  error,
  slow = false,
  onRetry,
  retrying = false,
  compact = false,
  className,
}: {
  message?: string;
  error?: unknown;
  slow?: boolean;
  onRetry?: () => void;
  retrying?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const online = useOnline();
  const kind: ErrorKind = slow && online ? 'slow' : errorKind(error, online);
  const Icon = ICONS[kind];
  // Back online after being cut off: try again without being asked.
  const retryRef = useRef(onRetry);
  retryRef.current = onRetry;
  const wasOffline = useRef(!online);
  useEffect(() => {
    if (online && wasOffline.current) retryRef.current?.();
    wasOffline.current = !online;
  }, [online]);

  const title = kind === 'offline' ? t('error.offlineTitle') : kind === 'server' ? t('error.serverTitle') : kind === 'slow' ? t('error.slowTitle') : t('error.title');
  const body =
    kind === 'offline' ? t('error.offlineBody') : kind === 'server' ? (isApiError(error, 'network') ? t('error.serverBody') : (message ?? t('error.serverBody'))) : kind === 'slow' ? t('error.slowBody') : (message ?? t('common.error'));
  return (
    <div role="alert" className={cx('flex flex-col items-start rounded-[16px] bg-chalk', compact ? 'gap-2 p-4' : 'gap-3 p-6 sm:p-8', className)}>
      <span className={cx('grid shrink-0 place-items-center rounded-full bg-paper ring-1 ring-stone', compact ? 'size-10' : 'size-12', kind === 'offline' || kind === 'server' ? 'text-vermilion' : 'text-obsidian')}>
        <Icon className={compact ? 'size-5' : 'size-6'} aria-hidden />
      </span>
      <h2 className={cx('font-display font-bold leading-tight', compact ? 'text-xl' : 'text-[28px] sm:text-[32px]')}>{title}</h2>
      <p className="max-w-[52ch] text-[15px] text-graphite">{body}</p>
      {onRetry && (
        <Button className="mt-2" size={compact ? 'sm' : 'md'} loading={retrying} onClick={onRetry}>
          <RotateCw className="size-4" aria-hidden />
          {t('common.retry')}
        </Button>
      )}
      {kind === 'offline' && onRetry && <p className="text-[13px] text-graphite">{t('error.autoRetry')}</p>}
    </div>
  );
}

/** A thin bar at the top of every page while the phone has no connection. */
export function OfflineBar() {
  const { t } = useI18n();
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-obsidian px-4 py-2 text-[13px] font-medium text-paper">
      <WifiOff className="size-4 shrink-0" aria-hidden />
      {t('error.offlineBar')}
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
  isFetching?: boolean;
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
        {slow ? <ErrorState slow onRetry={() => void query.refetch()} retrying={query.isFetching} /> : skeleton}
      </div>
    );
  }
  // A failed background refetch keeps the data it already has on screen.
  if (query.data === undefined) {
    const message = isApiError(query.error) ? query.error.message : undefined;
    return <ErrorState message={message} error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  if (empty !== undefined && isEmpty?.(query.data)) return <>{empty}</>;
  return <>{children(query.data)}</>;
}
