// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminDebtsPage } from './AdminDebtsPage';
import type { AdminDebt, ManualRefund } from '../features/admin/api/adminDebtsApi';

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

const REEMBOLSO: ManualRefund = {
  id: 'r-1',
  amount: 18000,
  reason: 'El profesional desvinculó su cuenta de MercadoPago.',
  rejectedAt: '2026-12-12T10:00:00Z',
  paymentModel: 'SPLIT',
  appointment: { id: 't-1', scheduledAt: '2026-12-15T13:00:00Z' },
  patient: {
    id: 'pac-1',
    firstName: 'Lucía',
    lastName: 'Pérez',
    email: 'lucia@test.com',
    phone: '+54 11 5555-0000',
  },
  professional: { id: 'p-1', firstName: 'Ana', lastName: 'García' },
  debtId: 'd-1',
  returnedAt: null,
  returnNote: null,
};

function renderPage(
  deudas: () => Response,
  saldar: () => Response = () => new Response(null, { status: 201 }),
  reembolsos: () => Response = () => json([]),
  devolver: () => Response = () => json(REEMBOLSO, 201),
) {
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    if (url.includes('/settlement') && init?.method === 'POST') return Promise.resolve(saldar());
    if (url.includes('/returned') && init?.method === 'POST') return Promise.resolve(devolver());
    if (url.includes('/admin/manual-refunds')) return Promise.resolve(reembolsos());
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
    expect(filas[0]).toHaveTextContent('Suspendido del catálogo');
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

/** ENG-261 — reembolsos que MercadoPago no pudo devolver. */
describe('Reembolsos para devolver a mano', () => {
  it('test_should_hide_section_given_no_manual_refunds', async () => {
    renderPage(() => json([VIGENTE]));

    await screen.findByText('1 deuda abierta');
    expect(screen.queryByText(/para devolver a mano/)).toBeNull();
  });

  it('test_should_explain_reason_given_refund_without_reason', async () => {
    // ENG-303: sin motivo guardado la celda «Motivo» quedaba vacía.
    renderPage(
      () => json([VIGENTE]),
      undefined,
      () => json([{ ...REEMBOLSO, reason: null }]),
    );

    expect(
      await screen.findByText('No se llegó a pedir a MercadoPago: devolverlo a mano.'),
    ).toBeVisible();
  });

  it('test_should_list_manual_refunds_given_rejected_refunds', async () => {
    renderPage(
      () => json([VIGENTE]),
      undefined,
      () => json([REEMBOLSO]),
    );

    expect(await screen.findByText('1 reembolso para devolver a mano')).toBeVisible();
    const seccion = screen.getByRole('region', { name: '1 reembolso para devolver a mano' });
    expect(seccion).toHaveTextContent('Lucía Pérez');
    expect(seccion).toHaveTextContent(/\$\s?18\.000/);
    expect(seccion).toHaveTextContent('desvinculó su cuenta');
    expect(within(seccion).getByRole('link', { name: 'lucia@test.com' })).toHaveAttribute(
      'href',
      'mailto:lucia@test.com',
    );
    expect(within(seccion).getByRole('link', { name: '+54 11 5555-0000' })).toHaveAttribute(
      'href',
      'tel:+541155550000',
    );
  });

  it('test_should_warn_to_check_mercadopago_given_refund_already_requested', async () => {
    renderPage(
      () => json([VIGENTE]),
      undefined,
      () =>
        json([
          { ...REEMBOLSO, mercadopagoRefundId: '9001' },
          { ...REEMBOLSO, id: 'otro' },
        ]),
    );

    const seccion = await screen.findByRole('region', {
      name: '2 reembolsos para devolver a mano',
    });
    const avisos = within(seccion).getAllByText(/Verificá en MercadoPago el reembolso/);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toHaveTextContent('9001');
  });

  it('test_should_post_note_given_refund_marked_returned', async () => {
    const user = userEvent.setup();
    const spy = renderPage(
      () => json([VIGENTE]),
      undefined,
      () => json([REEMBOLSO]),
    );

    await user.click(
      await screen.findByRole('button', { name: 'Registrar devolución a Lucía Pérez' }),
    );
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nota'), 'Transferencia del 14/12');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar devolución' }));

    expect(await screen.findByText('Registraste la devolución a Lucía Pérez.')).toBeVisible();
    const post = spy.mock.calls.find(([url]) => String(url).includes('/r-1/returned'));
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ note: 'Transferencia del 14/12' });
  });

  it('test_should_require_patient_confirmation_given_professional_without_account', async () => {
    const user = userEvent.setup();
    const spy = renderPage(
      () => json([VIGENTE]),
      undefined,
      () => json([{ ...REEMBOLSO, manualCheck: 'CONFIRMADO_CON_EL_PACIENTE' }]),
    );

    await user.click(
      await screen.findByRole('button', { name: 'Registrar devolución a Lucía Pérez' }),
    );
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Nota'), 'Transferencia del 14/12');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar devolución' }));

    expect(within(dialog).getByText(/Confirmalo antes de registrar/)).toBeVisible();
    expect(spy.mock.calls.some(([url]) => String(url).includes('/returned'))).toBe(false);

    await user.click(
      within(dialog).getByRole('checkbox', {
        name: 'El paciente me confirmó que no reclamó el pago a su banco.',
      }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Registrar devolución' }));

    expect(await screen.findByText('Registraste la devolución a Lucía Pérez.')).toBeVisible();
    const post = spy.mock.calls.find(([url]) => String(url).includes('/r-1/returned'));
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      note: 'Transferencia del 14/12',
      verifiedWithoutMercadoPago: true,
    });
  });

  it('test_should_ask_to_verify_in_mp_given_requested_refund_without_account', async () => {
    const user = userEvent.setup();
    renderPage(
      () => json([VIGENTE]),
      undefined,
      () =>
        json([
          { ...REEMBOLSO, mercadopagoRefundId: '9001', manualCheck: 'VERIFICADO_EN_MERCADOPAGO' },
        ]),
    );

    await user.click(
      await screen.findByRole('button', { name: 'Registrar devolución a Lucía Pérez' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Pedile que lo busque desde su cuenta/)).toBeVisible();
    expect(
      within(dialog).getByRole('checkbox', {
        name: 'Verifiqué que en MercadoPago figura rechazado o cancelado.',
      }),
    ).not.toBeChecked();
  });
});
