import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';
import type { PatientProfile } from '../types/patientProfile';

/** Perfil del paciente autenticado. El error lleva el status para que
 *  react-query no reintente un 401 y la UI pueda mandar al login. */
export async function getMyProfile(): Promise<PatientProfile> {
  const response = await apiFetch('/patients/me');
  if (!response.ok) throw await toApiError(response, 'No se pudo cargar tu perfil.');
  return (await response.json()) as PatientProfile;
}
