import { human } from '../ui.helpers';

export const RULES: [RegExp, string, string?][] = [
  [/^POST \/admin\/stock\/sale$/, 'Rang up a counter sale'],
  [/^POST \/admin\/stock\/restock$/, 'Restocked'],
  [/^POST \/admin\/stock\/adjust$/, 'Adjusted stock'],
  [/^POST \/admin\/stock\/count$/, 'Recorded a stock count'],
  [/^POST \/admin\/stock\/transfer$/, 'Moved stock between stores'],
  [/^POST \/admin\/orders\/([^/]+)\/status$/, 'Changed the status of order $1', '/admin/orders/$1'],
  [/^POST \/admin\/orders\/([^/]+)\/collect-cash$/, 'Took cash for order $1', '/admin/orders/$1'],
  [/^POST \/admin\/orders\/([^/]+)\/(.+)$/, 'Order $1: $2', '/admin/orders/$1'],
  [/^PATCH \/admin\/users\/([^/]+)\/role$/, "Changed a user's role", '/admin/customers/$1'],
  [/^POST \/admin\/users\/([^/]+)\/loyalty$/, "Adjusted a customer's points", '/admin/customers/$1'],
  [/^POST \/admin\/customers\/([^/]+)\/notes$/, 'Added a customer note', '/admin/customers/$1'],
  [/^(?:PATCH|DELETE) \/admin\/customers\/([^/]+)\/notes\/.+$/, 'Changed a customer note', '/admin/customers/$1'],
  [/^PUT \/admin\/settings\/pricing\/(.+)$/, 'Changed pricing setting “$1”'],
  [/^PUT \/admin\/settings\/(.+)$/, 'Changed setting “$1”'],
  [/^POST \/admin\/products$/, 'Added a product'],
  [/^PUT \/admin\/products\/([^/]+)\/prices$/, 'Changed prices', '/admin/products/$1'],
  [/^PUT \/admin\/products\/([^/]+)\/images$/, 'Changed product photos', '/admin/products/$1'],
  [/^DELETE \/admin\/products\/([^/]+)$/, 'Deleted a product'],
  [/^(?:PATCH|PUT|POST) \/admin\/products\/([0-9a-f-]{36}).*$/, 'Edited a product', '/admin/products/$1'],
  [/^POST \/admin\/products\/import.*$/, 'Imported products'],
  [/^PUT \/admin\/home\/order$/, 'Reordered the home page', '/admin/home'],
  [/^POST \/admin\/home\/sections$/, 'Added a home page section', '/admin/home'],
  [/^(?:PATCH|DELETE) \/admin\/home\/sections\/.+$/, 'Changed a home page section', '/admin/home'],
  [/^POST \/admin\/media.*$/, 'Uploaded a photo'],
];

export const VERB: Record<string, string> = { POST: 'Created', PUT: 'Updated', PATCH: 'Updated', DELETE: 'Deleted' };

/** "PATCH /v1/admin/brands/…" → a sentence and, where it helps, a link to the thing changed. */
export function describeActivity(method: string, path: string): { text: string; href?: string } {
  const key = `${method} ${path.replace(/^\/v1/, '')}`;
  for (const [re, text, href] of RULES) {
    const m = key.match(re);
    if (m) {
      const fill = (s: string) => s.replace(/\$(\d)/g, (_, i: string) => decodeURIComponent(m[Number(i)] ?? ''));
      return { text: fill(text), href: href ? fill(href) : undefined };
    }
  }
  const area = path.replace(/^\/v1/, '').split('/')[2] ?? 'item';
  return { text: `${VERB[method] ?? method} ${human(area).toLowerCase()}` };
}
