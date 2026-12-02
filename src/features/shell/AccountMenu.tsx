import { ChevronRight, CircleHelp, Gift, Heart, LogOut, Package, Settings, Truck, User, UserRound } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';

/**
 * The profile icon in the header. Guests see a welcome card with "Sign in / Register" and the places
 * an account unlocks; members see their name, account shortcuts and "Sign out".
 */
export function AccountMenu({ className }: { className: string }) {
  const { t } = useI18n();
  const { status, user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const member = status === 'member';

  // Close on navigation, outside click and Escape (focus goes back to the icon).
  useEffect(() => setOpen(false), [location.pathname]);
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

  const goSignIn = (mode?: 'register') => {
    setOpen(false);
    void navigate(mode ? '/sign-in?mode=register' : '/sign-in', { state: { from: location.pathname === '/sign-in' ? '/account' : location.pathname } });
  };

  const name = user?.fullName?.trim() || user?.email || user?.phone || '';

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
        <div
          id={panelId}
          role="region"
          aria-label={member ? t('nav.account') : t('nav.signIn')}
          className="animate-menu-in absolute right-0 top-[calc(100%+8px)] z-50 w-[min(340px,calc(100vw-16px))] overflow-hidden rounded-[14px] border border-stone bg-paper text-obsidian shadow-[0_18px_48px_rgb(14_17_19/0.16)]"
        >
          {member ? (
            <div className="flex items-center gap-3 border-b border-stone px-5 py-4">
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-obsidian text-[17px] font-bold uppercase text-paper">
                {(name || '?').slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[16px] font-bold">{t('acctMenu.hello', { name: name.split(/[\s@]/)[0] || name })}</p>
                <p className="truncate text-sm text-graphite">{t('acctMenu.member')}</p>
              </div>
            </div>
          ) : (
            <div className="border-b border-stone px-5 pb-5 pt-4">
              <p className="text-[17px] font-bold leading-snug">{t('acctMenu.welcome')}</p>
              <p className="mt-1 text-[15px] font-semibold">{t('acctMenu.join')}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-graphite">{t('acctMenu.joinBody')}</p>
              <button
                type="button"
                onClick={() => goSignIn()}
                className="mt-4 flex h-12 w-full items-center justify-center rounded-[6px] bg-obsidian px-4 text-[15px] font-bold uppercase tracking-[0.04em] text-paper transition-colors hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-obsidian"
              >
                {t('acctMenu.signInRegister')}
              </button>
            </div>
          )}

          <nav aria-label={t('acctMenu.label')} className="max-h-[min(60vh,440px)] overflow-y-auto py-1">
            <Section title={t('acctMenu.benefits')}>
              <Item icon={<Gift />} to="/account/points" onGo={() => setOpen(false)} guest={!member} onGuest={() => goSignIn('register')}>
                {t(member ? 'acctMenu.points' : 'acctMenu.benefits')}
              </Item>
            </Section>
            <Section title={t('acctMenu.myShop')}>
              <Item icon={<Package />} to="/account/orders" onGo={() => setOpen(false)} guest={!member} onGuest={() => goSignIn()}>
                {t('acctMenu.orders')}
              </Item>
              <Item icon={<Heart />} to="/account/wishlist" onGo={() => setOpen(false)} guest={!member} onGuest={() => goSignIn()}>
                {t('acctMenu.wishlist')}
              </Item>
              <Item icon={<Truck />} to="/track" onGo={() => setOpen(false)}>
                {t('acctMenu.track')}
              </Item>
            </Section>
            <Section title={t('acctMenu.support')}>
              {member && (
                <>
                  <Item icon={<UserRound />} to="/account" onGo={() => setOpen(false)}>
                    {t('acctMenu.account')}
                  </Item>
                  <Item icon={<Settings />} to="/account/profile" onGo={() => setOpen(false)}>
                    {t('acctMenu.profile')}
                  </Item>
                </>
              )}
              <Item icon={<CircleHelp />} to="/help" onGo={() => setOpen(false)}>
                {t('acctMenu.help')}
              </Item>
              {!member && (
                <Item icon={<Settings />} to="/account/profile" onGo={() => setOpen(false)} guest onGuest={() => goSignIn()}>
                  {t('acctMenu.profile')}
                </Item>
              )}
            </Section>
          </nav>

          {member && (
            <div className="border-t border-stone p-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void signOut().then(() => navigate('/'));
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-[8px] px-3 text-left text-[15px] font-semibold text-vermilion hover:bg-vermilion/[0.06]"
              >
                <LogOut className="size-5" aria-hidden />
                {t('acctMenu.signOut')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-b border-stone/70 px-2 py-2 last:border-b-0">
      <p className="px-3 pb-1 pt-1.5 text-[13px] font-bold uppercase tracking-[0.06em] text-graphite">{title}</p>
      <ul>{children}</ul>
    </div>
  );
}

/** A row in the menu. For guests, rows that need an account go to sign-in instead. */
function Item({ icon, to, children, onGo, guest, onGuest }: { icon: ReactNode; to: string; children: ReactNode; onGo(): void; guest?: boolean; onGuest?(): void }) {
  const row = 'group flex min-h-11 w-full items-center gap-3 rounded-[8px] px-3 text-left text-[15px] font-medium text-obsidian hover:bg-stone/70';
  const inner = (
    <>
      <span aria-hidden className="text-graphite group-hover:text-obsidian [&>svg]:size-5">
        {icon}
      </span>
      <span className="flex-1">{children}</span>
      <ChevronRight aria-hidden className="size-4 text-graphite/70" />
    </>
  );
  return (
    <li>
      {guest && onGuest ? (
        <button type="button" onClick={onGuest} className={row}>
          {inner}
        </button>
      ) : (
        <Link to={to} onClick={onGo} className={row}>
          {inner}
        </Link>
      )}
    </li>
  );
}
