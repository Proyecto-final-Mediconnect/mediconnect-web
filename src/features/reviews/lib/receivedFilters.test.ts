import { describe, expect, it } from 'vitest';
import {
  EMPTY_RECEIVED_FILTERS,
  isFilteringReviews,
  receivedQuery,
  reviewRangeError,
} from './receivedFilters';

const NOW = new Date('2026-12-21T15:00:00Z'); // 21/12, mediodía en Argentina
const q = (f: Partial<typeof EMPTY_RECEIVED_FILTERS>) =>
  Object.fromEntries(
    new URLSearchParams(receivedQuery({ ...EMPTY_RECEIVED_FILTERS, ...f }, 1, NOW)),
  );

describe('filtros de reseñas recibidas (ENG-294)', () => {
  it('sin filtros manda solo la página: igual que antes', () => {
    expect(q({})).toEqual({ page: '1' });
    expect(isFilteringReviews(EMPTY_RECEIVED_FILTERS)).toBe(false);
  });

  it('atajos de período, calificación, sin responder y orden', () => {
    expect(q({ period: 'este-anio' })).toEqual({ page: '1', from: '2026-01-01' });
    expect(q({ period: 'ultimo-mes', rating: '5', sinResponder: true, orden: 'peor' })).toEqual({
      page: '1',
      from: '2026-11-21',
      rating: '5',
      sinResponder: 'true',
      orden: 'peor',
    });
  });

  it('rango propio; invertido no viaja y se explica', () => {
    expect(q({ period: 'elegir', desde: '2026-11-01', hasta: '2026-11-30' })).toEqual({
      page: '1',
      from: '2026-11-01',
      to: '2026-11-30',
    });
    const invertido = {
      ...EMPTY_RECEIVED_FILTERS,
      period: 'elegir' as const,
      desde: '2026-11-30',
      hasta: '2026-11-01',
    };
    expect(reviewRangeError(invertido)).toMatch(/anterior/);
    expect(receivedQuery(invertido, 1, NOW)).toBe('page=1');
  });
});
