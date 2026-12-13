// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const getCalendar = vi.hoisted(() => vi.fn());
vi.mock('../api/appointmentsApi', () => ({ getAppointmentCalendar: getCalendar }));

import { AddToCalendar } from './AddToCalendar';

const TURNO = {
  id: 't1',
  counterpart: 'Ana Gómez',
  scheduledAt: '2026-12-15T13:00:00.000Z',
  durationMinutes: 30,
};

afterEach(cleanup);

describe('AddToCalendar', () => {
  it('arma el link de Google con el horario del turno', () => {
    render(<AddToCalendar {...TURNO} />);

    const href = screen.getByText('Google Calendar').getAttribute('href')!;
    const query = new URL(href).searchParams;
    expect(query.get('dates')).toBe('20261215T130000Z/20261215T133000Z');
    expect(query.get('text')).toBe('Consulta con Ana Gómez — MediConnect');
  });

  it('avisa si no se pudo descargar el archivo', async () => {
    getCalendar.mockRejectedValue(new Error('No se pudo.'));
    render(<AddToCalendar {...TURNO} />);

    await userEvent.click(screen.getByText('Descargar archivo (.ics)'));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo.');
  });
});
