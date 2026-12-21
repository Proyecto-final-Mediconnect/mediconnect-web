/**
 * El comprobante del pago (ENG-199), puro para poder testearlo sin React.
 */

/** Nombre visible del medio que informó MercadoPago (`payment_type_id`). */
const METHOD_LABELS: Record<string, string> = {
  account_money: 'Dinero en cuenta de MercadoPago',
  credit_card: 'Tarjeta de crédito',
  debit_card: 'Tarjeta de débito',
  prepaid_card: 'Tarjeta prepaga',
  ticket: 'Efectivo',
  bank_transfer: 'Transferencia',
};

/** Un medio desconocido o sin dato se muestra como "MercadoPago", nunca vacío. */
export function paymentMethodLabel(method: string | null | undefined): string {
  return (method && METHOD_LABELS[method]) ?? 'MercadoPago';
}

/** Lo que el comprobante sabe de la devolución del turno (`refundState`). */
export interface ReceiptRefund {
  amount: number;
  status: 'PROCESADO' | 'PENDIENTE' | 'RECHAZADO';
  returnedManually?: boolean;
}

export type ReceiptStatusTone = 'ok' | 'neutral' | 'warm';

/**
 * El estado que muestra el comprobante (ENG-288). Un pago devuelto no puede
 * seguir diciendo "Acreditado": dice "Devuelto", o "Devuelto en parte" si se
 * devolvió menos que lo pagado. Mientras MercadoPago procesa, "Devolución en
 * curso". Un reembolso rechazado que el administrador devolvió a mano (ENG-261)
 * también está devuelto; si nadie lo devolvió, el pago sigue acreditado.
 */
export function receiptStatus(
  paid: number,
  refund: ReceiptRefund | null | undefined,
): { label: string; tone: ReceiptStatusTone } {
  const devuelto = refund?.status === 'PROCESADO' || refund?.returnedManually === true;
  if (refund && devuelto) {
    return refund.amount < paid
      ? { label: 'Devuelto en parte', tone: 'neutral' }
      : { label: 'Devuelto', tone: 'neutral' };
  }
  if (refund?.status === 'PENDIENTE') return { label: 'Devolución en curso', tone: 'warm' };
  return { label: 'Acreditado', tone: 'ok' };
}
