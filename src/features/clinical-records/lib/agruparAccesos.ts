import type { ClinicalRecordAccess } from '../types/clinicalRecord';

/** Aperturas del mismo profesional con menos de esto entre una y otra: una sola visita. */
export const VENTANA_MS = 60 * 60 * 1000;

export interface VisitaAgrupada {
  /** El id de la apertura más reciente: sirve de `key`. */
  id: string;
  profesional: ClinicalRecordAccess['profesional'];
  /** La apertura más reciente (ISO-8601). */
  hasta: string;
  /** La más vieja del grupo (ISO-8601). Igual a `hasta` si hubo una sola. */
  desde: string;
  veces: number;
}

function quien(acceso: ClinicalRecordAccess): string {
  return acceso.profesional ? `m:${acceso.profesional.matricula}` : 'sin-perfil';
}

/**
 * Junta las aperturas seguidas del mismo profesional (ENG-297). Cada lectura
 * queda en `audit_logs`, así que mirar la historia, ir a otra pestaña y volver
 * aparecía como tres accesos iguales. Se agrupan solo las consecutivas y a
 * menos de una hora entre sí: si en el medio la abrió otro profesional, o pasó
 * más tiempo, se ven por separado. La lista llega de la más reciente a la más
 * vieja y se mantiene ese orden.
 */
export function agruparAccesos(accesos: ClinicalRecordAccess[]): VisitaAgrupada[] {
  const visitas: VisitaAgrupada[] = [];
  let anterior: ClinicalRecordAccess | null = null;
  for (const acceso of accesos) {
    const ultima = visitas.at(-1);
    const seguida =
      ultima &&
      anterior &&
      quien(anterior) === quien(acceso) &&
      new Date(anterior.el).getTime() - new Date(acceso.el).getTime() < VENTANA_MS;
    if (seguida) {
      ultima.desde = acceso.el;
      ultima.veces += 1;
    } else {
      visitas.push({
        id: acceso.id,
        profesional: acceso.profesional,
        hasta: acceso.el,
        desde: acceso.el,
        veces: 1,
      });
    }
    anterior = acceso;
  }
  return visitas;
}
