import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../lib/i18n';
import { PageFallback } from './PageFallback';

describe('PageFallback', () => {
  it('announces loading immediately and waits before showing decorative placeholders', async () => {
    const { container } = render(
      <I18nProvider initial="en">
        <MemoryRouter initialEntries={['/track']}>
          <PageFallback />
        </MemoryRouter>
      </I18nProvider>,
    );
    expect(container.querySelector('.skeleton')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
    await waitFor(() => expect(container.querySelector('.skeleton')).toBeTruthy());
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
