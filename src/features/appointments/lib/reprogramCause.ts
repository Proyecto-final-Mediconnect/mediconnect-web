import type { Appointment } from '../types/appointment';

/**
 * Qué pasó con un turno que quedó a reprogramar, según la causa (ENG-237).
 *
 * Una consulta a la que el profesional no se conectó, o que falló, no es una
 * cancelación: decir "canceló" sería contar otra cosa. Sin causa (o con un
 * backend anterior) es la cancelación a mano de ENG-204.
 */
export function reprogramHeadline(
  appointment: Pick<Appointment, 'reprogramCause'>,
  isPatient: boolean,
  profesional: string,
  paciente: string,
): string {
  switch (appointment.reprogramCause) {
    case 'AUSENCIA_PROFESIONAL':
      return isPatient
        ? `${profesional} no se conectó a tu consulta`
        : `No te conectaste a esta consulta. ${paciente} tiene que elegir.`;
    case 'FALLA_TECNICA':
      return isPatient
        ? 'Tu consulta no se pudo completar por una falla técnica'
        : `Informaste una falla técnica. ${paciente} tiene que elegir.`;
    default:
      return isPatient
        ? `${profesional} no va a poder atenderte`
        : `Cancelaste este turno. ${paciente} tiene que elegir.`;
  }
}

/** El paso de la historia del turno en que dejó de valer el horario. */
export function reprogramStepTitle(
  appointment: Pick<Appointment, 'reprogramCause'>,
  isPatient: boolean,
  profesional: string,
): string {
  switch (appointment.reprogramCause) {
    case 'AUSENCIA_PROFESIONAL':
      return isPatient
        ? `${profesional} no se conectó a la consulta`
        : 'No te conectaste a la consulta';
    case 'FALLA_TECNICA':
      return isPatient
        ? `${profesional} informó una falla técnica`
        : 'Informaste una falla técnica';
    default:
      return isPatient ? `${profesional} canceló el turno` : 'Cancelaste el turno';
  }
}

/**
 * El aviso del panel del paciente para un turno que espera que elija (ENG-277):
 * qué pasó, según la causa, con el día del turno. "Canceló" solo si canceló.
 */
export function reprogramTaskTitle(
  appointment: Pick<Appointment, 'reprogramCause'>,
  profesional: string,
  dia: string,
): string {
  switch (appointment.reprogramCause) {
    case 'AUSENCIA_PROFESIONAL':
      return `${profesional} no se conectó a tu consulta del ${dia}`;
    case 'FALLA_TECNICA':
      return `Tu consulta del ${dia} no se pudo completar por una falla técnica`;
    default:
      return `${profesional} canceló tu turno del ${dia}`;
  }
}

/**
 * Qué puede hacer el paciente y hasta cuándo (ENG-277), lo mismo que el aviso
 * del backend: si no elige, el job de vencimiento le devuelve el 100 %.
 */
export function reprogramTaskDetail(plazo: string | null): string {
  return plazo
    ? `Tenés hasta el ${plazo} para elegir otro horario sin volver a pagar o pedir el reembolso del 100 %. Si no elegís, te lo devolvemos automáticamente.`
    : 'Elegí otro horario sin volver a pagar o pedí el reembolso del 100 %. Si no elegís, te lo devolvemos automáticamente.';
}

/**
 * Si el motivo guardado le dice algo al paciente. El de la ausencia es fijo
 * ("El profesional no se conectó…") y repetiría el título.
 */
export function showsReason(appointment: Pick<Appointment, 'reprogramCause'>): boolean {
  return appointment.reprogramCause !== 'AUSENCIA_PROFESIONAL';
}
