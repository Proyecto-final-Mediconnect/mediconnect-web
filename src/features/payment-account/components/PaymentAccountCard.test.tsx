// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { PaymentAccountCard } from './PaymentAccountCard';
import type { PaymentAccountView } from '../types';

const SIN_VINCULAR: PaymentAccountView = {
  available: true,
  status: 'SIN_VINCULAR',
  mpUserId: null,
  linkedAt: null,
  liveMode: null,
};

const VINCULADA: PaymentAccountView = {
  available: true,
  status: 'VINCULADA',
  mpUserId: '3250900469',
  linkedAt: '2026-12-07T20:00:00Z',
  liveMode: false,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderCard(
  responder: (url: string, init?: RequestInit) => Response,
  path = '/profesional/cobros',
) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) =>
    Promise.resolve(responder(String(input), init)),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <PaymentAccountCard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const llamadas = () =>
  vi
    .mocked(globalThis.fetch)
    .mock.calls.map(([u, init]) => `${init?.method ?? 'GET'} ${String(u)}`);

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe('PaymentAccountCard (ENG-209)', () => {
  it('sin cuenta, pide aceptar los términos antes de ir a MercadoPago', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const user = userEvent.setup();
    renderCard((_url, init) =>
      init?.method === 'POST'
        ? json({ url: 'https://auth.mercadopago.com.ar/authorization?client_id=1' })
        : json(SIN_VINCULAR),
    );

    const boton = await screen.findByRole('button', { name: 'Vincular MercadoPago' });
    expect(screen.getByText('Sin vincular')).toBeVisible();
    expect(boton).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: /Acepto los términos de cobro/ }));
    await user.click(boton);

    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        'https://auth.mercadopago.com.ar/authorization?client_id=1',
      ),
    );
    expect(llamadas()).toContainEqual(
      expect.stringMatching(/^POST .*\/professionals\/me\/payment-account\/link$/),
    );
    vi.unstubAllGlobals();
  });

  it('vinculada, muestra la cuenta y avisa si es de prueba', async () => {
    renderCard(() => json(VINCULADA));

    expect(await screen.findByText('Vinculada')).toBeVisible();
    expect(screen.getByText(/N\.º 3250900469/)).toBeVisible();
    expect(screen.getByText(/Es una cuenta de prueba/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Cambiar de cuenta' })).toBeEnabled();
  });

  it('test_should_show_holder_name_and_masked_email_given_linked_account', async () => {
    renderCard(() =>
      json({ ...VINCULADA, holderName: 'Juan Pérez', holderEmail: 'ju***@gmail.com' }),
    );

    expect(await screen.findByText('Juan Pérez')).toBeVisible();
    expect(screen.getByText(/ju\*\*\*@gmail\.com/)).toBeVisible();
    expect(screen.queryByText(/N\.º 3250900469/)).not.toBeInTheDocument();
  });

  it('desvincular pide confirmación y llama al DELETE', async () => {
    const user = userEvent.setup();
    renderCard((_url, init) => (init?.method === 'DELETE' ? json(SIN_VINCULAR) : json(VINCULADA)));

    await user.click(await screen.findByRole('button', { name: 'Desvincular' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Desvincular' }),
    );

    expect(await screen.findByText('Sin vincular')).toBeVisible();
    expect(llamadas()).toContainEqual(
      expect.stringMatching(/^DELETE .*\/professionals\/me\/payment-account$/),
    );
  });

  it('test_should_block_unlink_given_upcoming_split_appointments', async () => {
    renderCard(() => json({ ...VINCULADA, upcomingSplitAppointments: 2 }));

    const boton = await screen.findByRole('button', { name: 'Desvincular' });
    expect(boton).toBeDisabled();
    expect(boton).toHaveAccessibleDescription(
      /2 turnos pagados que todavía se pueden cancelar.*no podés desvincular ni cambiar la cuenta/,
    );
    expect(screen.getByRole('button', { name: 'Cambiar de cuenta' })).toBeDisabled();
  });

  it('test_should_explain_given_switch_blocked_by_upcoming_appointments', async () => {
    renderCard(
      () => json({ ...VINCULADA, upcomingSplitAppointments: 1 }),
      '/profesional/cobros?vinculacion=turnos-pendientes',
    );

    expect(await screen.findByRole('status')).toHaveTextContent(/No cambiamos la cuenta/);
  });

  it('sin turnos con split, desvincular no avisa de deuda', async () => {
    const user = userEvent.setup();
    renderCard(() => json({ ...VINCULADA, upcomingSplitAppointments: 0 }));

    await user.click(await screen.findByRole('button', { name: 'Desvincular' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Los turnos ya pagados no cambian/)).toBeVisible();
  });

  it('al volver de MercadoPago muestra el resultado', async () => {
    renderCard(() => json(SIN_VINCULAR), '/profesional/cobros?vinculacion=en-uso');

    expect(
      await screen.findByText('Esa cuenta de MercadoPago ya está vinculada a otro profesional.'),
    ).toBeVisible();
  });

  it('si MercadoPago revocó el permiso, pide volver a vincular', async () => {
    renderCard(() => json({ ...VINCULADA, status: 'REVOCADA' }));

    expect(await screen.findByText('Sin permiso')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Volver a vincular' })).toBeDisabled();
  });

  it('si el entorno no tiene la vinculación habilitada, lo dice y no ofrece el botón', async () => {
    renderCard(() => json({ ...SIN_VINCULAR, available: false }));

    expect(await screen.findByText(/todavía no está habilitada/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Vincular MercadoPago' })).toBeNull();
  });
});
