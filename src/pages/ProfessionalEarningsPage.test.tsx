// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ProfessionalEarningsPage } from './ProfessionalEarningsPage';

const NOW = new Date('2026-11-20T15:00:00Z');
const SESION = {
  id: 'p1',
  email: 'pro@test.com',
  role: 'PROFESIONAL',
  firstName: 'Ana',
  lastName: 'García',
};

const COBROS = {
  from: '2026-11-01',
  to: '2026-11-30',
  currency: 'ARS',
  totals: {
    cobrado: 36000,
    reembolsado: 9000,
    comision: 2700,
    costoMercadoPago: 1620,
    deudaRecuperada: 0,
    neto: 22680,
    pendiente: 0,
    aLiberar: 15120,
    liberado: 7560,
    turnos: 2,
  },
  rows: [
    {
      appointmentId: 't1',
      paidAt: '2026-11-10T13:00:00Z',
      date: '2026-11-12',
      startTime: '10:00',
      patient: 'Julián Sosa',
      amount: 18000,
      refunded: 9000,
      refundPending: 0,
      commissionPercent: 10,
      commission: 900,
      mercadopagoFee: 540,
      debtRecovered: 0,
      net: 7560,
      state: 'REEMBOLSO_PARCIAL',
      refundPercent: 50,
      releaseAt: '2026-11-15T13:00:00Z',
      release: 'LIBERADO',
    },
    {
      appointmentId: 't2',
      paidAt: '2026-11-11T13:00:00Z',
      date: '2026-11-13',
      startTime: '11:00',
      patient: 'Marina Quiroga',
      amount: 18000,
      refunded: 0,
      refundPending: 0,
      commissionPercent: 10,
      commission: 1800,
      mercadopagoFee: 1080,
      debtRecovered: 0,
      net: 15120,
      state: 'COBRADO',
      refundPercent: null,
      releaseAt: '2026-11-25T13:00:00Z',
      release: 'A_LIBERAR',
    },
  ],
  pagina: 1,
  hayMas: false,
  pacientes: ['Julián Sosa', 'Marina Quiroga'],
};

const pedidos = () => vi.mocked(globalThis.fetch).mock.calls.map(([u]) => String(u));

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderPage(cobros: (url: string) => Response, deudas?: unknown) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = String(input);
    if (url.includes('/me/debts') && deudas) return Promise.resolve(json(deudas));
    if (url.includes('/earnings')) return Promise.resolve(cobros(url));
    if (url.endsWith('/me') && !url.includes('/appointments')) return Promise.resolve(json(SESION));
    if (url.includes('/notifications'))
      return Promise.resolve(json({ unreadCount: 0, notifications: [] }));
    // El shell pide otras listas (turnos, conversaciones): vacías.
    return Promise.resolve(json([]));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ProfessionalEarningsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  cleanup();
});

/** Elige una opción de un filtro desplegable (ENG-294). */
async function elegir(user: ReturnType<typeof userEvent.setup>, filtro: string, opcion: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(`^${filtro}:`) }));
  await user.click(screen.getByRole('option', { name: opcion }));
}

describe('ProfessionalEarningsPage (ENG-194)', () => {
  it('muestra los totales del mes y los cobros por turno, con el reembolso parcial', async () => {
    renderPage(() => json(COBROS));

    expect(await screen.findByRole('cell', { name: 'Julián Sosa' })).toBeVisible();
    expect(screen.getByText('Reembolsado 50 %')).toBeVisible();
    expect(screen.getByText('Cobrado', { selector: 'span' })).toBeVisible();
    // ENG-213: neto, comisión y costos, y cuánto falta liberar.
    expect(screen.getByText(/22\.680/)).toBeVisible();
    expect(screen.getByText(/MediConnect \$\s?2\.700/)).toBeVisible();
    expect(screen.getByText(/15\.120.* pendiente de liberación/)).toBeVisible();
    // ENG-281: queda claro que lo libera MercadoPago, no el profesional.
    expect(screen.getByText(/MercadoPago libera el dinero pendiente solo/)).toHaveTextContent(
      'No tenés que hacer nada',
    );
    const fetches = vi.mocked(globalThis.fetch).mock.calls.map(([u]) => String(u));
    expect(fetches.some((u) => u.includes('from=2026-11-01&to=2026-11-30'))).toBe(true);
  });

  it('test_should_show_commission_fee_and_release_per_row_given_conciliation', async () => {
    renderPage(() => json(COBROS));

    const fila = (await screen.findByRole('cell', { name: 'Marina Quiroga' })).closest('tr')!;
    expect(within(fila).getByText(/1\.800/)).toBeVisible();
    expect(within(fila).getByText('10 %')).toBeVisible();
    expect(within(fila).getByText(/1\.080/)).toBeVisible();
    expect(within(fila).getByText(/15\.120/)).toBeVisible();
    expect(within(fila).getByText(/MercadoPago lo libera el 25\/11/)).toBeVisible();
    const otra = screen.getByRole('cell', { name: 'Julián Sosa' }).closest('tr')!;
    expect(within(otra).getByText('Disponible')).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'Cargo de MercadoPago' })).toBeVisible();
    expect(screen.getByText(/lo que cobra MercadoPago por procesar el pago/)).toBeVisible();
  });

  it('test_should_label_missing_commission_and_fee_given_pre_commission_payment', async () => {
    const viejo = {
      ...COBROS,
      rows: [
        { ...COBROS.rows[1], commission: null, commissionPercent: null, mercadopagoFee: null },
      ],
    };
    renderPage(() => json(viejo));

    const fila = (await screen.findByRole('cell', { name: 'Marina Quiroga' })).closest('tr')!;
    expect(within(fila).getByText('Sin comisión')).toHaveAttribute(
      'title',
      'Pago anterior a la comisión de MediConnect',
    );
    expect(within(fila).getByText('Sin informar')).toBeVisible();
  });

  it('test_should_show_chargeback_status_given_charged_back_payment', async () => {
    const conContracargo = {
      ...COBROS,
      totals: { ...COBROS.totals, contracargos: 18000 },
      rows: [
        {
          ...COBROS.rows[1],
          state: 'CONTRACARGO',
          chargedBack: 18000,
          commission: 0,
          mercadopagoFee: 0,
          net: 0,
        },
      ],
    };
    renderPage(() => json(conContracargo));

    const fila = (await screen.findByRole('cell', { name: 'Marina Quiroga' })).closest('tr')!;
    expect(within(fila).getByText('Contracargo')).toHaveClass('text-danger');
    expect(within(fila).getByText(/desconoció el pago ante su banco/)).toBeVisible();
    expect(within(fila).getByText(/^\$\s?18\.000$/)).toHaveClass('line-through');
    expect(screen.getByText(/en contracargos/)).toBeVisible();
  });

  it('test_should_warn_about_debt_and_delist_date_given_open_debt', async () => {
    renderPage(() => json(COBROS), {
      totalBalance: 4500,
      nextDelistAt: '2026-12-05T03:00:00Z',
      delisted: false,
      recoveryCapPercent: 50,
      debts: [],
    });

    const aviso = await screen.findByRole('status', { name: 'Saldo con MediConnect' });
    expect(aviso).toHaveTextContent(/4\.500/);
    expect(aviso).toHaveTextContent(
      'Lo vamos descontando de tus próximos cobros, hasta el 50 % de cada uno',
    );
    expect(aviso).toHaveTextContent(/antes del 0?5\/12/);
  });

  it('test_should_alert_delisted_given_overdue_debt', async () => {
    renderPage(() => json(COBROS), {
      totalBalance: 4500,
      nextDelistAt: '2026-11-15T03:00:00Z',
      delisted: true,
      recoveryCapPercent: 50,
      debts: [],
    });

    expect(await screen.findByRole('alert', { name: 'Saldo con MediConnect' })).toHaveTextContent(
      'Tu perfil no aparece en el catálogo hasta que se salde.',
    );
  });

  it('test_should_not_warn_given_no_debt', async () => {
    renderPage(() => json(COBROS), {
      totalBalance: 0,
      nextDelistAt: null,
      delisted: false,
      recoveryCapPercent: 50,
      debts: [],
    });
    await screen.findByRole('cell', { name: 'Julián Sosa' });

    expect(screen.queryByLabelText('Saldo con MediConnect')).not.toBeInTheDocument();
  });

  it('cambiar de mes pide el período nuevo', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage(() => json(COBROS));
    await screen.findByRole('cell', { name: 'Julián Sosa' });

    await user.click(screen.getByRole('button', { name: 'Mes anterior' }));

    expect(await screen.findByText('Octubre de 2026')).toBeVisible();
    const fetches = vi.mocked(globalThis.fetch).mock.calls.map(([u]) => String(u));
    expect(fetches.some((u) => u.includes('from=2026-10-01&to=2026-10-31'))).toBe(true);
    // No se puede ir a un mes que todavía no empezó.
    await user.click(screen.getByRole('button', { name: 'Mes siguiente' }));
    expect(screen.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled();
  });

  it('sin cobros, lo dice con el mes', async () => {
    renderPage(() =>
      json({
        ...COBROS,
        rows: [],
        totals: { cobrado: 0, reembolsado: 0, neto: 0, pendiente: 0, turnos: 0 },
      }),
    );

    expect(await screen.findByText('No tuviste cobros en noviembre de 2026')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Exportar a Excel' })).toBeDisabled();
  });

  it('filtra por estado y por paciente', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage(() => json(COBROS));
    await screen.findByRole('cell', { name: 'Julián Sosa' });

    await elegir(user, 'Estado', 'Reembolsado en parte');
    await elegir(user, 'Paciente', 'Julián Sosa');

    await vi.waitFor(() =>
      expect(
        pedidos().some(
          (u) => u.includes('estado=REEMBOLSO_PARCIAL') && u.includes('paciente=Juli%C3%A1n+Sosa'),
        ),
      ).toBe(true),
    );
    expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeVisible();
  });

  it('elige otros períodos: este año y un rango a mano', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage(() => json(COBROS));
    await screen.findByRole('cell', { name: 'Julián Sosa' });

    await user.click(screen.getByRole('button', { name: /^Período:/ }));
    await user.click(screen.getByRole('button', { name: 'Este año' }));
    await vi.waitFor(() =>
      expect(pedidos().some((u) => u.includes('from=2026-01-01&to=2026-11-20'))).toBe(true),
    );

    // Rango a mano en el calendario: primer y último día.
    await user.click(screen.getByRole('button', { name: /^Período:/ }));
    await user.click(screen.getByRole('button', { name: 'Elegir fechas…' }));
    await user.click(screen.getByRole('button', { name: /\s3 de noviembre de 2026$/ }));
    await user.click(screen.getByRole('button', { name: /\s10 de noviembre de 2026$/ }));
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    await vi.waitFor(() =>
      expect(pedidos().some((u) => u.includes('from=2026-11-03&to=2026-11-10'))).toBe(true),
    );
    expect(screen.getByRole('button', { name: 'Período: 3 nov – 10 nov' })).toBeVisible();
  });

  it('con filtros y sin resultados lo dice así', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage((url) =>
      url.includes('estado=')
        ? json({
            ...COBROS,
            rows: [],
            totals: { cobrado: 0, reembolsado: 0, neto: 0, pendiente: 0, turnos: 0 },
          })
        : json(COBROS),
    );
    await screen.findByRole('cell', { name: 'Julián Sosa' });

    await elegir(user, 'Estado', 'Reembolsado');

    expect(await screen.findByText('Ningún cobro coincide con los filtros')).toBeVisible();
  });

  it('si falla, muestra el error y deja reintentar', async () => {
    renderPage(() => json({ message: 'Se cayó.' }, 500));

    const alerta = await screen.findByRole('alert');
    expect(within(alerta).getByRole('button', { name: 'Reintentar' })).toBeVisible();
  });

  it('exportar baja el Excel del período con los mismos filtros', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const crear = vi.fn(() => 'blob:xlsx');
    Object.assign(URL, { createObjectURL: crear, revokeObjectURL: vi.fn() });
    let descarga = '';
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      descarga = this.download;
    });
    renderPage((url) =>
      url.includes('/export')
        ? new Response(new Uint8Array([0x50, 0x4b]), {
            headers: {
              'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            },
          })
        : json(COBROS),
    );
    await screen.findByRole('cell', { name: 'Julián Sosa' });

    await elegir(user, 'Estado', 'Reembolsado en parte');
    await user.click(screen.getByRole('button', { name: 'Exportar a Excel' }));

    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(
      pedidos().some(
        (u) =>
          u.includes('/professionals/me/earnings/export?from=2026-11-01&to=2026-11-30') &&
          u.includes('estado=REEMBOLSO_PARCIAL'),
      ),
    ).toBe(true);
    expect(crear).toHaveBeenCalled();
    expect(descarga).toBe('mis-cobros-2026-11-01-a-2026-11-30.xlsx');
  });
});
