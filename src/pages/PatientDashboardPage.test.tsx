// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { PatientDashboardPage } from './PatientDashboardPage';
import {
  jsonResponse,
  mockApi,
  NOW,
  PATIENT_SESSION,
  renderWithRouter,
  UPCOMING,
} from '../features/appointments/testing/appointmentsMock';

describe('Panel del paciente', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);
    const api = mockApi({
      session: () => jsonResponse(PATIENT_SESSION),
      mine: () => jsonResponse([UPCOMING]),
    });
    // El perfil y el MediPass propios no hacen a este caso. Van antes que
    // "/me", que también los matchea.
    const base = api.getMockImplementation()!;
    api.mockImplementation((input, init) =>
      /\/(patients|medipass)\/me/.test(String(input))
        ? Promise.resolve(jsonResponse({}, 404))
        : base(input, init),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('al paciente, el turno sin pagar le ofrece pagarlo', async () => {
    renderWithRouter(<PatientDashboardPage />);

    expect(await screen.findByRole('link', { name: 'Pagar el turno' })).toHaveAttribute(
      'href',
      `/turnos/${UPCOMING.id}/pago`,
    );
  });

  it('test_should_offer_search_once_given_no_upcoming_appointments', async () => {
    // ENG-303: el vacío de «Tu próxima consulta» y la tarjeta del costado
    // ofrecían el mismo «Buscar profesionales».
    const api = mockApi({
      session: () => jsonResponse(PATIENT_SESSION),
      mine: () => jsonResponse([]),
    });
    const base = api.getMockImplementation()!;
    api.mockImplementation((input, init) =>
      /\/(patients|medipass)\/me/.test(String(input))
        ? Promise.resolve(jsonResponse({}, 404))
        : base(input, init),
    );
    renderWithRouter(<PatientDashboardPage />);

    expect(await screen.findByText('No tenés turnos agendados.')).toBeVisible();
    // El otro «Buscar profesionales» de la pantalla es el de la barra lateral.
    expect(screen.getAllByRole('link', { name: /Buscar profesionales/ })).toHaveLength(2);
    expect(
      screen.queryByText('Por especialidad, precio y disponibilidad. →'),
    ).not.toBeInTheDocument();
  });
});
