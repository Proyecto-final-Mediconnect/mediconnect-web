/** Los períodos del resumen del inicio (ENG-198). Puro, para testearlo sin React. */
import { addDays, todayAR } from '../../shared/lib/dates';

export type SummaryPeriod = '30D' | 'ANIO';

export const PERIOD_LABELS: Record<SummaryPeriod, string> = {
  '30D': 'Últimos 30 días',
  ANIO: 'Este año',
};

/** `from`/`to` de cada período, en fechas de Argentina. */
export function periodRange(
  period: SummaryPeriod,
  now: Date = new Date(),
): { from: string; to: string } {
  const hoy = todayAR(now);
  if (period === 'ANIO') return { from: `${hoy.slice(0, 4)}-01-01`, to: hoy };
  return { from: addDays(hoy, -29), to: hoy };
}
