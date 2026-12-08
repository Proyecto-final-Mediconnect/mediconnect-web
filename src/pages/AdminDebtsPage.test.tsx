// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminDebtsPage } from './AdminDebtsPage';
import type { AdminDebt } from '../features/admin/api/adminDebtsApi';

const SESION = {
  id: 'a1',
  email: 'admin@test.com',
  role: 'ADMINISTRADOR',
  firstName: null,
  lastName: null,
};

const VIGENTE: AdminDebt = {
  id: 'd-1',
  amount: 5000,
  balance: 3000,
  status: 'ABIERTA',
  createdAt: '2026-12-01T15:00:00Z',
  delistAt: '2026-12-31T15:00:00Z',
  settledAt: null,
  overdue: false,
  professional: { id: 'p-1', firstName: 'Ana', lastName: 'García' },
};

const VENCIDA: AdminDebt = {
  ...VIGENTE,
  id: 'd-2',
  amount: 2000,
  balance: 2000,
  delistAt: '2026-11-30T15:00:00Z',
  overdue: true,
  professional: { id: 'p-2', firstName: 'Bruno', lastName: 'Díaz' },
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderPage(
  deudas: () => Response,
  saldar: () => Response = () => new Response(null, { status: 201 }),
) {
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    if (url.includes('/settlement') && init?.method === 'POST') return Promise.resolve(saldar());
    if (url.includes('/admin/debts')) return Promise.resolve(deudas());
    if (url.includes('/notifications/me')) {
      return Promise.resolve(json({ unreadCount: 0, notifications: [] }));
    }
    return Promise.resolve(json(SESION));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/admin/deudas']}>
        <AdminDebtsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return spy;
}

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

/** ENG-253 — deudas de los profesionales para el administrador. */
describe('Deudas', () => {
  it('test_should_list_open_debts_given_admin', async () => {
    renderPage(() => json([VENCIDA, VIGENTE]));

    const tabla = await screen.findByRole('table');
    const filas = within(tabla).getAllByRole('row').slice(1);
    expect(filas).toHaveLength(2);
    expect(filas[0]).toHaveTextContent('Bruno Díaz');
    expect(filas[0]).toHaveTextContent('Dado de baja del catálogo');
    expect(filas[1]).toHaveTextContent('Ana García');
    expect(filas[1]).toHaveTextContent(/Vence el 31 de diciembre/);
    // Recuperado = monto − saldo.
    expect(filas[1]).toHaveTextContent(/\$\s?2\.000/);
    expect(screen.getByText('2 deudas abiertas')).toBeVisible();
    expect(screen.getByText('1 vencida')).toBeVisible();
  });

  it('sin deudas muestra el estado vacío', async () => {
    renderPage(() => json([]));

    expect(await screen.findByText('No hay deudas abiertas')).toBeVisible();
  });

  it('test_should_require_note_given_settle_without_note', async () => {
    const user = userEvent.setup();
    const spy = renderPage(() => json([VIGENTE]));

    await user.click(await screen.findByRole('button', { name: 'Registrar pago de Ana García' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nota'), 'ok');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    expect(within(dialog).getByText(/al menos 5 caracteres/)).toBeVisible();
    expect(spy.mock.calls.some(([u]) => String(u).includes('/settlement'))).toBe(false);
  });

  it('test_should_remove_debt_given_settlement_ok', async () => {
    const user = userEvent.setup();
    let saldada = false;
    const spy = renderPage(
      () => json(saldada ? [] : [VIGENTE]),
      () => {
        saldada = true;
        return new Response(null, { status: 201 });
      },
    );

    await user.click(await screen.findByRole('button', { name: 'Registrar pago de Ana García' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nota'), 'Transferencia del 10/12');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    expect(await screen.findByText('Registraste el pago de Ana García.')).toBeVisible();
    expect(await screen.findByText('No hay deudas abiertas')).toBeVisible();
    const post = spy.mock.calls.find(([u]) => String(u).includes('/admin/debts/d-1/settlement'));
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ note: 'Transferencia del 10/12' });
  });

  it('si otro admin ya la saldó (409), lo dice y refresca la lista', async () => {
    const user = userEvent.setup();
    let pedidos = 0;
    renderPage(
      () => {
        pedidos += 1;
        return json(pedidos === 1 ? [VIGENTE] : []);
      },
      () => json({ message: 'Esa deuda ya está saldada.' }, 409),
    );

    await user.click(await screen.findByRole('button', { name: 'Registrar pago de Ana García' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nota'), 'Transferencia');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    expect(await screen.findByText('Esa deuda ya está saldada.')).toBeVisible();
    expect(await screen.findByText('No hay deudas abiertas')).toBeVisible();
  });
});
