import { apiFetch } from '../../../shared/api/apiFetch';
import { apiError } from '../../../shared/api/apiError';
import type { Specialty } from '../types/professionalProfile';

/** Catálogo curado de especialidades para el selector del perfil (público). */
export async function getSpecialties(): Promise<Specialty[]> {
  const response = await apiFetch('/specialties', {}, { refreshOn401: false });

  if (!response.ok) {
    throw apiError(response.status, 'No se pudieron cargar las especialidades.');
  }

  return (await response.json()) as Specialty[];
}
