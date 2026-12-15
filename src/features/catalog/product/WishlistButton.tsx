import { Heart } from 'lucide-react';
import { useAuth } from '../../../lib/auth';
import { useI18n } from '../../../lib/i18n';
import { cx } from '../../../ui';
import { useSaved, useWishlist, useToggleWishlist } from './wishlist';

/** The heart. `card`: a small white button over a product photo; `page`: the outlined one by the product name. */
export function WishlistButton({ slug, name, price, variant = 'page' }: { slug: string; price: number; name?: string; variant?: 'page' | 'card' }) {
  const { t } = useI18n();
  const { status } = useAuth();
  const { saved } = useSaved();
  const list = useWishlist();
  const toggle = useToggleWishlist();
  const base =
    variant === 'card'
      ? 'grid size-11 lg:size-9 shrink-0 place-items-center rounded-full bg-paper/90 text-obsidian shadow-[0_2px_10px_-4px_rgb(14_17_19/0.4)] backdrop-blur transition-transform hover:scale-105 hover:bg-paper'
      : 'grid size-11 shrink-0 place-items-center rounded-full border border-[#C9C5BB] hover:border-obsidian';
  const icon = variant === 'card' ? 'size-[18px]' : 'size-5';
  const entry = saved.find((item) => item.slug === slug);
  const on = status === 'guest' ? !!entry : !!entry?.pending || !!list.data?.products.some((p) => p.slug === slug);
  const label = on && name ? t('acc.wishlistRemove', { name }) : name ? `${t('wishlist.save')}: ${name}` : t('wishlist.save');
  return (
    <button type="button" className={base} aria-pressed={on} aria-label={label}
      disabled={status === 'loading' || toggle.isPending || !!entry?.pending || (status === 'member' && !list.data)}
      onClick={() => toggle.mutate({ slug, price, on: !on })}>
      <Heart className={cx(icon, on && 'fill-vermilion text-vermilion')} aria-hidden />
    </button>
  );
}
