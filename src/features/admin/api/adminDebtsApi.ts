import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';

/** Igual que el backend (`settle-debt.dto.ts`). */
export const MIN_SETTLEMENT_NOTE = 5;
export const MAX_SETTLEMENT_NOTE = 500;

/**
 * Una deuda abierta de un profesional con MediConnect (ENG-253, ADR-019 §5):
 * nace cuando la plataforma le devuelve al paciente un reembolso que tendría
 * que haber salido de la cuenta del profesional.
 */
export interface AdminDebt {
  id: string;
  amount: number;
  /** Lo que todavía debe: el monto menos lo recuperado de sus cobros. */
  balance: number;
  status: 'ABIERTA' | 'SALDADA';
  createdAt: string;
  /** Si a esta fecha sigue abierta, sale del catálogo. */
  delistAt: string;
  settledAt: string | null;
  /** Ya pasó `delistAt`: hoy no aparece en el catálogo. */
  overdue: boolean;
  professional: { id: string; firstName: string; lastName: string };
}

/** `GET /admin/debts`: las abiertas, las que vencen antes primero. */
export async function getAdminDebts(): Promise<AdminDebt[]> {
  const response = await apiFetch('/admin/debts');
  if (!response.ok) throw await toApiError(response, 'No pudimos cargar las deudas.');
  return (await response.json()) as AdminDebt[];
}

/** `POST /admin/debts/:id/settlement`: el profesional la pagó por fuera de la app. */
export async function settleAdminDebt(id: string, note: string): Promise<void> {
  const response = await apiFetch(`/admin/debts/${encodeURIComponent(id)}/settlement`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ note }),
  });
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos registrar el pago. Probá de nuevo.');
  }
}
