import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';
import type { ProfessionalProfile } from '../types/professionalProfile';

/** Perfil del profesional autenticado. */
export async function getMyProfile(): Promise<ProfessionalProfile> {
  const response = await apiFetch('/professionals/me');
  if (!response.ok) throw await toApiError(response, 'No se pudo cargar tu perfil.');
  return (await response.json()) as ProfessionalProfile;
}
