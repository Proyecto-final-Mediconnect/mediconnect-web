import { formatMoney } from '../../../shared/lib/formatMoney';
import { AR_TIME_ZONE } from '../../../shared/lib/dates';
import type { ReconciliationField } from '../api/adminReconciliationApi';

/** Cómo se llama cada campo en la tabla. */
export const FIELD_LABELS: Record<ReconciliationField, string> = {
  status: 'Estado',
  amount: 'Monto cobrado',
  mercadopago_fee: 'Cargo de MercadoPago',
  money_release_date: 'Fecha de liberación',
  collector_id: 'Cuenta que cobró',
  marketplace_fee: 'Comisión (split)',
};

/** Los estados nuestros y los de MercadoPago, en castellano. */
const STATUS_LABELS: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  APROBADO: 'Aprobado',
  RECHAZADO: 'Rechazado',
  REEMBOLSADO: 'Reembolsado',
  pending: 'Pendiente',
  in_process: 'En proceso',
  authorized: 'Autorizado',
  approved: 'Aprobado',
  rejected: 'Rechazado',
  cancelled: 'Cancelado',
  refunded: 'Reembolsado',
  charged_back: 'Contracargo',
  in_mediation: 'En mediación',
};

const MONEY_FIELDS: ReconciliationField[] = ['amount', 'mercadopago_fee', 'marketplace_fee'];

const dateOnly = new Intl.DateTimeFormat('es-AR', {
  timeZone: AR_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const time = new Intl.DateTimeFormat('es-AR', {
  timeZone: AR_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Fecha y hora en hora de Argentina, `dd/mm/aaaa hh:mm`. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return `${dateOnly.format(date)} ${time.format(date)}`;
}

/**
 * Un valor de la diferencia tal como lo manda el backend (texto), formateado
 * según el campo. `null` es que no hay dato de ese lado.
 */
export function formatIssueValue(field: ReconciliationField, value: string | null): string {
  if (value === null) return 'Sin dato';
  if (MONEY_FIELDS.includes(field)) {
    const n = Number(value);
    return Number.isFinite(n) ? formatMoney(n, 'ARS', 2) : value;
  }
  if (field === 'money_release_date') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : dateOnly.format(date);
  }
  if (field === 'status') return STATUS_LABELS[value] ?? value;
  return value;
}
