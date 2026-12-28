export const curatedCatalogPreview = [
  {
    "slug": "adidas-f50-elite-messi-signature-edition-fg",
    "name": "Adidas F50 Elite Messi Signature Edition FG",
    "imageUrl": "/assets/catalog/boot_adidas_f50_messi_fg_1795193990192.jpg"
  },
  {
    "slug": "cambodia-national-team-home-jersey-varaman",
    "name": "Cambodia National Team Home Jersey (Varaman)",
    "imageUrl": "/assets/catalog/jersey_cambodia_blue_1795112605589.jpg"
  },
  {
    "slug": "scuderia-ferrari-2026-f1-team-jersey",
    "name": "Scuderia Ferrari 2026 F1 Team Replica Jersey",
    "imageUrl": "/assets/catalog/jersey_f1_motorsport_1795112605294.jpg"
  },
  {
    "slug": "adidas-pro-match-ball-fifa-quality-pro",
    "name": "Adidas Pro Match Ball (FIFA Quality Pro)",
    "imageUrl": "/assets/catalog/ball_fifa_pro_1795112607243.jpg"
  }
];

// A slow origin should never block the deploy. Include only public names and
// local image paths. Never ship a saved price, availability or purchase action.
export async function catalogPreview(origin: string, allowCurated = false) {
  try {
    const response = await fetch(origin + '/v1/catalog/products?pageSize=8', {
      redirect: 'error', signal: AbortSignal.timeout(allowCurated ? 3_000 : 45_000),
    });
    if (!response.ok) throw new Error('Catalog unavailable');
    const { products } = await response.json();
    const cards = (products as Record<string, unknown>[]).flatMap(({ slug, name, imageUrl }: Record<string, unknown>) =>
      typeof slug === 'string' && /^[a-z0-9-]+$/.test(slug) &&
      typeof name === 'string' && name.trim() &&
      typeof imageUrl === 'string' && /^\/assets\/catalog\/[\w.-]+\.(jpg|png|webp|avif)$/i.test(imageUrl)
        ? [{ slug, name, imageUrl }] : []
    ).slice(0, 4);
    return cards.length || !allowCurated ? cards : curatedCatalogPreview;
  } catch {
    if (allowCurated) return curatedCatalogPreview;
    console.warn('Skipping optional product preview. Live catalog loading remains enabled.');
    return [];
  }
}
