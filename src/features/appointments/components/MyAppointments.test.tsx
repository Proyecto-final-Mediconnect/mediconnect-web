// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MyAppointments } from './MyAppointments';
import {
  CANCELLED,
  jsonResponse,
  LATER,
  mockApi,
  NOW,
  PAST,
  PRO_SESSION,
  renderWithRouter,
  UPCOMING,
} from '../testing/appointmentsMock';

function renderMyAppointments() {
  return renderWithRouter(<MyAppointments />);
}

function user() {
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

describe('MyAppointments (ENG-178)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('destaca el próximo turno, lista los demás próximos y agrupa la historia por mes', async () => {
    mockApi({ mine: () => jsonResponse([PAST, CANCELLED, LATER, UPCOMING]) });
    renderMyAppointments();

    const proximo = await screen.findByRole('region', { name: 'Próximo turno' });
    expect(within(proximo).getByText(/18 de agosto de 2026 · 10:00/)).toBeInTheDocument();

    const proximos = screen.getByRole('region', { name: 'Próximos' });
    expect(within(proximos).getAllByRole('listitem')).toHaveLength(1);

    // La historia va del más reciente al más viejo, un grupo por mes.
    const meses = screen
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent)
      .filter((t) => /2026/.test(t ?? ''));
    expect(meses).toEqual(['Agosto 2026', 'Julio 2026']);
  });

  it('cada turno muestra la contraparte, la hora y el estado', async () => {
    mockApi({ mine: () => jsonResponse([LATER, UPCOMING]) });
    renderMyAppointments();

    const proximos = await screen.findByRole('region', { name: 'Próximos' });
    expect(within(proximos).getByText('Ana Médica')).toBeInTheDocument();
    expect(within(proximos).getByText(/10:00 · 30 min/)).toBeInTheDocument();
    expect(within(proximos).getByText('Confirmado')).toBeInTheDocument();
  });

  // ENG-174: lo que se devolvió de un turno caído se ve sin abrirlo.
  it('un turno cancelado muestra en qué quedó su reembolso', async () => {
    mockApi({
      mine: () =>
        jsonResponse([
          UPCOMING,
          { ...CANCELLED, refundState: { amount: 7500, status: 'PROCESADO' } },
        ]),
    });
    renderMyAppointments();

    expect(await screen.findByText(/^Te devolvimos \$7\.500$/)).toHaveClass('text-brand-hover');
  });

  it('un reembolso pendiente o rechazado se ve con su color', async () => {
    mockApi({
      mine: () =>
        jsonResponse([
          UPCOMING,
          { ...CANCELLED, refundState: { amount: 7500, status: 'PENDIENTE' } },
          {
            ...CANCELLED,
            id: '77777777-7777-4777-8777-777777777777',
            refundState: { amount: 7500, status: 'RECHAZADO' },
          },
        ]),
    });
    renderMyAppointments();

    expect(await screen.findByText(/^Reembolso de \$7\.500 en curso$/)).toHaveClass(
      'text-tag-warm-ink',
    );
    expect(screen.getByText(/^Te devolvemos la plata por transferencia/)).toHaveClass(
      'text-tag-warm-ink',
    );
  });

  // El backend no le manda `refundState` al profesional: con el campo en `null`
  // o ausente, la fila se ve como siempre.
  it.each([
    ['null', { ...CANCELLED, refundState: null }],
    ['ausente', CANCELLED],
  ])('el profesional no ve nada de reembolso (refundState %s)', async (_, cancelado) => {
    mockApi({
      session: () => jsonResponse(PRO_SESSION),
      mine: () => jsonResponse([UPCOMING, cancelado]),
    });
    renderMyAppointments();

    expect((await screen.findAllByText(/Juan Paciente/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/reembolso|devolvimos/i)).not.toBeInTheDocument();
  });

  it('el profesional ve al paciente y busca por paciente', async () => {
    mockApi({ session: () => jsonResponse(PRO_SESSION) });
    renderMyAppointments();

    expect((await screen.findAllByText(/Juan Paciente/)).length).toBeGreaterThan(0);
    expect(screen.getByRole('searchbox', { name: 'Buscar por paciente' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /nuevo turno/i })).not.toBeInTheDocument();
  });

  it('cada turno abre su detalle', async () => {
    mockApi();
    renderMyAppointments();

    const links = await screen.findAllByRole('link', { name: 'Ver el turno con Ana Médica' });
    expect(links.map((l) => l.getAttribute('href'))).toEqual(
      expect.arrayContaining([`/turnos/${UPCOMING.id}`, `/turnos/${PAST.id}`]),
    );
  });

  it('el turno sin pagar ofrece pagar', async () => {
    mockApi({ mine: () => jsonResponse([UPCOMING]) });
    renderMyAppointments();

    expect(await screen.findByRole('link', { name: 'Pagar' })).toHaveAttribute(
      'href',
      `/turnos/${UPCOMING.id}/pago`,
    );
  });

  it('busca por nombre y, sin resultados, ofrece limpiar los filtros', async () => {
    const u = user();
    mockApi();
    renderMyAppointments();

    await u.type(await screen.findByRole('searchbox'), 'zzz');

    expect(screen.getByText('No hay turnos con esos filtros')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByRole('region', { name: 'Próximo turno' })).toBeInTheDocument();
  });

  it('filtra por estado', async () => {
    const u = user();
    mockApi({ mine: () => jsonResponse([PAST, UPCOMING]) });
    renderMyAppointments();

    await u.click(await screen.findByRole('button', { name: /^Estado:/ }));
    await u.click(screen.getByRole('option', { name: 'Completados' }));

    expect(screen.queryByRole('region', { name: 'Próximo turno' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Agosto 2026' })).toBeInTheDocument();
  });

  it('elegir fechas abre un calendario: primer y último día, sin rangos al revés (ENG-294)', async () => {
    const u = user();
    mockApi({ mine: () => jsonResponse([PAST, UPCOMING]) });
    renderMyAppointments();

    await u.click(await screen.findByRole('button', { name: 'Fecha: Cualquier fecha' }));
    // Pocos atajos y la opción de elegir fechas.
    expect(screen.getAllByRole('button', { pressed: false }).map((b) => b.textContent)).toEqual([
      'Hoy',
      'Esta semana',
      'Este mes',
      'Elegir fechas…',
    ]);
    await u.click(screen.getByRole('button', { name: 'Elegir fechas…' }));
    expect(screen.getByRole('grid', { name: 'agosto de 2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled();

    // Un día anterior al primero pasa a ser el primero: no se arma al revés.
    await u.click(screen.getByRole('button', { name: /^martes,? 18 de agosto/ }));
    await u.click(screen.getByRole('button', { name: /^domingo,? 9 de agosto/ }));
    expect(screen.getByText('Ahora tocá el último día, o aplicá solo este.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: /^martes,? 11 de agosto/ }));
    expect(screen.getByText('9 ago – 11 ago')).toBeInTheDocument();

    await u.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(screen.getByRole('button', { name: 'Fecha: 9 ago – 11 ago' })).toBeInTheDocument();
    // Queda el turno del 10/8 y se va el del 18/8.
    expect(screen.queryByRole('region', { name: 'Próximo turno' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Limpiar' })).toBeInTheDocument();
  });

  it('ordena la historia de más antiguos a más recientes (ENG-294)', async () => {
    const u = user();
    mockApi({ mine: () => jsonResponse([PAST, UPCOMING]) });
    renderMyAppointments();

    await u.click(await screen.findByRole('button', { name: 'Orden: Más recientes primero' }));
    await u.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByRole('button', { name: 'Orden: Más antiguos primero' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Limpiar' })).toBeInTheDocument();
  });

  it('cancelar pide confirmación en un modal y después manda el PATCH', async () => {
    const u = user();
    const fetchMock = mockApi({ mine: () => jsonResponse([UPCOMING]) });
    renderMyAppointments();

    await u.click(await screen.findByRole('button', { name: /cancelar turno/i }));
    const modal = screen.getByRole('dialog', { name: '¿Cancelar el turno?' });
    expect(within(modal).getByText(/18 de agosto de 2026 a las 10:00/)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
      ),
    ).toBe(false);

    await u.click(within(modal).getByRole('button', { name: 'Sí, cancelar el turno' }));
    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(
        ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
      );
      expect(String(patch?.[0])).toContain(`/appointments/${UPCOMING.id}/cancel`);
    });
  });

  it('"Mantener el turno" cierra el modal sin cancelar', async () => {
    const u = user();
    const fetchMock = mockApi({ mine: () => jsonResponse([UPCOMING]) });
    renderMyAppointments();

    await u.click(await screen.findByRole('button', { name: /cancelar turno/i }));
    await u.click(screen.getByRole('button', { name: 'Mantener el turno' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([, init]) => (init as RequestInit | undefined)?.method === 'PATCH',
      ),
    ).toBe(false);
  });

  it('el profesional no cancela el turno de su paciente', async () => {
    mockApi({ session: () => jsonResponse(PRO_SESSION), mine: () => jsonResponse([UPCOMING]) });
    renderMyAppointments();

    await screen.findByRole('region', { name: 'Próximo turno' });
    expect(screen.queryByRole('button', { name: /cancelar/i })).not.toBeInTheDocument();
  });

  it('sin turnos lo dice y ofrece buscar un profesional', async () => {
    mockApi({ mine: () => jsonResponse([]) });
    renderMyAppointments();

    expect(await screen.findByText('Todavía no tenés turnos')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Buscar profesional' })).toHaveAttribute(
      'href',
      '/buscar',
    );
  });

  it('si la lista falla muestra el mensaje del backend (un 4xx no se reintenta)', async () => {
    mockApi({
      mine: () => jsonResponse({ statusCode: 403, message: 'No tenés permiso.' }, 403),
    });
    renderMyAppointments();

    expect(await screen.findByRole('alert')).toHaveTextContent('No tenés permiso.');
  });

  describe('en pantalla ancha', () => {
    beforeEach(() => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn().mockImplementation((query: string) => ({
          matches: true,
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })),
      );
    });

    afterEach(() => vi.unstubAllGlobals());

    it('tocar un turno abre su detalle en un panel lateral, que se cierra con la ✕', async () => {
      const u = user();
      mockApi({ mine: () => jsonResponse([PAST, UPCOMING]) });
      renderWithRouter(<MyAppointments />, '/mis-turnos', '/mis-turnos');

      const fila = (
        await screen.findAllByRole('link', { name: 'Ver el turno con Ana Médica' })
      ).find((l) => l.getAttribute('href') === `/mis-turnos?turno=${PAST.id}`);
      await u.click(fila!);

      const panel = await screen.findByRole('dialog', { name: 'Detalle del turno' });
      expect(within(panel).getByText('Tuviste la consulta')).toBeInTheDocument();

      await u.click(within(panel).getByRole('button', { name: 'Cerrar' }));
      expect(screen.queryByRole('dialog', { name: 'Detalle del turno' })).not.toBeInTheDocument();
    });

    it('sin un turno elegido no abre nada: la lista ocupa todo', async () => {
      mockApi({ mine: () => jsonResponse([PAST, UPCOMING]) });
      renderWithRouter(<MyAppointments />, '/mis-turnos', '/mis-turnos');

      await screen.findByRole('region', { name: 'Próximo turno' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('reembolso al cancelar (ENG-171, ENG-65)', () => {
    const PROFILE = {
      id: UPCOMING.professional.id,
      firstName: 'Ana',
      lastName: 'Médica',
      photoUrl: null,
      bio: null,
      specialties: [],
      education: [],
      price: 15000,
      currency: 'ARS',
      cancellationPolicy: { hoursFullRefund: 24, hoursPartialRefund: 6, partialRefundPercent: 50 },
    };
    /** Pagado, mañana a las 10:00: faltan 26 h. */
    const PAID = { ...UPCOMING, status: 'CONFIRMADO' };

    async function abrirModal(
      extra: Parameters<typeof mockApi>[0] = {},
      turnos: unknown[] = [PAID],
    ) {
      const u = user();
      mockApi({ mine: () => jsonResponse(turnos), profile: () => jsonResponse(PROFILE), ...extra });
      renderMyAppointments();
      await u.click(await screen.findByRole('button', { name: /cancelar turno/i }));
      return u;
    }

    it('sin la cotización no calcula nada en el cliente: muestra la política (ENG-229)', async () => {
      await abrirModal();

      expect(await screen.findByText(/No pudimos calcular la devolución ahora/)).toHaveTextContent(
        /Se aplica la política del profesional/,
      );
      expect(screen.queryByText(/te corresponde/)).not.toBeInTheDocument();
    });

    it('con la cotización del backend usa la política guardada en el turno', async () => {
      await abrirModal({ quote: () => jsonResponse({ percent: 30, amount: 4500, status: null }) });

      expect(await screen.findByText(/te corresponde el 30 %/)).toHaveTextContent(
        /4\.500.*Te lo devolvemos por MercadoPago/,
      );
    });

    it('si la cotización falla por otra cosa, no afirma si la devolución es automática', async () => {
      await abrirModal({ quote: () => jsonResponse({}, 500) });

      const aviso = await screen.findByText(/No pudimos calcular la devolución ahora/);
      expect(aviso).toHaveTextContent(
        /Se aplica la política del profesional: Si cancelás con 24 horas o más/,
      );
      expect(screen.queryByText(/se gestiona aparte/)).not.toBeInTheDocument();
      expect(screen.queryByText(/te corresponde/)).not.toBeInTheDocument();
    });

    it('si la cotización falla y no hay política, sólo dice que no se pudo calcular', async () => {
      await abrirModal({
        quote: () => jsonResponse({}, 503),
        profile: () => jsonResponse({}, 404),
      });

      expect(
        await screen.findByText('No pudimos calcular la devolución ahora.'),
      ).toBeInTheDocument();
    });

    it('un turno sin pagar no habla de devolución', async () => {
      await abrirModal({}, [UPCOMING]);

      expect(screen.getByRole('dialog')).not.toHaveTextContent(/devolución/);
    });

    it('después de cancelar dice cómo salió la devolución, hasta que se cierra', async () => {
      const u = await abrirModal({
        quote: () => jsonResponse({ percent: 100, amount: 15000, status: null }),
        cancel: () =>
          jsonResponse({
            ...PAID,
            status: 'CANCELADO',
            refund: {
              percent: 100,
              amount: 15000,
              status: 'PROCESADO',
              paymentMethod: 'account_money',
            },
          }),
      });

      await u.click(screen.getByRole('button', { name: 'Sí, cancelar el turno' }));

      const aviso = await screen.findByRole('status');
      expect(aviso).toHaveTextContent(/Te devolvimos .*15\.000/);
      expect(aviso).toHaveTextContent('Devolución total');
      expect(aviso).toHaveTextContent('Está en tu cuenta de MercadoPago');
      await u.click(screen.getByRole('button', { name: 'Cerrar aviso' }));
      expect(screen.queryByText('Devolución total')).not.toBeInTheDocument();
    });
  });
});
