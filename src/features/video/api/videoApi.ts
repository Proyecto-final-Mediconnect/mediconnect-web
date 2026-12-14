import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';
import type { RecordingConsent, TestRoom, VideoConsultationAccess } from '../types/dailyRoom';

/**
 * Cliente de la videoconsulta (ENG-56) y de la prueba de cámara y micrófono.
 *
 * El navegador NUNCA habla con `api.daily.co`: la API key de Daily es de
 * servidor y exponerla en el bundle permitiría a cualquiera crear salas contra
 * la cuenta del proyecto. Todo pasa por el backend, que además es quien firma
 * los meeting tokens.
 */

/**
 * Entra a la videoconsulta de un turno (ENG-56) y devuelve la URL tokenizada.
 *
 * `POST` porque la primera llamada **crea** la consulta, la sesión de video y la
 * sala en Daily: el primero de los dos que entra la crea y el segundo la reusa.
 * No es una lectura, y la URL que devuelve lleva una credencial adentro, así que
 * tampoco debe quedar cacheada.
 */
export async function joinVideoConsultation(
  appointmentId: string,
): Promise<VideoConsultationAccess> {
  const response = await apiFetch(`/appointments/${encodeURIComponent(appointmentId)}/video`, {
    method: 'POST',
  });

  if (!response.ok) {
    throw await toApiError(response, 'No se pudo abrir la videoconsulta.');
  }

  return (await response.json()) as VideoConsultationAccess;
}

/**
 * Crea la sala de prueba de cámara y micrófono: una sala de Daily para una sola
 * persona, que se puede abrir en cualquier momento, sin turno.
 */
export async function createTestRoom(): Promise<TestRoom> {
  const response = await apiFetch('/video/test-room', { method: 'POST' });

  if (!response.ok) {
    throw await toApiError(response, 'No pudimos preparar la prueba. Intentá de nuevo.');
  }

  return (await response.json()) as TestRoom;
}

/** Qué se le pregunta al paciente sobre la grabación y qué decidió (ENG-125). */
export async function getRecordingConsent(appointmentId: string): Promise<RecordingConsent> {
  const response = await apiFetch(consentPath(appointmentId));

  if (!response.ok) {
    throw await toApiError(response, 'No pudimos consultar la grabación.');
  }

  return (await response.json()) as RecordingConsent;
}

export async function decideRecordingConsent(
  appointmentId: string,
  decision: { accepted: boolean; version: string },
): Promise<void> {
  const response = await apiFetch(consentPath(appointmentId), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(decision),
  });

  if (!response.ok) {
    throw await toApiError(response, 'No pudimos guardar tu decisión. Probá de nuevo.');
  }
}

function consentPath(appointmentId: string): string {
  return `/appointments/${encodeURIComponent(appointmentId)}/recording-consent`;
}

/** Sube un fragmento del micrófono propio (ENG-125). La pista la decide el backend. */
export async function uploadAudioChunk(
  consultationId: string,
  chunk: { blob: Blob; sequence: number; recordingId: string; startedAt: number },
  /** `PACIENTE_RESPALDO`: la voz del paciente grabada por el profesional (ENG-268). */
  track?: 'PACIENTE_RESPALDO',
): Promise<void> {
  const form = new FormData();
  form.append('sequence', String(chunk.sequence));
  // La edad se calcula en cada intento: el backend la resta de la hora en que
  // llega, así un reintento no corre el inicio de la grabación.
  form.append('ageMs', String(Math.max(0, Math.round(Date.now() - chunk.startedAt))));
  form.append('recordingId', chunk.recordingId);
  if (track) form.append('track', track);
  form.append('file', chunk.blob, 'audio.webm');

  const response = await apiFetch(`/consultations/${encodeURIComponent(consultationId)}/audio`, {
    method: 'POST',
    body: form,
  });

  if (!response.ok) {
    throw await toApiError(response, 'No pudimos guardar el audio.');
  }
}
