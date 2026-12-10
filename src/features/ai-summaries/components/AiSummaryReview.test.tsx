// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AiSummaryReview } from './AiSummaryReview';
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

/** El fetch: el GET devuelve `initial`; cada POST, lo que diga `onPost`. */
function mockApi(initial: AiSummary, onPost: (url: string) => Response = () => jsonResponse({})) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = typeof input === 'string' ? input : (input as Request).url;
    return Promise.resolve(init?.method === 'POST' ? onPost(url) : jsonResponse(initial));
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
  props: { onWriteManually?: () => void; onDone?: (s: AiSummary) => void } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AiSummaryReview consultationId={CONSULTATION} {...props} />
    </QueryClientProvider>,
  );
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
      jsonResponse(summary({ state: 'DESCARTADO', draft: null })),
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
  });

  it('test_should_show_transcript_given_ready_draft', async () => {
    mockApi(summary());
    renderReview();

    await userEvent.click(await screen.findByText('Ver la transcripción'));

    expect(screen.getByText('01:05')).toBeInTheDocument();
    expect(screen.getByText('Me duele la garganta.')).toBeInTheDocument();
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

  it('test_should_show_server_message_given_summary_already_reviewed_elsewhere', async () => {
    mockApi(summary(), () =>
      jsonResponse({ message: 'Este resumen ya se revisó.', statusCode: 409 }, 409),
    );
    renderReview();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Guardar en la historia clínica' }),
    );

    expect(await screen.findByText('Este resumen ya se revisó.')).toBeInTheDocument();
  });
});
