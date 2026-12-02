import type { ProfessionalProfile } from '../types/professionalProfile';
import { apiError } from '../../../shared/api/apiError';
import { apiFetch } from '../../../shared/api/apiFetch';

/** Sube la foto de perfil (ya comprimida en el cliente) como multipart/form-data.
 *  No seteamos Content-Type a mano: el browser agrega el boundary correcto. */
export async function uploadPhoto(file: File): Promise<ProfessionalProfile> {
  const formData = new FormData();
  formData.append('photo', file);

  const response = await apiFetch('/professionals/me/photo', {
    method: 'POST',
    body: formData,
  });

  const data = (await response.json().catch(() => null)) as
    | (ProfessionalProfile & { message?: string | string[] })
    | null;

  if (!response.ok) {
    const message = data?.message;
    throw apiError(
      response.status,
      Array.isArray(message) ? message.join(' ') : (message ?? 'No se pudo subir la foto.'),
    );
  }

  return data as ProfessionalProfile;
}
