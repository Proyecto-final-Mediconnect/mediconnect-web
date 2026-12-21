// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { CatalogPage } from './CatalogPage';
import type { ProfessionalCard, ProfessionalsPage } from '../features/catalog/types/catalog';

const SPECIALTIES = [
  { id: '11111111-1111-4111-8111-111111111111', name: 'Cardiología' },
  { id: '22222222-2222-4222-8222-222222222222', name: 'Pediatría' },
];

function card(i: number, overrides: Partial<ProfessionalCard> = {}): ProfessionalCard {
  return {
    id: `pro-${i}`,
    firstName: `Nombre${i}`,
    lastName: `Apellido${i}`,
    photoUrl: null,
    primarySpecialty: SPECIALTIES[0],
    specialties: [SPECIALTIES[0]],
    price: 10000 + i,
    currency: 'ARS',
    ...overrides,
  };
}

function page(
  cards: ProfessionalCard[],
  meta: Partial<ProfessionalsPage['meta']> = {},
): ProfessionalsPage {
  return {
    data: cards,
    meta: {
      page: 1,
      limit: 20,
      total: cards.length,
      totalPages: 1,
      hasNextPage: false,
      ...meta,
    },
  };
}

/** URLs de /catalog/professionals pedidas, en orden. */
let professionalRequests: string[];
/** Respuestas encoladas para /catalog/professionals (la última se repite). */
let professionalResponses: ProfessionalsPage[];
let specialtiesStatus: number;
/** Sesión que devuelve `GET /me`. `null` = visitante anónimo (401). */
let sesion: { id: string; email: string; role: string } | null;

function mockFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = String(input);

    // El catálogo público ahora SÍ pregunta quién sos: la barra muestra la sesión
    // y el botón de reservar cambia según el rol.
    if (url.endsWith('/me')) {
      return Promise.resolve(
        sesion
          ? new Response(JSON.stringify(sesion), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          : new Response(null, { status: 401 }),
      );
    }

    if (url.endsWith('/specialties')) {
      return Promise.resolve(
        new Response(
          specialtiesStatus === 200
            ? JSON.stringify(SPECIALTIES)
            : JSON.stringify({ message: 'boom' }),
          {
            status: specialtiesStatus,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
    }

    if (url.includes('/catalog/professionals')) {
      professionalRequests.push(url);
      const next =
        professionalResponses.length > 1
          ? professionalResponses.shift()!
          : professionalResponses[0];
      return Promise.resolve(
        new Response(JSON.stringify(next), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }

    throw new Error(`Request inesperado en el catálogo: ${url}`);
  });
}

function renderCatalog() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CatalogPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Último request de listado, parseado en pares clave/valor. */
function lastQuery(): Record<string, string> {
  const url = professionalRequests[professionalRequests.length - 1];
  return Object.fromEntries(new URL(url).searchParams);
}

/**
 * Especialidades del último request. Va aparte de `lastQuery()` porque
 * `Object.fromEntries` se queda con la última aparición de una clave repetida, y
 * `specialtyId` viaja una vez por especialidad tildada.
 */
function lastSpecialties(): string[] {
  const url = professionalRequests[professionalRequests.length - 1];
  return new URL(url).searchParams.getAll('specialtyId');
}

/** Tilda o destilda una especialidad por su nombre visible. */
function chip(name: string) {
  return screen.getByRole('checkbox', { name });
}

describe('CatalogPage (ENG-49)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    professionalRequests = [];
    professionalResponses = [page([card(1), card(2)])];
    specialtiesStatus = 200;
    sesion = null;
    mockFetch();
  });

  afterEach(cleanup);

  /**
   * Este test decía lo contrario —"sin pedir sesión"— y verificaba que no se
   * llamara a `/auth/me`. Nunca protegió nada: el endpoint real es `/me`, así que
   * pasaba igual aunque la página pidiera la sesión.
   *
   * Ahora el catálogo público sí la pide, a propósito: sin saber quién mira, un
   * profesional logueado tocaba "Reservar turno" y el guard lo devolvía a su panel
   * sin ninguna explicación. Se deja escrito para que el cambio se lea como una
   * decisión y no como un descuido.
   */
  it('pregunta por la sesión, porque el botón de reservar depende del rol', async () => {
    const fetchSpy = mockFetch();
    renderCatalog();

    expect(await screen.findByText('Nombre1 Apellido1')).toBeVisible();

    const urls = fetchSpy.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.endsWith('/me'))).toBe(true);
  });

  it('al visitante anónimo le ofrece reservar: el login lo trae de vuelta', async () => {
    renderCatalog();

    const enlaces = await screen.findAllByRole('link', { name: 'Reservar turno' });
    expect(enlaces[0]).toHaveAttribute('href', '/profesionales/pro-1/turnos');
  });

  it('al profesional logueado no le ofrece reservar, y le dice por qué', async () => {
    sesion = { id: 'u-1', email: 'pro@test.test', role: 'PROFESIONAL' };
    renderCatalog();

    expect(await screen.findByText('Nombre1 Apellido1')).toBeVisible();

    await waitFor(() =>
      expect(screen.queryAllByRole('link', { name: 'Reservar turno' })).toHaveLength(0),
    );
    expect(screen.getAllByText(/Las reservas son para cuentas de paciente/)[0]).toBeVisible();
  });

  it('test_should_name_tab_given_catalog_page', async () => {
    // ENG-303: la pestaña dice dónde está, no solo «MediConnect».
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');
    expect(document.title).toBe('Buscar profesionales · MediConnect');
  });

  it('pide 20 por página en la primera carga', async () => {
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    expect(lastQuery()).toEqual({ page: '1', limit: '20' });
  });

  it('muestra el total de resultados', async () => {
    professionalResponses = [page([card(1), card(2)], { total: 2 })];
    renderCatalog();

    expect(await screen.findByText('2 profesionales disponibles')).toBeVisible();
  });

  it('filtra por especialidad sin recargar la página', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    professionalResponses = [page([card(9)])];
    await user.click(await screen.findByRole('checkbox', { name: 'Pediatría' }));

    await waitFor(() => expect(lastSpecialties()).toEqual([SPECIALTIES[1].id]));
    expect(await screen.findByText('Nombre9 Apellido9')).toBeVisible();
    // Sigue siendo la misma SPA: la lista se reemplazó, no hubo navegación.
    expect(screen.getByRole('heading', { name: 'Buscar profesionales' })).toBeVisible();
  });

  it('filtra por varias especialidades a la vez', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    await user.click(await screen.findByRole('checkbox', { name: 'Cardiología' }));
    await waitFor(() => expect(lastSpecialties()).toEqual([SPECIALTIES[0].id]));

    await user.click(chip('Pediatría'));

    // Las dos viajan: el backend las resuelve como "alguna de estas", así que
    // sumar una especialidad amplía el resultado en vez de reemplazarlo.
    await waitFor(() => expect(lastSpecialties()).toEqual([SPECIALTIES[0].id, SPECIALTIES[1].id]));
    expect(chip('Cardiología')).toBeChecked();
    expect(chip('Pediatría')).toBeChecked();
    // La ayuda dice lo mismo que antes, más corto: el panel de filtros pasó a
    // ser una barra lateral angosta y la frase larga entraba en cuatro renglones.
    expect(screen.getByText(/alguna de las 2 elegidas/)).toBeVisible();
  });

  it('destildar una especialidad conserva las demás', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    await user.click(await screen.findByRole('checkbox', { name: 'Cardiología' }));
    await user.click(chip('Pediatría'));
    await waitFor(() => expect(lastSpecialties()).toHaveLength(2));

    await user.click(chip('Cardiología'));

    await waitFor(() => expect(lastSpecialties()).toEqual([SPECIALTIES[1].id]));
    expect(chip('Cardiología')).not.toBeChecked();
  });

  it('destildar la última especialidad vuelve al catálogo completo', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    await user.click(await screen.findByRole('checkbox', { name: 'Pediatría' }));
    await waitFor(() => expect(lastSpecialties()).toHaveLength(1));

    await user.click(chip('Pediatría'));

    // Sin ninguna tildada NO se manda el parámetro: "sin filtro" y no "ninguna
    // especialidad", que dejaría la lista vacía.
    await waitFor(() => expect(lastSpecialties()).toEqual([]));
  });

  it('el orden de los chips no depende del orden en que se tildan', async () => {
    // Mismo conjunto elegido = mismo query string, para no partir la caché de
    // React Query en una entrada por cada orden de clics.
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    await user.click(await screen.findByRole('checkbox', { name: 'Pediatría' }));
    await user.click(chip('Cardiología'));

    await waitFor(() => expect(lastSpecialties()).toEqual([SPECIALTIES[0].id, SPECIALTIES[1].id]));
  });

  it('vuelve a la página 1 al cambiar un filtro', async () => {
    const user = userEvent.setup();
    professionalResponses = [page([card(1)], { hasNextPage: true, total: 40, totalPages: 2 })];
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    professionalResponses = [page([card(2)], { page: 2 })];
    await user.click(screen.getByRole('button', { name: /ver más/i }));
    await waitFor(() => expect(lastQuery().page).toBe('2'));

    professionalResponses = [page([card(9)])];
    await user.click(chip('Pediatría'));

    await waitFor(() => expect(lastQuery().page).toBe('1'));
  });

  it('filtra por rango de precio', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    await user.type(screen.getByLabelText('Precio mínimo'), '5000');
    await user.type(screen.getByLabelText('Precio máximo'), '15000');

    await waitFor(() => expect(lastQuery()).toMatchObject({ minPrice: '5000', maxPrice: '15000' }));
  });

  it('no consulta al backend con un rango de precio invertido', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    await user.type(screen.getByLabelText('Precio mínimo'), '9000');
    await user.type(screen.getByLabelText('Precio máximo'), '100');

    expect(
      await screen.findByText('El precio máximo debe ser mayor o igual que el mínimo.'),
    ).toBeVisible();
    // El backend responde 400 ante maxPrice < minPrice: nunca se le pide.
    await waitFor(() => {
      expect(professionalRequests.some((url) => url.includes('maxPrice=100'))).toBe(false);
    });
  });

  it('mantiene los filtros válidos mientras el rango de precio está invertido', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    await user.click(chip('Pediatría'));
    await waitFor(() => expect(lastSpecialties()).toEqual([SPECIALTIES[1].id]));

    // Tipear el precio máximo pasa por estados inválidos ("1" < 9000). La lista
    // no puede saltar al catálogo entero: la especialidad elegida sigue puesta.
    await user.type(screen.getByLabelText('Precio mínimo'), '9000');
    await user.type(screen.getByLabelText('Precio máximo'), '1');

    expect(
      await screen.findByText('El precio máximo debe ser mayor o igual que el mínimo.'),
    ).toBeVisible();
    await waitFor(() => expect(lastSpecialties()).toEqual([SPECIALTIES[1].id]));
    // El único request sin especialidad es la carga inicial de la página.
    expect(professionalRequests.filter((url) => !url.includes('specialtyId'))).toHaveLength(1);
  });

  it('muestra un mensaje claro cuando los filtros no dan resultados', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    professionalResponses = [page([], { total: 0, totalPages: 0 })];
    await user.click(chip('Pediatría'));

    expect(await screen.findByText('No encontramos profesionales')).toBeVisible();
    expect(screen.getByText(/Ningún profesional coincide con los filtros/)).toBeVisible();
  });

  it('distingue el catálogo vacío de la búsqueda sin resultados', async () => {
    professionalResponses = [page([], { total: 0, totalPages: 0 })];
    renderCatalog();

    expect(await screen.findByText(/Todavía no hay profesionales verificados/)).toBeVisible();
  });

  describe('búsqueda por texto (ENG-233)', () => {
    it('se la pide al backend, así encuentra a quien todavía no se cargó', async () => {
      const user = userEvent.setup();
      renderCatalog();
      await screen.findByText('Nombre1 Apellido1');

      professionalResponses = [page([card(37)], { total: 1 })];
      await user.type(screen.getByLabelText('¿A quién necesitás ver?'), '  Nombre37 ');

      expect(await screen.findByText('Nombre37 Apellido37')).toBeVisible();
      expect(lastQuery()).toMatchObject({ search: 'Nombre37', page: '1' });
      expect(screen.queryByText('Nombre1 Apellido1')).not.toBeInTheDocument();
    });

    it('espera a que se deje de escribir: no sale un pedido por tecla', async () => {
      const user = userEvent.setup();
      renderCatalog();
      await screen.findByText('Nombre1 Apellido1');

      await user.type(screen.getByLabelText('¿A quién necesitás ver?'), 'pediatría');

      await waitFor(() => expect(lastQuery().search).toBe('pediatría'));
      expect(professionalRequests.filter((url) => url.includes('search='))).toHaveLength(1);
    });

    it('sin resultados dice qué se buscó', async () => {
      const user = userEvent.setup();
      renderCatalog();
      await screen.findByText('Nombre1 Apellido1');

      professionalResponses = [page([], { total: 0, totalPages: 0 })];
      await user.type(screen.getByLabelText('¿A quién necesitás ver?'), 'zzz');

      expect(await screen.findByText('No encontramos profesionales')).toBeVisible();
      expect(screen.getByText(/No hay resultados para “zzz”/)).toBeVisible();
    });

    it('"Limpiar" también borra la búsqueda', async () => {
      const user = userEvent.setup();
      renderCatalog();
      await screen.findByText('Nombre1 Apellido1');

      await user.type(screen.getByLabelText('¿A quién necesitás ver?'), 'zzz');
      await waitFor(() => expect(lastQuery().search).toBe('zzz'));

      await user.click(screen.getByRole('button', { name: /limpiar/i }));

      expect(screen.getByLabelText('¿A quién necesitás ver?')).toHaveValue('');
      await waitFor(() => expect(lastQuery().search).toBeUndefined());
    });
  });

  it('permite limpiar los filtros aplicados', async () => {
    const user = userEvent.setup();
    renderCatalog();
    await screen.findByText('Nombre1 Apellido1');

    await user.click(chip('Pediatría'));
    await waitFor(() => expect(lastSpecialties()).toHaveLength(1));

    await user.click(screen.getByRole('button', { name: /limpiar/i }));

    await waitFor(() => expect(lastSpecialties()).toEqual([]));
  });

  describe('sin datos inventados (ENG-150)', () => {
    it('no ofrece filtros de disponibilidad ni de calificación', async () => {
      renderCatalog();
      await screen.findByText('Nombre1 Apellido1');

      expect(screen.queryByLabelText('Disponibilidad')).not.toBeInTheDocument();
      expect(screen.queryByText('Calificación mínima')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '4.5+' })).not.toBeInTheDocument();
    });

    it('las tarjetas dicen que no hay reseñas en vez de un puntaje', async () => {
      renderCatalog();
      await screen.findByText('Nombre1 Apellido1');

      expect(screen.getAllByText('Sin reseñas todavía').length).toBeGreaterThan(0);
      expect(screen.queryByText('Próximo turno')).not.toBeInTheDocument();
      expect(screen.queryByText(/años de experiencia/)).not.toBeInTheDocument();
    });
  });

  describe('scroll infinito', () => {
    it('acumula la página siguiente en vez de reemplazar la lista', async () => {
      const user = userEvent.setup();
      professionalResponses = [
        page([card(1)], { hasNextPage: true, total: 40, totalPages: 2 }),
        page([card(2)], { page: 2, hasNextPage: false, total: 40, totalPages: 2 }),
      ];
      renderCatalog();
      await screen.findByText('Nombre1 Apellido1');

      await user.click(screen.getByRole('button', { name: /ver más/i }));

      expect(await screen.findByText('Nombre2 Apellido2')).toBeVisible();
      expect(screen.getByText('Nombre1 Apellido1')).toBeVisible();
      expect(lastQuery().page).toBe('2');
    });

    it('esconde el botón cuando no quedan más páginas', async () => {
      renderCatalog();
      await screen.findByText('Nombre1 Apellido1');

      expect(screen.queryByRole('button', { name: /ver más/i })).not.toBeInTheDocument();
    });
  });

  it('ofrece reintentar si el listado falla', async () => {
    vi.restoreAllMocks();
    // Una Response nueva por llamada: el body de una sola se consume en el
    // primer `.json()` y el segundo request vería un stream ya leído.
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ message: 'Se cayó el servidor.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    renderCatalog();

    expect(await screen.findByText('Se cayó el servidor.')).toBeVisible();
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeVisible();
  });

  it('el catálogo sigue usable si falla la carga de especialidades', async () => {
    specialtiesStatus = 500;
    renderCatalog();

    expect(await screen.findByText('Nombre1 Apellido1')).toBeVisible();
    const filtros = screen.getByRole('region', { name: 'Filtros del catálogo' });
    expect(within(filtros).getByText('No pudimos cargar las especialidades.')).toBeVisible();
  });
});
