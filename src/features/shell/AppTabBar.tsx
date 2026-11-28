import { Home, LayoutGrid, Search, ShoppingBag, User } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { MENU_OPEN, SEARCH_OPEN } from '../../lib/standalone';
import { cx } from '../../ui';
import { useBagCount } from '../cart/api';
import { openBag } from '../cart/bagEvents';

const tab = 'flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold leading-none';

/** The app's bottom tabs (home-screen app on phones only): Home, Shop, Search, Bag and Account, always one tap away. */
export function AppTabBar() {
  const { t } = useI18n();
  const { status } = useAuth();
  const { pathname } = useLocation();
  const count = useBagCount();
  const on = (test: boolean) => (test ? 'text-obsidian' : 'text-graphite');
  const accountPath = status === 'member' ? '/account' : '/sign-in';
  return (
    <>
      {/* Keeps the page's last lines above the tabs. */}
      <div aria-hidden className="h-[calc(56px+env(safe-area-inset-bottom))] lg:hidden" />
      <nav
        aria-label={t('nav.tabs')}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#EAE7DF] bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex max-w-[640px] items-stretch px-2">
          <Link to="/" className={cx(tab, on(pathname === '/'))} aria-current={pathname === '/' ? 'page' : undefined}>
            <Home className="size-[22px]" aria-hidden />
            {t('nav.tabHome')}
          </Link>
          <button type="button" className={cx(tab, on(/^\/(shop|c|p|brands|collections|custom)(\/|$)/.test(pathname)))} onClick={() => window.dispatchEvent(new CustomEvent(MENU_OPEN))}>
            <LayoutGrid className="size-[22px]" aria-hidden />
            {t('nav.tabShop')}
          </button>
          <button type="button" className={cx(tab, on(pathname.startsWith('/search')))} onClick={() => window.dispatchEvent(new CustomEvent(SEARCH_OPEN))}>
            <Search className="size-[22px]" aria-hidden />
            {t('nav.search')}
          </button>
          <button type="button" className={cx(tab, 'relative', on(pathname === '/bag'))} aria-label={count ? t('nav.bagWithCount', { n: count }) : t('nav.bag')} onClick={openBag}>
            <span className="relative">
              <ShoppingBag className="size-[22px]" aria-hidden />
              {count ? (
                <span aria-hidden className="tabular absolute -right-2.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-vermilion px-1 text-[10px] font-bold text-paper ring-2 ring-paper">
                  {count > 99 ? '99+' : count}
                </span>
              ) : null}
            </span>
            <span aria-hidden>{t('nav.bag')}</span>
          </button>
          <Link to={accountPath} className={cx(tab, on(pathname.startsWith('/account') || pathname === '/sign-in'))} aria-current={pathname.startsWith('/account') ? 'page' : undefined}>
            <User className="size-[22px]" aria-hidden />
            {status === 'member' ? t('nav.account') : t('nav.signIn')}
          </Link>
        </div>
      </nav>
    </>
  );
}
