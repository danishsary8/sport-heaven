import { lazy, Suspense } from 'react';
import { useI18n, type DictKey } from '../../../lib/i18n';
import { CONTAINER, QueryView, Seo } from '../../../ui';
import { useHome, type HomeSection } from '../api';
import { HeroCarousel, type HeroSlide } from './parts/HeroCarousel';
import { API_HERO_PHOTO, CAMPAIGN_SLIDES } from './heroSlides';
import { HERO_FALLBACK, readHero } from './sections';
import { HomeSectionsSkeleton } from '../../shell/HomeSectionsSkeleton';

// Defer secondary content until the first screen is ready.
const HomeCatalogFallback = lazy(() => import('./CatalogPreview').then((m) => ({ default: m.HomeCatalogFallback })));
const BagReminder = lazy(() => import('../../cart/BagReminder'));
const SignInNudge = lazy(() => import('../../account/SignInNudge').then((m) => ({ default: m.SignInNudge })));
const HomeSections = lazy(() => import('./HomeSections').then((m) => ({ default: m.HomeSections })));

/** The home page: the sections staff arrange in the admin, in their order, then the stores band. */
export function HomePage() {
  const { t } = useI18n();
  const home = useHome();
  return (
    <>
      <Seo title="Sport Heaven" description={t('home.description')} canonical="/" />
      {/* Campaigns ship with the storefront. Only the live sections need to wait for the API. */}
      <div className="-mb-24 flex flex-col gap-16 lg:gap-24">
        <HeroCarousel slides={heroSlides(home.data?.sections ?? [], t)} />
        {home.isError && !home.data && <Suspense fallback={null}><HomeCatalogFallback showSkeleton={false} /></Suspense>}
        <QueryView query={home} skeleton={<Suspense fallback={<HomeSectionsSkeleton />}><HomeCatalogFallback /></Suspense>}>
          {(data) => (
            <>
              <div className={`${CONTAINER} -my-6 w-full empty:hidden lg:-my-10`}>
                <Suspense fallback={null}>
                  <BagReminder />
                  <SignInNudge />
                </Suspense>
              </div>
              <Suspense fallback={<HomeSectionsSkeleton />}>
                <HomeSections sections={data.sections} />
              </Suspense>
            </>
          )}
        </QueryView>
      </div>
    </>
  );
}

type Translate = (key: DictKey, vars?: Record<string, string | number>) => string;

/** The campaign slides (copy translated), then the hero(es) from the API. */
function heroSlides(sections: HomeSection[], t: Translate): HeroSlide[] {
  const fromApi: HeroSlide[] = sections
    .filter((s) => s.type === 'hero')
    .map((s) => {
      const h = readHero(s.payload);
      const cta = h.href.startsWith('/collections/new-arrivals') ? t('home.shopNew') : t('home.shopNow');
      // No image of its own (readHero fell back to the default): use the campaign photo and its layout.
      const style = h.image === HERO_FALLBACK ? API_HERO_PHOTO : { image: h.image };
      return { id: `api-${s.id}`, title: h.title, body: h.subtitle, cta, href: h.href, tone: 'photo', products: [], ...style };
    });
  const campaign: HeroSlide[] = CAMPAIGN_SLIDES.map((c) => ({
    id: c.id,
    title: t(c.title),
    body: t(c.body),
    cta: t(c.cta),
    href: c.href,
    tone: c.image ? 'photo' : c.tone,
    image: c.image,
    align: c.align,
    focus: c.focus,
    valign: c.valign,
    compact: c.compact,
    products: c.products,
  }));
  // Player campaigns open the carousel; the hero managed in the API follows them.
  return [...campaign, ...fromApi];
}
