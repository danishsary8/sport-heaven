import { AdminRowsSkeleton } from '../AdminSkeletons';
import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState, Field, QueryView, Select, cx } from '../../../ui';
import { AdminOnly } from '../AdminLayout';
import { useAdminQuery } from '../api';
import { AdminPage, Pager, Pill } from '../ui';
import { dateTime, human } from '../ui.helpers';
import { describeActivity } from './ActivityPage.helpers';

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
      <QueryView query={data} skeleton={<AdminRowsSkeleton />} isEmpty={(d) => d.entries.length === 0} empty={<EmptyState title="Nothing here yet" body="Changes made in the admin appear here." />}>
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
