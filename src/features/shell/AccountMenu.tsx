import { User } from 'lucide-react';
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';

const AccountMenuPanel = lazy(() => import('./AccountMenuPanel').then((m) => ({ default: m.AccountMenuPanel })));

/**
 * The profile icon in the header. Guests see a welcome card with "Sign in / Register" and the places
 * an account unlocks; members see their name, account shortcuts and "Sign out".
 * The menu's contents load on the first tap (keeps the first page light).
 */
export function AccountMenu({ className }: { className: string }) {
  const { t } = useI18n();
  const { status } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const member = status === 'member';

  // Close on navigation (checked during render, so the old page's menu never shows on the new one),
  // outside click and Escape (focus goes back to the icon).
  const [path, setPath] = useState(location.pathname);
  if (path !== location.pathname) {
    setPath(location.pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        className={className}
        aria-label={t('acctMenu.label')}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <User className="size-[22px]" aria-hidden />
        {member && <span aria-hidden className="absolute right-2 top-2 size-2 rounded-full bg-success ring-2 ring-paper" />}
      </button>
      {open && (
        <Suspense fallback={null}>
          <AccountMenuPanel panelId={panelId} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
