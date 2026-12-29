declare const __CATALOG_PREVIEW__: { slug: string; name: string; imageUrl: string }[];

export const previewCards = __CATALOG_PREVIEW__;

export function previewProduct(slug: string) {
  return previewCards.find(product => product.slug === slug);
}
