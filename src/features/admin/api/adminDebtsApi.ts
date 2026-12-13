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

/**
 * Un reembolso que MercadoPago no pudo devolver (ENG-261): con split, porque se
 * perdió el acceso a la cuenta del profesional. Alguien de MediConnect se lo
 * devuelve al paciente por fuera y lo registra.
 */
export interface ManualRefund {
  id: string;
  amount: number;
  /** Por qué no salió por MercadoPago. */
  reason: string | null;
  rejectedAt: string | null;
  paymentModel: 'CENTRALIZADO' | 'SPLIT';
  appointment: { id: string; scheduledAt: string };
  /** Para pedirle el CBU o alias y avisarle. */
  patient: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
  };
  professional: { id: string; firstName: string; lastName: string };
  /** La deuda del profesional que generó, si generó una. */
  debtId: string | null;
  /**
   * El reembolso ya se había pedido en MercadoPago y lo puede acreditar igual:
   * hay que verificarlo allá antes de transferir. Opcional: un backend anterior
   * no lo manda.
   */
  mercadopagoRefundId?: string | null;
  /**
   * No se puede consultar MercadoPago porque el profesional ya no tiene la
   * cuenta vinculada, así que el administrador lo confirma por fuera:
   * - `CONFIRMADO_CON_EL_PACIENTE`: que el paciente no reclamó el pago a su
   *   banco (si lo hizo, ya recuperó la plata);
   * - `VERIFICADO_EN_MERCADOPAGO`: que el reembolso ya pedido figura rechazado
   *   o cancelado (lo ve el profesional desde su cuenta).
   * Opcional: un backend anterior no lo manda.
   */
  manualCheck?: 'CONFIRMADO_CON_EL_PACIENTE' | 'VERIFICADO_EN_MERCADOPAGO' | null;
  returnedAt: string | null;
  returnNote: string | null;
}

/** `GET /admin/manual-refunds`: los que falta devolver, los más viejos primero. */
export async function getManualRefunds(): Promise<ManualRefund[]> {
  const response = await apiFetch('/admin/manual-refunds');
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos cargar los reembolsos pendientes.');
  }
  return (await response.json()) as ManualRefund[];
}

/** `POST /admin/manual-refunds/:id/returned`: ya se le devolvió al paciente. */
export async function markManualRefundReturned(
  id: string,
  note: string,
  /** Lo que pide `manualCheck`, confirmado por el administrador. */
  verifiedWithoutMercadoPago = false,
): Promise<void> {
  const response = await apiFetch(`/admin/manual-refunds/${encodeURIComponent(id)}/returned`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      verifiedWithoutMercadoPago ? { note, verifiedWithoutMercadoPago } : { note },
    ),
  });
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos registrar la devolución. Probá de nuevo.');
  }
}
