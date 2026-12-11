/** Where "back" goes when the app was opened straight on this page (no history yet). */
export function parentOf(pathname: string): string {
  if (/^\/(p|c|brands|collections)\//.test(pathname)) return '/shop';
  if (/^\/(order|pay)\//.test(pathname)) return '/account/orders';
  if (pathname.startsWith('/help/')) return '/help';
  const parts = pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  return parts.length > 1 ? `/${parts.slice(0, -1).join('/')}` : '/';
}
