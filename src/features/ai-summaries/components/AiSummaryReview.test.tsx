// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AiSummaryReview } from './AiSummaryReview';
import { AI_SUMMARY_POLL_MS } from '../hooks/useAiSummary';
import type { AiSummary } from '../types/aiSummary';

/**
 * Revisión del resumen con IA (ENG-79, ENG-153, ENG-214). Lo que importa: que
 * se guarde lo que el profesional dejó escrito, que descartar pida confirmación
 * y que, sin borrador, siempre pueda escribir la evolución a mano.
 */

const CONSULTATION = '33333333-3333-4333-8333-333333333333';

function summary(overrides: Partial<AiSummary> = {}): AiSummary {
  return {
    consultationId: CONSULTATION,
    state: 'LISTO',
    errorCode: null,
    canRetry: false,
    draft: {
      reason: 'Odinofagia de tres días.',
      findings: 'Buen estado general.',
      diagnosis: 'Faringitis aguda.',
      plan: 'Sintomático.',
    },
    transcript: [{ speaker: 'PACIENTE', startSec: 65, text: 'Me duele la garganta.' }],
    generatedAt: '2026-12-10T14:00:00.000Z',
    validatedAt: null,
    entryId: null,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * El fetch: el GET devuelve `initial` (o, si es una lista, uno por lectura y
 * después el último; un número es una lectura que falla con ese status); cada
 * POST, lo que diga `onPost`.
 */
function mockApi(
  initial: AiSummary | (AiSummary | number)[],
  onPost: (url: string) => Response = () => jsonResponse({}),
) {
  const reads = Array.isArray(initial) ? [...initial] : [initial];
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = typeof input === 'string' ? input : (input as Request).url;
    if (init?.method === 'POST') return Promise.resolve(onPost(url));
    const read = reads.length > 1 ? reads.shift()! : reads[0];
    return Promise.resolve(
      typeof read === 'number' ? jsonResponse({ statusCode: read }, read) : jsonResponse(read),
    );
  });
}

function posts(spy: ReturnType<typeof vi.spyOn>) {
  const calls = spy.mock.calls as unknown as [RequestInfo, RequestInit?][];
  return calls
    .filter((call) => call[1]?.method === 'POST')
    .map(([url, init]) => ({
      url: String(url),
      body: init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : undefined,
    }));
}

function renderReview(
  props: {
    onWriteManually?: () => void;
    onDone?: (s: AiSummary) => void;
    onDirtyChange?: (dirty: boolean) => void;
  } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AiSummaryReview consultationId={CONSULTATION} {...props} />
    </QueryClientProvider>,
  );
  return queryClient;
}

/** Espera a que la relectura del resumen haya fallado (incluido su reintento). */
async function refetchFailed(queryClient: QueryClient) {
  await waitFor(
    () => expect(queryClient.getQueryState(['ai-summary', CONSULTATION])?.status).toBe('error'),
    { timeout: 3000 },
  );
  // TanStack avisa a los componentes en un tick aparte.
  await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
}

describe('AiSummaryReview (ENG-214)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('test_should_save_edited_draft_given_professional_accepts', async () => {
    const onDone = vi.fn();
    const spy = mockApi(summary(), () =>
      jsonResponse(summary({ state: 'VALIDADO', draft: null, entryId: 'e-1' }), 201),
    );
    renderReview({ onDone });

    const plan = await screen.findByLabelText(/Plan e indicaciones/);
    expect(plan).toHaveValue('Sintomático.');
    await userEvent.clear(plan);
    await userEvent.type(plan, 'Ibuprofeno 400 mg cada 8 h.');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar en la historia clínica' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(posts(spy)).toEqual([
      {
        url: expect.stringContaining(`/consultations/${CONSULTATION}/ai-summary/accept`) as string,
        body: {
          reason: 'Odinofagia de tres días.',
          findings: 'Buen estado general.',
          diagnosis: 'Faringitis aguda.',
          plan: 'Ibuprofeno 400 mg cada 8 h.',
        },
      },
    ]);
  });

  it('test_should_not_send_empty_optional_fields_given_cleared_field', async () => {
    const spy = mockApi(summary(), () => jsonResponse(summary({ state: 'VALIDADO' }), 201));
    renderReview();

    await userEvent.clear(await screen.findByLabelText(/Diagnóstico/));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar en la historia clínica' }));

    await waitFor(() => expect(posts(spy)).toHaveLength(1));
    expect(posts(spy)[0].body).not.toHaveProperty('diagnosis');
  });

  it('test_should_require_reason_given_professional_cleared_it', async () => {
    const spy = mockApi(summary());
    renderReview();

    await userEvent.clear(await screen.findByLabelText(/Motivo de consulta/));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar en la historia clínica' }));

    expect(await screen.findByText('El motivo es obligatorio.')).toBeInTheDocument();
    expect(posts(spy)).toHaveLength(0);
  });

  it('test_should_ask_confirmation_before_discarding_given_ready_draft', async () => {
    const spy = mockApi(summary(), () =>
      jsonResponse(
        summary({ state: 'DESCARTADO', draft: null, validatedAt: '2026-12-11T10:00:00.000Z' }),
      ),
    );
    renderReview();

    await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(posts(spy)).toHaveLength(0);

    const dialog = await screen.findByRole('dialog', { hidden: true });
    await userEvent.click(
      Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'Descartar')!,
    );

    await waitFor(() => expect(posts(spy)).toHaveLength(1));
    expect(posts(spy)[0].url).toContain('/ai-summary/discard');
    expect(await screen.findByText(/Descartaste el resumen/)).toBeInTheDocument();
  });

  it('test_should_list_interpreted_terms_given_draft_with_corrections', async () => {
    const base = summary();
    mockApi(
      summary({
        draft: {
          ...base.draft!,
          corrections: [
            { heard: 'En abril', meant: 'enalapril' },
            { heard: 'bizo prolol', meant: 'bisoprolol' },
          ],
        },
      }),
    );
    renderReview();

    const note = await screen.findByRole('note', { name: 'Términos que interpretó la IA' });
    expect(note).toHaveTextContent('«En abril» → enalapril');
    expect(note).toHaveTextContent('«bizo prolol» → bisoprolol');
  });

  it('test_should_not_show_interpreted_terms_given_no_corrections', async () => {
    mockApi(summary());
    renderReview();

    await screen.findByText('Borrador generado con IA.');
    expect(screen.queryByRole('note', { name: 'Términos que interpretó la IA' })).toBeNull();
  });

  it('test_should_not_send_corrections_given_professional_accepts', async () => {
    const base = summary();
    const fetchSpy = mockApi(
      summary({
        draft: { ...base.draft!, corrections: [{ heard: 'En abril', meant: 'enalapril' }] },
      }),
      () => jsonResponse(summary({ state: 'VALIDADO', draft: null, entryId: 'e-1' }), 201),
    );
    renderReview();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Guardar en la historia clínica' }),
    );

    await waitFor(() =>
      expect(fetchSpy.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true),
    );
    const post = fetchSpy.mock.calls.find(([, init]) => init?.method === 'POST')!;
    const body = JSON.parse(String(post[1]!.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty('corrections');
    expect(body.reason).toBe('Odinofagia de tres días.');
  });

  it('test_should_show_transcript_given_ready_draft', async () => {
    mockApi(summary());
    renderReview();

    await userEvent.click(await screen.findByText('Ver la transcripción'));

    expect(screen.getByText('01:05')).toBeInTheDocument();
    expect(screen.getByText('Me duele la garganta.')).toBeInTheDocument();
  });

  it('test_should_show_transcript_as_chat_given_patient_name', async () => {
    mockApi(
      summary({
        patientName: 'Julián Sosa',
        transcript: [
          { speaker: 'PROFESIONAL', startSec: 4, text: '¿Cómo anduviste?' },
          { speaker: 'PACIENTE', startSec: 11, text: 'Bien, doctora.' },
          { speaker: 'PACIENTE', startSec: 16, text: 'Me dio 13 y 8.' },
        ],
      }),
    );
    renderReview();

    await userEvent.click(await screen.findByText('Ver la transcripción'));

    // El nombre del paciente una vez por turno, no por frase.
    expect(screen.getAllByText('Julián Sosa')).toHaveLength(1);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('¿Cómo anduviste?');
    expect(items[0]).toHaveClass('justify-self-end');
    expect(items[1]).toHaveClass('justify-self-start');
    expect(items[1]).toHaveTextContent(/Bien, doctora\..*Me dio 13 y 8\./);
    // Lo propio va sin etiqueta visible: "Vos" queda solo para el lector de pantalla.
    expect(screen.getByText('Vos:')).toHaveClass('sr-only');
    expect(screen.queryByText(/^Paciente$/)).not.toBeInTheDocument();
  });

  it('test_should_label_patient_generically_given_backend_without_name', async () => {
    mockApi(summary());
    renderReview();

    await userEvent.click(await screen.findByText('Ver la transcripción'));

    expect(screen.getByText('Paciente')).toBeInTheDocument();
  });

  it('test_should_offer_manual_entry_given_summary_in_progress', async () => {
    const onWriteManually = vi.fn();
    mockApi(summary({ state: 'EN_CURSO', draft: null, transcript: null }));
    renderReview({ onWriteManually });

    expect(await screen.findByText(/Estamos preparando el resumen/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Escribir la evolución yo' }));
    expect(onWriteManually).toHaveBeenCalled();
  });

  it('test_should_offer_retry_given_retryable_error', async () => {
    const spy = mockApi(
      summary({ state: 'ERROR', errorCode: 'RESUMEN_FALLO', canRetry: true, draft: null }),
      () => jsonResponse(summary({ state: 'EN_CURSO', draft: null }), 202),
    );
    renderReview();

    expect(await screen.findByText(/El servicio de resumen no respondió/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentar' }));

    await waitFor(() => expect(posts(spy)).toHaveLength(1));
    expect(posts(spy)[0].url).toContain('/ai-summary/retry');
    expect(await screen.findByText(/Estamos preparando el resumen/)).toBeInTheDocument();
  });

  it('test_should_not_offer_retry_given_consultation_without_audio', async () => {
    mockApi(summary({ state: 'ERROR', errorCode: 'SIN_AUDIO', canRetry: false, draft: null }));
    renderReview();

    expect(await screen.findByText(/No encontramos la grabación/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Volver a intentar' })).not.toBeInTheDocument();
  });

  it('test_should_move_to_real_state_given_409_because_summary_was_accepted_elsewhere', async () => {
    const spy = mockApi(
      [summary(), summary({ state: 'VALIDADO', draft: null, entryId: 'e-1' })],
      () => jsonResponse({ message: 'Este resumen ya se revisó.', statusCode: 409 }, 409),
    );
    renderReview();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Guardar en la historia clínica' }),
    );

    // Se vuelve a leer el resumen en vez de quedar trabado en el formulario.
    expect(
      await screen.findByText('El resumen ya está guardado en la historia clínica.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Guardar en la historia clínica' }),
    ).not.toBeInTheDocument();
    expect(spy.mock.calls.filter((call) => call[1]?.method !== 'POST')).toHaveLength(2);
  });

  it('test_should_explain_duplicate_given_409_and_consultation_already_has_entry', async () => {
    const message =
      'Esta consulta ya tiene una evolución en la historia clínica. Descartá el resumen.';
    mockApi(summary(), () => jsonResponse({ message, statusCode: 409 }, 409));
    renderReview();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Guardar en la historia clínica' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeEnabled();
  });

  it('test_should_ask_to_try_again_given_409_because_record_is_busy', async () => {
    const message =
      'La historia clínica está recibiendo otra entrada en este momento. Probá de nuevo';
    mockApi(summary(), () => jsonResponse({ message, statusCode: 409 }, 409));
    renderReview();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Guardar en la historia clínica' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText(/ya tiene una evolución/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar en la historia clínica' })).toBeEnabled();
  });

  it('test_should_keep_manual_entry_given_polling_fails_while_in_progress', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mockApi([summary({ state: 'EN_CURSO', draft: null, transcript: null }), 500]);
      const queryClient = renderReview({ onWriteManually: vi.fn() });

      expect(await screen.findByText(/Estamos preparando el resumen/)).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(AI_SUMMARY_POLL_MS));
      await refetchFailed(queryClient);

      expect(screen.getByRole('button', { name: 'Escribir la evolución yo' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('test_should_keep_edited_draft_given_refetch_after_409_fails', async () => {
    mockApi([summary(), 500], () =>
      jsonResponse({ message: 'Probá de nuevo', statusCode: 409 }, 409),
    );
    const queryClient = renderReview();

    await userEvent.type(await screen.findByLabelText(/Diagnóstico/), ' Leve.');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar en la historia clínica' }));
    await refetchFailed(queryClient);

    expect(screen.getByLabelText(/Diagnóstico/)).toHaveValue('Faringitis aguda. Leve.');
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('test_should_offer_reload_given_first_read_fails', async () => {
    mockApi([404]);
    renderReview();

    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  it('test_should_say_it_expired_given_discarded_without_review_date', async () => {
    mockApi(summary({ state: 'DESCARTADO', draft: null, transcript: null, validatedAt: null }));
    renderReview();

    expect(await screen.findByText(/El borrador venció/)).toBeInTheDocument();
    expect(screen.queryByText(/Descartaste/)).not.toBeInTheDocument();
  });

  it('test_should_report_dirty_given_professional_edits_draft', async () => {
    const onDirtyChange = vi.fn();
    mockApi(summary());
    renderReview({ onDirtyChange });

    await userEvent.type(await screen.findByLabelText(/Diagnóstico/), ' Leve.');

    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });

  it('test_should_show_draft_and_announce_it_given_polling_finds_it_ready', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mockApi([summary({ state: 'EN_CURSO', draft: null, transcript: null }), summary()]);
      renderReview();

      expect(await screen.findByText(/Estamos preparando el resumen/)).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(AI_SUMMARY_POLL_MS));

      expect(await screen.findByLabelText(/Motivo de consulta/)).toHaveValue(
        'Odinofagia de tres días.',
      );
      expect(screen.getByRole('status')).toHaveTextContent(
        'El resumen de la consulta está listo para revisar.',
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
