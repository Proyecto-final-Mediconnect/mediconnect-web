// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { REGISTRO_PUBLICO_URL } from '../features/admin/lib/refeps';
import { AdminLicensesPage } from './AdminLicensesPage';

const SESION = {
  id: 'a1',
  email: 'admin@test.com',
  role: 'ADMINISTRADOR',
  firstName: null,
  lastName: null,
};

const PENDIENTE = {
  id: '22222222-2222-4222-8222-222222222222',
  firstName: 'Ana',
  lastName: 'Pérez',
  email: 'ana@test.com',
  licenseNumber: 'MP-12345',
  dni: '30123456',
  licenseJurisdiction: 'CORDOBA',
  specialties: ['Clínica médica', 'Pediatría'],
  registeredAt: '2026-11-18T13:00:00.000Z',
  status: 'PENDIENTE_VALIDACION_MATRICULA',
  decision: null,
  registryCheck: null as unknown,
};

const RECHAZADA = {
  ...PENDIENTE,
  id: '33333333-3333-4333-8333-333333333333',
  firstName: 'Juan',
  lastName: 'Gómez',
  status: 'RECHAZADO',
  decision: { at: '2026-11-20T15:00:00.000Z', reason: 'No figura en el registro provincial.' },
};

const CONSULTA = '2026-11-18T13:01:00.000Z';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderPage(
  opciones: {
    pendientes?: () => Response;
    rechazadas?: () => Response;
    decidir?: () => Response;
    consultar?: () => Response;
    revisar?: () => Response;
    descartar?: () => Response;
  } = {},
) {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    if (url.includes('/license-reviews')) {
      return Promise.resolve(opciones.revisar?.() ?? json([]));
    }
    if (url.includes('/license-review/dismissal')) {
      return Promise.resolve(opciones.descartar?.() ?? new Response(null, { status: 204 }));
    }
    if (url.includes('/registry-check') && init?.method === 'POST') {
      return Promise.resolve(
        opciones.consultar?.() ??
          json({ outcome: 'NO_FIGURA', mismatches: [], reason: null, at: CONSULTA }),
      );
    }
    if (url.includes('/license') && init?.method === 'PATCH') {
      return Promise.resolve(
        opciones.decidir?.() ?? json({ id: PENDIENTE.id, status: 'VALIDADO' }),
      );
    }
    if (url.includes('status=PENDIENTE_VALIDACION_MATRICULA')) {
      return Promise.resolve(opciones.pendientes?.() ?? json([PENDIENTE]));
    }
    if (url.includes('status=RECHAZADO')) {
      return Promise.resolve(opciones.rechazadas?.() ?? json([RECHAZADA]));
    }
    if (url.includes('status=VALIDADO')) return Promise.resolve(json([]));
    if (url.includes('/notifications/me')) {
      return Promise.resolve(json({ unreadCount: 0, notifications: [] }));
    }
    return Promise.resolve(json(SESION));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/admin/matriculas']}>
        <AdminLicensesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetchSpy;
}

const patches = (spy: ReturnType<typeof renderPage>) =>
  spy.mock.calls.filter(([, init]) => init?.method === 'PATCH');

/** ENG-192 — validar o rechazar matrículas desde el panel del administrador. */
describe('Matrículas', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('muestra los pendientes con la matrícula, el DNI, la jurisdicción y el link al REFEPS', async () => {
    renderPage();

    const item = await screen.findByRole('listitem');
    expect(within(item).getByText('Ana Pérez')).toBeInTheDocument();
    expect(within(item).getByText('MP-12345')).toBeInTheDocument();
    expect(item).toHaveTextContent('Jurisdicción: Córdoba · DNI: 30123456');
    expect(within(item).getByText('Clínica médica, Pediatría')).toBeInTheDocument();
    expect(item).toHaveTextContent('ana@test.com · Se registró el 18 de noviembre');
    expect(within(item).getByRole('link', { name: /Verificar en el REFEPS/ })).toHaveAttribute(
      'href',
      REGISTRO_PUBLICO_URL,
    );
    expect(screen.getByRole('tab', { name: /Pendientes/ })).toHaveTextContent('1');
  });

  it('validar pide confirmación y, al confirmar, lo valida y lo avisa', async () => {
    const spy = renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Validar' }));
    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent('¿Validar a Ana Pérez?');
    expect(patches(spy)).toHaveLength(0);

    await user.click(within(dialogo).getByRole('button', { name: 'Sí, validar la matrícula' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Validaste a Ana Pérez. Ya aparece en el catálogo.',
    );
    const [url, init] = patches(spy)[0];
    expect(String(url)).toContain(`/admin/professionals/${PENDIENTE.id}/license`);
    expect(init?.body).toBe(JSON.stringify({ decision: 'VALIDADO' }));
  });

  it('rechazar sin motivo no manda nada; con motivo, lo manda', async () => {
    const spy = renderPage({
      decidir: () => json({ id: PENDIENTE.id, status: 'RECHAZADO' }),
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Rechazar' }));
    const dialogo = await screen.findByRole('dialog');
    await user.click(within(dialogo).getByRole('button', { name: 'Sí, rechazar la matrícula' }));
    expect(within(dialogo).getByText(/al menos 10 caracteres/)).toBeInTheDocument();
    expect(patches(spy)).toHaveLength(0);

    await user.type(
      within(dialogo).getByLabelText('Motivo'),
      'No figura en el registro del colegio.',
    );
    await user.click(within(dialogo).getByRole('button', { name: 'Sí, rechazar la matrícula' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Rechazaste la matrícula de Ana Pérez',
    );
    expect(patches(spy)[0][1]?.body).toBe(
      JSON.stringify({ decision: 'RECHAZADO', reason: 'No figura en el registro del colegio.' }),
    );
  });

  it('si otro administrador ya decidió, muestra el error del backend', async () => {
    renderPage({
      decidir: () =>
        json({ message: 'La matrícula de ese profesional ya tiene una decisión.' }, 409),
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Validar' }));
    const dialogo = await screen.findByRole('dialog');
    await user.click(within(dialogo).getByRole('button', { name: 'Sí, validar la matrícula' }));

    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'La matrícula de ese profesional ya tiene una decisión.',
    );
  });

  it('la pestaña de rechazadas muestra la fecha y el motivo, sin botones', async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: /Rechazadas/ }));

    const item = await screen.findByRole('listitem');
    expect(item).toHaveTextContent('Juan Gómez');
    expect(item).toHaveTextContent('Rechazada el 20 de noviembre');
    expect(item).toHaveTextContent('Motivo: No figura en el registro provincial.');
    expect(within(item).queryByRole('button')).not.toBeInTheDocument();
  });

  it('sin pendientes lo dice', async () => {
    renderPage({ pendientes: () => json([]) });

    expect(
      await screen.findByText('No hay profesionales esperando validación.'),
    ).toBeInTheDocument();
  });

  it('si la cola no carga, avisa y deja reintentar', async () => {
    let intentos = 0;
    renderPage({
      pendientes: () => {
        intentos += 1;
        return intentos === 1 ? json({ message: 'Algo salió mal' }, 500) : json([PENDIENTE]);
      },
    });
    const user = userEvent.setup();

    const alerta = await screen.findByRole('alert');
    await user.click(within(alerta).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
  });

  describe('REFEPS (ENG-244)', () => {
    it('test_should_show_match_given_refeps_coincides', async () => {
      renderPage({
        pendientes: () =>
          json([
            {
              ...PENDIENTE,
              registryCheck: { outcome: 'COINCIDE', mismatches: [], reason: null, at: CONSULTA },
            },
          ]),
      });

      expect(await screen.findByText('Coincide en el REFEPS')).toBeInTheDocument();
      // Informa, no decide: los botones siguen ahí.
      expect(screen.getByRole('button', { name: 'Validar' })).toBeInTheDocument();
    });

    it('test_should_list_what_differs_given_refeps_mismatch', async () => {
      renderPage({
        pendientes: () =>
          json([
            {
              ...PENDIENTE,
              registryCheck: {
                outcome: 'NO_COINCIDE',
                mismatches: ['JURISDICCION', 'APELLIDO'],
                reason: null,
                at: CONSULTA,
              },
            },
          ]),
      });

      expect(await screen.findByText('No coincide en el REFEPS')).toBeInTheDocument();
      expect(
        screen.getByText(/la matrícula es de otra jurisdicción; el apellido es otro/),
      ).toBeInTheDocument();
    });

    const conCheck = (registryCheck: object, extra: object = {}) => ({
      pendientes: () => json([{ ...PENDIENTE, ...extra, registryCheck }]),
    });
    const CONSULTAR = /Consultar de nuevo: Ana Pérez/;

    it('test_should_offer_recheck_given_no_sisa_credentials', async () => {
      renderPage(
        conCheck({
          outcome: 'NO_DISPONIBLE',
          mismatches: [],
          reason: 'SIN_CREDENCIALES',
          at: CONSULTA,
        }),
      );

      expect(
        await screen.findByText(/La consulta automática no está disponible/),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: CONSULTAR })).toBeInTheDocument();
      // ENG-304: sin texto interno del equipo.
      expect(screen.queryByText(/cuenta de SISA/)).not.toBeInTheDocument();
    });

    it('test_should_not_offer_recheck_given_no_dni', async () => {
      renderPage({ pendientes: () => json([{ ...PENDIENTE, dni: null }]) });

      expect(await screen.findByText(/Se registró sin DNI/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: CONSULTAR })).not.toBeInTheDocument();
    });

    it('test_should_explain_unknown_state_given_refeps_state_not_readable', async () => {
      renderPage(
        conCheck({
          outcome: 'NO_COINCIDE',
          mismatches: ['ESTADO_DESCONOCIDO', 'ALGO_NUEVO', 'APELLIDO'],
          reason: null,
          at: CONSULTA,
        }),
      );

      expect(
        await screen.findByText(
          'En el REFEPS la matrícula tiene un estado que no sabemos leer; el apellido es otro.',
        ),
      ).toBeInTheDocument();
    });

    it('test_should_say_it_is_not_listed_given_refeps_has_nobody', async () => {
      renderPage(conCheck({ outcome: 'NO_FIGURA', mismatches: [], reason: null, at: CONSULTA }));

      expect(await screen.findByText('No figura en el REFEPS')).toBeInTheDocument();
    });

    it('test_should_query_refeps_again_and_show_new_result_given_admin_asks', async () => {
      let consultado = false;
      const spy = renderPage({
        pendientes: () =>
          json([
            {
              ...PENDIENTE,
              registryCheck: consultado
                ? { outcome: 'NO_FIGURA', mismatches: [], reason: null, at: CONSULTA }
                : null,
            },
          ]),
        consultar: () => {
          consultado = true;
          return json({ outcome: 'NO_FIGURA', mismatches: [], reason: null, at: CONSULTA });
        },
      });

      expect(await screen.findByText('Todavía no se consultó el REFEPS')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: CONSULTAR }));

      // La cola se vuelve a pedir y trae el resultado.
      expect(await screen.findByText('No figura en el REFEPS')).toBeInTheDocument();
      const posts = spy.mock.calls.filter(([, init]) => init?.method === 'POST');
      expect(posts).toHaveLength(1);
      expect(String(posts[0][0])).toContain(
        `/admin/professionals/${PENDIENTE.id}/license/registry-check`,
      );
    });

    it.each([
      [
        429,
        'ThrottlerException: Too Many Requests',
        'Hiciste muchas consultas seguidas. Esperá un minuto y probá de nuevo.',
      ],
      [500, 'Algo salió mal', 'Algo salió mal'],
    ])(
      'test_should_show_readable_error_given_recheck_fails_with_%i',
      async (status, message, texto) => {
        renderPage({ consultar: () => json({ message }, status) });

        await userEvent.click(await screen.findByRole('button', { name: CONSULTAR }));

        expect(await screen.findByRole('alert')).toHaveTextContent(texto);
      },
    );

    it('test_should_not_offer_recheck_given_decided_license', async () => {
      renderPage();

      await userEvent.click(await screen.findByRole('tab', { name: /Rechazadas/ }));

      expect(await screen.findByText('Juan Gómez')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Consultar de nuevo/ })).not.toBeInTheDocument();
    });
  });

  describe('matrículas a revisar (ENG-245)', () => {
    const A_REVISAR = {
      id: '44444444-4444-4444-8444-444444444444',
      firstName: 'Luis',
      lastName: 'Sosa',
      licenseNumber: 'MP 999',
      licenseJurisdiction: 'CORDOBA',
      flaggedAt: '2026-12-08T13:00:00.000Z',
      check: { outcome: 'NO_COINCIDE', mismatches: ['NO_HABILITADA'] },
    };

    it('test_should_list_validated_license_no_longer_enabled', async () => {
      renderPage({ revisar: () => json([A_REVISAR]) });

      expect(await screen.findByText('Matrículas a revisar (1)')).toBeInTheDocument();
      expect(screen.getByText(/la matrícula ya no figura como habilitada/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Ver profesional: Luis Sosa' })).toHaveAttribute(
        'href',
        `/admin/profesionales/${A_REVISAR.id}`,
      );
    });

    it('test_should_not_show_section_given_nothing_to_review', async () => {
      const spy = renderPage();

      await screen.findByText('Ana Pérez');
      await waitFor(() =>
        expect(spy.mock.calls.some(([u]) => String(u).includes('/license-reviews'))).toBe(true),
      );
      expect(screen.queryByText(/Matrículas a revisar/)).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('test_should_remove_row_and_announce_given_admin_reviewed', async () => {
      let revisada = false;
      const spy = renderPage({
        revisar: () => json(revisada ? [] : [A_REVISAR]),
        descartar: () => {
          revisada = true;
          return new Response(null, { status: 204 });
        },
      });

      await userEvent.click(await screen.findByRole('button', { name: 'Ya lo revisé: Luis Sosa' }));

      expect(
        await screen.findByText('Marcaste como revisada la matrícula de Luis Sosa.'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Matrículas a revisar/)).not.toBeInTheDocument();
      expect(screen.getByRole('tabpanel')).toHaveFocus();
      const posts = spy.mock.calls.filter(([u]) => String(u).includes('/license-review/dismissal'));
      expect(posts).toHaveLength(1);
      expect(String(posts[0][0])).toContain(`/admin/professionals/${A_REVISAR.id}/`);
    });

    it('test_should_show_error_on_its_row_given_dismiss_fails', async () => {
      renderPage({
        revisar: () => json([A_REVISAR]),
        descartar: () => json({ message: 'No se pudo guardar' }, 500),
      });

      await userEvent.click(await screen.findByRole('button', { name: 'Ya lo revisé: Luis Sosa' }));

      const alerta = await screen.findByRole('alert');
      expect(alerta).toHaveTextContent('No se pudo guardar');
      expect(alerta.closest('li')).toHaveTextContent('Luis Sosa');
    });

    it('test_should_warn_and_allow_retry_given_reviews_fail', async () => {
      let intentos = 0;
      renderPage({
        revisar: () => {
          intentos += 1;
          return intentos === 1 ? json({ message: 'Algo salió mal' }, 500) : json([A_REVISAR]);
        },
      });

      const alerta = await screen.findByRole('alert');
      await userEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByText('Matrículas a revisar (1)')).toBeInTheDocument();
    });

    it('test_should_cap_list_and_show_all_on_demand_given_many_reviews', async () => {
      renderPage({
        revisar: () =>
          json(
            Array.from({ length: 7 }, (_, i) => ({
              ...A_REVISAR,
              id: `review-${i}`,
              lastName: `Sosa ${i}`,
              check: { outcome: 'NO_COINCIDE', mismatches: ['ESTADO_DESCONOCIDO', 'APELLIDO'] },
            })),
          ),
      });
      const botones = () => screen.getAllByRole('button', { name: /^Ya lo revisé/ });

      await userEvent.click(await screen.findByRole('button', { name: 'Ver todas (7)' }));

      expect(botones()).toHaveLength(7);
      expect(
        screen.getAllByText(
          'En el REFEPS la matrícula tiene un estado que no sabemos leer; el apellido es otro.',
        ),
      ).toHaveLength(7);
      await userEvent.click(screen.getByRole('button', { name: 'Ver menos' }));
      expect(botones()).toHaveLength(5);
    });
  });
});
