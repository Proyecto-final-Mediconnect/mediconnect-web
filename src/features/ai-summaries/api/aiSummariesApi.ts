import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';
import type { AcceptSummaryPayload, AiSummary } from '../types/aiSummary';

/**
 * Resumen con IA de una consulta (ENG-214). Solo para el profesional de la
 * consulta: a cualquier otro el backend le responde 404.
 *
 * Leer un borrador listo queda auditado, igual que leer la HC.
 */

const base = (consultationId: string) =>
  `/consultations/${encodeURIComponent(consultationId)}/ai-summary`;

export async function getAiSummary(consultationId: string): Promise<AiSummary> {
  const response = await apiFetch(base(consultationId));
  if (!response.ok) {
    throw await toApiError(response, 'No se pudo cargar el resumen de la consulta.');
  }
  return (await response.json()) as AiSummary;
}

/**
 * Guarda el borrador revisado en la historia clínica. Responde 409 si ya se
 * aceptó o se descartó (por ejemplo, desde otra pestaña).
 */
export async function acceptAiSummary(
  consultationId: string,
  payload: AcceptSummaryPayload,
): Promise<AiSummary> {
  const response = await apiFetch(`${base(consultationId)}/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await toApiError(response, 'No se pudo guardar el resumen.');
  }
  return (await response.json()) as AiSummary;
}

export async function discardAiSummary(consultationId: string): Promise<AiSummary> {
  const response = await apiFetch(`${base(consultationId)}/discard`, { method: 'POST' });
  if (!response.ok) {
    throw await toApiError(response, 'No se pudo descartar el resumen.');
  }
  return (await response.json()) as AiSummary;
}

export async function retryAiSummary(consultationId: string): Promise<AiSummary> {
  const response = await apiFetch(`${base(consultationId)}/retry`, { method: 'POST' });
  if (!response.ok) {
    throw await toApiError(response, 'No se pudo volver a intentar el resumen.');
  }
  return (await response.json()) as AiSummary;
}
