import { addDays, mondayOf } from './dates';

/** Mes `YYYY-MM` de una fecha `YYYY-MM-DD`. */
export const monthOf = (date: string) => date.slice(0, 7);

/** Corre un mes `YYYY-MM` `n` meses. */
export function shiftMonthKey(mes: string, n: number): string {
  const [y, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** "diciembre de 2026". */
export function monthTitle(mes: string): string {
  return new Date(`${mes}-15T12:00:00`).toLocaleDateString('es-AR', {
    month: 'long',
    year: 'numeric',
  });
}

/** "miércoles 16 de diciembre de 2026", para lectores de pantalla. */
export function dayLabel(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Las semanas (de lunes a domingo) que muestra el calendario de un mes: desde
 * el lunes de la semana del día 1 hasta el domingo de la del último día.
 */
export function monthGrid(mes: string): string[][] {
  const primero = `${mes}-01`;
  const ultimo = addDays(`${shiftMonthKey(mes, 1)}-01`, -1);
  const semanas: string[][] = [];
  for (let lunes = mondayOf(primero); lunes <= ultimo; lunes = addDays(lunes, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => addDays(lunes, i)));
  }
  return semanas;
}

/**
 * Qué pasa al tocar un día: el primer toque marca el comienzo y el segundo el
 * final. Un día anterior al comienzo pasa a ser el comienzo nuevo, así que un
 * rango al revés no se puede armar. Con el rango completo, otro toque empieza
 * uno nuevo.
 */
export function pickRange(
  range: { from: string; to: string },
  day: string,
): { from: string; to: string } {
  if (!range.from || range.to || day < range.from) return { from: day, to: '' };
  return { from: range.from, to: day };
}
