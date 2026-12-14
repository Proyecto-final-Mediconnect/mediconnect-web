// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { STUDY_DRAFT_POLL_MS } from '../hooks/useStudyDrafts';
import { NO_CONSENT_MESSAGE, studyErrorMessage } from '../lib/studyDrafts';
import type { StudyDraft, StudyDraftList, StudyDraftState } from '../studyDraftTypes';
import type { PatientDocument } from '../types';
import { PatientDocumentsPanel } from './PatientDocumentsPanel';

const DOC: PatientDocument = {
  id: '33333333-3333-4333-8333-333333333333',
  type: 'ESTUDIO',
  title: 'Hemograma',
  documentDate: '2026-09-10',
  sourceInstitution: null,
  mimeType: 'application/pdf',
  sizeBytes: 2048,
  uploadedAt: '2026-11-02T15:00:00.000Z',
};
const DRAFT_ID = '44444444-4444-4444-8444-444444444444';
const SHA = 'a'.repeat(64);

function view(state: StudyDraftState, extra: Partial<StudyDraft> = {}): StudyDraft {
  return {
    id: DRAFT_ID,
    documentId: DOC.id,
    patientId: 'p1',
    state,
    errorCode: null,
    canRetry: false,
    document: { title: DOC.title, documentDate: DOC.documentDate },
    pseudonymizedText: null,
    textSha256: null,
    draft: null,
    entryId: null,
    requestedAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...extra,
  };
}

const ready = view('LISTO', {
  draft: {
    studyType: 'Hemograma',
    date: '10/09/2026',
    conclusion: '',
    unverified: [],
    results: [
      {
        analyte: 'Glucosa',
        value: '98',
        unit: 'mg/dl',
        referenceRange: '',
        unverified: ['value'],
      },
    ],
  },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** `current` es lo que devuelve el backend en cada momento; `null`, sin borrador. */
function setup({
  current = null,
  enabled = true,
  patientConsent = true,
  documents = [DOC],
  onPost,
}: {
  current?: StudyDraft | null;
  enabled?: boolean;
  patientConsent?: boolean;
  documents?: PatientDocument[];
  onPost?: (url: string) => Response | undefined;
} = {}) {
  const server = { current };
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    if (init?.method === 'POST') {
      return Promise.resolve(onPost?.(url) ?? json(server.current));
    }
    if (url.includes('/documents')) return Promise.resolve(json(documents));
    if (url.endsWith('/ai-drafts')) {
      const list: StudyDraftList = {
        enabled,
        patientConsent,
        drafts: server.current ? [server.current] : [],
      };
      return Promise.resolve(json(list));
    }
    return Promise.resolve(json(server.current));
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PatientDocumentsPanel patientId="p1" />
    </QueryClientProvider>,
  );
  const posts = (suffix: string) =>
    fetchMock.mock.calls.filter(
      ([url, init]) => init?.method === 'POST' && String(url).endsWith(suffix),
    );
  return { server, fetchMock, posts };
}

const open = async (label: RegExp) =>
  userEvent.click(await screen.findByRole('button', { name: label }));

// jsdom no implementa los métodos de <dialog>.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Borrador de HC desde un PDF', () => {
  it('pide el borrador de un PDF y muestra que está en curso', async () => {
    const { server, posts } = setup({
      onPost: () => {
        server.current = view('EXTRAYENDO');
        return json(server.current, 202);
      },
    });
    await open(/armar borrador con ia/i);

    expect(await screen.findByText(/estamos leyendo el pdf/i)).toBeInTheDocument();
    expect(posts(`/patient-documents/${DOC.id}/ai-drafts`)).toHaveLength(1);
  });

  it('no ofrece el botón con la función apagada', async () => {
    const { fetchMock } = setup({ enabled: false });
    await screen.findByText('Hemograma');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('button', { name: /borrador/i })).not.toBeInTheDocument();
  });

  it('sin el consentimiento del paciente no ofrece el botón y dice cómo conseguirlo', async () => {
    setup({ patientConsent: false });
    expect(await screen.findByText(NO_CONSENT_MESSAGE)).toBeInTheDocument();
    expect(NO_CONSENT_MESSAGE).toMatch(/pedile al paciente/);
    expect(screen.queryByRole('button', { name: /armar borrador/i })).not.toBeInTheDocument();
  });

  it('con un borrador sin terminar y sin consentimiento, se puede abrir (para descartarlo)', async () => {
    setup({ patientConsent: false, current: view('ERROR', { errorCode: 'SIN_CONSENTIMIENTO' }) });
    await open(/ver error del borrador/i);
    expect(await screen.findByText(studyErrorMessage('SIN_CONSENTIMIENTO'))).toBeInTheDocument();
  });

  it('si el backend rechaza el pedido por falta de consentimiento, muestra su mensaje', async () => {
    const message =
      'El paciente no autorizó que sus estudios se procesen con IA. Si querés usarlo, pedile que lo active desde Privacidad, en su cuenta.';
    setup({ onPost: () => json({ statusCode: 403, message }, 403) });
    await open(/armar borrador con ia/i);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('no consulta borradores ni ofrece el botón para una imagen', async () => {
    const { fetchMock } = setup({ documents: [{ ...DOC, mimeType: 'image/png' }] });
    await screen.findByText('Hemograma');
    expect(screen.queryByRole('button', { name: /borrador/i })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('muestra el texto tapado y confirma con su SHA-256', async () => {
    const { posts } = setup({
      current: view('PARA_CONFIRMAR', {
        pseudonymizedText: '[PACIENTE] Glucosa 98',
        textSha256: SHA,
      }),
    });
    await open(/confirmar envío a la ia/i);

    expect(await screen.findByRole('region', { name: /se enviaría a la ia/i })).toHaveTextContent(
      '[PACIENTE] Glucosa 98',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar y enviar a la IA' }));
    const [[, init]] = posts('/confirm');
    expect(JSON.parse(String(init?.body))).toEqual({ textSha256: SHA });
  });

  it('resalta lo no verificado hasta que se corrige, y firma solo tras confirmar', async () => {
    const { server, posts } = setup({
      current: ready,
      onPost: () => {
        server.current = view('FIRMADO', { entryId: 'e1' });
        return json(server.current, 201);
      },
    });
    await open(/revisar borrador/i);

    const value = await screen.findByRole('textbox', { name: 'Valor' });
    expect(value).toHaveAccessibleDescription('No figura tal cual en el PDF');
    await userEvent.clear(value);
    expect(value).not.toHaveAccessibleDescription('No figura tal cual en el PDF');

    const sign = screen.getByRole('button', { name: 'Firmar y guardar en la historia clínica' });
    await userEvent.click(sign);
    expect(value).toHaveFocus();
    expect(screen.queryByText('¿Firmar el borrador?')).not.toBeInTheDocument();

    await userEvent.type(value, '89');
    await userEvent.click(sign);
    expect(screen.getByText(/no tiene vuelta atrás/i)).toBeInTheDocument();
    expect(posts('/sign')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Firmar' }));

    expect(await screen.findByText(/firmaste el borrador/i)).toBeInTheDocument();
    const [[, init]] = posts('/sign');
    expect(JSON.parse(String(init?.body))).toEqual({
      studyType: 'Hemograma',
      date: '10/09/2026',
      results: [{ analyte: 'Glucosa', value: '89', unit: 'mg/dl' }],
    });
    expect(window.localStorage).toHaveLength(0);
  });

  it('pide confirmación antes de cerrar con cambios sin firmar', async () => {
    setup({ current: ready });
    await open(/revisar borrador/i);
    await userEvent.type(await screen.findByRole('textbox', { name: 'Conclusión' }), 'Normal');
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.getByText('¿Cerrar sin firmar?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Seguir editando' }));
    expect(screen.getByRole('textbox', { name: 'Conclusión' })).toHaveValue('Normal');
  });

  it('Escape en la confirmación de firma no cierra el borrador', async () => {
    setup({ current: ready });
    await open(/revisar borrador/i);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Firmar y guardar en la historia clínica' }),
    );
    const dialog = screen.getByText('¿Firmar el borrador?').closest('dialog')!;
    fireEvent(dialog, new Event('cancel', { cancelable: true }));

    expect(screen.queryByText('¿Firmar el borrador?')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Valor' })).toBeInTheDocument();
  });

  it('descarta con confirmación', async () => {
    const { server, posts } = setup({
      current: ready,
      onPost: () => {
        server.current = view('DESCARTADO');
        return json(server.current);
      },
    });
    await open(/revisar borrador/i);
    await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    const dialog = screen.getByText('¿Descartar el borrador?').closest('dialog')!;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Descartar' }));

    expect(await screen.findByText(/el borrador se descartó/i)).toBeInTheDocument();
    expect(posts('/discard')).toHaveLength(1);
  });

  it('dice el motivo del error y permite reintentar', async () => {
    const { posts } = setup({
      current: view('ERROR', { errorCode: 'EXTRACCION_FALLO', canRetry: true }),
    });
    await open(/ver error/i);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      studyErrorMessage('EXTRACCION_FALLO'),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentar' }));
    expect(posts('/retry')).toHaveLength(1);
  });

  it('sin reintento posible no lo ofrece', async () => {
    setup({ current: view('ERROR', { errorCode: 'SIN_TEXTO' }) });
    await open(/ver error/i);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo leer este estudio');
    expect(screen.queryByRole('button', { name: 'Volver a intentar' })).not.toBeInTheDocument();
  });

  it('consulta de nuevo mientras está en curso y deja de hacerlo al terminar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { server, fetchMock } = setup({ current: view('GENERANDO') });
    await screen.findByRole('button', { name: /armando borrador/i });
    server.current = ready;
    await vi.advanceTimersByTimeAsync(STUDY_DRAFT_POLL_MS);
    await screen.findByRole('button', { name: /revisar borrador/i });

    const calls = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(STUDY_DRAFT_POLL_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(calls);
  });
});
