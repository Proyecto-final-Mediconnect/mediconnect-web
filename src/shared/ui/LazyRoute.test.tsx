// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { LazyRoute } from './LazyRoute';
import type { SessionUser } from '../../features/auth/types/session';

const ADMIN: SessionUser = {
  id: 'u9',
  email: 'admin@test.com',
  role: 'ADMINISTRADOR',
  firstName: 'Ada',
  lastName: 'Admin',
};

/** Una pantalla que no termina de bajar nunca: deja el fallback a la vista. */
const PantallaQueNoBaja = lazy(() => new Promise<{ default: () => null }>(() => {}));

function renderLazy(title?: string) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify(ADMIN), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/admin']}>
        <LazyRoute title={title}>
          <PantallaQueNoBaja />
        </LazyRoute>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('LazyRoute', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('mientras baja la pantalla deja el menú a la vista', () => {
    renderLazy('Panel');

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…');
    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Panel');
  });

  it('sin título muestra solo el aviso, sin el marco', () => {
    renderLazy();

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
