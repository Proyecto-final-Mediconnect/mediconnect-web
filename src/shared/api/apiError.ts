/**
 * Error de la API con su status HTTP. Sin el status no se puede distinguir "tu
 * sesión venció" (401 → al login) de "la base falló" (500 → mostrar el mensaje y
 * ofrecer reintentar), y react-query termina reintentando incluso los 401.
 *
 * Vive en `shared/` porque lo usan todas las features que llaman a la API.
 */
export type ApiError = Error & { status: number };

export function apiError(status: number, message: string): ApiError {
  return Object.assign(new Error(readableApiMessage(message)), { status });
}

/**
 * ENG-299: un id mal formado en la URL llega como el mensaje en inglés del
 * `ParseUUIDPipe` de Nest ("Validation failed (uuid is expected)"). No es algo
 * que la persona pueda corregir salvo volviendo atrás, así que se dice eso.
 */
export const INVALID_LINK_MESSAGE =
  'El link no es válido o está incompleto. Volvé atrás y entrá de nuevo desde la lista.';

export function readableApiMessage(message: string): string {
  return /^Validation failed \(uuid/i.test(message) ? INVALID_LINK_MESSAGE : message;
}

/** Un 4xx no se arregla reintentando (el 401 menos que ninguno). */
export function isClientError(error: unknown): boolean {
  const status = (error as Partial<ApiError> | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500;
}

export function isUnauthorized(error: unknown): boolean {
  return (error as Partial<ApiError> | null)?.status === 401;
}

/**
 * Convierte una respuesta fallida en un `ApiError` con el mensaje del backend.
 * Nest devuelve `message` como string o como array de strings (un ítem por
 * validación que falló); las dos formas se aplanan a un solo texto legible.
 */
export async function toApiError(response: Response, fallback: string): Promise<ApiError> {
  const data = (await response.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  const message = data?.message;

  return apiError(
    response.status,
    Array.isArray(message) ? message.join(' ') : (message ?? fallback),
  );
}
