import { describe, expect, it } from 'vitest';
import { periodLabel, periodRange } from './period';

describe('períodos del resumen (ENG-198)', () => {
  const NOW = new Date('2026-11-20T15:00:00Z');

  it('los últimos 30 días incluyen hoy', () => {
    expect(periodRange('30D', NOW)).toEqual({ from: '2026-10-22', to: '2026-11-20' });
  });

  it('este año va del 1 de enero a hoy, en Argentina', () => {
    expect(periodRange('ANIO', NOW)).toEqual({ from: '2026-01-01', to: '2026-11-20' });
    // 1 de enero a la 01:00 UTC: en Argentina todavía es 31 de diciembre.
    expect(periodRange('ANIO', new Date('2027-01-01T01:00:00Z')).from).toBe('2026-01-01');
  });

  it('test_should_compute_presets_given_reference_date (ENG-280)', () => {
    expect(periodRange('60D', NOW)).toEqual({ from: '2026-09-22', to: '2026-11-20' });
    expect(periodRange('90D', NOW)).toEqual({ from: '2026-08-23', to: '2026-11-20' });
  });

  it('test_should_use_chosen_dates_given_custom_range (ENG-280)', () => {
    const propio = { from: '2026-10-01', to: '2026-10-15' };
    expect(periodRange('RANGO', NOW, propio)).toEqual(propio);
    expect(periodLabel('RANGO', propio)).not.toBe('Fechas elegidas');
    expect(periodLabel('60D', propio)).toBe('Últimos 60 días');
  });
});
