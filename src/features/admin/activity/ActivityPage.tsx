import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState, Field, QueryView, Select, Skeleton, cx } from '../../../ui';
import { AdminOnly } from '../AdminLayout';
import { useAdminQuery } from '../api';
import { AdminPage, Pager, Pill, dateTime, human } from '../ui';

/** Who changed what in the admin, newest first. */

export interface ActivityEntry {
  id: number;
  actorId: string | null;
  actor: string | null;
  actorRole: string | null;
  method: string;
  path: string;
  status: number;
  body: unknown;
  createdAt: string;
}
interface ActivityPageData {
  entries: ActivityEntry[];
  total: number;
  page: number;
  pageSize: number;
  actors: { id: string; name: string }[];
  areas: string[];
}

const RULES: [RegExp, string, string?][] = [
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
const VERB: Record<string, string> = { POST: 'Created', PUT: 'Updated', PATCH: 'Updated', DELETE: 'Deleted' };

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

export function ActivityPage() {
  return (
    <AdminOnly>
      <ActivityBody />
    </AdminOnly>
  );
}

function ActivityBody() {
  const [actor, setActor] = useState('');
  const [area, setArea] = useState('');
  const [failed, setFailed] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const query = { actor: actor || undefined, area: area || undefined, failed: failed || undefined, from: from || undefined, to: to || undefined, page };
  const data = useAdminQuery<ActivityPageData>(['activity'], '/v1/admin/activity', query, { keepPrevious: true });
  const reset = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(1);
  };
  return (
    <AdminPage title="Activity" description="Every change made in the admin: who, what and when. Kept for one year.">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Person" value={actor} onChange={(e) => reset(setActor)(e.target.value)}>
          <option value="">Everyone</option>
          {(data.data?.actors ?? []).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <Select label="Area" value={area} onChange={(e) => reset(setArea)(e.target.value)}>
          <option value="">Everything</option>
          {(data.data?.areas ?? []).map((a) => (
            <option key={a} value={a}>
              {human(a)}
            </option>
          ))}
        </Select>
        <Select label="Result" value={failed} onChange={(e) => reset(setFailed)(e.target.value)}>
          <option value="">All</option>
          <option value="false">Done</option>
          <option value="true">Refused or failed</option>
        </Select>
        <Field label="From" type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} />
        <Field label="To" type="date" value={to} onChange={(e) => reset(setTo)(e.target.value)} />
      </div>
      <QueryView query={data} skeleton={<Skeleton className="h-96 w-full" />} isEmpty={(d) => d.entries.length === 0} empty={<EmptyState title="Nothing here yet" body="Changes made in the admin appear here." />}>
        {(d) => (
          <>
            <ol className="divide-y divide-stone rounded-[8px] border border-stone" aria-label="Activity">
              {d.entries.map((e) => (
                <Entry key={e.id} e={e} />
              ))}
            </ol>
            <Pager page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </QueryView>
    </AdminPage>
  );
}

function Entry({ e }: { e: ActivityEntry }) {
  const [open, setOpen] = useState(false);
  const { text, href } = describeActivity(e.method, e.path);
  const ok = e.status < 400;
  const hasBody = e.body !== null && !(typeof e.body === 'object' && Object.keys(e.body as object).length === 0);
  return (
    <li aria-label={text} className="p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={cx('font-semibold', !ok && 'text-graphite')}>
          {href ? (
            <Link to={href} className="hover:underline">
              {text}
            </Link>
          ) : (
            text
          )}
        </span>
        {!ok && <Pill tone="bad">{e.status === 403 ? 'Not allowed' : `Failed (${e.status})`}</Pill>}
        <span className="ml-auto text-sm text-graphite">
          {e.actorId ? (
            <Link to={`/admin/customers/${e.actorId}`} className="hover:underline">
              {e.actor ?? 'Someone'}
            </Link>
          ) : (
            'Removed user'
          )}
          {e.actorRole && ` (${e.actorRole})`} · {dateTime(e.createdAt)}
        </span>
      </div>
      {hasBody && (
        <>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1 text-sm font-semibold text-graphite underline-offset-4 hover:underline">
            {open ? 'Hide details' : 'Details'}
          </button>
          {open && <pre className="mt-2 max-h-72 overflow-auto rounded-[6px] bg-chalk p-3 text-xs leading-relaxed">{JSON.stringify(e.body, null, 2)}</pre>}
        </>
      )}
    </li>
  );
}
