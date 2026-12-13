// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { NotificationsBell } from './NotificationsBell';
import type { InAppInbox } from '../types/notification';

// ENG-264: el socket de Realtime se reemplaza por uno a mano, para disparar un
// "aviso nuevo" desde el test.
const live = vi.hoisted(() => ({ onChange: null as null | (() => void) }));
vi.mock('../../chat/lib/realtime', () => ({
  subscribeToNotifications: (onChange: () => void) => {
    live.onChange = onChange;
    return () => {
      live.onChange = null;
    };
  },
}));

const INBOX: InAppInbox = {
  unreadCount: 1,
  notifications: [
    {
      id: 'n-1',
      type: 'PAGO_CONFIRMADO',
      appointmentId: 'turno-1',
      title: 'Turno nuevo confirmado',
      body: 'Julián Pérez reservó y pagó un turno para el viernes, 23 de octubre a las 10:30.',
      createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      readAt: null,
    },
    {
      id: 'n-2',
      type: 'TURNO_CANCELADO',
      appointmentId: 'turno-2',
      title: 'Turno cancelado',
      body: 'Marina Sosa canceló su turno. El horario quedó libre.',
      createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      readAt: new Date().toISOString(),
    },
  ],
};

function json(body: unknown, status = 200): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Un servidor falso con estado: el PATCH marca el aviso y la próxima lectura
 *  ya lo trae leído, como el backend de verdad. */
function ProfessionalDetailProbe() {
  const { professionalId } = useParams();
  return (
    <>
      <p>Detalle del profesional {professionalId}</p>
      <NotificationsBell />
    </>
  );
}

function renderBell(initial: InAppInbox = INBOX) {
  let inbox = structuredClone(initial);
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    if (init?.method === 'POST' && String(input).endsWith('/notifications/me/read-all')) {
      const marked = inbox.unreadCount;
      const now = new Date().toISOString();
      inbox = {
        unreadCount: 0,
        notifications: inbox.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now })),
      };
      return Promise.resolve(json({ marked }));
    }
    if (init?.method === 'PATCH') {
      const id = String(input).match(/\/notifications\/([^/]+)\/read/)?.[1];
      const notifications = inbox.notifications.map((n) =>
        n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n,
      );
      inbox = {
        notifications,
        unreadCount: notifications.filter((n) => !n.readAt).length,
      };
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.resolve(json(inbox));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/paciente']}>
        <Routes>
          <Route path="/paciente" element={<NotificationsBell />} />
          <Route path="/mensajes/:conversationId" element={<p>Pantalla del chat</p>} />
          <Route path="/medipass" element={<p>Pantalla del MediPass</p>} />
          <Route
            path="/consultas/:consultationId/resumen-ia"
            element={<p>Pantalla del resumen con IA</p>}
          />
          <Route path="/profesional/cobros" element={<p>Pantalla de Mis cobros</p>} />
          <Route
            path="/admin/profesionales/:professionalId"
            element={<ProfessionalDetailProbe />}
          />
          <Route path="/admin/profesionales" element={<p>Listado de profesionales</p>} />
          <Route path="/admin/deudas" element={<p>Pantalla de deudas</p>} />
          <Route
            path="/turnos/:appointmentId"
            element={
              <>
                <p>Pantalla del turno</p>
                <NotificationsBell />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return Object.assign(fetchMock, {
    /** Cambia lo que tiene "el servidor", como si hubiera llegado un aviso. */
    setInbox: (next: InAppInbox) => {
      inbox = structuredClone(next);
    },
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('NotificationsBell', () => {
  it('muestra cuántos avisos hay sin leer', async () => {
    renderBell();

    expect(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' })).toBeInTheDocument();
  });

  it('sin avisos sin leer no muestra contador', async () => {
    renderBell({ unreadCount: 0, notifications: [] });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Avisos' })).toBeInTheDocument());
  });

  it('al abrirla lista los avisos con su texto', async () => {
    const user = userEvent.setup();
    renderBell();

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));

    expect(screen.getByText('Turno nuevo confirmado')).toBeInTheDocument();
    expect(screen.getByText(/Julián Pérez reservó y pagó/)).toBeInTheDocument();
    expect(screen.getByText('hace 5 minutos')).toBeInTheDocument();
  });

  it('tocar un aviso sin leer lo marca como leído y baja el contador', async () => {
    const user = userEvent.setup();
    const fetchMock = renderBell();

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(screen.getByRole('button', { name: /^Sin leer: Turno nuevo confirmado/ }));

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/notifications/n-1/read'),
      expect.objectContaining({ method: 'PATCH' }),
    );
    expect(screen.getByRole('button', { name: 'Avisos' })).toBeInTheDocument();
  });

  it('el aviso de que abrieron el MediPass lleva a MediPass (ENG-177)', async () => {
    const user = userEvent.setup();
    renderBell({
      unreadCount: 1,
      notifications: [
        {
          id: 'n-mp',
          type: 'MEDIPASS_ACCESO',
          appointmentId: null,
          title: 'Abrieron tu MediPass',
          body: 'Dra. Paula Ferrer abrió tu MediPass con tu código. Si no lo reconocés, cortale el acceso.',
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(screen.getByRole('button', { name: /^Sin leer: Abrieron tu MediPass/ }));

    expect(await screen.findByText('Pantalla del MediPass')).toBeInTheDocument();
  });

  it('test_should_open_ai_summary_review_given_summary_ready_notice', async () => {
    const user = userEvent.setup();
    renderBell({
      unreadCount: 1,
      notifications: [
        {
          id: 'n-ia',
          type: 'RESUMEN_IA_LISTO',
          appointmentId: null,
          consultationId: '33333333-3333-4333-8333-333333333333',
          title: 'Resumen listo para revisar',
          body: 'El resumen de tu consulta con Julián Pérez está listo.',
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(screen.getByRole('button', { name: /^Sin leer: Resumen listo para revisar/ }));

    expect(await screen.findByText('Pantalla del resumen con IA')).toBeInTheDocument();
  });

  it('el aviso de la cuenta de MercadoPago lleva a Mis cobros (ENG-257)', async () => {
    const user = userEvent.setup();
    renderBell({
      unreadCount: 1,
      notifications: [
        {
          id: 'n-cuenta',
          type: 'CUENTA_MERCADOPAGO',
          appointmentId: null,
          title: 'Tu cuenta de MercadoPago se desvinculó',
          body: 'Tu cuenta de MercadoPago se desvinculó de MediConnect. Volvé a vincularla en "Mis cobros" para seguir recibiendo reservas.',
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(
      screen.getByRole('button', { name: /^Sin leer: Tu cuenta de MercadoPago se desvinculó/ }),
    );

    expect(await screen.findByText('Pantalla de Mis cobros')).toBeInTheDocument();
  });

  it('el aviso al admin de la cuenta de MercadoPago lleva al detalle del profesional (ENG-259)', async () => {
    const user = userEvent.setup();
    renderBell({
      unreadCount: 1,
      notifications: [
        {
          id: 'n-cuenta-admin',
          type: 'CUENTA_MERCADOPAGO_ADMIN',
          appointmentId: null,
          professionalId: 'pro-1',
          title: 'La cuenta de MercadoPago de Ana García se desvinculó',
          body: 'Con el split activo no puede cobrar y sale del catálogo hasta que la vuelva a vincular. Los reembolsos de sus turnos se hacen a mano.',
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(
      screen.getByRole('button', {
        name: /^Sin leer: La cuenta de MercadoPago de Ana García se desvinculó/,
      }),
    );

    expect(await screen.findByText('Detalle del profesional pro-1')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Avisos' })).not.toBeInTheDocument();
  });

  it('test_should_go_to_professionals_list_given_admin_summary_notice_without_professional', async () => {
    const user = userEvent.setup();
    renderBell({
      unreadCount: 1,
      notifications: [
        {
          id: 'n-cuenta-admin-resumen',
          type: 'CUENTA_MERCADOPAGO_ADMIN',
          appointmentId: null,
          professionalId: null,
          title: '2 cuentas de MercadoPago de profesionales dejaron de funcionar',
          body: 'Ana García y Diego Ferreyra. 1 se desvinculó y 1 tiene un error.',
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(
      screen.getByRole('button', {
        name: /^Sin leer: 2 cuentas de MercadoPago de profesionales dejaron de funcionar/,
      }),
    );

    expect(await screen.findByText('Listado de profesionales')).toBeInTheDocument();
  });

  it('test_should_go_to_earnings_given_professional_chargeback_notice', async () => {
    const user = userEvent.setup();
    renderBell({
      unreadCount: 1,
      notifications: [
        {
          id: 'n-contracargo',
          type: 'CONTRACARGO',
          appointmentId: 'turno-1',
          title: 'Un paciente desconoció un pago',
          body: 'Lucía Pérez desconoció ante su banco el pago de $ 18.000.',
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(
      screen.getByRole('button', { name: /^Sin leer: Un paciente desconoció un pago/ }),
    );

    expect(await screen.findByText('Pantalla de Mis cobros')).toBeInTheDocument();
  });

  it('test_should_go_to_professional_given_admin_chargeback_notice', async () => {
    const user = userEvent.setup();
    renderBell({
      unreadCount: 1,
      notifications: [
        {
          id: 'n-contracargo-admin',
          type: 'CONTRACARGO_ADMIN',
          appointmentId: null,
          professionalId: 'pro-1',
          title: 'Contracargo de un pago',
          body: 'Lucía Pérez desconoció ante su banco el pago de $ 18.000.',
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(screen.getByRole('button', { name: /^Sin leer: Contracargo de un pago/ }));

    expect(await screen.findByText('Detalle del profesional pro-1')).toBeInTheDocument();
  });

  it('test_should_go_to_debts_given_manual_refund_notice_with_appointment', async () => {
    const user = userEvent.setup();
    renderBell({
      unreadCount: 1,
      notifications: [
        {
          id: 'n-reembolso',
          type: 'REEMBOLSO_MANUAL',
          appointmentId: 'turno-1',
          title: 'Reembolso para devolver a mano',
          body: 'Hay que devolverle $ 18.000 a Lucía Pérez (turno con Ana García del 15/12).',
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(
      screen.getByRole('button', { name: /^Sin leer: Reembolso para devolver a mano/ }),
    );

    expect(await screen.findByText('Pantalla de deudas')).toBeInTheDocument();
  });

  it('un aviso de turno lleva a ese turno (ENG-208)', async () => {
    const user = userEvent.setup();
    renderBell();

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(screen.getByRole('button', { name: /^Turno cancelado/ }));

    expect(await screen.findByText('Pantalla del turno')).toBeInTheDocument();
  });

  it('tocar uno ya leído no vuelve a pedir nada', async () => {
    const user = userEvent.setup();
    const fetchMock = renderBell();

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(screen.getByRole('button', { name: /^Turno cancelado/ }));

    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  it('sin avisos lo dice', async () => {
    const user = userEvent.setup();
    renderBell({ unreadCount: 0, notifications: [] });

    await user.click(await screen.findByRole('button', { name: 'Avisos' }));

    expect(await screen.findByText('No tenés avisos todavía.')).toBeInTheDocument();
  });

  it('un aviso de mensaje nuevo (ENG-70) lo marca leído y lleva al chat', async () => {
    const user = userEvent.setup();
    const fetchMock = renderBell({
      unreadCount: 1,
      notifications: [
        {
          id: 'n-3',
          type: 'NUEVO_MENSAJE',
          appointmentId: null,
          conversationId: 'conv-1',
          title: 'Mensaje nuevo',
          body: 'Ana García te escribió.',
          createdAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    await user.click(screen.getByRole('button', { name: /Ana García te escribió/ }));

    expect(await screen.findByText('Pantalla del chat')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/notifications/n-3/read'),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  it('se cierra con Escape', async () => {
    const user = userEvent.setup();
    renderBell();

    await user.click(await screen.findByRole('button', { name: 'Avisos, 1 sin leer' }));
    expect(screen.getByRole('region', { name: 'Avisos' })).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('region', { name: 'Avisos' })).not.toBeInTheDocument();
  });

  describe('en vivo y marcar todas (ENG-264)', () => {
    it('test_should_update_badge_given_realtime_insert', async () => {
      const server = renderBell();
      await screen.findByRole('button', { name: 'Avisos, 1 sin leer' });

      server.setInbox({
        unreadCount: 2,
        notifications: [
          {
            id: 'n-3',
            type: 'TURNO_RESERVADO',
            appointmentId: 'turno-3',
            title: 'Turno reservado',
            body: 'Ana Gómez reservó un turno.',
            createdAt: new Date().toISOString(),
            readAt: null,
          },
          ...INBOX.notifications,
        ],
      });
      live.onChange?.();

      expect(await screen.findByRole('button', { name: 'Avisos, 2 sin leer' })).toBeInTheDocument();
      expect(screen.getByText('Tenés 2 avisos sin leer.')).toBeInTheDocument();
    });

    it('al cargar con avisos sin leer no pulsa ni anuncia nada', async () => {
      renderBell({
        ...INBOX,
        unreadCount: 2,
        notifications: INBOX.notifications.map((n) => ({ ...n, readAt: null })),
      });

      const bell = await screen.findByRole('button', { name: 'Avisos, 2 sin leer' });

      expect(screen.queryByText(/Tenés/)).not.toBeInTheDocument();
      expect(bell.querySelector('.aviso-nuevo')).toBeNull();
    });

    it('"Marcar todas como leídas" deja el contador en 0', async () => {
      const user = userEvent.setup();
      const fetchMock = renderBell({
        ...INBOX,
        unreadCount: 2,
        notifications: INBOX.notifications.map((n) => ({ ...n, readAt: null })),
      });

      await user.click(await screen.findByRole('button', { name: 'Avisos, 2 sin leer' }));
      await user.click(screen.getByRole('button', { name: 'Marcar todas como leídas' }));

      expect(await screen.findByRole('button', { name: 'Avisos' })).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/notifications/me/read-all'),
        expect.objectContaining({ method: 'POST' }),
      );
      expect(screen.getByRole('button', { name: 'Marcar todas como leídas' })).toBeDisabled();
    });

    it('sin avisos sin leer, "Marcar todas como leídas" está deshabilitado', async () => {
      const user = userEvent.setup();
      renderBell({ ...INBOX, unreadCount: 0, notifications: [INBOX.notifications[1]] });

      await user.click(await screen.findByRole('button', { name: 'Avisos' }));

      expect(screen.getByRole('button', { name: 'Marcar todas como leídas' })).toBeDisabled();
    });
  });

  describe('resumen con IA listo en vivo (ENG-214)', () => {
    const READY = {
      id: 'n-ia',
      type: 'RESUMEN_IA_LISTO',
      appointmentId: 'turno-9',
      consultationId: 'consulta-9',
      title: 'Resumen de la consulta listo',
      body: 'El resumen de la consulta con Julián Sosa está listo para revisar.',
      createdAt: new Date().toISOString(),
      readAt: null,
    };

    it('test_should_show_alert_and_open_review_given_live_summary_ready', async () => {
      const user = userEvent.setup();
      const server = renderBell();
      await screen.findByRole('button', { name: 'Avisos, 1 sin leer' });

      server.setInbox({ unreadCount: 2, notifications: [READY, ...INBOX.notifications] });
      live.onChange?.();

      const alert = await screen.findByRole('status', { name: 'Resumen de la consulta listo' });
      expect(alert).toHaveTextContent('El resumen de la consulta con Julián Sosa está listo');

      await user.click(screen.getByRole('button', { name: 'Revisar el resumen' }));

      expect(await screen.findByText('Pantalla del resumen con IA')).toBeInTheDocument();
      await waitFor(() =>
        expect(
          server.mock.calls.some(
            ([url, init]) =>
              init?.method === 'PATCH' && String(url).includes('/notifications/n-ia/read'),
          ),
        ).toBe(true),
      );
    });

    it('test_should_close_alert_given_professional_dismisses_it', async () => {
      const user = userEvent.setup();
      const server = renderBell();
      await screen.findByRole('button', { name: 'Avisos, 1 sin leer' });

      server.setInbox({ unreadCount: 2, notifications: [READY, ...INBOX.notifications] });
      live.onChange?.();
      await screen.findByRole('status', { name: 'Resumen de la consulta listo' });

      await user.click(screen.getByRole('button', { name: 'Cerrar el aviso' }));

      expect(screen.queryByRole('status', { name: 'Resumen de la consulta listo' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Avisos, 2 sin leer' })).toBeInTheDocument();
    });

    it('test_should_not_show_alert_given_summary_ready_already_in_inbox_on_load', async () => {
      renderBell({ unreadCount: 2, notifications: [READY, ...INBOX.notifications] });
      await screen.findByRole('button', { name: 'Avisos, 2 sin leer' });

      expect(screen.queryByRole('status', { name: 'Resumen de la consulta listo' })).toBeNull();
    });
  });
});
