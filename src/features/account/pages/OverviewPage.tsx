import { useStoreCredit } from '../../credit/api';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '../../../lib/auth';
import { formatUsd, useI18n } from '../../../lib/i18n';
import { PageTitle, Seo } from '../../../ui';
import { OrderList } from '../OrderRow';
import { ACCOUNT_LINKS, useSignOutHome } from '../accountNav';
import { useLoyalty, useMyOrders } from '../api';
import { TierCard } from './PointsPage';
import { CardListSkeleton, TierCardSkeleton } from '../../shell/skeletons';

export function OverviewPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const loyalty = useLoyalty();
  const credit = useStoreCredit();
  const orders = useMyOrders();
  const signOut = useSignOutHome();
  const first = (user?.fullName ?? '').trim().split(/\s+/)[0];
  return (
    <div className="flex flex-col gap-8">
      <Seo title={t('acc.title')} noindex />
      <PageTitle>{first ? t('acc.hello', { name: first }) : t('acc.title')}</PageTitle>
      {!user?.phoneVerified && (
        <p className="rounded-[8px] border border-brass/50 bg-brass/10 px-4 py-3">
          {t('acc.addPhone')}{' '}
          <Link to="/account/profile" className="font-semibold underline underline-offset-4">
            {t('acc.addPhoneLink')}
          </Link>
        </p>
      )}
      {loyalty.data ? <TierCard loyalty={loyalty.data} compact /> : <TierCardSkeleton />}
      {credit.data && (
        <section aria-labelledby="credit" className="rounded-[12px] border border-stone p-5">
          <h2 id="credit" className="text-sm font-semibold text-graphite">
            {t('acc.credit')}
          </h2>
          <p className="mt-1 font-display text-4xl font-bold tabular">{formatUsd(credit.data.balanceCents)}</p>
          <p className="mt-1 text-[15px] text-graphite">{credit.data.balanceCents > 0 ? t('acc.creditBody') : t('acc.creditEmpty')}</p>
        </section>
      )}
      <section aria-labelledby="recent">
        <div className="mb-3 flex items-end justify-between">
          <h2 id="recent" className="font-display text-3xl font-bold">
            {t('acc.recentOrders')}
          </h2>
          <Link to="/account/orders" className="font-semibold underline underline-offset-4">
            {t('home.seeAll')}
          </Link>
        </div>
        {orders.isPending ? (
          <CardListSkeleton n={2} />
        ) : orders.data?.orders.length ? (
          <OrderList orders={orders.data.orders.slice(0, 3)} />
        ) : (
          <p className="text-graphite">{t('acc.noOrders')}</p>
        )}
      </section>
      <nav aria-label={t('acc.nav')} className="lg:hidden">
        <ul className="divide-y divide-stone border-y border-stone">
          {ACCOUNT_LINKS.slice(1).map(([to, key]) => (
            <li key={to}>
              <Link to={to} className="flex items-center justify-between py-3.5 text-[17px] font-medium">
                {t(key)}
                <ChevronRight className="size-4 text-graphite" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => void signOut()} className="mt-4 font-semibold text-graphite underline underline-offset-4">
          {t('acc.signOut')}
        </button>
      </nav>
    </div>
  );
}
