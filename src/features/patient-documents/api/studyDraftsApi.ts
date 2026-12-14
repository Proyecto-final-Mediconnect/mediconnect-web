import { apiFetch } from '../../../shared/api/apiFetch';
import { apiError, toApiError } from '../../../shared/api/apiError';
import type { SignStudyDraftPayload, StudyDraft, StudyDraftList } from '../studyDraftTypes';

/**
 * Borradores de HC a partir de un estudio en PDF (backend#200). Leer el texto
 * tapado o el borrador queda auditado, igual que leer la HC.
 */

/** El rate limit y los 5xx de Nest vienen en inglés: se dicen en español. */
async function fail(response: Response, fallback: string) {
  if (response.status === 429) {
    return apiError(
      429,
      'Hiciste demasiados intentos seguidos. Esperá un minuto y probá de nuevo.',
    );
  }
  // El 503 es el único 5xx con mensaje propio (la función apagada).
  if (response.status >= 500 && response.status !== 503) {
    return apiError(response.status, fallback);
  }
  return toApiError(response, fallback);
}

async function send(path: string, fallback: string, body?: unknown): Promise<StudyDraft> {
  const response = await apiFetch(path, {
    method: 'POST',
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) throw await fail(response, fallback);
  return (await response.json()) as StudyDraft;
}

const draftPath = (id: string) => `/study-drafts/${encodeURIComponent(id)}`;

export async function getStudyDrafts(patientId: string): Promise<StudyDraftList> {
  const fallback = 'No pudimos cargar los borradores con IA.';
  const response = await apiFetch(`/patients/${encodeURIComponent(patientId)}/ai-drafts`);
  if (!response.ok) throw await fail(response, fallback);
  const data = (await response.json().catch(() => null)) as Partial<StudyDraftList> | null;
  if (!Array.isArray(data?.drafts)) throw apiError(response.status, fallback);
  return data as StudyDraftList;
}

export async function getStudyDraft(draftId: string): Promise<StudyDraft> {
  const response = await apiFetch(draftPath(draftId));
  if (!response.ok) throw await fail(response, 'No pudimos cargar el borrador.');
  return (await response.json()) as StudyDraft;
}

export const requestStudyDraft = (documentId: string) =>
  send(
    `/patient-documents/${encodeURIComponent(documentId)}/ai-drafts`,
    'No pudimos pedir el borrador.',
  );

export const confirmStudyDraft = (draftId: string, textSha256: string) =>
  send(`${draftPath(draftId)}/confirm`, 'No pudimos confirmar el envío.', { textSha256 });

export const signStudyDraft = (draftId: string, payload: SignStudyDraftPayload) =>
  send(`${draftPath(draftId)}/sign`, 'No pudimos firmar el borrador.', payload);

export const discardStudyDraft = (draftId: string) =>
  send(`${draftPath(draftId)}/discard`, 'No pudimos descartar el borrador.');

export const retryStudyDraft = (draftId: string) =>
  send(`${draftPath(draftId)}/retry`, 'No pudimos volver a intentar.');
