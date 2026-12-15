import { Home, LayoutGrid, Search, ShoppingBag, User, type LucideIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../../lib/auth';
import { useI18n, type DictKey } from '../../lib/i18n';
import { cx } from '../../ui';
import { useBagCount } from '../cart/cartQuery';

interface Tab {
  to: string;
  label: DictKey;
  Icon: LucideIcon;
  /** Pages that belong to this tab (it shows as selected on them). */
  match: (path: string) => boolean;
  /** The selected icon is filled, as in iOS (outline icons whose shapes fill well). */
  fill?: boolean;
}

/**
 * The app's bottom tab bar (home-screen app on phones only), in the iOS style: frosted glass, a hairline on top,
 * 49-point bar above the home indicator, filled icon and black tint for the selected tab, grey for the others,
 * and a red count badge. Every tab is a real page; tapping the tab you are on scrolls it back to the top.
 */
export function AppTabBar() {
  const { t } = useI18n();
  const { status } = useAuth();
  const { pathname } = useLocation();
  const count = useBagCount();
  const member = status === 'member';

  const tabs: Tab[] = [
    { to: '/', label: 'nav.tabHome', Icon: Home, match: (p) => p === '/', fill: true },
    { to: '/shop', label: 'nav.tabShop', Icon: LayoutGrid, match: (p) => /^\/(shop|c|p|brands|collections|custom)(\/|$)/.test(p), fill: true },
    { to: '/search', label: 'nav.search', Icon: Search, match: (p) => p.startsWith('/search') },
    { to: '/bag', label: 'nav.bag', Icon: ShoppingBag, match: (p) => p === '/bag', fill: true },
    member
      ? { to: '/account', label: 'nav.account', Icon: User, match: (p) => p.startsWith('/account'), fill: true }
      : { to: '/sign-in', label: 'nav.signIn', Icon: User, match: (p) => p === '/sign-in', fill: true },
  ];

  return (
    <>
      {/* Keeps the page's last lines above the bar. */}
      <div aria-hidden className="h-[calc(49px+env(safe-area-inset-bottom))] lg:hidden" />
      <nav
        aria-label={t('nav.tabs')}
        className="fixed inset-x-0 bottom-0 z-40 border-t-[0.5px] border-black/[0.16] bg-[#FAFAF8]/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-[1.8] lg:hidden"
      >
        <ul className="mx-auto grid h-[49px] max-w-[640px] grid-cols-5">
          {tabs.map(({ to, label, Icon, match, fill }) => {
            const on = match(pathname);
            const name = to === '/bag' && count ? t('nav.bagWithCount', { n: count }) : t(label);
            return (
              <li key={to} className="flex">
                <Link
                  to={to}
                  aria-label={name}
                  aria-current={on ? 'page' : undefined}
                  onClick={() => {
                    // iOS: tapping the tab you are on goes back to the top of it.
                    if (on) window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={cx(
                    'flex flex-1 select-none flex-col items-center justify-center gap-[3px] pt-[3px] transition-colors [-webkit-tap-highlight-color:transparent] active:opacity-60',
                    on ? 'text-obsidian' : 'text-[#8E8E93]',
                  )}
                >
                  <span className="relative">
                    <Icon className="size-[25px]" strokeWidth={on ? 2.1 : 1.7} fill={on && fill ? 'currentColor' : 'none'} fillOpacity={on && fill ? 0.14 : 0} aria-hidden />
                    {to === '/bag' && count ? (
                      <span aria-hidden className="tabular absolute -right-[9px] -top-[5px] grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#FF3B30] px-[5px] text-[11px] font-semibold leading-none text-white">
                        {count > 99 ? '99+' : count}
                      </span>
                    ) : null}
                  </span>
                  <span aria-hidden className="text-[10px] font-medium leading-none tracking-[0.01em]">
                    {t(label)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
