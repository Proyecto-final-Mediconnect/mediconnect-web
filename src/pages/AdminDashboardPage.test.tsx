// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminDashboardPage } from './AdminDashboardPage';

const ADMIN = { id: 'a1', email: 'admin@test.com', role: 'ADMINISTRADOR' };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderPage(adminMe: () => Response, reembolsos: unknown[] = [], deudas: unknown[] = []) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = String(input);
    if (url.includes('/admin/me')) return Promise.resolve(adminMe());
    if (url.includes('/admin/manual-refunds')) return Promise.resolve(json(reembolsos));
    if (url.includes('/admin/debts')) return Promise.resolve(json(deudas));
    if (url.includes('/admin/professionals/licenses')) {
      return Promise.resolve(json([{ id: 'p1' }, { id: 'p2' }]));
    }
    if (url.includes('/notifications/me')) {
      return Promise.resolve(json({ unreadCount: 0, notifications: [] }));
    }
    return Promise.resolve(json({ ...ADMIN, firstName: null, lastName: null }));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/admin']}>
        <AdminDashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** ENG-240 — el panel confirma el acceso con el backend. */
describe('Panel del administrador', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('confirma con /admin/me quién administra', async () => {
    renderPage(() => json(ADMIN));

    expect(screen.getByRole('heading', { name: 'Panel' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /esperan la validación/ })).toBeInTheDocument();
    // El título no se repite: la barra ya dice "Panel".
    expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument();
  });

  it('muestra cuántos profesionales esperan la validación, con el link (ENG-192)', async () => {
    renderPage(() => json(ADMIN));

    const link = await screen.findByRole('link', { name: /esperan la validación/ });
    expect(link).toHaveAttribute('href', '/admin/matriculas');
    expect(
      await screen.findByText('2 profesionales esperan la validación de su matrícula.'),
    ).toBeInTheDocument();
  });

  it('lleva a las seis secciones del menú (ENG-297)', async () => {
    renderPage(() => json(ADMIN));

    for (const [nombre, ruta] of [
      [/^Matrículas.+/, '/admin/matriculas'],
      [/^Profesionales.+/, '/admin/profesionales'],
      [/^Plataforma.+/, '/admin/plataforma'],
      [/^Recaudación.+/, '/admin/recaudacion'],
      [/^Comisiones.+/, '/admin/comisiones'],
      [/^Deudas.+/, '/admin/deudas'],
    ] as const) {
      // El menú lateral tiene los mismos nombres solos: la tarjeta suma la descripción.
      expect(await screen.findByRole('link', { name: nombre })).toHaveAttribute('href', ruta);
    }
    expect(
      await screen.findByText('Ningún profesional debe plata a la plataforma.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/para devolver a mano/)).not.toBeInTheDocument();
  });

  it('avisa de los reembolsos para devolver a mano (ENG-297)', async () => {
    renderPage(
      () => json(ADMIN),
      [
        { id: 'r1', returnedAt: null },
        { id: 'r2', returnedAt: null },
      ],
      [{ id: 'd1', status: 'ABIERTA' }],
    );

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Hay 2 reembolsos para devolver a mano');
    expect(aviso).toHaveAttribute('href', '/admin/deudas#reembolsos-a-mano');
    expect(await screen.findByText('1 deuda abierta de un profesional.')).toBeInTheDocument();
  });

  it('si el backend no lo deja entrar, lo dice y deja reintentar', async () => {
    let intentos = 0;
    renderPage(() => {
      intentos += 1;
      return intentos === 1
        ? json({ message: 'No tenés permiso para entrar acá.' }, 403)
        : json(ADMIN);
    });

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('No tenés permiso para entrar acá.');
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('link', { name: /esperan la validación/ })).toBeInTheDocument();
  });
});
