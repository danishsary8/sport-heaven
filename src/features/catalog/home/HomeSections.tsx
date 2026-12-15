import { useI18n } from '../../../lib/i18n';
import { recommend } from '../recommendations';
import { usePreferences } from '../usePreferences';
import type { HomeSection } from '../api';
import { BrandRow } from './parts/BrandRow';
import { CategoryGrid } from './parts/CategoryGrid';
import { ProductRail } from './parts/ProductRail';
import { StoreStrip } from './parts/StoreStrip';
import { readBrandRow, readCategoryGrid, readRail } from './sections';

export function HomeSections({ sections }: { sections: HomeSection[] }) {
  const { t } = useI18n();
  const rails = sections.filter((s) => s.type === 'product_rail').map((s) => readRail(s.payload).products);
  const pool = rails.flat();
  const preferences = usePreferences(pool);
  const picks = preferences ? recommend(pool, preferences) : [];
  // Keep the original collection and its link available even for small curated rails.
  const show = picks.length >= 2 && rails.every((rail) =>
    !rail.length || rail.some((p) => !picks.some((pick) => pick.slug === p.slug))
  );
  const chosen = new Set(show ? picks.map((p) => p.slug) : []);
  return (
    <>
      {show && <ProductRail content={{ title: t('home.picks'), products: picks, href: '' }} note={t('home.picksNote')} />}
      {sections.map((section) => <Section key={section.id} section={section} chosen={chosen} />)}
      <StoreStrip />
    </>
  );
}

function Section({ section, chosen }: { section: HomeSection; chosen: Set<string> }) {
  switch (section.type) {
    case 'product_rail': {
      const rail = readRail(section.payload);
      return <ProductRail content={{ ...rail, products: rail.products.filter((p) => !chosen.has(p.slug)) }} />;
    }
    case 'category_grid':
      return <CategoryGrid content={readCategoryGrid(section.payload)} />;
    case 'brand_row':
      return <BrandRow content={readBrandRow(section.payload)} />;
    default:
      return null;
  }
}
