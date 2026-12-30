import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { I18nProvider } from '../../../lib/i18n';
import { Gallery } from './Gallery';

const images = ['Blue', 'Blue', 'Blue', 'Red'].map((colorName, i) => ({
  url: '/photo-' + i + '.jpg', alt: colorName, colorName,
}));

function gallery(color = 'Blue', lang: 'en' | 'km' = 'en') {
  return <I18nProvider initial={lang}><Gallery images={images} color={color} name="Boot" /></I18nProvider>;
}

it('moves the mobile track, wraps, and announces swipes for the selected colour', () => {
  const view = render(gallery());
  const controls = within(screen.getByRole('group', { name: 'Photos' }));
  const track = screen.getAllByRole('list', { name: 'Photos' })[0]!;
  Object.defineProperty(track, 'clientWidth', { value: 390 });
  const next = controls.getByRole('button', { name: 'Next photo' });
  const previous = controls.getByRole('button', { name: 'Previous photo' });
  const count = controls.getByRole('status');
  expect(count).toHaveTextContent('Photo 1 of 3');
  next.focus();
  fireEvent.click(next);
  expect(next).toHaveFocus();
  expect(track.scrollLeft).toBe(390);
  expect(count).toHaveTextContent('Photo 2 of 3');
  fireEvent.scroll(track, { target: { scrollLeft: 780 } });
  expect(count).toHaveTextContent('Photo 3 of 3');
  fireEvent.click(next);
  expect(track.scrollLeft).toBe(0);
  fireEvent.click(previous);
  expect(track.scrollLeft).toBe(780);
  view.rerender(gallery('Red'));
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  view.rerender(gallery());
  expect(screen.getByRole('status')).toHaveTextContent('Photo 1 of 3');
});

it('labels mobile controls and photo position in Khmer', async () => {
  render(gallery('Blue', 'km'));
  const controls = within(await screen.findByRole('group', { name: 'រូបថត' }));
  expect(controls.getByRole('button', { name: 'រូបភាពមុន' })).toBeEnabled();
  fireEvent.click(controls.getByRole('button', { name: 'រូបភាពបន្ទាប់' }));
  expect(controls.getByRole('status')).toHaveTextContent('រូបភាពទី 2 ក្នុងចំណោម 3');
});
