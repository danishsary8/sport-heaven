import { ArrowDown, ArrowUp, ExternalLink, Image as ImageIcon, LayoutGrid, Pencil, Plus, Rows3, Tags, Trash2, Upload, type LucideIcon } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { apiFetch, isApiError } from '../../../lib/api';
import { Button, ErrorState, Field, QueryView, Select, Sheet, Skeleton, cx, useToast } from '../../../ui';
import { AdminOnly } from '../AdminLayout';
import { patch, post, put, useAdminMutation, useAdminQuery } from '../api';
import { AdminPage, Pill } from '../ui';

/** The home page editor: sections in order, each on/off/scheduled, plus the collections they link to. */

type I18n = { en: string; km?: string };
type SectionType = 'hero' | 'product_rail' | 'category_grid' | 'brand_row';
export interface AdminSection {
  id: string;
  type: SectionType;
  payload: Record<string, unknown>;
  sort: number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}
interface Option {
  slug: string;
  name: string;
  active?: boolean;
}
interface HomeData {
  sections: AdminSection[];
  options: { categories: Option[]; brands: Option[]; collections: Option[] };
}
interface AdminCollection {
  id: string;
  slug: string;
  name: I18n;
  description: I18n | null;
  rule: Record<string, unknown>;
  active: boolean;
}

const TYPES: Record<SectionType, { label: string; icon: LucideIcon; help: string }> = {
  hero: { label: 'Hero banner', icon: ImageIcon, help: 'Big photo with a headline and a button.' },
  product_rail: { label: 'Product row', icon: Rows3, help: 'A sliding row of products, e.g. best sellers.' },
  category_grid: { label: 'Category tiles', icon: LayoutGrid, help: 'Tiles that open categories.' },
  brand_row: { label: 'Brand row', icon: Tags, help: 'A row of brand logos.' },
};
const SORTS: [string, string][] = [
  ['best_selling', 'Best selling'],
  ['new', 'Newest'],
  ['popular', 'Popular'],
  ['discount', 'Biggest discount'],
  ['price_asc', 'Price, low to high'],
  ['price_desc', 'Price, high to low'],
];
const TAGS = ['new', 'best_seller', 'limited', 'signature', 'retro', 'ucl', 'sale'];

const errText = (e: unknown) => (isApiError(e) ? e.message : 'Something went wrong.');
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const i18nOf = (v: unknown): I18n => {
  const r = rec(v);
  return { en: typeof r.en === 'string' ? r.en : '', km: typeof r.km === 'string' ? r.km : '' };
};
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const clean = (t: I18n): I18n => ({ en: t.en.trim(), ...(t.km?.trim() ? { km: t.km.trim() } : {}) });

/** Live, off, waiting for its start, or past its end. */
export function sectionStatus(s: Pick<AdminSection, 'active' | 'startsAt' | 'endsAt'>, now = Date.now()): { label: string; tone: 'good' | 'neutral' | 'info' | 'warn' } {
  if (!s.active) return { label: 'Off', tone: 'neutral' };
  if (s.startsAt && new Date(s.startsAt).getTime() > now) return { label: `Starts ${shortDate(s.startsAt)}`, tone: 'info' };
  if (s.endsAt && new Date(s.endsAt).getTime() <= now) return { label: 'Ended', tone: 'warn' };
  return { label: s.endsAt ? `Live until ${shortDate(s.endsAt)}` : 'Live', tone: 'good' };
}
const shortDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Phnom_Penh' }).format(new Date(iso));

/** ISO → the value a datetime-local input shows (device time), and back. */
const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);

function summary(s: AdminSection, o: HomeData['options']): string {
  const p = s.payload;
  const name = (list: Option[], slug: string) => list.find((x) => x.slug === slug)?.name ?? slug;
  if (s.type === 'hero') {
    const l = rec(p.link);
    const [k, v] = Object.entries(l)[0] ?? [];
    return k ? `Button opens ${k} “${String(v)}”` : 'Button opens the shop';
  }
  if (s.type === 'product_rail') {
    const q = rec(p.query);
    const sort = SORTS.find(([v]) => v === q.sort)?.[1] ?? 'Popular';
    const from = q.collection ? `collection “${name(o.collections, String(q.collection))}”` : q.category ? `category “${name(o.categories, String(q.category))}”` : 'all products';
    return `${sort}, from ${from}`;
  }
  if (s.type === 'category_grid') return strs(p.categories).map((c) => name(o.categories, c)).join(', ');
  return strs(p.brands).map((b) => name(o.brands, b)).join(', ');
}

export function HomeEditorPage() {
  return (
    <AdminOnly>
      <HomeEditorBody />
    </AdminOnly>
  );
}

function HomeEditorBody() {
  const toast = useToast();
  const home = useAdminQuery<HomeData>(['home'], '/v1/admin/home');
  const order = useAdminMutation((ids: string[]) => put('/v1/admin/home/order', { ids }), [['home']]);
  const toggle = useAdminMutation(({ id, active }: { id: string; active: boolean }) => patch(`/v1/admin/home/sections/${id}`, { active }), [['home']]);
  const remove = useAdminMutation((id: string) => apiFetch(`/v1/admin/home/sections/${id}`, { method: 'DELETE' }), [['home']]);
  const [editing, setEditing] = useState<AdminSection | { type: SectionType } | null>(null);
  const [adding, setAdding] = useState(false);

  const move = (sections: AdminSection[], i: number, by: -1 | 1) => {
    const ids = sections.map((s) => s.id);
    const j = i + by;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    order.mutate(ids, { onError: (e) => toast.error(errText(e)) });
  };

  return (
    <AdminPage
      title="Home page"
      description="What shoppers see on the home page, top to bottom. Changes go live straight away."
      actions={
        <div className="flex gap-2">
          <a href="/" target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-obsidian px-3 text-sm font-semibold hover:bg-stone">
            <ExternalLink aria-hidden className="size-4" /> View shop
          </a>
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden className="size-4" /> Add section
          </Button>
        </div>
      }
    >
      <QueryView query={home} skeleton={<Skeleton className="h-64 w-full" />}>
        {(d) => (
          <>
            {d.sections.length === 0 ? (
              <div className="rounded-[8px] border border-dashed border-stone p-8 text-center text-graphite">The home page is empty. Add a section to start.</div>
            ) : (
              <ol className="flex flex-col gap-2" aria-label="Home sections">
                {d.sections.map((s, i) => {
                  const t = TYPES[s.type];
                  const st = sectionStatus(s);
                  const title = i18nOf(s.payload.title).en || '(no title)';
                  return (
                    <li key={s.id} aria-label={`${t.label}: ${title}`} className={cx('flex flex-wrap items-center gap-3 rounded-[8px] border border-stone bg-chalk p-3', st.tone !== 'good' && 'opacity-75')}>
                      <span className="flex flex-col">
                        <button type="button" aria-label={`Move ${title} up`} disabled={i === 0 || order.isPending} onClick={() => move(d.sections, i, -1)} className="grid size-7 place-items-center rounded hover:bg-stone disabled:opacity-30">
                          <ArrowUp aria-hidden className="size-4" />
                        </button>
                        <button type="button" aria-label={`Move ${title} down`} disabled={i === d.sections.length - 1 || order.isPending} onClick={() => move(d.sections, i, 1)} className="grid size-7 place-items-center rounded hover:bg-stone disabled:opacity-30">
                          <ArrowDown aria-hidden className="size-4" />
                        </button>
                      </span>
                      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[8px] bg-stone/70">
                        <t.icon className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold uppercase tracking-wide text-graphite">{t.label}</span>
                        <span className="block truncate font-semibold">{title}</span>
                        <span className="block truncate text-sm text-graphite">{summary(s, d.options)}</span>
                      </span>
                      <Pill tone={st.tone}>{st.label}</Pill>
                      <span className="flex gap-1.5">
                        <Button size="sm" variant="secondary" aria-label={`${s.active ? 'Hide' : 'Show'} ${title}`} onClick={() => toggle.mutate({ id: s.id, active: !s.active }, { onError: (e) => toast.error(errText(e)) })}>
                          {s.active ? 'Hide' : 'Show'}
                        </Button>
                        <Button size="sm" variant="secondary" aria-label={`Edit ${title}`} onClick={() => setEditing(s)}>
                          <Pencil aria-hidden className="size-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${title}`}
                          onClick={() => {
                            if (window.confirm(`Delete “${title}” from the home page?`)) remove.mutate(s.id, { onSuccess: () => toast.success('Section deleted'), onError: (e) => toast.error(errText(e)) });
                          }}
                        >
                          <Trash2 aria-hidden className="size-4 text-vermilion" />
                        </Button>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
            <CollectionsCard />
            <Sheet open={adding} onClose={() => setAdding(false)} title="Add a section">
              <div className="flex flex-col gap-2">
                {(Object.keys(TYPES) as SectionType[]).map((type) => {
                  const t = TYPES[type];
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => (setAdding(false), setEditing({ type }))}
                      className="flex items-center gap-3 rounded-[8px] border border-stone p-3 text-left hover:border-obsidian"
                    >
                      <span aria-hidden className="grid size-10 place-items-center rounded-[8px] bg-stone/70">
                        <t.icon className="size-5" />
                      </span>
                      <span>
                        <span className="block font-semibold">{t.label}</span>
                        <span className="block text-sm text-graphite">{t.help}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Sheet>
            {editing && <SectionEditor key={'id' in editing ? editing.id : editing.type} section={editing} options={d.options} onClose={() => setEditing(null)} />}
          </>
        )}
      </QueryView>
    </AdminPage>
  );
}

function Bilingual({ label, value, onChange, max }: { label: string; value: I18n; onChange: (v: I18n) => void; max: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={`${label} (English)`} value={value.en} maxLength={max} onChange={(e) => onChange({ ...value, en: e.target.value })} />
      <Field label={`${label} (Khmer, optional)`} value={value.km ?? ''} maxLength={max} lang="km" onChange={(e) => onChange({ ...value, km: e.target.value })} />
    </div>
  );
}

function Checks({ legend, options, value, onChange }: { legend: string; options: Option[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o.slug);
          return (
            <label key={o.slug} className={cx('cursor-pointer rounded-full border px-3 py-1.5 text-sm', on ? 'border-obsidian bg-obsidian text-paper' : 'border-stone hover:border-obsidian')}>
              <input type="checkbox" className="sr-only" checked={on} onChange={() => onChange(on ? value.filter((v) => v !== o.slug) : [...value, o.slug])} />
              {o.name}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

type LinkKind = '' | 'collection' | 'category' | 'brand' | 'product';

function SectionEditor({ section, options, onClose }: { section: AdminSection | { type: SectionType }; options: HomeData['options']; onClose: () => void }) {
  const toast = useToast();
  const existing = 'id' in section ? section : null;
  const p = existing?.payload ?? {};
  const type = section.type;
  const q = rec(p.query);
  const link = rec(p.link);
  const [linkKind0, linkTarget0] = (Object.entries(link)[0] ?? ['', '']) as [LinkKind, string];

  const [title, setTitle] = useState(i18nOf(p.title));
  const [subtitle, setSubtitle] = useState(i18nOf(p.subtitle));
  const [image, setImage] = useState(typeof p.imagePath === 'string' ? p.imagePath : '');
  const [linkKind, setLinkKind] = useState<LinkKind>(linkKind0);
  const [linkTarget, setLinkTarget] = useState(String(linkTarget0 ?? ''));
  const [sort, setSort] = useState(typeof q.sort === 'string' ? q.sort : 'best_selling');
  const [source, setSource] = useState<'all' | 'collection' | 'category'>(q.collection ? 'collection' : q.category ? 'category' : 'all');
  const [sourceSlug, setSourceSlug] = useState(String(q.collection ?? q.category ?? ''));
  const [tags, setTags] = useState(strs(q.tag));
  const [cats, setCats] = useState(strs(p.categories));
  const [brandSlugs, setBrandSlugs] = useState(strs(p.brands));
  const [startsAt, setStartsAt] = useState(toLocal(existing?.startsAt ?? null));
  const [endsAt, setEndsAt] = useState(toLocal(existing?.endsAt ?? null));
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const save = useAdminMutation(
    (body: Record<string, unknown>) => (existing ? patch(`/v1/admin/home/sections/${existing.id}`, body) : post('/v1/admin/home/sections', { type, ...body })),
    [['home']],
  );

  const upload = (f: File) => {
    setUploading(true);
    apiFetch<{ url: string }>('/v1/admin/media', { method: 'POST', blob: f })
      .then((r) => setImage(r.url))
      .catch((e: unknown) => setError(errText(e)))
      .finally(() => setUploading(false));
  };

  const linkOptions = linkKind === 'collection' ? options.collections : linkKind === 'category' ? options.categories : linkKind === 'brand' ? options.brands : [];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.en.trim()) return setError('Give the section an English title.');
    let payload: Record<string, unknown>;
    if (type === 'hero') {
      if (linkKind && !linkTarget.trim()) return setError('Choose where the button goes, or pick “The shop”.');
      payload = {
        title: clean(title),
        ...(subtitle.en.trim() ? { subtitle: clean(subtitle) } : {}),
        imagePath: image.trim() || null,
        ...(linkKind ? { link: { [linkKind]: linkTarget.trim() } } : {}),
      };
    } else if (type === 'product_rail') {
      if (source !== 'all' && !sourceSlug) return setError(`Choose a ${source}.`);
      payload = { title: clean(title), query: { sort, ...(source !== 'all' ? { [source]: sourceSlug } : {}), ...(tags.length ? { tag: tags } : {}) } };
    } else if (type === 'category_grid') {
      if (cats.length === 0) return setError('Pick at least one category.');
      payload = { title: clean(title), categories: cats };
    } else {
      if (brandSlugs.length === 0) return setError('Pick at least one brand.');
      payload = { title: clean(title), brands: brandSlugs };
    }
    const s = fromLocal(startsAt);
    const en = fromLocal(endsAt);
    if (s && en && en <= s) return setError('The end must be after the start.');
    setError(null);
    save.mutate(
      { payload, startsAt: s, endsAt: en },
      {
        onSuccess: () => {
          toast.success(existing ? 'Section saved' : 'Section added');
          onClose();
        },
        onError: (er) => setError(errText(er)),
      },
    );
  };

  return (
    <Sheet open onClose={onClose} title={`${existing ? 'Edit' : 'New'} ${TYPES[type].label.toLowerCase()}`}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Bilingual label="Title" value={title} onChange={setTitle} max={type === 'hero' ? 120 : 80} />

        {type === 'hero' && (
          <>
            <Bilingual label="Subtitle" value={subtitle} onChange={setSubtitle} max={200} />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">Photo</span>
              <div className="relative aspect-[16/9] overflow-hidden rounded-[8px] border border-stone bg-stone/40">
                {image ? <img src={image} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-sm text-graphite">No photo: the pitch photo is used</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Upload a photo" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                <Button size="sm" variant="secondary" loading={uploading} onClick={() => file.current?.click()}>
                  <Upload aria-hidden className="size-4" /> Upload photo
                </Button>
                {image && (
                  <Button size="sm" variant="ghost" onClick={() => setImage('')}>
                    Remove photo
                  </Button>
                )}
              </div>
              <Field label="Or paste a photo link" value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://…" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="Button opens" value={linkKind} onChange={(e) => (setLinkKind(e.target.value as LinkKind), setLinkTarget(''))}>
                <option value="">The shop</option>
                <option value="collection">A collection</option>
                <option value="category">A category</option>
                <option value="brand">A brand</option>
                <option value="product">A product</option>
              </Select>
              {linkKind === 'product' ? (
                <Field label="Product web address" value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)} placeholder="fc-barcelona-home-2026" />
              ) : linkKind ? (
                <Select label="Which one" value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)}>
                  <option value="">Choose…</option>
                  {linkOptions.map((o) => (
                    <option key={o.slug} value={o.slug}>
                      {o.name}
                    </option>
                  ))}
                </Select>
              ) : null}
            </div>
          </>
        )}

        {type === 'product_rail' && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="Show" value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
              <Select label="From" value={source} onChange={(e) => (setSource(e.target.value as typeof source), setSourceSlug(''))}>
                <option value="all">All products</option>
                <option value="collection">A collection</option>
                <option value="category">A category</option>
              </Select>
            </div>
            {source !== 'all' && (
              <Select label={source === 'collection' ? 'Collection' : 'Category'} value={sourceSlug} onChange={(e) => setSourceSlug(e.target.value)}>
                <option value="">Choose…</option>
                {(source === 'collection' ? options.collections : options.categories).map((o) => (
                  <option key={o.slug} value={o.slug}>
                    {o.name}
                  </option>
                ))}
              </Select>
            )}
            <Checks legend="Only with these tags (optional)" options={TAGS.map((t) => ({ slug: t, name: t.replace('_', ' ') }))} value={tags} onChange={setTags} />
          </>
        )}

        {type === 'category_grid' && <Checks legend="Categories" options={options.categories} value={cats} onChange={setCats} />}
        {type === 'brand_row' && <Checks legend="Brands" options={options.brands} value={brandSlugs} onChange={setBrandSlugs} />}

        <fieldset className="rounded-[8px] border border-stone p-3">
          <legend className="px-1 text-sm font-semibold">Schedule (optional)</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Show from" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            <Field label="Hide after" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </div>
          <p className="mt-2 text-sm text-graphite">Leave both empty to show it all the time. Handy for sales and match days.</p>
        </fieldset>

        {error && <ErrorState message={error} />}
        <div className="flex gap-2">
          <Button type="submit" loading={save.isPending}>
            {existing ? 'Save' : 'Add to home page'}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function CollectionsCard() {
  const toast = useToast();
  const list = useAdminQuery<{ collections: AdminCollection[] }>(['collections'], '/v1/admin/collections');
  const toggle = useAdminMutation(({ id, active }: { id: string; active: boolean }) => patch(`/v1/admin/collections/${id}`, { active }), [['collections'], ['home']]);
  const [editing, setEditing] = useState<AdminCollection | 'new' | null>(null);
  return (
    <section className="mt-4 flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Collections</h2>
          <p className="text-sm text-graphite">Hand-picked groups of products (e.g. “Match day”), used by banners and product rows.</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setEditing('new')}>
          <Plus aria-hidden className="size-4" /> New collection
        </Button>
      </div>
      <QueryView query={list} skeleton={<Skeleton className="h-24 w-full" />}>
        {(d) => (
          <ul className="divide-y divide-stone rounded-[8px] border border-stone">
            {d.collections.length === 0 && <li className="p-4 text-graphite">No collections yet.</li>}
            {d.collections.map((c) => (
              <li key={c.id} aria-label={c.name.en} className="flex flex-wrap items-center gap-3 p-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{c.name.en}</span>
                  <span className="block truncate font-mono text-xs text-graphite">/collections/{c.slug}</span>
                </span>
                <Pill tone={c.active ? 'good' : 'neutral'}>{c.active ? 'On' : 'Off'}</Pill>
                <Button size="sm" variant="secondary" aria-label={`${c.active ? 'Turn off' : 'Turn on'} ${c.name.en}`} onClick={() => toggle.mutate({ id: c.id, active: !c.active }, { onError: (e) => toast.error(errText(e)) })}>
                  {c.active ? 'Turn off' : 'Turn on'}
                </Button>
                <Button size="sm" variant="secondary" aria-label={`Edit ${c.name.en}`} onClick={() => setEditing(c)}>
                  <Pencil aria-hidden className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
      {editing && <CollectionEditor key={editing === 'new' ? 'new' : editing.id} collection={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

function CollectionEditor({ collection, onClose }: { collection: AdminCollection | null; onClose: () => void }) {
  const toast = useToast();
  const home = useAdminQuery<HomeData>(['home'], '/v1/admin/home');
  const options = home.data?.options ?? { categories: [], brands: [], collections: [] };
  const r = collection?.rule ?? {};
  const [name, setName] = useState<I18n>(collection?.name ?? { en: '', km: '' });
  const [description, setDescription] = useState<I18n>(collection?.description ?? { en: '', km: '' });
  const [slug, setSlug] = useState(collection?.slug ?? '');
  const [category, setCategory] = useState(typeof r.category === 'string' ? r.category : '');
  const [brandSlugs, setBrandSlugs] = useState(strs(r.brand));
  const [tags, setTags] = useState(strs(r.tag));
  const [inStock, setInStock] = useState(r.inStockOnly === true || r.inStockOnly === 'true');
  const [error, setError] = useState<string | null>(null);
  const save = useAdminMutation(
    (body: Record<string, unknown>) => (collection ? patch(`/v1/admin/collections/${collection.id}`, body) : post('/v1/admin/collections', body)),
    [['collections'], ['home']],
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.en.trim()) return setError('Give the collection an English name.');
    const s = slug.trim() || slugify(name.en);
    if (!/^[a-z0-9-]{1,80}$/.test(s)) return setError('Use lowercase letters, numbers and dashes for the web address.');
    const rule: Record<string, unknown> = {};
    if (category) rule.category = category;
    if (brandSlugs.length) rule.brand = brandSlugs;
    if (tags.length) rule.tag = tags;
    if (inStock) rule.inStockOnly = 'true';
    if (Object.keys(rule).length === 0) return setError('Pick at least one rule, or the collection would show every product.');
    setError(null);
    save.mutate(
      { slug: s, name: clean(name), description: description.en.trim() ? clean(description) : null, rule },
      { onSuccess: () => (toast.success(collection ? 'Collection saved' : 'Collection created'), onClose()), onError: (er) => setError(errText(er)) },
    );
  };

  return (
    <Sheet open onClose={onClose} title={collection ? `Edit ${collection.name.en}` : 'New collection'}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Bilingual label="Name" value={name} onChange={setName} max={80} />
        <Field label="Web address" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder={slugify(name.en) || 'match-day'} hint="Leave empty to use the name." />
        <Bilingual label="Description" value={description} onChange={setDescription} max={500} />
        <h3 className="font-semibold">Which products</h3>
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Any category</option>
          {options.categories.map((o) => (
            <option key={o.slug} value={o.slug}>
              {o.name}
            </option>
          ))}
        </Select>
        <Checks legend="Brands (any of)" options={options.brands} value={brandSlugs} onChange={setBrandSlugs} />
        <Checks legend="Tags (any of)" options={TAGS.map((t) => ({ slug: t, name: t.replace('_', ' ') }))} value={tags} onChange={setTags} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} className="size-4" /> Only products in stock
        </label>
        {error && <ErrorState message={error} />}
        <div className="flex gap-2">
          <Button type="submit" loading={save.isPending}>
            {collection ? 'Save' : 'Create collection'}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
