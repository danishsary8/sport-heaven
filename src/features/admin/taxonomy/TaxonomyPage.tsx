import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { apiFetch, isApiError } from '../../../lib/api';
import { Button, ErrorState, Field, QueryView, Select, Sheet, Skeleton, cx, useToast } from '../../../ui';
import { AdminOnly } from '../AdminLayout';
import { patch, post, put, useAdminMutation, useAdminQuery } from '../api';
import { slugify } from '../home/HomeEditorPage';
import { AdminPage } from '../ui';

/** Brands and categories: names (English/Khmer), web addresses, logos, order, and safe delete. */

type I18n = { en: string; km?: string };
export interface AdminBrand {
  id: string;
  slug: string;
  name: string;
  logoPath: string | null;
  logoUrl: string | null;
  products: number;
}
export interface AdminCategory {
  id: string;
  slug: string;
  name: I18n;
  parentSlug: string | null;
  products: number;
  children: number;
}
interface Taxonomy {
  brands: AdminBrand[];
  categories: AdminCategory[];
}

const errText = (e: unknown) => (isApiError(e) ? e.message : 'Something went wrong.');
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Categories as a tree, top level first, each followed by its children: [category, depth]. */
export function categoryTree(list: AdminCategory[]): [AdminCategory, number][] {
  const out: [AdminCategory, number][] = [];
  const known = new Set(list.map((c) => c.slug));
  const walk = (parent: string | null, depth: number) => {
    for (const c of list) {
      const p = c.parentSlug && known.has(c.parentSlug) ? c.parentSlug : null;
      if (p === parent && depth < 10) {
        out.push([c, depth]);
        walk(c.slug, depth + 1);
      }
    }
  };
  walk(null, 0);
  return out;
}

export function TaxonomyPage() {
  return (
    <AdminOnly>
      <TaxonomyBody />
    </AdminOnly>
  );
}

function TaxonomyBody() {
  const data = useAdminQuery<Taxonomy>(['taxonomy'], '/v1/admin/taxonomy');
  const [tab, setTab] = useState<'brands' | 'categories'>('brands');
  return (
    <AdminPage title="Brands & categories" description="How the shop is organised. Order here is the order shoppers see in menus and filters.">
      <div role="tablist" aria-label="Show" className="inline-flex w-fit rounded-[8px] border border-stone p-1">
        {(['brands', 'categories'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cx('rounded-[6px] px-4 py-1.5 text-sm font-semibold capitalize', tab === t ? 'bg-obsidian text-paper' : 'text-graphite hover:text-obsidian')}
          >
            {t}
          </button>
        ))}
      </div>
      <QueryView query={data} skeleton={<Skeleton className="h-64 w-full" />}>
        {(d) => (tab === 'brands' ? <Brands brands={d.brands} /> : <Categories categories={d.categories} />)}
      </QueryView>
    </AdminPage>
  );
}

function MoveButtons({ name, first, last, busy, onMove }: { name: string; first: boolean; last: boolean; busy: boolean; onMove: (by: -1 | 1) => void }) {
  return (
    <span className="flex flex-col">
      <button type="button" aria-label={`Move ${name} up`} disabled={first || busy} onClick={() => onMove(-1)} className="grid size-7 place-items-center rounded hover:bg-stone disabled:opacity-30">
        <ArrowUp aria-hidden className="size-4" />
      </button>
      <button type="button" aria-label={`Move ${name} down`} disabled={last || busy} onClick={() => onMove(1)} className="grid size-7 place-items-center rounded hover:bg-stone disabled:opacity-30">
        <ArrowDown aria-hidden className="size-4" />
      </button>
    </span>
  );
}

const swap = (ids: string[], i: number, by: -1 | 1) => {
  const next = [...ids];
  [next[i], next[i + by]] = [next[i + by]!, next[i]!];
  return next;
};

function ListHeader({ count, label, onAdd }: { count: number; label: string; onAdd: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm text-graphite">{plural(count, label)}</p>
      <Button size="sm" onClick={onAdd}>
        <Plus aria-hidden className="size-4" /> New {label}
      </Button>
    </div>
  );
}

function DeleteButton({ name, blockedBy, onDelete }: { name: string; blockedBy: string | null; onDelete: () => void }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      aria-label={`Delete ${name}`}
      title={blockedBy ?? undefined}
      disabled={blockedBy !== null}
      onClick={() => window.confirm(`Delete “${name}”? This cannot be undone.`) && onDelete()}
    >
      <Trash2 aria-hidden className={cx('size-4', blockedBy === null && 'text-vermilion')} />
    </Button>
  );
}

function Brands({ brands }: { brands: AdminBrand[] }) {
  const toast = useToast();
  const order = useAdminMutation((ids: string[]) => put('/v1/admin/brands/order', { ids }), [['taxonomy']]);
  const remove = useAdminMutation((id: string) => apiFetch(`/v1/admin/brands/${id}`, { method: 'DELETE' }), [['taxonomy']]);
  const [editing, setEditing] = useState<AdminBrand | 'new' | null>(null);
  const ids = brands.map((b) => b.id);
  return (
    <>
      <ListHeader count={brands.length} label="brand" onAdd={() => setEditing('new')} />
      <ul className="divide-y divide-stone rounded-[8px] border border-stone">
        {brands.map((b, i) => (
          <li key={b.id} aria-label={b.name} className="flex items-center gap-3 p-3">
            <MoveButtons name={b.name} first={i === 0} last={i === brands.length - 1} busy={order.isPending} onMove={(by) => order.mutate(swap(ids, i, by), { onError: (e) => toast.error(errText(e)) })} />
            <Logo brand={b} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{b.name}</span>
              <span className="block truncate text-sm text-graphite">
                /brands/{b.slug} · {plural(b.products, 'product')}
              </span>
            </span>
            <Button size="sm" variant="secondary" aria-label={`Edit ${b.name}`} onClick={() => setEditing(b)}>
              <Pencil aria-hidden className="size-4" />
            </Button>
            <DeleteButton
              name={b.name}
              blockedBy={b.products > 0 ? `${plural(b.products, 'product')} use this brand` : null}
              onDelete={() => remove.mutate(b.id, { onSuccess: () => toast.success(`${b.name} deleted`), onError: (e) => toast.error(errText(e)) })}
            />
          </li>
        ))}
      </ul>
      {editing && <BrandEditor key={editing === 'new' ? 'new' : editing.id} brand={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function Logo({ brand, large }: { brand: Pick<AdminBrand, 'name' | 'logoUrl'>; large?: boolean }) {
  return (
    <span aria-hidden className={cx('grid shrink-0 place-items-center overflow-hidden rounded-[8px] border border-stone bg-paper', large ? 'size-20' : 'size-10')}>
      {brand.logoUrl ? <img src={brand.logoUrl} alt="" className="size-full object-contain p-1" /> : <span className="text-sm font-bold text-graphite">{brand.name.slice(0, 2).toUpperCase()}</span>}
    </span>
  );
}

function EditorForm({ onSubmit, error, saving, saveLabel, onClose, children }: { onSubmit: (e: FormEvent) => void; error: string | null; saving: boolean; saveLabel: string; onClose: () => void; children: ReactNode }) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {children}
      {error && <ErrorState message={error} />}
      <div className="flex gap-2">
        <Button type="submit" loading={saving}>
          {saveLabel}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slugHint = (changed: boolean) => (changed ? 'Old links to this web address will stop working. Home page sections and collections are updated for you.' : 'Leave empty to use the name.');

function BrandEditor({ brand, onClose }: { brand: AdminBrand | null; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(brand?.name ?? '');
  const [slug, setSlug] = useState(brand?.slug ?? '');
  const [logo, setLogo] = useState<{ path: string | null; url: string | null }>({ path: brand?.logoPath ?? null, url: brand?.logoUrl ?? null });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const save = useAdminMutation((body: Record<string, unknown>) => (brand ? patch(`/v1/admin/brands/${brand.id}`, body) : post('/v1/admin/brands', body)), [['taxonomy'], ['home']]);

  const upload = (f: File) => {
    setUploading(true);
    apiFetch<{ path: string; url: string }>('/v1/admin/media', { method: 'POST', blob: f })
      .then((r) => setLogo({ path: r.path, url: r.url }))
      .catch((e: unknown) => setError(errText(e)))
      .finally(() => setUploading(false));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter the brand name.');
    const s = slug.trim() || slugify(name);
    if (s.length < 2 || !SLUG_RE.test(s)) return setError('Use lowercase letters, numbers and single dashes for the web address.');
    setError(null);
    const body = brand
      ? { ...(name.trim() !== brand.name ? { name: name.trim() } : {}), ...(s !== brand.slug ? { slug: s } : {}), ...(logo.path !== brand.logoPath ? { logoPath: logo.path } : {}) }
      : { name: name.trim(), slug: s, logoPath: logo.path };
    if (Object.keys(body).length === 0) return onClose();
    save.mutate(body, { onSuccess: () => (toast.success(brand ? 'Brand saved' : 'Brand added'), onClose()), onError: (er) => setError(errText(er)) });
  };

  return (
    <Sheet open onClose={onClose} title={brand ? `Edit ${brand.name}` : 'New brand'}>
      <EditorForm onSubmit={submit} error={error} saving={save.isPending} saveLabel={brand ? 'Save' : 'Add brand'} onClose={onClose}>
        <div className="flex items-center gap-4">
          <Logo brand={{ name: name || '?', logoUrl: logo.url }} large />
          <div className="flex flex-col gap-2">
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Upload a logo" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <Button size="sm" variant="secondary" loading={uploading} onClick={() => file.current?.click()}>
              <Upload aria-hidden className="size-4" /> {logo.url ? 'Change logo' : 'Upload logo'}
            </Button>
            {logo.url && (
              <Button size="sm" variant="ghost" onClick={() => setLogo({ path: null, url: null })}>
                Remove logo
              </Button>
            )}
          </div>
        </div>
        <Field label="Name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <Field label="Web address" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder={slugify(name) || 'nike'} hint={slugHint(!!brand && !!slug && slug !== brand.slug)} />
      </EditorForm>
    </Sheet>
  );
}

function Categories({ categories }: { categories: AdminCategory[] }) {
  const toast = useToast();
  const order = useAdminMutation((ids: string[]) => put('/v1/admin/categories/order', { ids }), [['taxonomy']]);
  const remove = useAdminMutation((id: string) => apiFetch(`/v1/admin/categories/${id}`, { method: 'DELETE' }), [['taxonomy']]);
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const tree = categoryTree(categories);
  const ids = categories.map((c) => c.id);
  // Moving swaps with the nearest sibling (same parent), so a sub-category never jumps out of its group.
  const siblingMove = (c: AdminCategory, by: -1 | 1) => {
    const sibs = categories.filter((x) => x.parentSlug === c.parentSlug);
    const j = sibs.findIndex((x) => x.id === c.id) + by;
    const other = sibs[j];
    if (!other) return;
    const next = [...ids];
    const a = next.indexOf(c.id);
    const b = next.indexOf(other.id);
    [next[a], next[b]] = [next[b]!, next[a]!];
    order.mutate(next, { onError: (e) => toast.error(errText(e)) });
  };
  return (
    <>
      <ListHeader count={categories.length} label="category" onAdd={() => setEditing('new')} />
      <ul className="divide-y divide-stone rounded-[8px] border border-stone">
        {tree.map(([c, depth]) => {
          const sibs = categories.filter((x) => x.parentSlug === c.parentSlug);
          const at = sibs.findIndex((x) => x.id === c.id);
          const blockedBy = c.products > 0 ? `${plural(c.products, 'product')} in this category` : c.children > 0 ? 'Has sub-categories' : null;
          return (
            <li key={c.id} aria-label={c.name.en} className="flex items-center gap-3 p-3" style={{ paddingInlineStart: `${12 + depth * 28}px` }}>
              <MoveButtons name={c.name.en} first={at === 0} last={at === sibs.length - 1} busy={order.isPending} onMove={(by) => siblingMove(c, by)} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {depth > 0 && <span aria-hidden className="mr-1 text-graphite">↳</span>}
                  {c.name.en}
                  {c.name.km && (
                    <span lang="km" className="ml-2 font-normal text-graphite">
                      {c.name.km}
                    </span>
                  )}
                </span>
                <span className="block truncate text-sm text-graphite">
                  /c/{c.slug} · {plural(c.products, 'product')}
                </span>
              </span>
              <Button size="sm" variant="secondary" aria-label={`Edit ${c.name.en}`} onClick={() => setEditing(c)}>
                <Pencil aria-hidden className="size-4" />
              </Button>
              <DeleteButton name={c.name.en} blockedBy={blockedBy} onDelete={() => remove.mutate(c.id, { onSuccess: () => toast.success(`${c.name.en} deleted`), onError: (e) => toast.error(errText(e)) })} />
            </li>
          );
        })}
      </ul>
      {editing && <CategoryEditor key={editing === 'new' ? 'new' : editing.id} category={editing === 'new' ? null : editing} all={categories} onClose={() => setEditing(null)} />}
    </>
  );
}

function CategoryEditor({ category, all, onClose }: { category: AdminCategory | null; all: AdminCategory[]; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState<I18n>(category?.name ?? { en: '', km: '' });
  const [slug, setSlug] = useState(category?.slug ?? '');
  const [parent, setParent] = useState(category?.parentSlug ?? '');
  const [error, setError] = useState<string | null>(null);
  const save = useAdminMutation((body: Record<string, unknown>) => (category ? patch(`/v1/admin/categories/${category.id}`, body) : post('/v1/admin/categories', body)), [['taxonomy'], ['home']]);

  // A category cannot go inside itself or one of its own sub-categories.
  const below = new Set<string>();
  if (category) {
    const add = (s: string) => {
      below.add(s);
      all.filter((c) => c.parentSlug === s).forEach((c) => add(c.slug));
    };
    add(category.slug);
  }
  const parents = all.filter((c) => !below.has(c.slug));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.en.trim()) return setError('Enter the English name.');
    const s = slug.trim() || slugify(name.en);
    if (s.length < 2 || !SLUG_RE.test(s)) return setError('Use lowercase letters, numbers and single dashes for the web address.');
    setError(null);
    const cleanName = { en: name.en.trim(), ...(name.km?.trim() ? { km: name.km.trim() } : {}) };
    const parentSlug = parent || null;
    const body = category
      ? {
          ...(JSON.stringify(cleanName) !== JSON.stringify(category.name) ? { name: cleanName } : {}),
          ...(s !== category.slug ? { slug: s } : {}),
          ...(parentSlug !== category.parentSlug ? { parentSlug } : {}),
        }
      : { name: cleanName, slug: s, parentSlug };
    if (Object.keys(body).length === 0) return onClose();
    save.mutate(body, { onSuccess: () => (toast.success(category ? 'Category saved' : 'Category added'), onClose()), onError: (er) => setError(errText(er)) });
  };

  return (
    <Sheet open onClose={onClose} title={category ? `Edit ${category.name.en}` : 'New category'}>
      <EditorForm onSubmit={submit} error={error} saving={save.isPending} saveLabel={category ? 'Save' : 'Add category'} onClose={onClose}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name (English)" value={name.en} maxLength={120} onChange={(e) => setName({ ...name, en: e.target.value })} />
          <Field label="Name (Khmer, optional)" lang="km" value={name.km ?? ''} maxLength={120} onChange={(e) => setName({ ...name, km: e.target.value })} />
        </div>
        <Field label="Web address" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder={slugify(name.en) || 'boots'} hint={slugHint(!!category && !!slug && slug !== category.slug)} />
        <Select label="Sits inside" value={parent} onChange={(e) => setParent(e.target.value)}>
          <option value="">Nothing (top level)</option>
          {parents.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name.en}
            </option>
          ))}
        </Select>
      </EditorForm>
    </Sheet>
  );
}
