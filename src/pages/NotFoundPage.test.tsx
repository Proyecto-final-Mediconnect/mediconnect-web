// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { NotFoundPage } from './NotFoundPage';

function renderAt(ruta: string, user: Record<string, unknown> | null) {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    user
      ? new Response(JSON.stringify(user), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      : new Response(null, { status: 401 }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[ruta]}>
        <NotFoundPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Página que no existe (ENG-297)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('test_should_say_page_does_not_exist_given_unknown_path', async () => {
    renderAt('/turnoss/123', null);

    expect(screen.getByRole('heading', { name: 'Esta página no existe.' })).toBeVisible();
    expect(screen.getByText('/turnoss/123')).toBeVisible();
    expect(await screen.findByRole('link', { name: 'Volver al inicio' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('test_should_offer_panel_given_logged_in_user', async () => {
    renderAt('/nada', {
      id: 'u-1',
      email: 'ana@test.test',
      role: 'PROFESIONAL',
      firstName: 'Ana',
      lastName: 'García',
    });

    expect(await screen.findByRole('link', { name: 'Ir a mi panel' })).toHaveAttribute(
      'href',
      '/profesional',
    );
  });
});
