import { useI18n } from '../../lib/i18n';
import { useTelegramLink } from './api';

/** Telegram's paper-plane mark, drawn inline (no image request). */
function TelegramMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-9 shrink-0" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#229ED9" />
      <path d="M5.4 11.7l11.1-4.3c.5-.2 1 .1.8.9l-1.9 8.9c-.1.6-.5.8-1 .5l-2.9-2.1-1.4 1.3c-.2.2-.3.3-.6.3l.2-2.9 5.3-4.8c.2-.2 0-.3-.3-.1l-6.6 4.1-2.8-.9c-.6-.2-.6-.6.1-.8z" fill="#fff" />
    </svg>
  );
}

/** "Get updates on Telegram": one tap opens the shop's bot; the order's payment and status updates then arrive there. Free. */
export function TelegramUpdates({ number }: { number: string }) {
  const { t } = useI18n();
  const link = useTelegramLink(number);
  const d = link.data;
  if (!d?.available || !d.url) return null;
  return (
    <section className="flex items-start gap-3 rounded-[16px] border border-[#229ED9]/30 bg-[#229ED9]/[0.06] p-4 sm:p-5">
      <TelegramMark />
      <div className="min-w-0 flex-1">
        {d.linked ? (
          <>
            <p className="font-semibold">{t('order.tg.linkedTitle')}</p>
            <p className="mt-0.5 text-sm text-graphite">{t('order.tg.linkedBody')}</p>
          </>
        ) : (
          <>
            <p className="font-semibold">{t('order.tg.title')}</p>
            <p className="mt-0.5 text-sm text-graphite">{t('order.tg.body')}</p>
            <a
              href={d.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-[#229ED9] px-5 text-[15px] font-semibold text-white hover:bg-[#1c8cc2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#229ED9]"
            >
              {t('order.tg.button')}
            </a>
          </>
        )}
      </div>
    </section>
  );
}
