import type { AdminProduct } from '../types';

export interface PhotoTile {
  key: string;
  path: string | null;
  url: string;
  colorId: string | null;
  alt: string | null;
  uploading?: boolean;
}

export const tilesOf = (product: AdminProduct): PhotoTile[] =>
  product.images.map((i) => ({ key: i.id, path: i.path, url: i.url ?? `/assets/${i.path}`, colorId: i.colorId, alt: i.alt }));
