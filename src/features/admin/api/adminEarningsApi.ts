import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';
import type { EarningsTotals } from '../../earnings/types';

/** La recaudación de un profesional en el período (ENG-251). */
export interface AdminEarningsRow extends EarningsTotals {
  professionalId: string;
  name: string;
  /** Lo que le debe hoy a MediConnect por reembolsos que cubrió (ADR-019 §5). */
  saldoAdeudado: number;
}

/** Espeja `GET /admin/earnings`. */
export interface AdminEarningsView {
  from: string;
  to: string;
  currency: string;
  rows: AdminEarningsRow[];
  totals: EarningsTotals & { saldoAdeudado: number; profesionales: number };
}

export async function getAdminEarnings(range: {
  from: string;
  to: string;
}): Promise<AdminEarningsView> {
  const response = await apiFetch(`/admin/earnings?${new URLSearchParams(range).toString()}`);
  if (!response.ok) throw await toApiError(response, 'No pudimos cargar la recaudación.');
  return (await response.json()) as AdminEarningsView;
}

/** La misma tabla en Excel, con los totales al pie. */
export async function downloadAdminEarningsXlsx(range: {
  from: string;
  to: string;
}): Promise<Blob> {
  const response = await apiFetch(
    `/admin/earnings/export?${new URLSearchParams(range).toString()}`,
  );
  if (!response.ok) throw await toApiError(response, 'No pudimos generar el Excel.');
  return response.blob();
}
