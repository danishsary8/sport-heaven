// A slow origin should never block the deploy. Include only public names and
// local image paths. Never ship a saved price, availability or purchase action.
export async function catalogPreview(origin: string) {
  try {
    const response = await fetch(origin + '/v1/catalog/products?pageSize=8', {
      redirect: 'error', signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) throw new Error('Catalog unavailable');
    const { products } = await response.json();
    return products.flatMap(({ slug, name, imageUrl }: Record<string, unknown>) =>
      typeof slug === 'string' && /^[a-z0-9-]+$/.test(slug) &&
      typeof name === 'string' && name.trim() &&
      typeof imageUrl === 'string' && /^\/assets\/catalog\/[\w.-]+\.(jpg|png|webp|avif)$/i.test(imageUrl)
        ? [{ slug, name, imageUrl }] : []
    ).slice(0, 4);
  } catch {
    console.warn('Skipping optional product preview. Live catalog loading remains enabled.');
    return [];
  }
}
