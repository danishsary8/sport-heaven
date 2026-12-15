import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { isApiError } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Button, Field, PageTitle, Seo } from '../../ui';
import { looksLikePhone } from '../checkout/address';
import { saveOrderAccess } from '../checkout/orderAccess';
import { useTrackOrder } from './api';
import { Fulfilment, OrderItems, OrderTotals, RefundNotice, StatusBadge, Timeline } from './OrderParts';

/** Track by order number + phone. The answer is masked; an unpaid order can be paid or cancelled from here. */
export function TrackPage() {
  const { t } = useI18n();
  const track = useTrackOrder();
  const [number, setNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ number?: string; phone?: string }>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = number.trim().toUpperCase();
    const next = { number: n ? undefined : t('track.err.number'), phone: looksLikePhone(phone) ? undefined : t('co.err.phoneFormat') };
    setErrors(next);
    if (next.number || next.phone) return;
    track.mutate(
      { orderNumber: n, phone: phone.trim() },
      { onSuccess: (res) => res.orderAccessToken && saveOrderAccess(res.order.number, { token: res.orderAccessToken, phone: phone.trim() }) },
    );
  };

  const o = track.data?.order;
  return (
    <section className="mx-auto max-w-[1120px] px-4 pb-16 pt-8 lg:px-8 lg:pt-12">
      <Seo title={t('nav.track')} noindex />
      <PageTitle>{t('nav.track')}</PageTitle>
      <p className="mt-2 max-w-[60ch] text-graphite">{t('track.intro')}</p>
      <form onSubmit={submit} noValidate className="mt-6 grid max-w-[820px] gap-4 rounded-[16px] bg-chalk p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-start sm:p-6">
        <Field label={t('track.number')} value={number} onChange={(e) => setNumber(e.target.value)} error={errors.number} autoCapitalize="characters" autoComplete="off" maxLength={40} hint={t('track.numberHint')} />
        <Field label={t('track.phone')} value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} type="tel" inputMode="tel" autoComplete="tel" maxLength={40} />
        <Button type="submit" variant="primary" loading={track.isPending} className="rounded-[10px] sm:mt-[26px]">
          {t('track.find')}
        </Button>
      </form>
      {track.isError && (
        <p role="alert" className="mt-4 font-medium text-vermilion">
          {isApiError(track.error) ? track.error.message : t('common.error')}
        </p>
      )}
      {o && (
        <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
          <div className="flex h-fit flex-col gap-5 rounded-[16px] border border-stone p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-[30px] font-bold leading-none">{t('order.title', { number: o.number })}</h2>
              {o.paymentUnderReview ? <strong>{t('pay.receivedTitle')}</strong> : <StatusBadge status={o.status} />}
            </div>
            <RefundNotice status={o.refundStatus} />
            {o.paymentUnderReview && <p role="status">{t('pay.receivedBody')}</p>}
            {!o.paymentUnderReview && track.data?.orderAccessToken && o.status === 'pending_payment' && (
              <Link to={`/pay/${o.number}`} className="inline-flex h-12 w-fit items-center rounded-[10px] bg-vermilion px-6 font-semibold text-paper hover:bg-[#A91D25]">
                {t('order.payNow')}
              </Link>
            )}
            {track.data?.orderAccessToken && (
              <Link to={`/order/${o.number}`} className="font-semibold underline underline-offset-4">
                {t('track.manage')}
              </Link>
            )}
            <OrderItems items={o.items} />
            <div className="border-t border-dashed border-[#C9C5BB] pt-4">
              <OrderTotals pricing={o.pricing} />
            </div>
          </div>
          <aside className="flex flex-col gap-4">
            <div className="rounded-[16px] bg-chalk p-5 sm:p-6">
              <Timeline timeline={o.timeline} />
            </div>
            <div className="rounded-[16px] border border-stone p-5 sm:p-6">
              <Fulfilment order={o} />
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
