// @vitest-environment jsdom
import { withDeadlines } from '../../appointments/testing/withDeadlines';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Checkout, HANDHELD_QUERY, type CheckoutNotice } from './Checkout';
import { QR_INSTRUCTIONS } from './PaymentWaiting';
import type { Appointment } from '../../appointments/types/appointment';

const PATIENT_ID = '11111111-1111-4111-8111-111111111111';

/** Lunes 17/08/2026, 08:00 locales. */
const NOW = new Date('2026-08-17T11:00:00Z');

function turno(overrides: Partial<Appointment> = {}): Appointment {
  return withDeadlines({
    id: 'a1',
    scheduledAt: '2026-08-20T13:00:00Z',
    date: '2026-08-20',
    startTime: '10:00',
    durationMinutes: 30,
    price: 12000,
    currency: 'ARS',
    status: 'RESERVADO_SIN_PAGAR',
    professional: { id: 'p1', firstName: 'Ana', lastName: 'Médica' },
    patient: { id: PATIENT_ID, firstName: 'Juan', lastName: 'Paciente' },
    ...overrides,
  });
}

const SESION = {
  id: PATIENT_ID,
  email: 'paciente@test.com',
  role: 'PACIENTE',
  firstName: 'Juan',
  lastName: 'Paciente',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const LINK = {
  appointmentId: 'a1',
  checkoutUrl: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=123',
  sandbox: true,
  amount: 12000,
  currency: 'ARS',
  status: 'PENDIENTE',
};

/** Una pestaña abierta con `window.open`, para ver adónde la mandan. */
function pestanaFalsa() {
  return { closed: false, location: { href: '' }, close: vi.fn() } as unknown as Window & {
    close: ReturnType<typeof vi.fn>;
  };
}

/**
 * Responde por URL y método: la sesión, el link (`POST`) y el estado del pago
 * (`GET`) son requests distintos. Sin `pestana`, el navegador "bloquea" la
 * pestaña nueva y se paga en la misma, como antes de ENG-199.
 */
function renderCheckout(
  appointment: Appointment,
  {
    pago = json(LINK),
    estado = json({
      appointmentId: 'a1',
      status: 'PENDIENTE',
      appointmentStatus: 'RESERVADO_SIN_PAGAR',
    }),
    aviso,
    pestana = null,
    onTerminado,
  }: {
    pago?: Response | (() => Response);
    estado?: Response | (() => Response);
    aviso?: CheckoutNotice;
    pestana?: Window | null;
    onTerminado?: () => void;
  } = {},
) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    if (!String(input).includes('/payment')) return Promise.resolve(json(SESION));
    if (init?.method === 'POST')
      return Promise.resolve(typeof pago === 'function' ? pago() : pago.clone());
    return Promise.resolve(typeof estado === 'function' ? estado() : estado.clone());
  });
  const redirigir = vi.fn();
  const abrirPestana = vi.fn(() => pestana);

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/turnos/a1/pago']}>
        <Routes>
          <Route
            path="/turnos/:id/pago"
            element={
              <Checkout
                appointment={appointment}
                aviso={aviso}
                redirigir={redirigir}
                abrirPestana={abrirPestana}
                onTerminado={onTerminado}
              />
            }
          />
          <Route path="/turnos/:id/confirmado" element={<h1>Turno confirmado</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { redirigir, abrirPestana };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  cleanup();
});

describe('Checkout (ENG-63)', () => {
  it('test_should_go_to_confirmation_given_payment_already_credited_on_reload', async () => {
    // Pagó con QR desde el celular, el aviso de MercadoPago no confirmó el turno
    // y recargó la página: el backend lo encuentra acreditado al consultar.
    renderCheckout(turno(), {
      estado: json({
        appointmentId: 'a1',
        status: 'APROBADO',
        appointmentStatus: 'CONFIRMADO',
      }),
    });

    expect(await screen.findByRole('heading', { name: 'Turno confirmado' })).toBeVisible();
  });

  it('muestra el importe del turno en el botón de pago', async () => {
    renderCheckout(turno());

    expect(await screen.findByRole('button', { name: /pagar \$\s?12\.000/i })).toBeVisible();
  });

  it('pagar abre MercadoPago en otra pestaña y esta se queda esperando (ENG-199)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const pestana = pestanaFalsa();
    const { redirigir, abrirPestana } = renderCheckout(turno(), { pestana });

    await user.click(screen.getByRole('button', { name: /^pagar \$/i }));

    // La pestaña se abre en el mismo click, antes de tener el link.
    expect(abrirPestana).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole('heading', {
        name: /completá el pago en la pestaña de mercadopago/i,
      }),
    ).toBeVisible();
    expect(pestana.location.href).toBe(LINK.checkoutUrl);
    expect(redirigir).not.toHaveBeenCalled();
    expect(localStorage.getItem('mediconnect:pago-en-pestana:a1')).not.toBeNull();
  });

  it('mientras espera, pasa sola a la confirmación cuando el webhook confirma el turno', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let confirmado = false;
    renderCheckout(turno(), {
      pestana: pestanaFalsa(),
      estado: () =>
        json({
          appointmentId: 'a1',
          status: confirmado ? 'APROBADO' : 'PENDIENTE',
          appointmentStatus: confirmado ? 'CONFIRMADO' : 'RESERVADO_SIN_PAGAR',
        }),
    });

    await user.click(screen.getByRole('button', { name: /^pagar \$/i }));
    await screen.findByRole('heading', { name: /completá el pago/i });

    confirmado = true;
    await vi.advanceTimersByTimeAsync(2_500);

    expect(await screen.findByRole('heading', { name: 'Turno confirmado' })).toBeVisible();
  });

  it('si no puede iniciar el pago, cierra la pestaña que abrió', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const pestana = pestanaFalsa();
    renderCheckout(turno(), { pestana, pago: json({ message: 'No disponible.' }, 503) });

    await user.click(screen.getByRole('button', { name: /^pagar \$/i }));

    await waitFor(() => expect(pestana.close).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: /reintentar el pago/i })).toBeEnabled();
  });

  it('con la pestaña bloqueada, pide el link y paga en esta pestaña', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { redirigir } = renderCheckout(turno());

    await user.click(screen.getByRole('button', { name: /^pagar \$/i }));

    await waitFor(() => expect(redirigir).toHaveBeenCalledWith(LINK.checkoutUrl));
    const pedido = vi
      .mocked(globalThis.fetch)
      .mock.calls.find(
        ([input, init]) => String(input).includes('/payment') && init?.method === 'POST',
      );
    expect(String(pedido?.[0])).toMatch(/\/appointments\/a1\/payment$/);
    expect(pedido?.[1]?.method).toBe('POST');
    // Mientras el navegador se va, no se puede pedir otro checkout.
    expect(screen.getByRole('button', { name: /abriendo mercadopago/i })).toBeDisabled();
  });

  it('si el backend no puede iniciar el pago, muestra su mensaje y deja reintentar', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { redirigir } = renderCheckout(turno(), {
      pago: json(
        { message: 'Los pagos no están disponibles en este momento. Probá de nuevo más tarde.' },
        503,
      ),
    });

    await user.click(screen.getByRole('button', { name: /^pagar \$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/no están disponibles/i);
    expect(screen.getByRole('button', { name: /reintentar el pago/i })).toBeEnabled();
    expect(redirigir).not.toHaveBeenCalled();
  });

  it('no pide datos de tarjeta: el PCI queda del lado de MercadoPago (ADR-013)', () => {
    renderCheckout(turno());

    // Ningún campo de entrada en toda la pantalla de pago.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
  });

  it('después de un rechazo lo dice y ofrece reintentar', async () => {
    renderCheckout(turno(), { aviso: 'RECHAZADO' });

    expect(await screen.findByRole('alert')).toHaveTextContent(/rechazó el pago/i);
    expect(screen.getByRole('button', { name: /reintentar el pago/i })).toBeVisible();
  });

  it('un turno ya confirmado no se vuelve a cobrar', () => {
    renderCheckout(turno({ status: 'CONFIRMADO' }));

    expect(screen.getByText(/ya está confirmado/i)).toBeVisible();
    expect(screen.queryByRole('button', { name: /pagar/i })).not.toBeInTheDocument();
  });

  it('un turno cancelado explica por qué no se puede pagar', () => {
    renderCheckout(turno({ status: 'CANCELADO' }));

    expect(screen.getByText(/está cancelado/i)).toBeVisible();
    expect(screen.queryByRole('button', { name: /pagar/i })).not.toBeInTheDocument();
  });
});

describe('Pagar con QR desde el celular (ENG-211)', () => {
  const QR = { name: /código qr para pagar/i };
  /** Reservado hace 14:57: a la retención le quedan 3 segundos. */
  const CASI_VENCIDO = new Date(NOW.getTime() - 15 * 60_000 + 3_000).toISOString();

  it('test_should_show_qr_given_pay_with_qr_selected', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { abrirPestana, redirigir } = renderCheckout(turno({ createdAt: NOW.toISOString() }));

    await user.click(screen.getByRole('button', { name: /pagar con qr desde el celular/i }));

    // El QR codifica el mismo link de Checkout Pro, sin abrir otra pestaña.
    const qr = await screen.findByRole('img', QR);
    expect(qr).toHaveAttribute('data-qr-value', LINK.checkoutUrl);
    expect(abrirPestana).not.toHaveBeenCalled();
    expect(redirigir).not.toHaveBeenCalled();
    expect(screen.getByText(QR_INSTRUCTIONS)).toBeVisible();
    // La cuenta regresiva de la retención y el link copiable como alternativa.
    expect(screen.getByText('15:00')).toBeVisible();
    expect(screen.getByRole('button', { name: /copiar el link/i })).toBeVisible();
    expect(screen.getByText(LINK.checkoutUrl)).toBeVisible();
  });

  it('test_should_confirm_given_payment_approved_while_showing_qr', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let confirmado = false;
    renderCheckout(turno({ createdAt: NOW.toISOString() }), {
      estado: () =>
        json({
          appointmentId: 'a1',
          status: confirmado ? 'APROBADO' : 'PENDIENTE',
          appointmentStatus: confirmado ? 'CONFIRMADO' : 'RESERVADO_SIN_PAGAR',
        }),
    });

    await user.click(screen.getByRole('button', { name: /pagar con qr/i }));
    await screen.findByRole('img', QR);

    confirmado = true;
    await vi.advanceTimersByTimeAsync(2_500);

    expect(await screen.findByRole('heading', { name: 'Turno confirmado' })).toBeVisible();
  });

  it('test_should_drop_summary_given_reservation_expired_while_waiting', async () => {
    // ENG-303: vencida la reserva seguía el cuadro «Qué estás pagando».
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let liberado = false;
    const onTerminado = vi.fn();
    renderCheckout(turno({ createdAt: NOW.toISOString() }), {
      estado: () =>
        json({
          appointmentId: 'a1',
          status: 'PENDIENTE',
          appointmentStatus: liberado ? 'LIBERADO' : 'RESERVADO_SIN_PAGAR',
        }),
      onTerminado,
    });

    await user.click(screen.getByRole('button', { name: /pagar con qr/i }));
    await screen.findByRole('img', QR);
    expect(screen.getByText('Qué estás pagando')).toBeVisible();

    liberado = true;
    await vi.advanceTimersByTimeAsync(2_500);

    expect(await screen.findByText(/se liberó porque no se pagó a tiempo/i)).toBeVisible();
    expect(screen.queryByText('Qué estás pagando')).not.toBeInTheDocument();
    expect(onTerminado).toHaveBeenCalled();
  });

  it('test_should_offer_new_qr_given_expired_hold', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let pedidos = 0;
    const { abrirPestana } = renderCheckout(turno({ createdAt: CASI_VENCIDO }), {
      // El backend decide si todavía se puede: vencida la retención, responde 409.
      pago: () =>
        ++pedidos === 1 ? json(LINK) : json({ message: 'La reserva de este turno venció.' }, 409),
    });

    await user.click(screen.getByRole('button', { name: /pagar con qr/i }));
    await screen.findByRole('img', QR);

    await vi.advanceTimersByTimeAsync(4_000);

    // El QR vence con la retención: se saca y se ofrece generar otro.
    expect(await screen.findByRole('heading', { name: /el qr venció/i })).toBeVisible();
    expect(screen.queryByRole('img', QR)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pagar en esta computadora/i })).toBeVisible();

    await user.click(screen.getByRole('button', { name: /generar otro qr/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/la reserva de este turno venció/i);
    expect(pedidos).toBe(2);
    expect(abrirPestana).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /generar otro qr/i })).toBeEnabled();
  });

  it('vencido, "Pagar en esta computadora" pide otro link y abre MercadoPago en otra pestaña', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const pestana = pestanaFalsa();
    const { abrirPestana } = renderCheckout(turno({ createdAt: CASI_VENCIDO }), { pestana });

    await user.click(screen.getByRole('button', { name: /pagar con qr/i }));
    await screen.findByRole('img', QR);
    await vi.advanceTimersByTimeAsync(4_000);

    await user.click(await screen.findByRole('button', { name: /pagar en esta computadora/i }));

    expect(abrirPestana).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole('heading', { name: /completá el pago en la pestaña/i }),
    ).toBeVisible();
  });

  it('si MercadoPago rechaza un intento, sigue mostrando el QR y ofrece otro QR o pagar en esta computadora', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let rechazado = false;
    renderCheckout(turno({ createdAt: NOW.toISOString() }), {
      estado: () =>
        json({
          appointmentId: 'a1',
          status: rechazado ? 'RECHAZADO' : 'PENDIENTE',
          appointmentStatus: 'RESERVADO_SIN_PAGAR',
        }),
    });

    await user.click(screen.getByRole('button', { name: /pagar con qr/i }));
    await screen.findByRole('img', QR);
    rechazado = true;
    await vi.advanceTimersByTimeAsync(2_500);

    // Desde el celular se puede reintentar con otro medio: el QR sigue vigente.
    expect(await screen.findByRole('alert')).toHaveTextContent(/rechazó/i);
    expect(screen.getByRole('img', QR)).toBeVisible();
    expect(screen.getByRole('button', { name: /generar otro qr/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /pagar en esta computadora/i })).toBeEnabled();
  });

  it('test_should_offer_retry_with_qr_given_first_qr_attempt_failed', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderCheckout(turno({ createdAt: NOW.toISOString() }), {
      pago: json({ message: 'No disponible.' }, 503),
    });

    await user.click(screen.getByRole('button', { name: /pagar con qr/i }));

    // Nunca hubo un QR: no hay "otro" que generar.
    expect(await screen.findByRole('alert')).toHaveTextContent('No disponible.');
    expect(screen.getByRole('button', { name: 'Reintentar con QR' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /generar otro qr/i })).not.toBeInTheDocument();
  });

  it('test_should_announce_copied_link_given_clipboard_succeeds', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderCheckout(turno({ createdAt: NOW.toISOString() }));

    await user.click(screen.getByRole('button', { name: /pagar con qr/i }));
    await screen.findByRole('img', QR);
    await user.click(screen.getByRole('button', { name: /copiar el link/i }));

    expect(await screen.findByRole('status')).toHaveTextContent('Link copiado.');
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    await expect(navigator.clipboard.readText()).resolves.toBe(LINK.checkoutUrl);
  });

  it('test_should_show_copy_error_given_clipboard_fails', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderCheckout(turno({ createdAt: NOW.toISOString() }));
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('NotAllowedError'));

    await user.click(screen.getByRole('button', { name: /pagar con qr/i }));
    await screen.findByRole('img', QR);
    await user.click(screen.getByRole('button', { name: /copiar el link/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(/no se pudo copiar el link/i);
    // El link sigue a la vista para copiarlo a mano.
    expect(screen.getByText(LINK.checkoutUrl)).toBeVisible();
  });

  it('en celular o tablet no ofrece el QR: no se puede escanear la propia pantalla', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query === HANDHELD_QUERY,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    try {
      renderCheckout(turno());

      expect(screen.getByRole('button', { name: /^pagar \$/i })).toBeVisible();
      expect(screen.queryByRole('button', { name: /qr/i })).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
