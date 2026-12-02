import type { HomeSection } from '../api';
import { BrandRow } from './parts/BrandRow';
import { CategoryGrid } from './parts/CategoryGrid';
import { ProductRail } from './parts/ProductRail';
import { StoreStrip } from './parts/StoreStrip';
import { readBrandRow, readCategoryGrid, readRail } from './sections';

export function HomeSections({ sections }: { sections: HomeSection[] }) {
  return (
    <>
      {sections.map((section) => <Section key={section.id} section={section} />)}
      <StoreStrip />
    </>
  );
}

function Section({ section }: { section: HomeSection }) {
  switch (section.type) {
    case 'product_rail':
      return <ProductRail content={readRail(section.payload)} />;
    case 'category_grid':
      return <CategoryGrid content={readCategoryGrid(section.payload)} />;
    case 'brand_row':
      return <BrandRow content={readBrandRow(section.payload)} />;
    default:
      return null;
  }
}
