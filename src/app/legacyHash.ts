/** Translate old storefront hash links to their current paths. */
export function legacyHashTarget(hash: string): string | null {
  if (!hash.startsWith('#/')) return null;
  const [address = '', fragment] = hash.slice(1).split('#', 2);
  const queryAt = address.indexOf('?');
  const pathname = (queryAt === -1 ? address : address.slice(0, queryAt)).replace(/\/$/, '') || '/';
  const query = queryAt === -1 ? '' : address.slice(queryAt);
  const product = /^\/products?\/([a-z0-9-]+)$/i.exec(pathname);
  if (product) return '/p/' + product[1]!.toLowerCase() + query + (fragment === 'print' ? '#print' : '');
  if (pathname === '/cart') return '/bag' + query;
  if (['/shop', '/search', '/bag', '/account', '/account/orders', '/account/wishlist', '/wishlist'].includes(pathname)
    || /^\/(collections|brands)\/[a-z0-9-]+$/i.test(pathname)) return pathname + query;
  return '/';
}
