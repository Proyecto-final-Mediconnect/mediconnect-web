// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminEarningsPage } from './AdminEarningsPage';
import { nextSort, sortEarnings } from '../features/admin/lib/earnings';

const NOW = new Date('2026-12-08T15:00:00Z');
const SESION = {
  id: 'a1',
  email: 'admin@test.com',
  role: 'ADMINISTRADOR',
  firstName: null,
  lastName: null,
};

const cero = {
  turnos: 0,
  cobrado: 0,
  reembolsado: 0,
  comision: 0,
  costoMercadoPago: 0,
  deudaRecuperada: 0,
  neto: 0,
  pendiente: 0,
  aLiberar: 0,
  liberado: 0,
  saldoAdeudado: 0,
};

const ANA = {
  ...cero,
  professionalId: '22222222-2222-4222-8222-222222222222',
  name: 'Ana García',
  turnos: 2,
  cobrado: 36000,
  reembolsado: 9000,
  comision: 2700,
  costoMercadoPago: 1620,
  neto: 22680,
  aLiberar: 15120,
  liberado: 7560,
};
const BRUNO = {
  ...cero,
  professionalId: '33333333-3333-4333-8333-333333333333',
  name: 'Bruno Paz',
  turnos: 1,
  cobrado: 12000,
  comision: 1800,
  costoMercadoPago: 720,
  neto: 9480,
};
const CARLA = {
  ...cero,
  professionalId: '44444444-4444-4444-8444-444444444444',
  name: 'Carla Ruiz',
  saldoAdeudado: 4500,
};

const RECAUDACION = {
  from: '2026-12-01',
  to: '2026-12-31',
  currency: 'ARS',
  rows: [ANA, BRUNO, CARLA],
  totals: {
    ...cero,
    turnos: 3,
    cobrado: 48000,
    reembolsado: 9000,
    comision: 4500,
    costoMercadoPago: 2340,
    neto: 32160,
    aLiberar: 15120,
    liberado: 7560,
    saldoAdeudado: 4500,
    profesionales: 3,
  },
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderPage(
  respuesta: (url: string) => Response = () => json(RECAUDACION),
  diferencias: () => Response = () => json([]),
) {
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = String(input);
    if (url.includes('/admin/earnings')) return Promise.resolve(respuesta(url));
    if (url.includes('/admin/reconciliation-issues')) return Promise.resolve(diferencias());
    if (url.includes('/notifications/me')) {
      return Promise.resolve(json({ unreadCount: 0, notifications: [] }));
    }
    return Promise.resolve(json(SESION));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/admin/recaudacion']}>
        <AdminEarningsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return spy;
}

const nombres = () =>
  within(screen.getByRole('table', { name: 'Recaudación por profesional' }))
    .getAllByRole('link')
    .map((l) => l.textContent);

/** ENG-251 — recaudación por profesional para el administrador. */
describe('Recaudación', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    cleanup();
  });

  it('muestra una fila por profesional con link a su detalle y los totales al pie', async () => {
    const spy = renderPage();

    const ana = await screen.findByRole('link', { name: 'Ana García' });
    expect(ana).toHaveAttribute('href', `/admin/profesionales/${ANA.professionalId}`);
    const fila = ana.closest('tr')!;
    expect(within(fila).getByText(/36\.000/)).toBeVisible();
    expect(within(fila).getByText(/2\.700/)).toBeVisible();
    expect(within(fila).getByText(/22\.680/)).toBeVisible();
    // Quien debe y no cobró aparece igual, con su saldo marcado.
    const carla = screen.getByRole('link', { name: 'Carla Ruiz' }).closest('tr')!;
    expect(within(carla).getByText(/4\.500/)).toBeVisible();
    const pie = screen.getByRole('rowheader', { name: 'Total' }).closest('tr')!;
    expect(within(pie).getByText(/48\.000/)).toBeVisible();
    expect(screen.getByRole('group', { name: 'Comisión MediConnect' })).toHaveTextContent(
      /Comisión MediConnect\$\s?4\.500/,
    );
    expect(
      spy.mock.calls.some(([u]) =>
        String(u).includes('/admin/earnings?from=2026-12-01&to=2026-12-31'),
      ),
    ).toBe(true);
  });

  it('ordena por cobrado de mayor a menor y se puede ordenar por otra columna', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await screen.findByRole('link', { name: 'Ana García' });

    expect(nombres()).toEqual(['Ana García', 'Bruno Paz', 'Carla Ruiz']);
    await user.click(screen.getByRole('button', { name: /Saldo adeudado/ }));
    expect(nombres()[0]).toBe('Carla Ruiz');
    expect(screen.getByRole('columnheader', { name: /Saldo adeudado/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    await user.click(screen.getByRole('button', { name: /Profesional/ }));
    expect(nombres()).toEqual(['Ana García', 'Bruno Paz', 'Carla Ruiz']);
  });

  it('cambiar de mes pide el período nuevo', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const spy = renderPage();
    await screen.findByRole('link', { name: 'Ana García' });

    await user.click(screen.getByRole('button', { name: 'Mes anterior' }));

    expect(await screen.findByText('Noviembre de 2026')).toBeVisible();
    expect(spy.mock.calls.some(([u]) => String(u).includes('from=2026-11-01&to=2026-11-30'))).toBe(
      true,
    );
  });

  it('sin cobros, lo dice con el mes y no deja exportar', async () => {
    renderPage(() =>
      json({
        ...RECAUDACION,
        rows: [],
        totals: { ...RECAUDACION.totals, ...cero, profesionales: 0 },
      }),
    );

    expect(await screen.findByText('No hay cobros en diciembre de 2026')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Exportar a Excel' })).toBeDisabled();
  });

  it('si falla, muestra el error y deja reintentar', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let intentos = 0;
    renderPage(() => {
      intentos += 1;
      return intentos === 1 ? json({ message: 'Se cortó la conexión.' }, 500) : json(RECAUDACION);
    });

    const alerta = await screen.findByRole('alert');
    await user.click(within(alerta).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('link', { name: 'Ana García' })).toBeVisible();
  });
});

const DIFERENCIA_MONTO = {
  id: 'i-1',
  field: 'amount',
  expected: '15000.00',
  actual: '14000.00',
  detectedAt: '2026-12-08T09:15:00.000Z',
  payment: { id: 'pay-1', mercadopagoPaymentId: '123456789', model: 'CENTRALIZADO' },
  appointment: { id: 'apt-1', scheduledAt: '2026-12-07T13:00:00.000Z' },
  professional: { id: ANA.professionalId, firstName: 'Ana', lastName: 'García' },
};

const DIFERENCIA_ESTADO = {
  ...DIFERENCIA_MONTO,
  id: 'i-2',
  field: 'status',
  expected: 'APROBADO',
  actual: 'charged_back',
  payment: { id: 'pay-2', mercadopagoPaymentId: '987654321', model: 'SPLIT' },
  professional: { id: BRUNO.professionalId, firstName: 'Bruno', lastName: 'Paz' },
};

/** ENG-254 — diferencias con MercadoPago al pie de la recaudación. */
describe('Diferencias con MercadoPago', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    cleanup();
  });

  it('muestra cada diferencia abierta con el pago, el profesional, el campo y los dos valores', async () => {
    renderPage(undefined, () => json([DIFERENCIA_MONTO, DIFERENCIA_ESTADO]));

    const tabla = await screen.findByRole('table', { name: 'Diferencias con MercadoPago' });
    const encabezados = within(tabla)
      .getAllByRole('columnheader')
      .map((c) => c.textContent);
    expect(encabezados).toEqual([
      'Pago / turno',
      'Profesional',
      'Campo',
      'Esperado',
      'Real',
      'Detectada',
    ]);

    const monto = within(tabla).getByText('MP 123456789').closest('tr')!;
    expect(within(monto).getByText('Turno del 7 de diciembre · 10:00')).toBeVisible();
    expect(within(monto).getByRole('link', { name: 'Ana García' })).toHaveAttribute(
      'href',
      `/admin/profesionales/${ANA.professionalId}`,
    );
    expect(within(monto).getByText('Monto cobrado')).toBeVisible();
    expect(within(monto).getByText(/\$\s?15\.000/)).toBeVisible();
    expect(within(monto).getByText(/\$\s?14\.000/)).toBeVisible();
    expect(within(monto).getByText('8 de diciembre · 06:15')).toBeVisible();

    const estado = within(tabla)
      .getByText(/MP 987654321/)
      .closest('tr')!;
    expect(within(estado).getByText('Cobro directo al profesional')).toBeVisible();
    expect(within(estado).getByText('Aprobado')).toBeVisible();
    expect(within(estado).getByText('Contracargo')).toBeVisible();
  });

  it('sin diferencias lo dice', async () => {
    renderPage();

    expect(await screen.findByText('No hay diferencias con MercadoPago')).toBeVisible();
    expect(screen.queryByRole('table', { name: 'Diferencias con MercadoPago' })).toBeNull();
  });

  it('si falla, muestra el error sin tapar la recaudación y deja reintentar', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let intentos = 0;
    renderPage(undefined, () => {
      intentos += 1;
      return intentos === 1
        ? json({ message: 'No pudimos cargar las diferencias.' }, 500)
        : json([DIFERENCIA_MONTO]);
    });

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('No pudimos cargar las diferencias.');
    expect(await screen.findByRole('link', { name: 'Ana García' })).toBeVisible();

    await user.click(within(alerta).getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('MP 123456789')).toBeVisible();
  });
});

describe('orden de la recaudación', () => {
  it('la misma columna invierte el sentido; una nueva arranca de mayor a menor', () => {
    expect(nextSort({ column: 'cobrado', direction: 'desc' }, 'cobrado')).toEqual({
      column: 'cobrado',
      direction: 'asc',
    });
    expect(nextSort({ column: 'cobrado', direction: 'desc' }, 'neto').direction).toBe('desc');
    expect(nextSort({ column: 'cobrado', direction: 'desc' }, 'name').direction).toBe('asc');
  });

  it('desempata por nombre', () => {
    const filas = sortEarnings([BRUNO, { ...ANA, cobrado: 12000 }], {
      column: 'cobrado',
      direction: 'desc',
    });
    expect(filas.map((f) => f.name)).toEqual(['Ana García', 'Bruno Paz']);
  });
});
