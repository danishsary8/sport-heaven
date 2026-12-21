import { Link } from 'react-router';
import { useI18n } from '../../../lib/i18n';
import { CONTAINER, Picture, SectionTitle } from '../../../ui';
import { HomeSectionsSkeleton } from '../../shell/skeletons';

declare const __CATALOG_PREVIEW__: { slug: string; name: string; imageUrl: string }[];

export default function CatalogPreview() {
  const { lang } = useI18n();
  if (!__CATALOG_PREVIEW__.length) return <HomeSectionsSkeleton />;
  return (
    <section className={CONTAINER} aria-labelledby="catalog-preview">
      <SectionTitle id="catalog-preview">{lang === 'km' ? 'មើលផលិតផលជាមុន' : 'Product preview'}</SectionTitle>
      <ul className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {__CATALOG_PREVIEW__.map(({ slug, name, imageUrl }) => (
          <li key={slug}>
            <Link to={`/p/${slug}`} className="block text-sm font-semibold">
              <Picture src={imageUrl} alt="" sizes="(min-width: 1024px) 25vw, 50vw" className="mb-3 block aspect-[3/4] overflow-hidden rounded-xl bg-stone" />
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
