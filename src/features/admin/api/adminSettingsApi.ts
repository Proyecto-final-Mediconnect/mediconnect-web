import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';

/** Los valores editables de `platform_settings` (ENG-258, ADR-019 §2 y §5). */
export interface PlatformSettingsValues {
  commissionFirstPercent: number;
  commissionFollowupPercent: number;
  debtRecoveryCapPercent: number;
  debtDelistDays: number;
}

/** Espeja `GET /admin/settings` y la respuesta de `PATCH /admin/settings`. */
export interface PlatformSettings extends PlatformSettingsValues {
  updatedAt: string;
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const response = await apiFetch('/admin/settings');
  if (!response.ok) throw await toApiError(response, 'No pudimos cargar las comisiones.');
  return (await response.json()) as PlatformSettings;
}

export async function updatePlatformSettings(
  values: Partial<PlatformSettingsValues>,
): Promise<PlatformSettings> {
  const response = await apiFetch('/admin/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values),
  });
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos guardar los cambios. Probá de nuevo.');
  }
  return (await response.json()) as PlatformSettings;
}
