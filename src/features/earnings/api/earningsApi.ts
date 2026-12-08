import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';
import type { EarningsFilters, EarningsView, MyDebtsView } from '../types';

function query(from: string, to: string, filtros: EarningsFilters, pagina?: number): string {
  const qs = new URLSearchParams({ from, to });
  if (pagina) qs.set('pagina', String(pagina));
  if (filtros.estado) qs.set('estado', filtros.estado);
  if (filtros.paciente) qs.set('paciente', filtros.paciente);
  if (filtros.orden && filtros.orden !== 'RECIENTES') qs.set('orden', filtros.orden);
  return qs.toString();
}

/** Cobros del profesional en el período, con los filtros (ENG-194). */
export async function getMyEarnings(
  from: string,
  to: string,
  pagina: number,
  filtros: EarningsFilters = {},
): Promise<EarningsView> {
  const response = await apiFetch(`/professionals/me/earnings?${query(from, to, filtros, pagina)}`);
  if (!response.ok) throw await toApiError(response, 'No pudimos cargar tus cobros.');
  return (await response.json()) as EarningsView;
}

/** Saldo adeudado a MediConnect por reembolsos que cubrió (ENG-213). */
export async function getMyDebts(): Promise<MyDebtsView> {
  const response = await apiFetch('/professionals/me/debts');
  if (!response.ok) throw await toApiError(response, 'No pudimos cargar tu saldo.');
  return (await response.json()) as MyDebtsView;
}

/** El Excel de lo que se ve en la tabla (mismo período y filtros), con los totales. */
export async function downloadEarningsXlsx(
  from: string,
  to: string,
  filtros: EarningsFilters = {},
): Promise<Blob> {
  const response = await apiFetch(`/professionals/me/earnings/export?${query(from, to, filtros)}`);
  if (!response.ok) throw await toApiError(response, 'No pudimos generar el Excel.');
  return response.blob();
}
