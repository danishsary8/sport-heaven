import { useMutation } from '@tanstack/react-query';
import { BellRing } from 'lucide-react';
import { useId, useState } from 'react';
import { apiFetch, isApiError } from '../../../lib/api';
import { useI18n } from '../../../lib/i18n';
import { Button } from '../../../ui';

/**
 * "Sold out in your size?": pick a sold-out size and get one Telegram message from the shop's bot when it's back.
 * Free for the shop and the customer; no phone number or email is asked for.
 */
export function NotifyMe({ outSizes }: { outSizes: { size: string; variantId: string }[] }) {
  const { t } = useI18n();
  const id = useId();
  const [variantId, setVariantId] = useState(outSizes[0]?.variantId ?? '');
  const [open, setOpen] = useState(false);
  const ask = useMutation({
    mutationFn: (v: string) => apiFetch<{ available: boolean; url: string | null }>(`/v1/catalog/variants/${v}/alert`, { method: 'POST' }),
    onSuccess: (r) => {
      if (r.available && r.url) window.open(r.url, '_blank', 'noopener');
    },
  });
  if (outSizes.length === 0) return null;
  const chosen = outSizes.find((s) => s.variantId === variantId) ?? outSizes[0]!;

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4">
        <BellRing aria-hidden className="size-4" />
        {t('notify.cta')}
      </button>
    );
  }
  return (
    <div className="mt-3 rounded-[10px] border border-stone bg-chalk p-3">
      <p className="text-[15px] font-semibold">{t('notify.title')}</p>
      <p className="mt-0.5 text-sm text-graphite">{t('notify.body')}</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        {outSizes.length > 1 && (
          <label htmlFor={id} className="flex flex-col gap-1 text-sm font-semibold">
            {t('product.size')}
            <select id={id} value={chosen.variantId} onChange={(e) => setVariantId(e.target.value)} className="h-11 rounded-[8px] border border-[#C9C5BB] bg-paper px-3 font-normal">
              {outSizes.map((s) => (
                <option key={s.variantId} value={s.variantId}>
                  {s.size}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button variant="primary" loading={ask.isPending} onClick={() => ask.mutate(chosen.variantId)}>
          {t('notify.button', { size: chosen.size })}
        </Button>
      </div>
      {ask.isSuccess && (
        <div role="status" className="mt-2 text-sm">
          {ask.data.available && ask.data.url ? (
            <>
              <p>{t('notify.opened')}</p>
              <a href={ask.data.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex h-11 items-center rounded-[8px] bg-[#1C7FB0] px-4 font-semibold text-white">
                {t('notify.openTelegram')}
              </a>
            </>
          ) : (
            <p>{t('notify.unavailable')}</p>
          )}
        </div>
      )}
      {ask.isError && (
        <p role="alert" className="mt-2 text-sm font-medium text-vermilion">
          {isApiError(ask.error) ? ask.error.message : t('common.error')}
        </p>
      )}
    </div>
  );
}
