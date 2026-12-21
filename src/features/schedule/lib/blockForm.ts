import { createBlockSchema, type CreateBlockPayload } from '../types/schedule';

/** Lo que tiene cargado el formulario de bloqueos: los inputs vacíos son ''. */
export interface BlockForm {
  blockDate: string;
  startTime: string;
  endTime: string;
  reason: string;
}

export type BlockFormCheck =
  | { ok: true; payload: CreateBlockPayload }
  | { ok: false; message: string };

/**
 * Valida el formulario de un bloqueo (ENG-272). Lo usa el botón "Agregar
 * bloqueo" para habilitarse y el envío para armar el pedido, así nunca dicen
 * cosas distintas.
 *
 * Obligatoria es la fecha, de hoy en adelante. Las horas van las dos (una
 * franja, con el fin después del inicio) o ninguna (el día completo). El motivo
 * es opcional.
 */
export function checkBlockForm(form: BlockForm, today: string): BlockFormCheck {
  // El backend espera las horas ausentes, no vacías, para interpretar "día completo".
  const parsed = createBlockSchema.safeParse({
    blockDate: form.blockDate,
    startTime: form.startTime || undefined,
    endTime: form.endTime || undefined,
    reason: form.reason.trim() || undefined,
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  // Las fechas `YYYY-MM-DD` se comparan bien como texto.
  if (parsed.data.blockDate < today) {
    return { ok: false, message: 'La fecha no puede ser anterior a hoy.' };
  }
  return { ok: true, payload: parsed.data };
}
