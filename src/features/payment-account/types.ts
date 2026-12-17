/** Estado de la cuenta de MercadoPago del profesional (ENG-209, ADR-019). */
export type PaymentAccountStatus = 'SIN_VINCULAR' | 'VINCULADA' | 'REVOCADA' | 'ERROR';

export interface PaymentAccountView {
  /** Si el backend tiene configurada la vinculación en este entorno. */
  available: boolean;
  status: PaymentAccountStatus;
  mpUserId: string | null;
  /** Titular de la cuenta, para reconocerla. Falta con un backend anterior. */
  holderName?: string | null;
  /** Email del titular, enmascarado (`ju***@gmail.com`). */
  holderEmail?: string | null;
  linkedAt: string | null;
  /** `false`: cuenta o credenciales de prueba. */
  liveMode: boolean | null;
  /**
   * Turnos pagados con split que todavía se pueden cancelar (ENG-256). Falta
   * con un backend anterior.
   */
  upcomingSplitAppointments?: number;
}

/** Cómo volvió de MercadoPago: `?vinculacion=` de la pantalla. */
/** `turnos-pendientes` (ENG-261): quiso cambiar de cuenta con turnos pagados por venir. */
export type LinkOutcome = 'ok' | 'cancelado' | 'vencido' | 'en-uso' | 'turnos-pendientes' | 'error';
