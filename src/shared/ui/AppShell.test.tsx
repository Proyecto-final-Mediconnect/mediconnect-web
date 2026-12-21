// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './AppShell';
import { withDeadlines } from '../../features/appointments/testing/withDeadlines';
import type { SessionUser } from '../../features/auth/types/session';

const PACIENTE: SessionUser = {
  id: 'u1',
  email: 'marina@test.com',
  role: 'PACIENTE',
  firstName: 'Marina',
  lastName: 'Sosa',
};

const PROFESIONAL: SessionUser = {
  id: 'u2',
  email: 'valeria@test.com',
  role: 'PROFESIONAL',
  firstName: 'Valeria',
  lastName: 'Ocampo',
};

function json(body: unknown, status = 200): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * El menú lee la sesión y los turnos. Se responden por URL y no con una sola
 * respuesta para todo: el ítem de videoconsulta depende de que
 * `/appointments/me` devuelva una lista de verdad.
 */
function renderShell(
  user: SessionUser | null,
  ruta = '/paciente',
  appointments: unknown[] = [],
  displayTitle = false,
) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = String(input);
    if (url.includes('/appointments/me')) return Promise.resolve(json(appointments));
    if (url.includes('/notifications/me')) {
      return Promise.resolve(json({ unreadCount: 2, notifications: [] }));
    }
    return Promise.resolve(user ? json(user) : json(null, 401));
  });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[ruta]}>
        <AppShell title="Panel" displayTitle={displayTitle}>
          <p>contenido</p>
        </AppShell>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** El menú lateral, para afirmar sobre él sin tocar el resto de la pantalla. */
function menu() {
  return within(screen.getByRole('navigation'));
}

describe('AppShell', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('muestra el título de la sección y el contenido', async () => {
    renderShell(PACIENTE);

    expect(await screen.findByRole('heading', { name: 'Panel' })).toBeVisible();
    expect(screen.getByText('contenido')).toBeVisible();
  });

  it('el título usa la tipografía display solo si se pide', async () => {
    renderShell(PACIENTE, '/paciente', [], true);

    expect(await screen.findByRole('heading', { name: 'Panel' })).toHaveClass('font-display');
  });

  it('al paciente le ofrece sus secciones', async () => {
    renderShell(PACIENTE);
    await screen.findByText('Marina Sosa');

    expect(menu().getByRole('link', { name: 'Mis turnos' })).toBeVisible();
    expect(menu().getByRole('link', { name: 'Buscar profesionales' })).toBeVisible();
    expect(menu().getByRole('link', { name: 'Mi perfil' })).toBeVisible();
  });

  it('un rol que la app ya no usa no muestra "undefined" ni el menú del paciente', async () => {
    renderShell({ ...PACIENTE, role: 'MODERADOR' as SessionUser['role'] });
    await screen.findByText('Marina Sosa');

    expect(screen.getByText('Usuario')).toBeVisible();
    expect(screen.queryByText('undefined')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Buscar profesionales' })).not.toBeInTheDocument();
  });

  it('al administrador le ofrece solo su panel, sin pedir turnos (ENG-240)', async () => {
    renderShell(
      { id: 'u3', email: 'admin@test.com', role: 'ADMINISTRADOR', firstName: null, lastName: null },
      '/admin',
    );
    await screen.findByText('admin@test.com');

    expect(screen.getByText('Administrador')).toBeVisible();
    expect(menu().getByRole('link', { name: 'Panel' })).toHaveAttribute('href', '/admin');
    expect(menu().queryByRole('link', { name: 'Mis turnos' })).not.toBeInTheDocument();
    expect(menu().queryByRole('link', { name: 'Buscar profesionales' })).not.toBeInTheDocument();
    // Sin turnos no hay videoconsulta: antes le quedaba el ítem deshabilitado.
    expect(menu().queryByText('Videoconsulta')).not.toBeInTheDocument();
    // No atiende ni se atiende: no tiene turnos que pedir.
    expect(
      vi.mocked(globalThis.fetch).mock.calls.some(([u]) => String(u).includes('/appointments/me')),
    ).toBe(false);
  });

  it('al profesional le ofrece las suyas, que no son las mismas', async () => {
    renderShell(PROFESIONAL, '/profesional');
    await screen.findByText('Valeria Ocampo');

    expect(menu().getByRole('link', { name: 'Mi agenda' })).toBeVisible();
    expect(menu().getByRole('link', { name: 'Mis turnos' })).toBeVisible();
    // "Buscar profesionales" es del recorrido del paciente: un profesional no
    // reserva turnos con otros desde su panel.
    expect(menu().queryByRole('link', { name: 'Buscar profesionales' })).not.toBeInTheDocument();
  });

  it('marca la sección actual para lectores de pantalla', async () => {
    renderShell(PACIENTE, '/mis-turnos');
    await screen.findByText('Marina Sosa');

    expect(menu().getByRole('link', { name: 'Mis turnos' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(menu().getByRole('link', { name: 'Panel' })).not.toHaveAttribute('aria-current');
  });

  it('identifica a quién tiene la sesión abierta y con qué rol', async () => {
    renderShell(PROFESIONAL, '/profesional');

    expect(await screen.findByText('Valeria Ocampo')).toBeVisible();
    expect(screen.getByText('Profesional')).toBeVisible();
    expect(screen.getByText('VO')).toBeVisible();
  });

  describe('en el celular, el menú es un cajón (ENG-291)', () => {
    it('test_should_open_drawer_given_menu_button', async () => {
      const user = userEvent.setup();
      renderShell(PACIENTE);
      await screen.findByText('Marina Sosa');
      const boton = screen.getByRole('button', { name: 'Abrir el menú' });
      expect(boton).toHaveAttribute('aria-expanded', 'false');
      expect(boton).toHaveAttribute('aria-controls', 'menu-principal');

      await user.click(boton);

      expect(boton).toHaveAttribute('aria-expanded', 'true');
    });

    it('test_should_close_drawer_given_escape_or_close_button', async () => {
      const user = userEvent.setup();
      renderShell(PACIENTE);
      await screen.findByText('Marina Sosa');
      const boton = screen.getByRole('button', { name: 'Abrir el menú' });

      await user.click(boton);
      await user.keyboard('{Escape}');
      expect(boton).toHaveAttribute('aria-expanded', 'false');

      await user.click(boton);
      await user.click(screen.getByRole('button', { name: 'Cerrar el menú' }));
      expect(boton).toHaveAttribute('aria-expanded', 'false');
    });

    it('test_should_close_drawer_given_a_section_is_chosen', async () => {
      const user = userEvent.setup();
      renderShell(PACIENTE);
      await screen.findByText('Marina Sosa');
      const boton = screen.getByRole('button', { name: 'Abrir el menú' });

      await user.click(boton);
      await user.click(screen.getByRole('link', { name: 'Mis turnos' }));

      expect(boton).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('ofrece cerrar sesión', async () => {
    renderShell(PACIENTE);
    await screen.findByText('Marina Sosa');

    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  });

  it('cerrar sesión pide confirmación en vez de salir de una', async () => {
    // Es un click de un solo paso que corta el trabajo en curso: en un turno o
    // una consulta abierta, hacerlo sin preguntar duele.
    const user = userEvent.setup();
    renderShell(PACIENTE);
    await screen.findByText('Marina Sosa');

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByText(/¿cerrás la sesión\?/i)).toBeVisible();
    expect(within(dialogo).getByRole('button', { name: 'Seguir acá' })).toBeVisible();
  });

  it('"Seguir acá" cierra el diálogo sin desloguear', async () => {
    const user = userEvent.setup();
    renderShell(PACIENTE);
    await screen.findByText('Marina Sosa');

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await user.click(await screen.findByRole('button', { name: 'Seguir acá' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // El menú sigue en pie: no se llamó al logout.
    expect(menu().getByRole('link', { name: 'Panel' })).toBeVisible();
  });

  it('sin sesión cargada no rompe: cae al menú de paciente', async () => {
    renderShell(null);

    // El guard es RequireAuth, no el shell. Acá solo importa que no explote
    // mientras la sesión todavía no resolvió.
    expect(await screen.findByRole('heading', { name: 'Panel' })).toBeVisible();
    expect(menu().getByRole('link', { name: 'Panel' })).toBeVisible();
  });

  it('muestra la campanita con los avisos sin leer (ENG-69)', async () => {
    renderShell(PROFESIONAL, '/profesional');

    expect(await screen.findByRole('button', { name: 'Avisos, 2 sin leer' })).toBeVisible();
  });

  it('sin sesión no pide la bandeja de avisos de nadie', async () => {
    renderShell(null);

    await screen.findByRole('heading', { name: 'Panel' });
    expect(screen.queryByRole('button', { name: /^Avisos/ })).not.toBeInTheDocument();
    const pedidos = vi.mocked(globalThis.fetch).mock.calls.map(([input]) => String(input));
    expect(pedidos.some((url) => url.includes('/notifications/me'))).toBe(false);
  });
  describe('acceso a la videoconsulta', () => {
    /** Turno de las 10:00 (13:00 UTC) del 20/08/2026. */
    const TURNO = withDeadlines({
      id: 'ap1',
      scheduledAt: '2026-08-20T13:00:00Z',
      date: '2026-08-20',
      startTime: '10:00',
      durationMinutes: 30,
      price: 12000,
      currency: 'ARS',
      status: 'CONFIRMADO',
      professional: { id: 'p1', firstName: 'Ana', lastName: 'Médica' },
      patient: { id: 'u1', firstName: 'Marina', lastName: 'Sosa' },
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    /** Cinco minutos antes del turno: la sala ya está abierta. */
    function dentroDeLaVentana() {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.setSystemTime(new Date('2026-08-20T12:55:00Z'));
    }

    it('sin consulta abierta el ítem está, pero apagado', async () => {
      renderShell(PACIENTE);
      await screen.findByText('Marina Sosa');

      const item = menu().getByText('Videoconsulta');
      expect(item).toBeVisible();
      // No es un enlace: llevaría a una ruta que necesita un turno.
      expect(menu().queryByRole('link', { name: /videoconsulta/i })).not.toBeInTheDocument();
    });

    it('el ítem apagado explica por qué', async () => {
      renderShell(PACIENTE);
      await screen.findByText('Marina Sosa');

      // `closest('[title]')` y no `closest('span')`: con la barra plegable la
      // etiqueta vive en un span anidado dentro del que lleva el title.
      expect(menu().getByText('Videoconsulta').closest('[title]')).toHaveAttribute(
        'title',
        expect.stringMatching(/turno agendado/i),
      );
    });

    it('con un turno futuro lleva a su sala de espera, sin decir "en vivo"', async () => {
      // Se puede entrar antes de hora: la sala de espera dice cuánto falta.
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.setSystemTime(new Date('2026-08-18T13:00:00Z')); // dos días antes
      renderShell(PACIENTE, '/paciente', [TURNO]);

      const enlace = await menu().findByRole('link', { name: /videoconsulta/i });
      expect(enlace).toHaveAttribute('href', '/turnos/ap1/videoconsulta');
      expect(enlace).not.toHaveTextContent(/en vivo/i);
    });

    it('con la sala abierta apunta a ese turno', async () => {
      dentroDeLaVentana();
      renderShell(PACIENTE, '/paciente', [TURNO]);

      const enlace = await menu().findByRole('link', { name: /videoconsulta/i });
      expect(enlace).toHaveAttribute('href', '/turnos/ap1/videoconsulta');
      expect(enlace).toHaveTextContent(/en vivo/i);
    });

    it('el profesional también lo tiene', async () => {
      // La consulta es de los dos: el que atiende entra por el mismo lugar.
      dentroDeLaVentana();
      renderShell(PROFESIONAL, '/profesional', [TURNO]);

      const enlace = await menu().findByRole('link', { name: /videoconsulta/i });
      expect(enlace).toHaveAttribute('href', '/turnos/ap1/videoconsulta');
    });

    it('un turno cancelado en la ventana no enciende nada', async () => {
      dentroDeLaVentana();
      renderShell(PACIENTE, '/paciente', [{ ...TURNO, status: 'CANCELADO' }]);
      await screen.findByText('Marina Sosa');

      expect(menu().queryByRole('link', { name: /videoconsulta/i })).not.toBeInTheDocument();
    });
  });
});
