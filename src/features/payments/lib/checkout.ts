import type { Appointment } from '../../appointments/types/appointment';
import type { PublicConfig } from '../../../shared/config/publicConfig';
import type { CheckoutResult, PaymentStatusView } from '../types/payment';
import { horaAR } from '../../appointments/lib/timeline';

/**
 * Reglas del pago de un turno (ENG-63).
 *
 * Son puras y viven acá por el mismo motivo que `myAppointments.ts`: se pueden
 * testear sin montar React, y el backend revalida exactamente esto. **Nada de lo
 * que decide este archivo autoriza un cobro**: decide qué se dibuja.
 */

/**
 * El `resultado` con el que MercadoPago devolvió al paciente, o `null` si entró
 * a la pantalla de pago por primera vez. Cualquier otro valor se ignora: viene
 * en la URL y la puede escribir cualquiera.
 */
export function checkoutResultOf(search: URLSearchParams): CheckoutResult | null {
  const valor = search.get('resultado');
  return valor === 'exito' || valor === 'pendiente' || valor === 'fallo' ? valor : null;
}

/**
 * Qué pasó con el pago, según el backend.
 *
 * - `CONFIRMADO`: el webhook confirmó el turno. Es lo único que cuenta como
 *   éxito: la vuelta de MercadoPago con `resultado=exito` no confirma nada.
 * - `RECHAZADO`: MercadoPago rechazó el pago. El turno sigue reservado y se
 *   puede reintentar.
 * - `SIN_TURNO`: el pago se acreditó, pero el turno ya no estaba esperando
 *   pago (se canceló o se liberó en el medio). El webhook no lo confirma.
 * - `TURNO_VENCIDO`: el turno dejó de esperar el pago —lo liberó el job de
 *   ENG-101 a los 15 minutos, o se canceló— y no hay ningún pago aprobado. No
 *   queda nada que esperar: el horario volvió a estar disponible.
 * - `ESPERANDO`: todavía no llegó el webhook.
 *
 * `resultado` es con lo que MercadoPago devolvió al paciente. Hace falta para
 * leer bien un `RECHAZADO`: el backend guarda un solo estado por turno y no lo
 * pisa hasta que llega el webhook del intento siguiente. Si el paciente pagó mal,
 * reintentó y volvió con `exito` o `pendiente` antes de ese webhook, el
 * `RECHAZADO` que se lee es el del intento **anterior**: mostrarlo lo invitaría a
 * pagar de nuevo algo que ya pagó. En ese caso se sigue esperando. Solo con
 * `resultado=fallo` (o sin resultado) el rechazo se toma como definitivo.
 */
export type PaymentOutcome =
  | 'CONFIRMADO'
  | 'RECHAZADO'
  | 'SIN_TURNO'
  | 'TURNO_VENCIDO'
  | 'ESPERANDO';

export function paymentOutcomeOf(
  view: PaymentStatusView,
  resultado: CheckoutResult | null = null,
): PaymentOutcome {
  if (view.appointmentStatus === 'CONFIRMADO') return 'CONFIRMADO';
  // El turno ya no espera pago (lo liberó el job de ENG-101 o se canceló): eso
  // se decide antes que el rechazo. Si no, un `RECHAZADO` con la vuelta en
  // `exito` caía en "seguir esperando" algo que no puede terminar bien.
  if (view.appointmentStatus !== 'RESERVADO_SIN_PAGAR') {
    return view.status === 'APROBADO' ? 'SIN_TURNO' : 'TURNO_VENCIDO';
  }
  if (view.status === 'RECHAZADO') {
    return resultado === 'exito' || resultado === 'pendiente' ? 'ESPERANDO' : 'RECHAZADO';
  }
  return 'ESPERANDO';
}

/** Nombre visible de cada estado de pago. */
/**
 * Si este turno admite un pago, y si no, por qué.
 *
 * `CONFIRMADO` es el estado al que lleva el pago aprobado, así que un turno ya
 * confirmado no se vuelve a cobrar. El resto de los estados no tienen consulta
 * que pagar. Un turno que ya pasó tampoco: cobrarlo no le devuelve la consulta a
 * nadie.
 */
export type Payability =
  | { kind: 'PAYABLE' }
  | { kind: 'ALREADY_PAID' }
  | { kind: 'NOT_PAYABLE'; reason: string };

export function payabilityOf(appointment: Appointment, now: Date = new Date()): Payability {
  if (appointment.status === 'CONFIRMADO') return { kind: 'ALREADY_PAID' };

  if (appointment.status !== 'RESERVADO_SIN_PAGAR') {
    return {
      kind: 'NOT_PAYABLE',
      reason:
        appointment.status === 'CANCELADO'
          ? 'Este turno está cancelado.'
          : appointment.status === 'LIBERADO'
            ? 'Este turno se liberó por falta de pago y el horario volvió a quedar disponible.'
            : 'Este turno ya no admite un pago.',
    };
  }

  if (new Date(appointment.scheduledAt).getTime() <= now.getTime()) {
    return { kind: 'NOT_PAYABLE', reason: 'Este turno ya pasó.' };
  }

  return { kind: 'PAYABLE' };
}

/**
 * La hora límite para pagar una reserva, para mostrarla junto a "Pagar"
 * (ENG-289, pedido de Cecilia del 14/12). Sale de `paymentDueAt`, que manda el
 * backend: acá no se recalculan los minutos. `null` si no hay nada que pagar o
 * el backend no mandó el plazo.
 */
export function paymentDeadlineOf(appointment: Appointment, now: Date = new Date()): string | null {
  if (!appointment.paymentDueAt || !canPay(appointment, now)) return null;
  return horaAR(appointment.paymentDueAt);
}

/** Si conviene ofrecer "Pagar" en una fila de "Mis turnos". */
export function canPay(appointment: Appointment, now: Date = new Date()): boolean {
  return payabilityOf(appointment, now).kind === 'PAYABLE';
}

/**
 * Detalle del importe que ve el paciente (ENG-212).
 *
 * La comisión de MediConnect la paga el profesional (ADR-019 §2): el paciente
 * paga el precio publicado, así que el cargo de servicio va "Sin cargo" y el
 * total es el precio. Quién paga la comisión lo dice el backend (`GET /config`):
 * mientras no llegó, no se afirma nada y se muestra solo consulta y total. Los
 * costos de financiación de MercadoPago los muestra MercadoPago en su pantalla.
 */
export interface AmountLine {
  label: string;
  amount: number;
  /** Texto en lugar del monto ("Sin cargo"). */
  display?: string;
  /** Renglón del total: se resalta y no se suma otra vez. */
  isTotal?: boolean;
}

export function chargeLines(
  price: number,
  consultationLabel: string,
  commission: PublicConfig['commission'] | undefined,
  totalLabel = 'Total',
): AmountLine[] {
  return [
    { label: consultationLabel, amount: price },
    ...(commission?.paidBy === 'PROFESIONAL'
      ? [{ label: 'Cargo de servicio', amount: 0, display: 'Sin cargo' }]
      : []),
    { label: totalLabel, amount: price, isTotal: true },
  ];
}

export function amountLinesFor(
  appointment: Appointment,
  commission?: PublicConfig['commission'],
): AmountLine[] {
  return chargeLines(
    appointment.price,
    `Consulta de ${appointment.durationMinutes} minutos`,
    commission,
  );
}

/** El turno de `id` dentro de la lista de "Mis turnos". */
export function findAppointment(
  appointments: Appointment[],
  id: string | undefined,
): Appointment | null {
  if (!id) return null;
  return appointments.find((a) => a.id === id) ?? null;
}

/**
 * Medios que acepta el checkout de MercadoPago (ADR-013).
 *
 * Se listan para que el paciente sepa con qué va a poder pagar antes de salir de
 * MediConnect. **Ninguno se completa acá**: los datos de tarjeta se cargan del
 * lado de MercadoPago, que es lo que mantiene a MediConnect fuera del alcance
 * PCI.
 *
 * **Sin efectivo**, a propósito. Un pago en Rapipago o Pago Fácil se acredita en
 * horas o días, y ENG-101 libera el turno a los 15 minutos de reservado: cuando
 * el dinero llega, el horario ya se lo dio a otro y el reembolso queda a mano.
 * Ofrecerlo sería prometer un turno que no se va a poder confirmar. El backend
 * también lo excluye en la preferencia, así que MercadoPago ni lo muestra.
 */
export const PAYMENT_METHODS = [
  'Dinero en cuenta de MercadoPago',
  'Tarjeta de crédito',
  'Tarjeta de débito',
] as const;
