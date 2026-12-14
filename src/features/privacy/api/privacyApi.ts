import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';

/** La frase que pide el backend para dar de baja la cuenta (ENG-86). */
export const FRASE_DE_BAJA = 'ELIMINAR MI CUENTA';

export interface Preferences {
  recordatoriosPorEmail: boolean;
}

/** Baja un archivo de la API y lo descarga con el nombre que propone el backend. */
async function downloadFile(path: string, fallbackName: string, error: string): Promise<void> {
  const response = await apiFetch(path);
  if (!response.ok) throw await toApiError(response, error);

  const nombre =
    /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ??
    fallbackName;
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

/**
 * `GET /me/data-export` (derecho de acceso, ENG-86): baja el archivo con todos
 * los datos y lo descarga. El nombre lo propone el backend.
 */
export function downloadMyData(): Promise<void> {
  return downloadFile(
    '/me/data-export',
    'mediconnect-mis-datos.json',
    'No pudimos preparar tus datos.',
  );
}

/** Qué se exporta en FHIR: la historia clínica completa o solo el MediPass. */
export type FhirExport = 'historia' | 'medipass';

/**
 * `GET /me/fhir` y `GET /me/fhir/medipass` (ENG-265): la historia clínica o el
 * MediPass como Bundle FHIR R5, para llevarlos a otro sistema de salud.
 */
export function downloadFhir(que: FhirExport): Promise<void> {
  return que === 'medipass'
    ? downloadFile(
        '/me/fhir/medipass',
        'mediconnect-medipass-fhir.json',
        'No pudimos preparar tu MediPass.',
      )
    : downloadFile(
        '/me/fhir',
        'mediconnect-historia-clinica-fhir.json',
        'No pudimos preparar tu historia clínica.',
      );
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
