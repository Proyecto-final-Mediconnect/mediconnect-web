/**
 * Fechas de calendario (`YYYY-MM-DD`) y la zona horaria de la plataforma.
 *
 * MediConnect opera en Argentina: los turnos, la agenda y el "hoy" del backend
 * se calculan en hora de Buenos Aires. El navegador puede estar en otro huso, o
 * tener mal la hora local, así que nada de esto lee la fecha local del cliente.
 *
 * La aritmética usa UTC: acá las fechas son etiquetas de calendario, no
 * instantes. `new Date(y, m, d)` en hora local se corre un día cuando el huso es
 * negativo, y sumar días con horas locales se rompe en los cambios de horario.
 */

/** Zona horaria de la plataforma. Usarla en todo `Intl.DateTimeFormat`. */
export const AR_TIME_ZONE = 'America/Argentina/Buenos_Aires';

/**
 * Hoy en el calendario argentino, `YYYY-MM-DD`, aunque el navegador esté en otro
 * huso. Es el mismo "hoy" que usa el backend.
 */
export function todayAR(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: AR_TIME_ZONE }).format(now);
}

/**
 * El saludo según la hora argentina (ENG-288): buen día hasta las 12, buenas
 * tardes hasta las 20 y buenas noches el resto, madrugada incluida.
 */
export function greetingAR(now: Date = new Date()): 'Buen día' | 'Buenas tardes' | 'Buenas noches' {
  const hora =
    Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: AR_TIME_ZONE,
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(now),
    ) % 24;
  if (hora >= 5 && hora < 12) return 'Buen día';
  if (hora >= 12 && hora < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Suma días a una fecha `YYYY-MM-DD` y devuelve otra `YYYY-MM-DD`. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Día de la semana (0 = domingo) de una fecha `YYYY-MM-DD`. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Lunes de la semana que contiene a `date`. */
export function mondayOf(date: string): string {
  const weekday = weekdayOf(date);
  // Domingo (0) pertenece a la semana que arrancó 6 días antes, no a la que
  // arranca al día siguiente.
  const offset = weekday === 0 ? -6 : 1 - weekday;
  return addDays(date, offset);
}

const fechaCorta = (iso: string) =>
  new Date(`${iso}T12:00:00`)
    .toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })
    .replace('.', '');

/** "16 dic – 18 dic", "Desde el 16 dic", "Hasta el 18 dic". */
export function rangeLabel(from: string, to: string): string | null {
  if (from && to) return from === to ? fechaCorta(from) : `${fechaCorta(from)} – ${fechaCorta(to)}`;
  if (from) return `Desde el ${fechaCorta(from)}`;
  if (to) return `Hasta el ${fechaCorta(to)}`;
  return null;
}
