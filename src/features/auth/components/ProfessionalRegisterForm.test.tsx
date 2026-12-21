// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ProfessionalRegisterForm } from './ProfessionalRegisterForm';

const CARDIO = { id: '22222222-2222-4222-8222-222222222222', name: 'Cardiología' };
const CATALOGO = [CARDIO, { id: '11111111-1111-4111-8111-111111111111', name: 'Clínica Médica' }];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** El formulario pide el catálogo al montarse: se responde según la URL. */
function mockApi(register?: () => Response) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes('/specialties')) return json(CATALOGO);
    return register ? register() : json({ message: 'ok' }, 201);
  });
}

const registerCalls = (spy: ReturnType<typeof mockApi>) =>
  spy.mock.calls.filter(([input]) => !String(input).includes('/specialties'));

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ProfessionalRegisterForm />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Nombre'), 'Ana');
  await user.type(screen.getByLabelText('Apellido'), 'García');
  await screen.findByRole('option', { name: 'Cardiología' });
  await user.selectOptions(screen.getByLabelText('Especialidad'), CARDIO.id);
  await user.type(screen.getByLabelText('Número de matrícula'), 'MP-12345');
  await user.selectOptions(screen.getByLabelText('Jurisdicción de la matrícula'), 'CORDOBA');
  await user.type(screen.getByLabelText('DNI'), '30.123.456');
  await user.type(screen.getByLabelText('Email'), 'pro@test.com');
  await user.type(screen.getByLabelText('Contraseña'), 'Password1');
  await user.type(screen.getByLabelText('Confirmar contraseña'), 'Password1');
  await user.click(screen.getByRole('checkbox', { name: /leí y acepto/i }));
}

describe('ProfessionalRegisterForm', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renderiza los campos profesionales y el botón', () => {
    mockApi();
    renderForm();
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument();
    expect(screen.getByLabelText('Apellido')).toBeInTheDocument();
    expect(screen.getByLabelText('Especialidad')).toBeInTheDocument();
    expect(screen.getByLabelText('Número de matrícula')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /crear cuenta profesional/i })).toBeInTheDocument();
  });

  it('test_should_not_mention_patient_health_data_given_professional_consent', () => {
    // ENG-299: "mis datos de salud" es texto de paciente.
    renderForm();
    const casilla = screen.getByRole('checkbox');
    const texto = casilla.closest('label')?.textContent ?? '';
    expect(texto).not.toContain('mis datos de salud');
    expect(texto).toContain('datos de salud de mis pacientes');
  });

  it('no llama al backend con datos inválidos', async () => {
    const user = userEvent.setup();
    const fetchSpy = mockApi();
    renderForm();

    await user.click(screen.getByRole('button', { name: /crear cuenta profesional/i }));

    expect(await screen.findByText('El email no tiene un formato válido')).toBeInTheDocument();
    expect(registerCalls(fetchSpy)).toHaveLength(0);
  });

  it('envía datos válidos y muestra el estado de éxito', async () => {
    const user = userEvent.setup();
    const fetchSpy = mockApi(() =>
      json({ message: 'Registro iniciado. Revisá tu email para verificar tu cuenta.' }, 201),
    );
    renderForm();

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: /crear cuenta profesional/i }));

    expect(await screen.findByText('Revisá tu email')).toBeInTheDocument();
    // ENG-243: el DNI viaja solo con dígitos, junto con la jurisdicción.
    const body = JSON.parse(String(registerCalls(fetchSpy)[0]?.[1]?.body));
    expect(body).toMatchObject({ dni: '30123456', licenseJurisdiction: 'CORDOBA' });
    // ENG-252: viaja el id del catálogo, no el texto.
    expect(body).toMatchObject({ specialtyId: CARDIO.id });
    expect(body).not.toHaveProperty('specialty');
  });

  it('ENG-252: la especialidad es obligatoria y sale del catálogo', async () => {
    const user = userEvent.setup();
    mockApi();
    renderForm();

    expect(await screen.findByRole('option', { name: 'Clínica Médica' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /crear cuenta profesional/i }));

    expect(await screen.findByText('Elegí tu especialidad', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByLabelText('Especialidad')).toHaveAccessibleDescription(
      'Elegí tu especialidad',
    );
  });

  it('test_should_show_retry_and_recover_given_catalog_load_error', async () => {
    const user = userEvent.setup();
    let catalogCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      ++catalogCalls === 1 ? json({ message: 'error' }, 500) : json(CATALOGO),
    );
    renderForm();

    expect(await screen.findByText(/no pudimos cargar las especialidades/i)).toBeInTheDocument();
    const select = screen.getByLabelText('Especialidad');
    expect(select).toBeDisabled();
    expect(select).toHaveAccessibleDescription(/no pudimos cargar las especialidades/i);

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('option', { name: 'Cardiología' })).toBeInTheDocument();
    expect(screen.getByLabelText('Especialidad')).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('test_should_warn_and_offer_retry_given_empty_catalog', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json([]));
    renderForm();

    expect(
      await screen.findByText(/todavía no hay especialidades disponibles/i),
    ).toBeInTheDocument();
    const select = screen.getByLabelText('Especialidad');
    expect(select).toBeDisabled();
    expect(select).toHaveAccessibleDescription(/todavía no hay especialidades disponibles/i);

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
  });
});
