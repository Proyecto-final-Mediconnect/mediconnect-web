/** Los períodos del resumen del inicio (ENG-198). Puro, para testearlo sin React. */
import { addDays, rangeLabel, todayAR } from '../../shared/lib/dates';

/** ENG-280: 30, 60 y 90 días, el año y un rango propio ("Elegir fechas…"). */
export type SummaryPeriod = '30D' | '60D' | '90D' | 'ANIO' | 'RANGO';

/** Los atajos; el rango propio se nombra con sus fechas. */
export const PERIOD_LABELS: Record<Exclude<SummaryPeriod, 'RANGO'>, string> = {
  '30D': 'Últimos 30 días',
  '60D': 'Últimos 60 días',
  '90D': 'Últimos 90 días',
  ANIO: 'Este año',
};

const DIAS = { '30D': 30, '60D': 60, '90D': 90 } as const;

/** `from`/`to` de cada período, en fechas de Argentina, los dos incluidos. */
export function periodRange(
  period: SummaryPeriod,
  now: Date = new Date(),
  propio: { from: string; to: string } = { from: '', to: '' },
): { from: string; to: string } {
  if (period === 'RANGO') return propio;
  const hoy = todayAR(now);
  if (period === 'ANIO') return { from: `${hoy.slice(0, 4)}-01-01`, to: hoy };
  return { from: addDays(hoy, -(DIAS[period] - 1)), to: hoy };
}

/** Cómo se nombra el período en pantalla y en el PDF. */
export function periodLabel(period: SummaryPeriod, range: { from: string; to: string }): string {
  if (period !== 'RANGO') return PERIOD_LABELS[period];
  return rangeLabel(range.from, range.to) ?? 'Fechas elegidas';
}
