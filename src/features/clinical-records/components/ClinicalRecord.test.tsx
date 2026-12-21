// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ClinicalRecord } from './ClinicalRecord';
import type { ClinicalEntry } from '../types/clinicalRecord';
import { desplegarRegistros } from '../testing/desplegarRegistros';
import { descargarPdf } from '../../../shared/lib/pdf/pdf';
import { textoDe } from '../../../shared/lib/pdf/hoja';

// El PDF se arma de verdad en `clinicalRecordPdf`; acá se mira qué se baja.
vi.mock('../../../shared/lib/pdf/pdf', () => ({ descargarPdf: vi.fn(() => Promise.resolve()) }));

const PATIENT = '11111111-1111-4111-8111-111111111111';

function makeEntry(overrides: Record<string, unknown> = {}) {
  return {
    id: 'e1',
    patientId: PATIENT,
    professionalId: 'q1',
    professional: { firstName: 'Ana', lastName: 'García' },
    sequenceNumber: 1,
    entryType: 'CONSULTA',
    fhirResourceType: 'ClinicalImpression',
    content: {
      resourceType: 'ClinicalImpression',
      description: 'Dolor lumbar de 3 días',
      note: [{ text: 'Reposo relativo' }],
    },
    consultationId: null,
    correctsEntryId: null,
    createdAt: '2026-08-27T12:00:00.000Z',
    contentHash: 'abcd1234'.repeat(8),
    previousHash: '0'.repeat(64),
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderRecord(
  props: { viewerId?: string; onCorregir?: (entry: ClinicalEntry) => void } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={queryClient}>
      <ClinicalRecord patientId={PATIENT} {...props} />
    </QueryClientProvider>,
  );
}

describe('ClinicalRecord', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  let entries: unknown[];

  beforeEach(() => {
    entries = [];
    fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((): Promise<Response> => Promise.resolve(jsonResponse(entries)));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  describe('listado', () => {
    /**
     * El hash y la posición en la cadena no se muestran: son datos internos del
     * modelo de integridad, no información clínica. En cada tarjeta se leían
     * como un id de debug, y nadie compara un hash a ojo.
     */
    it('no muestra el hash ni la posición en la cadena', async () => {
      entries = [makeEntry()];
      renderRecord();

      await screen.findByText('Dolor lumbar de 3 días');
      expect(screen.queryByText(/abcd1234/)).not.toBeInTheDocument();
      expect(screen.queryByText(/sellada en la cadena/i)).not.toBeInTheDocument();
    });

    it('el encabezado impreso dice qué es, cuándo se sacó y cuántos registros trae', async () => {
      entries = [makeEntry()];
      renderRecord();

      await screen.findByText('Dolor lumbar de 3 días');
      // Está en el DOM y oculto en pantalla (`hidden print:block`): jsdom no evalúa `print:`.
      expect(
        screen.getAllByRole('heading', { name: 'Historia clínica', hidden: true }),
      ).toHaveLength(2); // el de lectores de pantalla y el del encabezado impreso
      expect(screen.getByText(/impresa el/i)).toHaveTextContent(/1 registros/);
    });

    it('muestra la hora en 24 h y en horario de Buenos Aires', async () => {
      // 23:30 UTC = 20:30 en Buenos Aires; en 12 h saldría "08:30 p. m.".
      entries = [makeEntry({ createdAt: '2026-08-27T23:30:00.000Z' })];
      renderRecord();

      const fila = await screen.findByText(/Firmada por/);
      expect(fila).toHaveTextContent('20:30');
      expect(fila).not.toHaveTextContent(/[ap]\. ?m\./i);
    });

    it('muestra lo más reciente primero', async () => {
      entries = [
        makeEntry({ id: 'vieja', sequenceNumber: 1, content: { description: 'La vieja' } }),
        makeEntry({ id: 'nueva', sequenceNumber: 2, content: { description: 'La nueva' } }),
      ];
      renderRecord();
      await desplegarRegistros();

      await screen.findByRole('heading', { name: 'La nueva' });
      const items = screen.getAllByRole('article');
      expect(items[0]).toHaveTextContent('La nueva');
    });

    /**
     * El vínculo va en los dos sentidos. Sin el lado de la corregida, quien lee
     * la original no se entera de que hay una corrección más abajo — que es
     * justamente lo que la cadena tiene que hacer visible (ENG-100).
     */
    it('enlaza la corrección con la entrada que corrige, en los dos sentidos', async () => {
      entries = [
        makeEntry({ id: 'vieja', sequenceNumber: 1, content: { description: 'La original' } }),
        makeEntry({
          id: 'correccion',
          sequenceNumber: 2,
          entryType: 'CORRECCION',
          correctsEntryId: 'vieja',
          content: { description: 'La corrige' },
        }),
      ];
      renderRecord();
      await desplegarRegistros();

      // El enlace dice a dónde lleva. Antes decía "entrada #1", que es la
      // posición en la cadena: un dato interno que obliga a buscar a mano.
      // La línea de tiempo muestra la versión vigente: la original va plegada
      // dentro de su corrección y se abre a un toque. Nada desaparece.
      await screen.findByRole('heading', { name: 'La corrige' });
      expect(screen.queryByRole('heading', { name: 'La original' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByText('Ver versión original'));
      const version = screen.getByRole('region', { name: 'Versión original' });
      expect(version).toHaveTextContent('La original');
      expect(version).toBeVisible();
    });

    /**
     * En angosto el vínculo despliega la otra punta debajo de su fila. Si un
     * filtro la esconde, la fila no está dibujada: se limpian los filtros para
     * que el click lleve a algún lado.
     */
    it('con un filtro que deja afuera la corrección, la original se muestra en la línea de tiempo', async () => {
      entries = [
        makeEntry({ id: 'vieja', sequenceNumber: 1, content: { description: 'La original' } }),
        makeEntry({
          id: 'correccion',
          sequenceNumber: 2,
          entryType: 'CORRECCION',
          correctsEntryId: 'vieja',
          content: { description: 'La corrige' },
        }),
      ];
      renderRecord();
      await screen.findByText('La corrige');
      expect(screen.queryByText('La original')).not.toBeInTheDocument();

      await userEvent.click(
        within(screen.getByRole('radiogroup', { name: /tipo de registro/i })).getByRole('radio', {
          name: 'Consultas',
        }),
      );

      // Nada desaparece: sin su corrección a la vista, la original se muestra.
      expect(await screen.findByText('La original')).toBeInTheDocument();
      expect(screen.queryByText('La corrige')).not.toBeInTheDocument();
    });

    it('con correcciones encadenadas muestra solo la vigente y todas las anteriores plegadas', async () => {
      entries = [
        makeEntry({ id: 'a', sequenceNumber: 1, content: { description: 'Versión A' } }),
        makeEntry({
          id: 'b',
          sequenceNumber: 2,
          entryType: 'CORRECCION',
          correctsEntryId: 'a',
          content: { description: 'Versión B' },
        }),
        makeEntry({
          id: 'c',
          sequenceNumber: 3,
          entryType: 'CORRECCION',
          correctsEntryId: 'b',
          content: { description: 'Versión C' },
        }),
      ];
      renderRecord();
      await desplegarRegistros();

      await screen.findByRole('heading', { name: 'Versión C' });
      expect(screen.queryByRole('heading', { name: 'Versión B' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByText('Ver versiones anteriores (2)'));
      expect(screen.getByRole('region', { name: 'Versión anterior' })).toHaveTextContent(
        'Versión B',
      );
      expect(screen.getByRole('region', { name: 'Versión original' })).toHaveTextContent(
        'Versión A',
      );
    });

    /** La corregida puede no estar en la lista que se recibió. */
    it('si no tiene a qué enlazar, lo dice sin romperse', async () => {
      entries = [makeEntry({ entryType: 'CORRECCION', correctsEntryId: 'fuera-de-la-lista' })];
      renderRecord();
      await desplegarRegistros();

      // Sin destino no se ofrece el enlace, pero el hecho se sigue diciendo.
      expect(
        await screen.findByText(/corrige un registro anterior, que se conserva sin cambios/i),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /ver el registro original/i }),
      ).not.toBeInTheDocument();
    });

    /**
     * Las entradas sembradas son `Encounter`, `Condition`, `MedicationRequest` y
     * `DiagnosticReport` con claves propias, no el `ClinicalImpression` que
     * escribe la app — y la tabla es append-only, así que no se pueden migrar.
     * Sin el camino de respaldo la tarjeta sale sin una sola línea de contenido.
     */
    it('muestra el contenido aunque el recurso no sea el que escribe la app', async () => {
      entries = [
        makeEntry({
          entryType: 'PRESCRIPCION',
          fhirResourceType: 'MedicationRequest',
          content: { medicamento: 'Enalapril', dosis: '10 mg', fecha_real: '2026-08-20' },
        }),
      ];
      renderRecord();
      await desplegarRegistros();

      // El primer campo del recurso es el titular de la tarjeta: el medicamento
      // es lo que resume una prescripción, igual que el motivo resume una
      // consulta. El resto va a la grilla, con su rótulo.
      expect(await screen.findByRole('heading', { name: 'Enalapril' })).toBeInTheDocument();
      expect(screen.getByText('Dosis')).toBeInTheDocument();
      expect(screen.getByText('10 mg')).toBeInTheDocument();
      // Sin rótulo conocido, la clave se humaniza en vez de perderse.
      expect(screen.getByText('Fecha real')).toBeInTheDocument();
    });

    it('no rompe con un content de forma inesperada', async () => {
      entries = [makeEntry({ content: 'texto suelto' })];
      renderRecord();
      await desplegarRegistros();

      // La entrada se sigue mostrando —fecha y firma— aunque no haya nada
      // legible adentro: es una historia clínica, y perder el registro es peor
      // que mostrarlo sin contenido.
      expect(await screen.findByText(/no tiene contenido legible/i)).toBeInTheDocument();
      expect(screen.getAllByText(/firmada por Ana García/i).length).toBeGreaterThan(0);
    });
  });

  /**
   * ENG-60 cambió el `[]` de ENG-58 por un 403 explícito para quien no tiene
   * relación con el paciente. Es un error accionable —conseguí un turno— y no
   * uno a reintentar, así que la pantalla lo separa de una caída del backend.
   */
  describe('errores', () => {
    function failWith(status: number, message: string) {
      fetchSpy.mockImplementation(
        (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
          (init?.method ?? 'GET') === 'POST'
            ? Promise.resolve(jsonResponse(makeEntry(), 201))
            : Promise.resolve(jsonResponse({ message }, status)),
      );
    }

    it('explica el 403 en vez de invitar a reintentar', async () => {
      failWith(403, 'Solo podés ver la historia clínica de un paciente con el que tenés un turno.');
      renderRecord();

      const alerta = await screen.findByRole('alert');
      expect(alerta).toHaveTextContent(/con el que tenés un turno/i);
      expect(alerta).toHaveTextContent(/reservado, confirmado o ya completado/i);
      expect(alerta).not.toHaveTextContent(/probá de nuevo/i);
    });

    it('ante una caída del backend sí ofrece reintentar', async () => {
      failWith(500, 'Se cayó el servidor.');
      renderRecord();

      // `useClinicalRecord` reintenta una vez ante un 5xx (no ante un 4xx) y el
      // backoff de react-query se come el segundo por defecto de `findBy`.
      const alerta = await screen.findByRole('alert', {}, { timeout: 3000 });
      expect(alerta).toHaveTextContent(/se cayó el servidor/i);
      expect(alerta).toHaveTextContent(/probá de nuevo/i);
    });

    /** Un 403 no puede parecer un paciente sin historia: son cosas distintas y
     *  llevan a acciones distintas. */
    it('un 403 no muestra el vacío', async () => {
      failWith(403, 'Sin acceso.');
      renderRecord();

      await screen.findByRole('alert');
      expect(screen.queryByText(/no hay entradas para mostrar/i)).not.toBeInTheDocument();
    });
  });

  /**
   * Los filtros del canvas. Una historia real tiene decenas de entradas de
   * varios profesionales; sin filtros la única herramienta es scrollear.
   */
  describe('filtros', () => {
    beforeEach(() => {
      entries = [
        makeEntry({ id: 'e1', sequenceNumber: 1, content: { description: 'La consulta' } }),
        makeEntry({
          id: 'e2',
          sequenceNumber: 2,
          entryType: 'PRESCRIPCION',
          professional: { firstName: 'Martín', lastName: 'Olivares' },
          content: { description: 'La prescripción' },
        }),
      ];
    });

    it('filtra por tipo sin volver a pedir la historia', async () => {
      renderRecord();
      await screen.findByText('La consulta');
      const antes = fetchSpy.mock.calls.length;

      await userEvent.click(
        within(screen.getByRole('radiogroup', { name: /tipo de registro/i })).getByRole('radio', {
          name: 'Prescripciones',
        }),
      );

      expect(screen.queryByText('La consulta')).not.toBeInTheDocument();
      expect(screen.getByText('La prescripción')).toBeInTheDocument();
      // Cada lectura de la HC deja una fila en `audit_logs` (Ley 26.529):
      // filtrar no puede generar accesos que no ocurrieron.
      expect(fetchSpy.mock.calls.length).toBe(antes);
    });

    it('filtra por profesional', async () => {
      renderRecord();
      await screen.findByText('La consulta');

      await userEvent.click(screen.getByRole('button', { name: /^Profesional:/ }));
      await userEvent.click(screen.getByRole('option', { name: 'Martín Olivares' }));

      expect(screen.queryByText('La consulta')).not.toBeInTheDocument();
      expect(screen.getByText('La prescripción')).toBeInTheDocument();
    });

    it('cuando ningún filtro coincide lo explica y ofrece la salida', async () => {
      renderRecord();
      await screen.findByText('La consulta');

      // Los registros son de agosto y septiembre de 2026: en el último mes no
      // hay ninguno.
      await userEvent.click(screen.getByRole('button', { name: /^Fecha:/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Último mes' }));

      expect(screen.getByText(/ninguna entrada coincide con esos filtros/i)).toBeInTheDocument();

      // Está arriba, junto al contador, y también en el aviso del vacío.
      await userEvent.click(screen.getAllByRole('button', { name: /limpiar filtros/i })[0]);
      expect(screen.getByText('La consulta')).toBeInTheDocument();
    });

    it('busca en el contenido sin tildes ni mayúsculas', async () => {
      renderRecord();
      await screen.findByText('La consulta');

      await userEvent.type(screen.getByRole('searchbox'), 'PRESCRIPCION');

      expect(screen.queryByText('La consulta')).not.toBeInTheDocument();
      expect(screen.getByText('La prescripción')).toBeInTheDocument();
    });

    it('agrupa los registros por mes', async () => {
      entries = [
        makeEntry({ id: 'e1', sequenceNumber: 1, createdAt: '2026-08-27T12:00:00.000Z' }),
        makeEntry({ id: 'e2', sequenceNumber: 2, createdAt: '2026-09-03T12:00:00.000Z' }),
      ];
      renderRecord();

      expect(await screen.findByRole('heading', { name: /septiembre 2026/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /agosto 2026/i })).toBeInTheDocument();
    });

    it('no ofrece un desplegable con una sola opción', async () => {
      entries = [makeEntry()];
      renderRecord();
      await screen.findByText('Dolor lumbar de 3 días');

      // Un filtro con un único valor no filtra nada y ocupa lo mismo.
      expect(
        screen.queryByRole('radiogroup', { name: /tipo de registro/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/profesional/i)).not.toBeInTheDocument();
    });

    /**
     * ENG-231: "Descargar PDF" baja un archivo, sin el diálogo de impresión.
     * Antes, el backend registra quién la descargó; sin ese registro no hay PDF.
     */
    describe('descargar en PDF (ENG-231)', () => {
      const exportaciones = () =>
        (fetchSpy.mock.calls as [RequestInfo | URL, RequestInit | undefined][]).filter(([url]) =>
          String(url).endsWith('/clinical-record/exports'),
        );

      function conExportacion(respuesta: () => Response) {
        fetchSpy.mockImplementation((url: RequestInfo | URL) =>
          Promise.resolve(String(url).endsWith('/exports') ? respuesta() : jsonResponse(entries)),
        );
      }

      beforeEach(() => {
        vi.mocked(descargarPdf).mockClear();
        conExportacion(() => new Response(null, { status: 204 }));
      });

      it('registra la descarga y baja el PDF de la historia, sin imprimir', async () => {
        const print = vi.spyOn(window, 'print').mockImplementation(() => {});
        renderRecord();
        await screen.findByText('La consulta');

        await userEvent.click(screen.getByRole('button', { name: /descargar historia en pdf/i }));

        await waitFor(() => expect(descargarPdf).toHaveBeenCalledTimes(1));
        expect(print).not.toHaveBeenCalled();
        const [url, init] = exportaciones()[0];
        expect(String(url)).toContain(`/patients/${PATIENT}/clinical-record/exports`);
        expect(init?.method).toBe('POST');
        expect(JSON.parse(String(init?.body))).toEqual({ entryCount: 2, filtered: false });

        const [doc, archivo] = vi.mocked(descargarPdf).mock.calls[0];
        expect(archivo).toMatch(/^historia-clinica-\d{4}-\d{2}-\d{2}\.pdf$/);
        const texto = textoDe(doc.content);
        expect(texto).toContain('Historia clínica');
        expect(texto).toContain('La consulta');
        expect(texto).toContain('La prescripción');
      });

      it('con filtros baja solo lo filtrado y lo registra así', async () => {
        renderRecord();
        await screen.findByText('La consulta');
        await userEvent.click(
          within(screen.getByRole('radiogroup', { name: /tipo de registro/i })).getByRole('radio', {
            name: 'Prescripciones',
          }),
        );

        await userEvent.click(screen.getByRole('button', { name: /descargar historia en pdf/i }));

        await waitFor(() => expect(descargarPdf).toHaveBeenCalledTimes(1));
        expect(JSON.parse(String(exportaciones()[0][1]?.body))).toEqual({
          entryCount: 1,
          filtered: true,
        });
        const texto = textoDe(vi.mocked(descargarPdf).mock.calls[0][0].content);
        expect(texto).toContain('1 de 2 registros (con filtros)');
        expect(texto).not.toContain('La consulta');
      });

      it('si el backend no pudo registrar la descarga, no baja nada y lo dice', async () => {
        conExportacion(() =>
          jsonResponse(
            {
              message:
                'No pudimos registrar la descarga de la historia clínica, así que no la generamos. Probá de nuevo en unos minutos.',
            },
            500,
          ),
        );
        renderRecord();
        await screen.findByText('La consulta');

        await userEvent.click(screen.getByRole('button', { name: /descargar historia en pdf/i }));

        expect(await screen.findByRole('alert')).toHaveTextContent(/no la generamos/);
        expect(descargarPdf).not.toHaveBeenCalled();
      });
    });
  });

  /**
   * Quién ve el botón de corregir (ENG-100).
   *
   * Es la mitad de la historia que vive en el front: el backend rechaza igual una
   * corrección de otro profesional (403) o de una entrada ya corregida (409), y
   * acá se evita ofrecer un botón que iba a terminar en ese error.
   */
  describe('corrección (ENG-100)', () => {
    const AUTOR = 'q1';
    const OTRO = 'q2';

    const boton = () => screen.queryByRole('button', { name: /corregir esta entrada/i });

    it('el paciente no ve el botón: no le pasan viewerId', async () => {
      // Quien firma —y quien corrige— un asiento clínico es el profesional.
      entries = [makeEntry()];
      renderRecord();

      await screen.findByText('Dolor lumbar de 3 días');
      expect(boton()).not.toBeInTheDocument();
    });

    it('no lo ofrece sobre la entrada que firmó otro profesional', async () => {
      // La pantalla del profesional lista la HC completa desde ENG-60, con las
      // entradas de todos.
      entries = [makeEntry({ professionalId: OTRO })];
      renderRecord({ viewerId: AUTOR, onCorregir: vi.fn() });

      await screen.findByText('Dolor lumbar de 3 días');
      expect(boton()).not.toBeInTheDocument();
    });

    it('lo ofrece sobre la entrada propia', async () => {
      entries = [makeEntry({ professionalId: AUTOR })];
      renderRecord({ viewerId: AUTOR, onCorregir: vi.fn() });
      await desplegarRegistros();

      await screen.findByRole('heading', { name: 'Dolor lumbar de 3 días' });
      expect(boton()).toBeInTheDocument();
    });

    it('no lo ofrece sobre una entrada que ya tiene corrección', async () => {
      // Hay que corregir la corrección, no el original: así el historial queda
      // lineal y se sabe cuál es el dato vigente.
      entries = [
        makeEntry({ id: 'e1', professionalId: AUTOR, sequenceNumber: 1 }),
        makeEntry({
          id: 'e2',
          professionalId: AUTOR,
          sequenceNumber: 2,
          entryType: 'CORRECCION',
          correctsEntryId: 'e1',
          content: {
            resourceType: 'ClinicalImpression',
            description: 'Dolor lumbar de 3 dias, corregido',
          },
        }),
      ];
      renderRecord({ viewerId: AUTOR, onCorregir: vi.fn() });
      await desplegarRegistros();

      await screen.findByRole('heading', { name: 'Dolor lumbar de 3 dias, corregido' });

      // El único botón que queda es el de la corrección, que todavía no fue
      // corregida.
      expect(screen.getAllByRole('button', { name: /corregir esta entrada/i })).toHaveLength(1);
      // La original quedó plegada dentro de la corrección, sin botón de corregir.
      expect(screen.getByText('Ver versión original')).toBeInTheDocument();
    });

    it('avisa con qué entrada, para que la pantalla abra el diálogo', async () => {
      const onCorregir = vi.fn();
      entries = [makeEntry({ id: 'e1', professionalId: AUTOR })];
      renderRecord({ viewerId: AUTOR, onCorregir });
      await desplegarRegistros();

      await screen.findByRole('heading', { name: 'Dolor lumbar de 3 días' });
      await userEvent.click(boton() as HTMLElement);

      expect(onCorregir).toHaveBeenCalledWith(expect.objectContaining({ id: 'e1' }));
    });

    it('un filtro puesto no habilita corregir una entrada ya corregida', async () => {
      // Los vínculos se calculan sobre la cadena completa: si se calcularan sobre
      // lo visible, filtrar por tipo escondería la corrección y el original
      // volvería a ofrecer el botón.
      entries = [
        makeEntry({ id: 'e1', professionalId: AUTOR, sequenceNumber: 1 }),
        makeEntry({
          id: 'e2',
          professionalId: AUTOR,
          sequenceNumber: 2,
          entryType: 'CORRECCION',
          correctsEntryId: 'e1',
        }),
      ];
      renderRecord({ viewerId: AUTOR, onCorregir: vi.fn() });
      const tipos = await screen.findByRole('radiogroup', { name: /tipo de registro/i });

      // Se deja solo CONSULTA, así la corrección sale de la lista.
      await userEvent.click(within(tipos).getByRole('radio', { name: 'Consultas' }));

      expect(boton()).not.toBeInTheDocument();
    });
  });
});
