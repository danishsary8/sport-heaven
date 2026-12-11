export type I18n = { en: string; km?: string };

export interface AdminCategory {
  id: string;
  slug: string;
  name: I18n;
  parentSlug: string | null;
  products: number;
  children: number;
}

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
