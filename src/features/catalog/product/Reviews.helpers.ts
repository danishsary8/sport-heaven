import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';

export interface ReviewsData {
  summary: { average: number | null; count: number; distribution: { stars: number; count: number }[] };
  reviews: { id: string; rating: number; title: string | null; body: string; size: string | null; author: string; reply: string | null; createdAt: string }[];
}

export function useReviews(slug: string) {
  return useQuery({
    queryKey: ['catalog', 'reviews', slug],
    queryFn: ({ signal }) => apiFetch<ReviewsData>(`/v1/catalog/products/${encodeURIComponent(slug)}/reviews`, { signal }),
  });
}
