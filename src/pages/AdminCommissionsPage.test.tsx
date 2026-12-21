// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminCommissionsPage } from './AdminCommissionsPage';
import { PUBLIC_CONFIG_KEY } from '../shared/config/publicConfig';

const SESION = {
  id: 'a1',
  email: 'admin@test.com',
  role: 'ADMINISTRADOR',
  firstName: null,
  lastName: null,
};

const VIGENTE = {
  commissionFirstPercent: 10,
  commissionFollowupPercent: 5,
  debtRecoveryCapPercent: 50,
  debtDelistDays: 30,
  updatedAt: '2026-12-01T15:00:00.000Z',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

type Respuesta = (url: string, init?: RequestInit) => Response;

function renderPage({
  get = () => json(VIGENTE),
  patch = (_url, init) =>
    json({ ...VIGENTE, ...JSON.parse(String(init?.body)), updatedAt: '2026-12-08T15:00:00.000Z' }),
}: { get?: Respuesta; patch?: Respuesta } = {}) {
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    if (url.includes('/admin/settings')) {
      return Promise.resolve(init?.method === 'PATCH' ? patch(url, init) : get(url, init));
    }
    if (url.includes('/notifications/me')) {
      return Promise.resolve(json({ unreadCount: 0, notifications: [] }));
    }
    return Promise.resolve(json(SESION));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/admin/comisiones']}>
        <AdminCommissionsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { spy, invalidate };
}

const patches = (spy: ReturnType<typeof renderPage>['spy']) =>
  spy.mock.calls.filter(([, init]) => init?.method === 'PATCH');

async function reemplazar(label: string, valor: string) {
  const input = await screen.findByLabelText(label);
  await userEvent.clear(input);
  if (valor) await userEvent.type(input, valor);
}

/** ENG-258 — el administrador edita la comisión y las reglas de deuda. */
describe('Comisiones', () => {
  beforeAll(() => {
    // jsdom no implementa <dialog>: alcanza con que muestre el contenido.
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('test_should_show_title_once_given_commissions_page', async () => {
    // ENG-303: el título salía arriba y otra vez en la página.
    renderPage();

    await screen.findByLabelText('Comisión de la primera consulta');
    expect(screen.getAllByText('Comisiones', { selector: 'h1, h2' })).toHaveLength(1);
  });

  it('carga los valores vigentes con su sufijo y aclara que aplica a reservas nuevas', async () => {
    renderPage();

    expect(await screen.findByLabelText('Comisión de la primera consulta')).toHaveValue('10');
    expect(screen.getByLabelText('Comisión de las consultas siguientes')).toHaveValue('5');
    expect(screen.getByLabelText('Tope de recupero de deuda')).toHaveValue('50');
    expect(screen.getByLabelText('Plazo para saldar una deuda')).toHaveValue('30');
    expect(screen.getAllByText('%')).toHaveLength(3);
    expect(screen.getByText('días')).toBeVisible();
    expect(screen.getByText(/reservas nuevas/)).toBeVisible();
    // Sin cambios no hay nada que guardar.
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
  });

  it('si no carga, muestra el error y deja reintentar', async () => {
    renderPage({ get: () => json({ message: 'Falló la base.' }, 500) });

    expect(await screen.findByRole('alert')).toHaveTextContent('Falló la base.');
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  });

  it('marca cada campo fuera de rango en línea y no guarda', async () => {
    const { spy } = renderPage();

    await reemplazar('Comisión de la primera consulta', '51');
    await reemplazar('Comisión de las consultas siguientes', '5.125');
    await reemplazar('Plazo para saldar una deuda', '0');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(screen.getByLabelText('Comisión de la primera consulta')).toHaveAccessibleDescription(
      /No puede ser mayor a 50 %/,
    );
    expect(
      screen.getByLabelText('Comisión de las consultas siguientes'),
    ).toHaveAccessibleDescription(/hasta 2 decimales/);
    expect(screen.getByLabelText('Plazo para saldar una deuda')).toHaveAccessibleDescription(
      /de 1 a 365/,
    );
    expect(screen.getByLabelText('Tope de recupero de deuda')).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(patches(spy)).toHaveLength(0);
  });

  it('pide confirmación, guarda solo lo que cambió e invalida la config pública', async () => {
    const { spy, invalidate } = renderPage();

    await reemplazar('Comisión de la primera consulta', '12,5');
    await reemplazar('Plazo para saldar una deuda', '45');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent('Comisión de la primera consulta: 10 % → 12,5 %');
    expect(dialogo).toHaveTextContent('Plazo para saldar una deuda: 30 días → 45 días');
    expect(patches(spy)).toHaveLength(0);

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText(/Guardamos los cambios/)).toBeVisible();
    const [[, init]] = patches(spy);
    expect(JSON.parse(String(init?.body))).toEqual({
      commissionFirstPercent: 12.5,
      debtDelistDays: 45,
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: PUBLIC_CONFIG_KEY });
    expect(screen.getByLabelText('Comisión de la primera consulta')).toHaveValue('12.5');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cancelar la confirmación no guarda', async () => {
    const { spy } = renderPage();

    await reemplazar('Comisión de las consultas siguientes', '7');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(patches(spy)).toHaveLength(0);
  });

  it('muestra el error del backend si el guardado falla', async () => {
    renderPage({
      patch: () =>
        json({ message: ['La comisión de la primera consulta no puede ser mayor a 50 %.'] }, 400),
    });

    await reemplazar('Comisión de la primera consulta', '20');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Guardar' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La comisión de la primera consulta no puede ser mayor a 50 %.',
    );
  });

  it('test_should_reject_recovery_cap_given_zero', async () => {
    const { spy } = renderPage();

    await reemplazar('Tope de recupero de deuda', '0');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(screen.getByLabelText('Tope de recupero de deuda')).toHaveAccessibleDescription(
      /mayor a 0 %/,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(patches(spy)).toHaveLength(0);
  });

  it('test_should_show_maximum_given_100_percent', async () => {
    renderPage();

    await reemplazar('Comisión de la primera consulta', '100');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    const input = screen.getByLabelText('Comisión de la primera consulta');
    expect(input).toHaveAccessibleDescription(/No puede ser mayor a 50 %/);
    expect(input).not.toHaveAccessibleDescription(/decimales/);
  });

  it('test_should_keep_save_disabled_given_same_number_written_differently', async () => {
    renderPage();

    await reemplazar('Comisión de la primera consulta', '10,00');
    await reemplazar('Tope de recupero de deuda', '50.0');

    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
  });

  it('test_should_say_applies_now_to_open_debts_given_recovery_cap_change', async () => {
    renderPage();

    await reemplazar('Tope de recupero de deuda', '30');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent('se aplica de inmediato, también a las deudas abiertas');
    expect(dialogo).not.toHaveTextContent('reservas nuevas');

    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }));

    const exito = await screen.findByRole('status', { name: '' });
    expect(exito).toHaveTextContent('Guardamos los cambios.');
    expect(exito).toHaveTextContent('se aplica de inmediato, también a las deudas abiertas');
    expect(exito).not.toHaveTextContent('reservas nuevas');
  });

  it('test_should_say_applies_to_new_bookings_given_commission_change', async () => {
    renderPage();

    await reemplazar('Comisión de las consultas siguientes', '7');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent('rigen para las reservas nuevas');
    expect(dialogo).not.toHaveTextContent('de inmediato');
  });

  it('test_should_clear_save_error_given_field_edited_again', async () => {
    renderPage({ patch: () => json({ message: 'No se pudo guardar.' }, 400) });

    await reemplazar('Comisión de la primera consulta', '20');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Guardar' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar.');

    await userEvent.type(screen.getByLabelText('Comisión de la primera consulta'), '1');

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
