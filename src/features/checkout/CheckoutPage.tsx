import { invalidateOrder } from '../orders/cache';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CircleAlert, Clock3, Lock, MapPin, Store, Truck, UserRound } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { branchLabel } from '../catalog/branchLabel';
import { useBranches } from '../catalog/api';
import { isApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatKhr, formatUsd, useI18n, type DictKey } from '../../lib/i18n';
import { Button, Field, METHOD_MARKS, PageTitle, PaymentMarks, type PaymentMarkKind, Picture, QueryView, Seo, Skeleton, TextArea, cx } from '../../ui';
import { useAddresses, type Address } from '../account/api';
import { useCart, type Cart } from '../cart/api';
import { PromoField } from '../cart/BagContents';
import { lineDetails } from '../cart/lineDetails';
import { bagParts } from '../cart/totals';
import { EmptyBag } from '../cart/BagPage';
import { placeName } from '../geo/api';
import { AddressFields } from './AddressFields';
import { EMPTY_ADDRESS, looksLikePhone, type AddressDraft } from './address';
import { usePlaceOrder, useQuote, type OrderBody, type Quote, type QuoteBody } from './api';
import { newKey, pendingKey, pendingMember, recoverOrder, rememberAttempt } from './recovery';
import { saveOrderAccess } from './orderAccess';
import { creditFor, useStoreCredit } from '../credit/api';
import { CheckoutSkeleton } from '../shell/skeletons';

type Method = OrderBody['paymentMethod'];
type Channel = OrderBody['contact']['channel'];
type Errors = Record<string, string | undefined>;

const PAY_LABEL: Record<Method, DictKey> = {
  aba_khqr: 'co.pay.aba_khqr',
  card: 'co.pay.card',
  acleda: 'co.pay.acleda',
  wing: 'co.pay.wing',
  cash_on_pickup: 'co.pay.cash_on_pickup',
};

/** Ways to pay that are coming: shown greyed out with "Not active" until the shop turns them on. */
const SOON: { id: string; label: DictKey; marks: PaymentMarkKind[] }[] = [
  { id: 'payway', label: 'co.pay.payway', marks: ['aba'] },
  { id: 'card', label: 'co.pay.card', marks: ['visa', 'mastercard'] },
];

/** Shared, so `saved` keeps the same identity while addresses load. */
const NO_ADDRESSES: Address[] = [];

export function CheckoutPage() {
  const qc = useQueryClient();
  const { t } = useI18n();
  const { status, user } = useAuth();
  const navigate = useNavigate();
  const [pending] = useState(pendingKey);
  const [originalMember] = useState(pendingMember);
  const differentMember = !!originalMember && user?.id !== originalMember;
  const recovery = useQuery({
    queryKey: ['checkout-recovery', pending, user?.id],
    enabled: !!pending && !differentMember && status !== 'loading',
    queryFn: ({ signal }) => recoverOrder(pending!, signal),
    refetchInterval: (query) => query.state.data?.status === 'processing' ? 5000 : false,
    refetchOnWindowFocus: false,
    retry: 1,
    gcTime: 0,
  });
  const recovered = recovery.data;
  const canStartAgain = !differentMember && !!originalMember && recovered?.status === 'missing';
  useEffect(() => {
    if (differentMember || (recovered?.status === 'missing' && !canStartAgain)) return;
    if (!pending || !recovered || recovered.status === 'processing' || pendingKey() !== pending) return;
    if (recovered.status === 'placed') {
      void invalidateOrder(qc, recovered.number, 'placed');
      saveOrderAccess(recovered.number, { token: recovered.orderAccessToken ?? '', phone: '' });
      void navigate('/order/' + recovered.number, { replace: true });
    }
    rememberAttempt(null);
  }, [recovered, pending, navigate, qc, differentMember, canStartAgain]);
  const cart = useCart();
  if (pending && !canStartAgain) {
    if (status !== 'loading' && (differentMember || recovered?.status === 'missing')) {
      return <div role="alert">{t('co.recoveryUncertain')} <Link to="/track" className="underline">{t('co.trackPrevious')}</Link></div>;
    }
    if (recovery.isError) return <div role="alert">{t('common.error')} <Button onClick={() => void recovery.refetch()}>{t('common.retry')}</Button></div>;
    return <p role="status">{t('co.recovering')}</p>;
  }
  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-16 pt-6 lg:px-8 lg:pt-8">
      <Seo title={t('co.title')} noindex />
      <PageTitle>{t('co.title')}</PageTitle>
      <QueryView query={cart} skeleton={<CheckoutSkeleton />} isEmpty={(d) => d.cart.lines.length === 0} empty={<EmptyBag />}>
        {({ cart: c }) => <CheckoutForm cart={c} />}
      </QueryView>
    </div>
  );
}

function CheckoutForm({ cart }: { cart: Cart }) {
  const { t, lang } = useI18n();
  const { status, user } = useAuth();
  const credit = useStoreCredit();
  const [useCredit, setUseCredit] = useState(true);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const addresses = useAddresses();
  const place = usePlaceOrder();
  const checkPrevious = useMutation({ mutationFn: (key: string) => recoverOrder(key) });
  // The API hashes the entire body, including its language. Replay it unchanged.
  const attempt = useRef<{ fingerprint: string; key: string; body: OrderBody; memberId?: string } | null>(null);

  const [contact, setContact] = useState({ name: '', phone: '', email: '', channel: 'phone' as Channel });
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [addressId, setAddressId] = useState<string | 'new' | null>(null);
  const [address, setAddress] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [shippingMethodId, setShipping] = useState<string>('');
  const directory = useBranches(fulfillment === 'pickup');
  const [pickupBranchId, setPickup] = useState('');
  const [paymentMethod, setPayment] = useState<Method | ''>('');
  const [note, setNote] = useState('');
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const errorSummary = useRef<HTMLParagraphElement>(null);
  const pendingFocus = useRef<string | null>(null);

  // Wait for React to commit the error and its description before moving focus.
  useEffect(() => {
    const field = pendingFocus.current;
    if (field === null) return;
    pendingFocus.current = null;
    if (field === 'checkout-error') {
      errorSummary.current?.focus();
      return;
    }
    const group = Array.from(document.querySelectorAll<HTMLElement>('[data-field]')).find((el) => el.dataset.field === field);
    const input = document.getElementById(field) ?? group?.querySelector<HTMLElement>('input:enabled');
    (input ?? errorSummary.current)?.focus();
  }, [errors, formError]);

  const showOrderError = (message: string) => {
    pendingFocus.current = 'checkout-error';
    setFormError(message);
  };

  // The choices below are corrected during render (React's "adjust state when inputs change"), so a
  // stale choice is never painted. Each correction's condition is false once it has run.

  // Members: fill the contact from the account once it is known.
  const [filledFor, setFilledFor] = useState<typeof user>(null);
  if (user && user !== filledFor) {
    setFilledFor(user);
    setContact((c) => ({ ...c, name: c.name || user.fullName || '', phone: c.phone || user.phone || '', email: c.email || user.email || '' }));
  }

  const saved = addresses.data?.addresses ?? NO_ADDRESSES;
  const chosenSaved = addressId && addressId !== 'new' ? saved.find((a) => a.id === addressId) : undefined;
  if (addressId === null && saved.length > 0) setAddressId((saved.find((a) => a.isDefault) ?? saved[0]!).id);
  const useSaved = status === 'member' && saved.length > 0 && addressId !== 'new';

  const provinceCode = useSaved ? chosenSaved?.province.code : address.provinceCode;
  const quoteBody: QuoteBody =
    fulfillment === 'pickup'
      ? { fulfillment, ...(pickupBranchId ? { pickupBranchId } : {}) }
      : { fulfillment, ...(provinceCode ? { provinceCode } : {}), ...(shippingMethodId ? { shippingMethodId } : {}) };
  const quote = useQuote(quoteBody);
  const q: Quote | undefined = quote.data;
  const pickupOnly = q?.pickupOnly === true;
  const pilotBranchId = pickupOnly ? (q.pickupBranches[0]?.id ?? '') : '';
  const pilotQuotePending = pickupOnly && (quote.isPlaceholderData || fulfillment !== 'pickup' || pickupBranchId !== pilotBranchId);
  const quotePending = !q || quote.isPlaceholderData || quote.isFetching || quote.isError;
  const pilotUnavailable = pickupOnly && !pilotQuotePending && !q.cart.checkoutReady;
  if (pickupOnly && (fulfillment !== 'pickup' || pickupBranchId !== pilotBranchId)) {
    setFulfillment('pickup');
    setPickup(pilotBranchId);
  }
  // Store credit comes off the final total, so it shows once delivery is chosen and the quote is in.
  const balanceCents = credit.data?.balanceCents ?? 0;
  const totalBeforeCredit = q?.cart.pricing.totalCents ?? 0;
  const creditCents = !pickupOnly && useCredit && q && (fulfillment === 'pickup' || !!shippingMethodId) ? creditFor(balanceCents, totalBeforeCredit) : 0;

  const available = (q?.shippingOptions ?? []).filter((o) => o.available);
  // Keep choices valid when the options change (province or fulfilment changed).
  if (q && fulfillment === 'delivery' && provinceCode) {
    if (shippingMethodId && !available.some((o) => o.methodId === shippingMethodId)) setShipping('');
    else if (!shippingMethodId && available.length === 1) setShipping(available[0]!.methodId);
  }
  if (q && !quote.isPlaceholderData) {
    if (pickupOnly && q.paymentMethods.includes('cash_on_pickup')) {
      if (paymentMethod !== 'cash_on_pickup') setPayment('cash_on_pickup');
    } else if (paymentMethod && !q.paymentMethods.includes(paymentMethod)) setPayment('');
  }

  const validate = (): Errors => {
    const e: Errors = {};
    if (!contact.name.trim()) e['contact.name'] = t('co.err.name');
    if (!contact.phone.trim()) e['contact.phone'] = t('co.err.phone');
    else if (!looksLikePhone(contact.phone)) e['contact.phone'] = t('co.err.phoneFormat');
    if (contact.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim())) e['contact.email'] = t('co.err.email');
    if (fulfillment === 'delivery') {
      if (!useSaved) {
        if (!address.provinceCode) e['address.provinceCode'] = t('co.err.province');
        if (!address.districtCode) e['address.districtCode'] = t('co.err.district');
        if (!address.communeCode) e['address.communeCode'] = t('co.err.commune');
        if (!address.street.trim()) e['address.street'] = t('co.err.street');
        if (address.phone.trim() && !looksLikePhone(address.phone)) e['address.phone'] = t('co.err.phoneFormat');
      } else if (!chosenSaved) e.addressId = t('co.err.address');
      if (!shippingMethodId) e.shippingMethodId = t('co.err.shipping');
    } else if (!pickupBranchId) e.pickupBranchId = t('co.err.pickup');
    if (!paymentMethod) e.paymentMethod = t('co.err.payment');
    if (!terms) e.acceptTerms = t('co.err.terms');
    return e;
  };

  const clearFieldError = (event: FormEvent<HTMLFormElement>) => {
    const input = event.target;
    if (!(input instanceof HTMLElement)) return;
    const key = input.closest<HTMLElement>('[data-field]')?.dataset.field ?? input.id;
    if (key && errors[key]) setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (!q || place.isPending || checkPrevious.isPending || quotePending || pilotQuotePending || pilotUnavailable) return;
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError(t('co.err.summary'));
      pendingFocus.current = Object.keys(e)[0] ?? 'checkout-error';
      return;
    }
    setFormError(null);
    const body: OrderBody = {
      contact: { name: contact.name.trim(), phone: contact.phone.trim(), channel: contact.channel, ...(contact.email.trim() ? { email: contact.email.trim() } : {}) },
      fulfillment,
      paymentMethod: paymentMethod as Method,
      acceptTerms: true,
      ...(creditCents > 0 ? { useStoreCredit: true } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    if (fulfillment === 'pickup') body.pickupBranchId = pickupBranchId;
    else {
      body.shippingMethodId = shippingMethodId as OrderBody['shippingMethodId'];
      if (useSaved && chosenSaved) body.addressId = chosenSaved.id;
      else
        body.address = {
          recipientName: address.recipientName.trim() || contact.name.trim(),
          phone: address.phone.trim() || contact.phone.trim(),
          provinceCode: address.provinceCode,
          districtCode: address.districtCode,
          communeCode: address.communeCode,
          street: address.street.trim(),
          ...(address.landmark.trim() ? { landmark: address.landmark.trim() } : {}),
        };
    }
    if (attempt.current && attempt.current.memberId !== user?.id) {
      showOrderError(t('co.recoveryUncertain'));
      return;
    }
    const fingerprint = JSON.stringify(body);
    if (attempt.current && attempt.current.fingerprint !== fingerprint) {
      // The earlier request may already have committed. Never send an edited
      // order under a fresh key until that uncertainty has been resolved.
      const previous = attempt.current;
      checkPrevious.mutate(previous.key, {
        onSuccess: (result) => {
          if (result.status === 'placed') {
            saveOrderAccess(result.number, { token: result.orderAccessToken ?? '', phone: previous.body.contact.phone });
            void invalidateOrder(qc, result.number, 'placed');
            rememberAttempt(null);
            void navigate('/order/' + result.number, { replace: true });
          } else if (result.status === 'missing') {
            attempt.current = null;
            rememberAttempt(null);
            showOrderError(t('co.err.reviewEdits'));
          } else {
            showOrderError(t('co.err.processing'));
          }
        },
        onError: () => showOrderError(t('common.error')),
      });
      return;
    }
    if (!attempt.current) {
      // Freeze the quote with the key so a retry after a lost response always
      // replays the original request, even if the quote refreshed meanwhile.
      const confirmedQuote = { version: q.quoteVersion, creditCents };
      attempt.current = { fingerprint, key: newKey(), memberId: user?.id, body: { ...body, lang, confirmedQuote } };
    }
    rememberAttempt(attempt.current.key, attempt.current.memberId);
    place.mutate(
      attempt.current,
      {
        onSuccess: (res) => {
          rememberAttempt(null);
          attempt.current = null;
          saveOrderAccess(res.order.number, { token: res.orderAccessToken ?? '', phone: contact.phone.trim() });
          const pay = res.order.paymentMethod !== 'cash_on_pickup' && res.order.paymentStatus === 'unpaid';
          void navigate(pay ? `/pay/${res.order.number}` : `/order/${res.order.number}`, { replace: true });
        },
        onError: (err) => {
          // Only a definitive rejection allows a fresh attempt. Reading or parsing a
          // successful response can fail after the server has already created the order.
          if (isApiError(err) && err.status >= 400 && err.status < 500 && err.status !== 408 && err.code !== 'request_in_progress') {
            rememberAttempt(null);
            attempt.current = null;
          }
          if (isApiError(err, 'quote_changed')) {
            setTerms(false);
            setErrors({ acceptTerms: t('co.err.quoteChanged') });
            void qc.invalidateQueries({ queryKey: ['cart'] });
            void qc.invalidateQueries({ queryKey: ['me', 'credit'] });
            void qc.invalidateQueries({ queryKey: ['checkout', 'quote'] });
            pendingFocus.current = 'acceptTerms';
            return;
          }
          if (isApiError(err, 'validation_failed') && Array.isArray(err.details)) {
            const mapped: Errors = {};
            for (const d of err.details as { path?: string; message?: string }[]) if (d.path) mapped[d.path] = d.message;
            setErrors(mapped);
            setFormError(t('co.err.summary'));
            pendingFocus.current = Object.keys(mapped)[0] ?? 'checkout-error';
            return;
          }
          showOrderError(isApiError(err) ? err.message : t('common.error'));
        },
      },
    );
  };

  const emailOk = !contact.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim());
  const contactDone = !!contact.name.trim() && looksLikePhone(contact.phone) && emailOk;
  const placeDone =
    fulfillment === 'pickup'
      ? !!pickupBranchId
      : !!shippingMethodId && (useSaved ? !!chosenSaved : !!(address.provinceCode && address.districtCode && address.communeCode && address.street.trim()));
  const summaryLines = (q?.cart ?? cart).lines;
  const itemCount = summaryLines.reduce((n, l) => n + l.qty, 0);

  return (
    <form onSubmit={submit} onChange={clearFieldError} noValidate className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12">
      <div className="flex min-w-0 flex-col gap-5">
        {formError && (
          <p ref={errorSummary} tabIndex={-1} role="alert" className="scroll-mt-28 flex items-start gap-2.5 rounded-[12px] bg-vermilion/[0.07] px-4 py-3 font-medium text-vermilion">
            <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
            {formError}
          </p>
        )}
        {status !== 'member' && (
          <p className="flex items-start gap-2.5 rounded-[12px] bg-chalk px-4 py-3 text-[15px]">
            <UserRound className="mt-0.5 size-4 shrink-0 text-graphite" aria-hidden />
            <span>
              {t('co.haveAccount')}{' '}
              <Link to="/sign-in" state={{ from: '/checkout' }} className="font-semibold underline underline-offset-4">
                {t('nav.signIn')}
              </Link>
            </span>
          </p>
        )}

        <Step n={1} done={contactDone} title={t('co.contact')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="contact.name" label={t('co.name')} value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} error={errors['contact.name']} autoComplete="name" maxLength={120} />
            <Field id="contact.phone" label={t('co.phone')} type="tel" inputMode="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} error={errors['contact.phone']} autoComplete="tel" maxLength={40} />
            <Field id="contact.email" label={t('co.email')} type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} error={errors['contact.email']} hint={t('co.emailHint')} autoComplete="email" maxLength={200} />
            <fieldset data-field="contact.channel">
              <legend className="mb-1.5 text-sm font-semibold">{t('co.channel')}</legend>
              <div className="flex flex-wrap gap-2">
                {(['phone', 'telegram', 'whatsapp'] as Channel[]).map((c) => (
                  <Chip key={c} name="channel" checked={contact.channel === c} onChange={() => setContact({ ...contact, channel: c })}>
                    {t(`co.channel.${c}` as DictKey)}
                  </Chip>
                ))}
              </div>
            </fieldset>
          </div>
        </Step>

        <Step n={2} done={placeDone} title={t('co.howToGet')}>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('co.howToGet')}>
            {!pickupOnly && <BigChoice name="fulfillment" checked={fulfillment === 'delivery'} onChange={() => setFulfillment('delivery')} icon={<Truck className="size-5" aria-hidden />} title={t('co.delivery')} body={t('co.deliveryBody')} />}
            <BigChoice name="fulfillment" checked={fulfillment === 'pickup'} onChange={() => setFulfillment('pickup')} icon={<Store className="size-5" aria-hidden />} title={t('co.pickup')} body={t(pickupOnly ? 'co.pickupOnlyBody' : 'co.pickupBody')} />
          </div>

          {fulfillment === 'delivery' ? (
            <div className="mt-6 flex flex-col gap-6">
              {status === 'member' && saved.length > 0 && (
                <fieldset data-field="addressId" aria-invalid={errors.addressId ? true : undefined} aria-describedby={errors.addressId ? 'addressId-error' : undefined}>
                  <legend className="mb-2 text-sm font-semibold">{t('co.savedAddresses')}</legend>
                  <div className="flex flex-col gap-2">
                    {saved.map((a) => (
                      <Option key={a.id} name="address" checked={addressId === a.id} onChange={() => setAddressId(a.id)} align="start">
                        <span className="text-[15px]">
                          <span className="font-semibold">{a.label}</span>
                          <span className="block">{a.street}</span>
                          <span className="block text-graphite">
                            {[placeName(a.commune, lang), placeName(a.district, lang), placeName(a.province, lang)].join(', ')}
                          </span>
                        </span>
                      </Option>
                    ))}
                    <Option name="address" checked={addressId === 'new'} onChange={() => setAddressId('new')}>
                      <span className="font-semibold">{t('co.newAddress')}</span>
                    </Option>
                  </div>
                  {errors.addressId && <p id="addressId-error" className="mt-1.5 text-sm font-medium text-vermilion">{errors.addressId}</p>}
                </fieldset>
              )}
              {!useSaved && <AddressFields value={address} onChange={setAddress} errors={errors} />}

              <fieldset data-field="shippingMethodId" aria-invalid={errors.shippingMethodId ? true : undefined} aria-describedby={errors.shippingMethodId ? 'shippingMethodId-error' : undefined}>
                <legend className="mb-2 text-sm font-semibold">{t('co.deliveryOption')}</legend>
                {!provinceCode ? (
                  <div className="rounded-[10px] border border-dashed border-[#C9C5BB] px-4 py-3 text-sm text-graphite">
                    <p className="flex items-center gap-2">
                      <MapPin className="size-4 shrink-0" aria-hidden />
                      {t('co.chooseProvinceFirst')}
                    </p>
                    {cart.deliveryFromCents != null && <p className="mt-1 pl-6 font-medium text-obsidian">{t('co.deliveryPriceHint', { price: formatUsd(cart.deliveryFromCents) })}</p>}
                  </div>
                ) : available.length === 0 && q ? (
                  <p className="rounded-[10px] bg-chalk px-4 py-3 text-sm text-graphite">{t('bag.noDelivery')}</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {available.map((o) => (
                      <Option key={o.methodId} name="shipping" checked={shippingMethodId === o.methodId} onChange={() => setShipping(o.methodId)}>
                        <span className="flex-1">
                          <span className="font-semibold">{o.name}</span>
                          {o.eta && <span className="block text-sm text-graphite">{o.eta}</span>}
                        </span>
                        <span className={cx('tabular font-semibold', o.feeCents === 0 && 'text-success')}>{o.feeCents === 0 ? t('bag.free') : o.feeCents != null ? formatUsd(o.feeCents) : ''}</span>
                      </Option>
                    ))}
                  </div>
                )}
                {errors.shippingMethodId && <p id="shippingMethodId-error" className="mt-1.5 text-sm font-medium text-vermilion">{errors.shippingMethodId}</p>}
              </fieldset>
            </div>
          ) : (
            <fieldset data-field="pickupBranchId" aria-invalid={errors.pickupBranchId ? true : undefined} aria-describedby={errors.pickupBranchId ? 'pickupBranchId-error' : undefined} className="mt-6">
              <legend className="mb-2 text-sm font-semibold">{t('co.pickupStore')}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(q?.pickupBranches ?? []).map((b) => {
                  const store = directory.data?.branches.find((entry) => entry.id === b.id);
                  const label = branchLabel(lang, b.name, store);
                  return (
                    <Option key={b.id} name="pickup" checked={pickupBranchId === b.id} onChange={() => setPickup(b.id)} ariaLabel={label} tone="cobalt" align="start">
                      <MapPin className="mt-1 size-4 shrink-0 text-cobalt" aria-hidden />
                      <span className="min-w-0">
                        <span className="block font-semibold leading-relaxed">{label}</span>
                        {store?.address && <span className="mt-1 block text-sm text-graphite">{store.address}</span>}
                        {store?.hours && <span className="mt-1 block text-sm text-graphite">{store.hours}</span>}
                      </span>
                    </Option>
                  );
                })}
              </div>
              {errors.pickupBranchId && <p id="pickupBranchId-error" className="mt-1.5 text-sm font-medium text-vermilion">{errors.pickupBranchId}</p>}
            </fieldset>
          )}
        </Step>

        <Step n={3} done={!!paymentMethod} title={t('co.payment')}>
          <fieldset data-field="paymentMethod" aria-invalid={errors.paymentMethod ? true : undefined} aria-describedby={errors.paymentMethod ? 'paymentMethod-error' : undefined}>
            <legend className="sr-only">{t('co.payment')}</legend>
            <div className="flex flex-col gap-2">
              {(q?.paymentMethods ?? []).map((m) => (
                <Option key={m} name="payment" checked={paymentMethod === m} onChange={() => setPayment(m)}>
                  <span className="flex-1">
                    <span className="font-semibold">{t(PAY_LABEL[m])}</span>
                    <span className="block text-sm text-graphite">{t(`${PAY_LABEL[m]}.hint` as DictKey)}</span>
                  </span>
                  <PaymentMarks kinds={METHOD_MARKS[m] ?? []} />
                </Option>
              ))}
              {/* Shown so shoppers know they are coming; they cannot be chosen until the shop turns them on. */}
              {q && !pickupOnly &&
                SOON.filter((m) => !(q.paymentMethods as string[]).includes(m.id)).map((m) => (
                  <div key={m.id} aria-disabled="true" className="flex items-center gap-3 rounded-[12px] border border-dashed border-[#DEDAD0] bg-chalk/40 p-3.5 opacity-80">
                    <span aria-hidden className="size-5 shrink-0 rounded-full border-2 border-[#DEDAD0]" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold text-graphite">{t(m.label)}</span>
                        <span className="rounded-full bg-stone px-2 py-0.5 text-xs font-semibold text-graphite">{t('co.pay.notActive')}</span>
                      </span>
                      <span className="block text-sm text-graphite">{t(`${m.label}.hint` as DictKey)}</span>
                    </span>
                    <PaymentMarks kinds={m.marks} className="shrink-0 grayscale-[35%]" />
                  </div>
                ))}
              {quote.isPending && <Skeleton className="h-16 w-full rounded-[12px]" />}
              {/* No way to pay for this kind of order (e.g. the shop takes cash at pickup only for now). */}
              {q && !pilotQuotePending && q.paymentMethods.length === 0 && (
                <div role="status" className="rounded-[12px] border border-cobalt/25 bg-cobalt/[0.05] p-4">
                  <p className="font-semibold text-cobalt">{t('co.noPay.title')}</p>
                  <p className="mt-1 text-[15px] text-obsidian/90">{fulfillment === 'delivery' ? t('co.noPay.delivery') : t('co.noPay.other')}</p>
                  {fulfillment === 'delivery' && (
                    <Button variant="secondary" size="sm" className="mt-3" onClick={() => setFulfillment('pickup')}>
                      {t('co.noPay.switch')}
                    </Button>
                  )}
                </div>
              )}
            </div>
            {errors.paymentMethod && <p id="paymentMethod-error" className="mt-1.5 text-sm font-medium text-vermilion">{errors.paymentMethod}</p>}
          </fieldset>
        </Step>

        <Step n={4} title={t('co.extra')} optional>
          <TextArea id="note" label={t('co.note')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} hint={t('co.noteHint')} />
        </Step>
      </div>

      <aside aria-label={t('bag.summary')} className="h-fit lg:sticky lg:top-6">
        <div className="receipt flex flex-col gap-4 rounded-t-[16px] bg-chalk p-5 shadow-[inset_0_0_0_1px_#EAE7DF] lg:p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-[28px] font-bold leading-none">{t('bag.summary')}</h2>
            <span className="text-sm text-graphite">{t('co.itemCount', { n: itemCount })}</span>
          </div>
          <ul className="flex flex-col gap-3 border-b border-dashed border-[#C9C5BB] pb-4 text-[15px]">
            {summaryLines.map((l) => (
              <li key={l.id} className="flex items-center gap-3">
                <span className="relative shrink-0">
                  <Picture src={l.imageUrl} alt="" sizes="52px" width={52} height={68} className="stage block h-[68px] w-[52px] overflow-hidden rounded-[8px]" />
                  {l.qty > 1 && <span className="tabular absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-obsidian text-[11px] font-bold text-paper ring-2 ring-chalk">{l.qty}</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 leading-snug">
                    {l.qty} × {l.productName}
                  </span>
                  <span className="mt-0.5 block text-sm text-graphite">{lineDetails(l, t)}</span>
                  {l.customPrint && (
                    <span className="mt-0.5 block text-sm font-medium text-cobalt">
                      {t('bag.print', { name: l.customPrint.name, number: l.customPrint.number })}
                      {l.printFeeCents > 0 && ` (+${formatUsd(l.printFeeCents)})`}
                    </span>
                  )}
                </span>
                <span className="tabular shrink-0 font-medium">{formatUsd(l.lineTotalCents)}</span>
              </li>
            ))}
          </ul>
          <PromoField cart={q?.cart ?? cart} />
          {!pickupOnly && balanceCents > 0 && (
            <label className="flex cursor-pointer items-start gap-3 rounded-[10px] border border-success/30 bg-success/[0.06] p-3 text-[15px]">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-obsidian" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} />
              <span>
                <span className="font-semibold">{t('co.useCredit', { amount: formatUsd(balanceCents) })}</span>
                {creditCents > 0 && creditCents === totalBeforeCredit && <span className="block text-sm text-graphite">{t('co.creditCovers')}</span>}
              </span>
            </label>
          )}
          <Totals quote={q} cart={cart} known={fulfillment === 'pickup' || !!shippingMethodId} creditCents={creditCents} />
          <label data-field="acceptTerms" className={cx('flex cursor-pointer items-start gap-3 rounded-[10px] p-3 text-[15px] transition-colors', errors.acceptTerms ? 'bg-vermilion/[0.07]' : 'bg-paper')}>
            <input id="acceptTerms" aria-describedby={errors.acceptTerms ? 'acceptTerms-error' : undefined} type="checkbox" className="mt-0.5 size-5 shrink-0 accent-obsidian" checked={terms} onChange={(e) => setTerms(e.target.checked)} aria-invalid={errors.acceptTerms ? true : undefined} />
            <span>
              {t('co.terms')}{' '}
              <Link to="/help/terms" target="_blank" className="underline underline-offset-4">
                {t('footer.terms')}
              </Link>
            </span>
          </label>
          {errors.acceptTerms && <p id="acceptTerms-error" role={formError ? undefined : "alert"} className="-mt-2 text-sm font-medium text-vermilion">{errors.acceptTerms}</p>}
          {pilotUnavailable && pilotBranchId && <p role="status" className="text-sm font-medium text-vermilion">{t('co.pickupStockUnavailable')}</p>}
          {quote.isError && <div role="alert">{t('common.error')} <button type="button" onClick={() => void quote.refetch()}>{t('common.retry')}</button></div>}
          <Button type="submit" variant="buy" size="lg" block loading={place.isPending || checkPrevious.isPending} disabled={quotePending || pilotQuotePending || pilotUnavailable} className="rounded-[10px]">
            {!place.isPending && !checkPrevious.isPending && <Lock className="size-4" aria-hidden />}
            {t('co.place')}
          </Button>
          <p className="flex items-start gap-2 text-sm text-graphite">
            <Clock3 className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t(paymentMethod === 'cash_on_pickup' || pickupOnly ? 'co.pickupHoldNote' : 'co.holdNote')}
          </p>
        </div>
      </aside>
    </form>
  );
}

function Totals({ quote, cart, known, creditCents = 0 }: { quote: Quote | undefined; cart: Cart; known: boolean; creditCents?: number }) {
  const { t, lang } = useI18n();
  const p = quote?.cart.pricing ?? cart.pricing;
  const { itemsCents, printingCents } = bagParts((quote?.cart ?? cart).lines);
  const deliveryFrom = (quote?.cart ?? cart).deliveryFromCents;
  return (
    <dl className="flex flex-col gap-1.5 text-[15px]">
      <div className="flex justify-between">
        <dt>{t('bag.items')}</dt>
        <dd className="tabular">{formatUsd(itemsCents)}</dd>
      </div>
      {printingCents > 0 && (
        <div className="flex justify-between">
          <dt>{t('bag.printing')}</dt>
          <dd className="tabular">{formatUsd(printingCents)}</dd>
        </div>
      )}
      {p.discounts.map((d) => (
        <div key={`${d.kind}-${d.label}`} className="flex justify-between text-vermilion">
          <dt>{d.label}</dt>
          <dd className="tabular">−{formatUsd(d.amountCents)}</dd>
        </div>
      ))}
      <div className="flex justify-between">
        <dt>{t('bag.delivery')}</dt>
        <dd className="tabular text-right">
          {known && quote ? (
            p.shippingCents ? formatUsd(p.shippingCents) : <span className="font-semibold text-success">{t('bag.free')}</span>
          ) : deliveryFrom != null ? (
            <>
              {formatUsd(deliveryFrom)}
              <span className="block text-xs text-graphite">{t('bag.pickupFree')}</span>
            </>
          ) : (
            <span className="text-graphite">{t('co.chooseDelivery')}</span>
          )}
        </dd>
      </div>
      {creditCents > 0 && (
        <div className="flex justify-between text-success">
          <dt>{t('co.credit')}</dt>
          <dd className="tabular">−{formatUsd(creditCents)}</dd>
        </div>
      )}
      <div className="mt-2 flex items-baseline justify-between border-t border-dashed border-[#C9C5BB] pt-3">
        <dt className="text-[15px] font-semibold">{known && quote ? t('co.total') : t('bag.total')}</dt>
        <dd className="text-right">
          <span className="tabular block font-display text-[34px] font-bold leading-none">{formatUsd(p.totalCents - creditCents)}</span>
          {known && quote && p.totalKhr > 0 && p.totalCents - creditCents > 0 && (
            <span className="tabular mt-1 block text-sm text-graphite">{formatKhr(creditCents ? Math.round(((p.totalCents - creditCents) * quote.khrRate) / 10000) * 100 : p.totalKhr, lang)}</span>
          )}
        </dd>
      </div>
    </dl>
  );
}

/** A numbered part of the form; its number becomes a tick once it is filled in. */
function Step({ n, title, done = false, optional = false, children }: { n: number; title: string; done?: boolean; optional?: boolean; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby={`step-${n}`} className="rounded-[16px] border border-stone bg-paper p-5 shadow-[0_1px_2px_rgb(14_17_19/0.04)] sm:p-6">
      <div className="mb-5 flex items-center gap-3">
        <span aria-hidden className={cx('grid size-8 shrink-0 place-items-center rounded-full font-display text-lg font-bold transition-colors', done ? 'bg-success text-paper' : 'bg-obsidian text-paper')}>
          {done ? <Check className="size-4" strokeWidth={3} /> : n}
        </span>
        <h2 id={`step-${n}`} className="font-display text-[28px] font-bold leading-none">
          {title}
        </h2>
        {optional && <span className="ml-auto text-sm text-graphite">{t('co.optional')}</span>}
        {done && <span className="sr-only">{t('steps.finished')}</span>}
      </div>
      {children}
    </section>
  );
}

function Chip({ name, checked, onChange, children }: { name: string; checked: boolean; onChange(): void; children: ReactNode }) {
  return (
    <label
      className={cx(
        'cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-obsidian',
        checked ? 'border-obsidian bg-obsidian text-paper' : 'border-[#C9C5BB] hover:border-obsidian',
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      {children}
    </label>
  );
}

/** One choice in a list (address, delivery option, store, payment): a card with its own radio dot. */
function Option({
  name,
  checked,
  onChange,
  children,
  ariaLabel,
  align = 'center',
  tone = 'obsidian',
}: {
  name: string;
  checked: boolean;
  onChange(): void;
  children: ReactNode;
  ariaLabel?: string;
  align?: 'center' | 'start';
  tone?: 'obsidian' | 'cobalt';
}) {
  const ring = tone === 'cobalt' ? 'border-cobalt bg-cobalt/[0.04] shadow-[0_0_0_1px_#032EA1]' : 'border-obsidian bg-chalk/60 shadow-[0_0_0_1px_#0E1113]';
  return (
    <label
      className={cx(
        'flex cursor-pointer gap-3 rounded-[12px] border p-3.5 transition-[border-color,background-color,box-shadow] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-obsidian',
        align === 'center' ? 'items-center' : 'items-start',
        checked ? ring : 'border-[#DEDAD0] hover:border-[#A29E94]',
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} aria-label={ariaLabel} />
      <span
        aria-hidden
        className={cx(
          'pointer-events-none grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors',
          align === 'start' && 'mt-0.5',
          checked ? (tone === 'cobalt' ? 'border-cobalt' : 'border-obsidian') : 'border-[#C9C5BB]',
        )}
      >
        <span className={cx('size-2.5 rounded-full transition-transform', tone === 'cobalt' ? 'bg-cobalt' : 'bg-obsidian', checked ? 'scale-100' : 'scale-0')} />
      </span>
      {children}
    </label>
  );
}

function BigChoice({ name, checked, onChange, icon, title, body }: { name: string; checked: boolean; onChange(): void; icon: ReactNode; title: string; body: string }) {
  return (
    <label
      className={cx(
        'relative flex cursor-pointer gap-3 rounded-[14px] border p-4 transition-[border-color,background-color,box-shadow] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-obsidian',
        checked ? 'border-obsidian bg-chalk/60 shadow-[0_0_0_1px_#0E1113]' : 'border-[#DEDAD0] hover:border-[#A29E94]',
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      <span aria-hidden className={cx('grid size-10 shrink-0 place-items-center rounded-full transition-colors', checked ? 'bg-obsidian text-paper' : 'bg-stone text-obsidian')}>
        {icon}
      </span>
      <span className="pr-6">
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-graphite">{body}</span>
      </span>
      {checked && (
        <span aria-hidden className="absolute right-3 top-3 grid size-5 place-items-center rounded-full bg-obsidian text-paper">
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
    </label>
  );
}
