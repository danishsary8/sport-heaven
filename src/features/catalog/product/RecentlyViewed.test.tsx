import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderRoutes } from '../../../test/render';
import { RecentlyViewed } from './RecentlyViewed';

function visit(slug: string, lang: 'km' | 'en' = 'en') {
  const product = { slug, name: slug.toUpperCase(), imageUrl: null, category: 'boots', brand: { slug: 'nike', name: 'Nike' } };
  return renderRoutes([{ path: '/', element: <RecentlyViewed key={slug} product={product} /> }], '/', { lang });
}

it('shows four distinct earlier links in visit order and omits the current product', () => {
  const first = visit('a');
  expect(screen.queryByRole('heading')).toBeNull();
  first.unmount();
  for (const slug of ['b', 'c', 'd', 'e', 'c', 'f']) visit(slug).unmount();
  visit('e');
  expect(screen.getByRole('heading')).toHaveTextContent('Recently viewed');
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/p/f', '/p/c', '/p/d', '/p/b']);
});

it('clears the history across visits in Khmer', () => {
  visit('a').unmount();
  const page = visit('b', 'km');
  expect(screen.getByRole('heading')).toHaveTextContent('ទំនិញដែលអ្នកទើបមើល');
  fireEvent.click(screen.getByRole('button', { name: 'លុបប្រវត្តិមើលទំនិញ' }));
  expect(screen.queryByRole('heading')).toBeNull();
  page.unmount();
  visit('c');
  expect(screen.queryByRole('heading')).toBeNull();
});

it('tolerates malformed and unavailable storage', () => {
  sessionStorage.setItem('sport.recentProducts.v1', '{');
  visit('a').unmount();
  const denied = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  try {
    visit('b');
    expect(screen.queryByRole('heading')).toBeNull();
  } finally {
    denied.mockRestore();
  }
});
