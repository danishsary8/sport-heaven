import { useState } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../lib/i18n';
import { pendingKey } from '../checkout/recovery';
import { useCart } from './cartQuery';

const key = 'sc.dismissedBagChange';

function lastDismissed() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export default function BagReminder() {
  const { t } = useI18n();
  const { data, isError, isFetching } = useCart();
  const [dismissed, setDismissed] = useState(lastDismissed);
  const stamp = data?.cart.recoverableSince;
  if (!stamp || stamp === dismissed || !data.cart.lines.length || isError || isFetching || pendingKey()) return null;

  function dismiss(change: string) {
    setDismissed(change);
    try {
      localStorage.setItem(key, change);
    } catch {
      // Dismiss for this visit when storage is blocked.
    }
  }

  return (
    <aside className="mb-4 flex flex-wrap items-center gap-4 rounded-2xl border p-5">
      <div className="grow">
        <h2 className="font-semibold">{t('bag.saved')}</h2>
        <p className="text-sm">{t('bag.recheck')}</p>
      </div>
      <Link className="rounded-full bg-black px-5 py-3 font-semibold text-white" to="/bag">{t('bag.review')}</Link>
      <button type="button" className="p-3 text-sm underline" onClick={() => dismiss(stamp)}>{t('bag.hide')}</button>
    </aside>
  );
}
