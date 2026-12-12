import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';

/** Los campos que concilia el backend (ENG-254). */
export type ReconciliationField =
  | 'status'
  | 'amount'
  | 'mercadopago_fee'
  | 'money_release_date'
  | 'collector_id'
  | 'marketplace_fee';

/** Espeja cada ítem de `GET /admin/reconciliation-issues`. */
export interface ReconciliationIssue {
  id: string;
  field: ReconciliationField;
  /** Lo que tenemos registrado. */
  expected: string | null;
  /** Lo que informa MercadoPago. */
  actual: string | null;
  detectedAt: string;
  payment: {
    id: string;
    mercadopagoPaymentId: string | null;
    model: 'CENTRALIZADO' | 'SPLIT';
  };
  appointment: { id: string; scheduledAt: string };
  professional: { id: string; firstName: string; lastName: string };
}

/** Las diferencias con MercadoPago que siguen abiertas (ENG-254). */
export async function getReconciliationIssues(): Promise<ReconciliationIssue[]> {
  const response = await apiFetch('/admin/reconciliation-issues');
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos cargar las diferencias con MercadoPago.');
  }
  return (await response.json()) as ReconciliationIssue[];
}
