// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { RecordAccesses } from './RecordAccesses';
import type { ClinicalRecordAccessPage } from '../types/clinicalRecord';

/** ENG-165 — el paciente ve qué profesionales abrieron su historia clínica. */

const ANA = {
  id: 'log-1',
  profesional: { nombre: 'Ana García', especialidad: 'Cardiología', matricula: 'MP 45120' },
  el: '2026-10-30T15:00:00.000Z',
};

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderAccesses(paginas: Record<number, ClinicalRecordAccessPage>, ruta = '/') {
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const pagina = Number(new URL(String(input)).searchParams.get('pagina') ?? '1');
    return Promise.resolve(json(paginas[pagina]));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[ruta]}>
        <RecordAccesses />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('RecordAccesses (ENG-165)', () => {
  it('arranca cerrada y no pide nada hasta abrirla', () => {
    const fetchMock = renderAccesses({ 1: { accesos: [], pagina: 1, hayMas: false } });

    expect(screen.getByRole('button', { name: /quién vio mi historia clínica/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('al abrirla lista quién la abrió, con especialidad, matrícula y fecha', async () => {
    renderAccesses({ 1: { accesos: [ANA], pagina: 1, hayMas: false } });

    await userEvent.click(screen.getByRole('button', { name: /quién vio mi historia clínica/i }));

    expect(await screen.findByText('Ana García')).toBeInTheDocument();
    expect(screen.getByText('Cardiología · Matrícula MP 45120')).toBeInTheDocument();
  });

  it('junta las aperturas seguidas del mismo profesional (ENG-297)', async () => {
    renderAccesses({
      1: {
        accesos: [
          ANA,
          { ...ANA, id: 'log-0', el: '2026-10-30T14:50:00.000Z' },
          { ...ANA, id: 'log-00', el: '2026-10-30T14:40:00.000Z' },
        ],
        pagina: 1,
        hayMas: false,
      },
    });

    await userEvent.click(screen.getByRole('button', { name: /quién vio mi historia clínica/i }));

    expect(await screen.findAllByText('Ana García')).toHaveLength(1);
    expect(screen.getByText(/La abrió 3 veces seguidas, desde las 11:40/)).toBeInTheDocument();
  });

  it('sin accesos lo dice', async () => {
    renderAccesses({ 1: { accesos: [], pagina: 1, hayMas: false } });

    await userEvent.click(screen.getByRole('button', { name: /quién vio mi historia clínica/i }));

    expect(
      await screen.findByText('Todavía nadie más que vos abrió tu historia clínica.'),
    ).toBeInTheDocument();
  });

  it('test_should_ask_backend_by_date_given_date_filter', async () => {
    // ENG-294: el historial se filtra por fecha en el backend y vuelve a la página 1.
    const fetchMock = renderAccesses({ 1: { accesos: [], pagina: 1, hayMas: false } });

    await userEvent.click(screen.getByRole('button', { name: /quién vio mi historia clínica/i }));
    await screen.findByText('Todavía nadie más que vos abrió tu historia clínica.');
    await userEvent.click(screen.getByRole('button', { name: /^Fecha:/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Último mes' }));

    expect(
      await screen.findByText('Nadie abrió tu historia clínica en esas fechas.'),
    ).toBeInTheDocument();
    const url = new URL(String(fetchMock.mock.calls.at(-1)?.[0]));
    expect(url.searchParams.get('pagina')).toBe('1');
    expect(url.searchParams.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(url.searchParams.has('to')).toBe(false);
  });

  it('pagina hacia los más viejos', async () => {
    renderAccesses({
      1: { accesos: [ANA], pagina: 1, hayMas: true },
      2: {
        accesos: [
          { ...ANA, id: 'log-2', profesional: { ...ANA.profesional, nombre: 'Martín Olivares' } },
        ],
        pagina: 2,
        hayMas: false,
      },
    });

    await userEvent.click(screen.getByRole('button', { name: /quién vio mi historia clínica/i }));
    await userEvent.click(await screen.findByRole('button', { name: /más viejos/i }));

    expect(await screen.findByText('Martín Olivares')).toBeInTheDocument();
    expect(screen.getByText('Página 2')).toBeInTheDocument();
  });

  it('con #accesos en la URL se abre sola y scrollea hasta la sección', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderAccesses(
      { 1: { accesos: [ANA], pagina: 1, hayMas: false } },
      '/mi-historia-clinica#accesos',
    );

    expect(await screen.findByText('Ana García')).toBeVisible();
    expect(scroll).toHaveBeenCalled();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('sin el hash sigue cerrada', () => {
    const fetchMock = renderAccesses({ 1: { accesos: [ANA], pagina: 1, hayMas: false } });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
