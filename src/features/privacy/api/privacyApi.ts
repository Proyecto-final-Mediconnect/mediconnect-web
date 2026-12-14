import { apiFetch } from '../../../shared/api/apiFetch';
import { apiError, toApiError } from '../../../shared/api/apiError';

/** La frase que pide el backend para dar de baja la cuenta (ENG-86). */
export const FRASE_DE_BAJA = 'ELIMINAR MI CUENTA';

export interface Preferences {
  recordatoriosPorEmail: boolean;
}

/**
 * `GET /me/data-export` (derecho de acceso, ENG-86): baja el archivo con todos
 * los datos y lo descarga. El nombre lo propone el backend.
 */
export async function downloadMyData(): Promise<void> {
  const response = await apiFetch('/me/data-export');
  if (!response.ok) throw await toApiError(response, 'No pudimos preparar tus datos.');

  const nombre =
    /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ??
    'mediconnect-mis-datos.json';
  const url = URL.createObjectURL(await response.blob());
  try {
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
  } finally {
    // Los datos de salud no se quedan colgados en memoria del navegador.
    URL.revokeObjectURL(url);
  }
}

/** `GET /me/preferences` (derecho de oposición, ENG-86). */
export async function getPreferences(): Promise<Preferences> {
  const response = await apiFetch('/me/preferences');
  if (!response.ok) throw await toApiError(response, 'No pudimos cargar tus preferencias.');
  return (await response.json()) as Preferences;
}

/** `PUT /me/preferences`. */
export async function updatePreferences(preferences: Preferences): Promise<Preferences> {
  const response = await apiFetch('/me/preferences', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(preferences),
  });
  if (!response.ok) throw await toApiError(response, 'No pudimos guardar el cambio.');
  return (await response.json()) as Preferences;
}

/** `DELETE /me` (derecho de supresión, ENG-86). */
export async function deleteMyAccount(confirmacion: string): Promise<void> {
  const response = await apiFetch('/me', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirmacion }),
  });
  if (!response.ok)
    throw await toApiError(response, 'No pudimos dar de baja tu cuenta. Probá de nuevo.');
}

/** ENG-269 — Consentimiento para procesar los estudios en PDF con IA. */
export interface StudyConsent {
  /** Si la función está prendida. Apagada, solo se puede retirar. */
  available: boolean;
  /** Va de vuelta en la decisión: si el texto cambió, el backend la rechaza. */
  version: string;
  text: string[];
  status: 'GRANTED' | 'DECLINED' | 'PENDING';
}

const CONSENT_PATH = '/me/ai-study-consent';

function parseStudyConsent(data: unknown, status: number, fallback: string): StudyConsent {
  const consent = data as Partial<StudyConsent> | null;
  if (!consent || !Array.isArray(consent.text) || typeof consent.version !== 'string') {
    throw apiError(status, fallback);
  }
  return consent as StudyConsent;
}

/** `GET /me/ai-study-consent`. Sin la función en el backend (404), `null`. */
export async function getStudyConsent(): Promise<StudyConsent | null> {
  const fallback = 'No pudimos cargar tu consentimiento para usar IA.';
  const response = await apiFetch(CONSENT_PATH);
  if (response.status === 404) return null;
  if (!response.ok) throw await toApiError(response, fallback);
  return parseStudyConsent(await response.json().catch(() => null), response.status, fallback);
}

/** `PUT /me/ai-study-consent`: con la versión del texto que se leyó. */
export async function decideStudyConsent(decision: {
  accepted: boolean;
  version: string;
}): Promise<StudyConsent> {
  const fallback = 'No pudimos guardar tu decisión. Probá de nuevo.';
  const response = await apiFetch(CONSENT_PATH, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(decision),
  });
  if (!response.ok) throw await toApiError(response, fallback);
  return parseStudyConsent(await response.json().catch(() => null), response.status, fallback);
}
