import { addDays, todayAR } from '../../../shared/lib/dates';

/**
 * Filtros de "Mis reseñas" (ENG-294). Los aplica el backend
 * (`GET /reviews/received`), porque la lista pagina en el servidor: filtrar en
 * el cliente solo filtraría las páginas ya cargadas.
 */
export type ReviewPeriod = 'todas' | 'ultimo-mes' | 'ultimos-3-meses' | 'este-anio' | 'elegir';
export type ReviewOrder = 'recientes' | 'antiguas' | 'mejor' | 'peor';

export interface ReceivedFilters {
  period: ReviewPeriod;
  /** `YYYY-MM-DD`, solo con `period: 'elegir'`. */
  desde: string;
  hasta: string;
  /** '' = todas; '1'…'5' = esa calificación exacta. */
  rating: string;
  sinResponder: boolean;
  orden: ReviewOrder;
}

export const EMPTY_RECEIVED_FILTERS: ReceivedFilters = {
  period: 'todas',
  desde: '',
  hasta: '',
  rating: '',
  sinResponder: false,
  orden: 'recientes',
};

export const REVIEW_PERIOD_LABELS: Record<ReviewPeriod, string> = {
  todas: 'Cualquier fecha',
  'ultimo-mes': 'Último mes',
  'ultimos-3-meses': 'Últimos 3 meses',
  'este-anio': 'Este año',
  elegir: 'Elegir fechas…',
};

export const REVIEW_ORDER_LABELS: Record<ReviewOrder, string> = {
  recientes: 'Más recientes primero',
  antiguas: 'Más antiguas primero',
  mejor: 'Mejor calificación primero',
  peor: 'Peor calificación primero',
};

/** El problema del rango elegido, o `null`. */
export function reviewRangeError(f: ReceivedFilters): string | null {
  return f.period === 'elegir' && f.desde && f.hasta && f.hasta < f.desde
    ? 'La fecha «hasta» es anterior a «desde».'
    : null;
}

/** Si algo recorta la lista (el orden no recorta). */
export function isFilteringReviews(f: ReceivedFilters): boolean {
  return rangeOf(f, new Date()) !== null || f.rating !== '' || f.sinResponder;
}

/** El rango `from/to` que viaja, o `null` si no hay. Un rango invertido no viaja. */
export function rangeOf(f: ReceivedFilters, now: Date): { from?: string; to?: string } | null {
  const hoy = todayAR(now);
  switch (f.period) {
    case 'ultimo-mes':
      return { from: addDays(hoy, -30) };
    case 'ultimos-3-meses':
      return { from: addDays(hoy, -91) };
    case 'este-anio':
      return { from: `${hoy.slice(0, 4)}-01-01` };
    case 'elegir':
      if (reviewRangeError(f) || (!f.desde && !f.hasta)) return null;
      return { ...(f.desde ? { from: f.desde } : {}), ...(f.hasta ? { to: f.hasta } : {}) };
    default:
      return null;
  }
}

/** La query de `GET /reviews/received`: solo lo que no es el valor por defecto. */
export function receivedQuery(f: ReceivedFilters, page: number, now: Date = new Date()): string {
  const params = new URLSearchParams({ page: String(page) });
  const rango = rangeOf(f, now);
  if (rango?.from) params.set('from', rango.from);
  if (rango?.to) params.set('to', rango.to);
  if (f.rating) params.set('rating', f.rating);
  if (f.sinResponder) params.set('sinResponder', 'true');
  if (f.orden !== 'recientes') params.set('orden', f.orden);
  return params.toString();
}
