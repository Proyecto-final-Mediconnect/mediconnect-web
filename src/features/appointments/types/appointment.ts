/**
 * Tipos de la reserva de turnos (ENG-54). Espejan lo que devuelve el backend; la
 * grilla la calcula el servidor, no el navegador — lo que un paciente puede
 * reservar no puede depender de lo que calcule su propia máquina.
 */

/**
 * `PAST` no es un estado del dominio: es el reloj. Se distingue de `BLOCKED`
 * porque no dice nada del profesional — el horario de las 09:00 de hoy no está
 * "bloqueado", simplemente ya pasó.
 */
export type SlotStatus = 'AVAILABLE' | 'BOOKED' | 'BLOCKED' | 'PAST';

export interface AvailabilitySlot {
  /** `HH:MM`, hora local. */
  startTime: string;
  durationMinutes: number;
  status: SlotStatus;
}

export interface AvailabilityDay {
  /** `YYYY-MM-DD` */
  date: string;
  /** 0 = domingo … 6 = sábado. */
  weekday: number;
  /** El profesional bloqueó el día completo. */
  fullyBlocked: boolean;
  slots: AvailabilitySlot[];
}

export interface BookableProfessional {
  id: string;
  firstName: string;
  lastName: string;
  /** `null` si todavía no publicó su precio: sin precio no se puede reservar. */
  consultationPrice: number | null;
  currency: string;
}

export interface Availability {
  professional: BookableProfessional;
  from: string;
  to: string;
  days: AvailabilityDay[];
}

export interface AppointmentParty {
  id: string;
  firstName: string;
  lastName: string;
}

export interface Appointment {
  id: string;
  /** Instante ISO-8601 en UTC. */
  scheduledAt: string;
  /** Fecha y hora locales: las que el paciente eligió. */
  date: string;
  startTime: string;
  durationMinutes: number;
  price: number;
  currency: string;
  status: string;
  professional: AppointmentParty | null;
  patient: AppointmentParty | null;
  /** Cuándo se movió de horario (ENG-66). Un turno se reprograma una sola vez.
   *  Falta con un backend anterior. */
  rescheduledAt?: string | null;
  /** Cuándo se reservó y cuándo se canceló, ISO-8601 (backend#69). Opcionales:
   *  sin ellos el detalle del turno muestra los pasos sin hora. */
  createdAt?: string | null;
  cancelledAt?: string | null;
  /** Quién canceló (ADR-018): `PACIENTE`, `PROFESIONAL` o `SISTEMA`. Falta con
   *  un backend anterior a ENG-204. */
  cancelledBy?: string | null;
  /** El motivo que dio el profesional al cancelar (ENG-204). */
  cancellationReason?: string | null;
  /** Hasta cuándo el paciente puede elegir en un turno `A_REPROGRAMAR` (ISO-8601). */
  reprogramDeadline?: string | null;
  /**
   * ENG-237: por qué quedó a reprogramar si no fue una cancelación a mano: el
   * profesional no se conectó, o informó una falla técnica. `null` o ausente
   * es una cancelación del profesional.
   */
  reprogramCause?: ReprogramCause | null;
  /** En qué quedó el reembolso de un turno cancelado o liberado que estaba pago
   *  (ENG-174). `null` si no hubo; falta con un backend anterior. */
  refundState?: AppointmentRefundState | null;
  /**
   * ENG-229: los plazos del turno, calculados por el backend con sus reglas
   * (ISO-8601). La web no las repite: las lee de acá.
   *
   * Hasta cuándo se puede pagar un `RESERVADO_SIN_PAGAR` antes de que se libere
   * el horario; `null` en otro estado.
   */
  paymentDueAt: string | null;
  /** Desde y hasta cuándo se puede entrar a la videoconsulta. */
  joinOpensAt: string;
  joinClosesAt: string;
  /** Hasta cuándo el profesional puede cerrar el turno o informar una falla técnica. */
  manualCloseUntil: string;
  /**
   * Hasta cuándo cancelar devuelve el 100 %: un turno pagado se puede
   * reprogramar hasta acá. `null` si no está `CONFIRMADO`.
   */
  fullRefundUntil: string | null;
  /**
   * ENG-212: cuánto le queda al profesional de este turno. Solo viene para el
   * profesional del turno; `null` para el paciente y en turnos anteriores a la
   * comisión.
   */
  earnings?: AppointmentEarnings | null;
}

/** El desglose del turno para el profesional, calculado por el backend (ENG-212). */
export interface AppointmentEarnings {
  commissionPercent: number;
  isFirstConsultation: boolean;
  commission: number;
  /** Precio − comisión, antes del cargo de MercadoPago. */
  netBeforeMercadoPago: number;
  /** `null` hasta que MercadoPago acredita el pago. */
  mercadopagoFee: number | null;
  /** Deuda con la plataforma descontada de este cobro. */
  debtRecovered: number;
  /** `null` hasta que MercadoPago informa su cargo. */
  net: number | null;
  /** Cuándo se acreditó el pago (ENG-301). Falta con un backend anterior. */
  paidAt?: string | null;
}

/** El reembolso de un turno, tal como quedó registrado (ENG-174). */
export interface AppointmentRefundState {
  amount: number;
  status: RefundOutcome;
  /** ENG-261: MercadoPago no lo pudo devolver y MediConnect lo devolvió por
   *  transferencia. Opcional: un backend anterior no lo manda. */
  returnedManually?: boolean;
}

/** Qué pasó con el reembolso de una cancelación (ENG-65). */
export type RefundOutcome = 'PROCESADO' | 'PENDIENTE' | 'RECHAZADO';

/**
 * Cuánto le corresponde al paciente si cancela, y qué pasó con eso (ENG-65).
 * `status` es `null` cuando no hay nada que devolver (el turno no estaba pago o
 * la política da 0 %), y siempre en la cotización, antes de cancelar.
 */
export interface CancellationRefund {
  percent: number;
  amount: number;
  status: RefundOutcome | null;
  /** `payment_method_id` de MercadoPago (`account_money`, `visa`…). Falta con
   *  un backend anterior, o si no hubo pago. */
  paymentMethod?: string | null;
}

/** Lo que devuelve `PATCH /appointments/:id/cancel`. `refund` falta con un
 *  backend anterior a ENG-65. */
export interface CancelledAppointment extends Appointment {
  refund?: CancellationRefund;
}

/** Cuerpo del POST. No lleva precio, duración ni estado: los decide el servidor
 *  (y el backend rechaza el request si aparecen). */
export interface BookAppointmentPayload {
  professionalId: string;
  date: string;
  startTime: string;
}

/** Por qué un turno quedó a reprogramar sin una cancelación a mano (ENG-237). */
export type ReprogramCause = 'AUSENCIA_PROFESIONAL' | 'FALLA_TECNICA';
