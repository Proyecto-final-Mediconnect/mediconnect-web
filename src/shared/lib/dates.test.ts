import { describe, expect, it } from 'vitest';
import { addDays, mondayOf, rangeLabel, rangeQuery, todayAR, weekdayOf } from './dates';

describe('todayAR', () => {
  it('da el día argentino aunque en UTC ya sea el siguiente', () => {
    // 01:00 UTC del 18 = 22:00 del 17 en Argentina.
    expect(todayAR(new Date('2026-08-18T01:00:00Z'))).toBe('2026-08-17');
    expect(todayAR(new Date('2026-08-18T04:00:00Z'))).toBe('2026-08-18');
  });
});

describe('addDays', () => {
  it('suma días cruzando fin de mes y de año', () => {
    expect(addDays('2026-08-31', 1)).toBe('2026-09-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('cruza el 29 de febrero de un año bisiesto', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('weekdayOf', () => {
  it('calcula el día de la semana', () => {
    expect(weekdayOf('2026-08-31')).toBe(1); // lunes
    expect(weekdayOf('2026-09-06')).toBe(0); // domingo
  });
});

describe('mondayOf', () => {
  it('devuelve el mismo día si ya es lunes', () => {
    expect(mondayOf('2026-08-31')).toBe('2026-08-31');
  });

  it('retrocede al lunes desde un miércoles', () => {
    expect(mondayOf('2026-09-02')).toBe('2026-08-31');
  });

  it('un domingo pertenece a la semana que ya arrancó, no a la siguiente', () => {
    expect(mondayOf('2026-09-06')).toBe('2026-08-31');
  });
});

describe('rangeLabel (ENG-294)', () => {
  it('describe el rango elegido en pocas palabras', () => {
    expect(rangeLabel('2026-12-16', '2026-12-18')).toBe('16 dic – 18 dic');
    expect(rangeLabel('2026-12-16', '2026-12-16')).toBe('16 dic');
    expect(rangeLabel('2026-12-16', '')).toBe('Desde el 16 dic');
    expect(rangeLabel('', '2026-12-18')).toBe('Hasta el 18 dic');
    expect(rangeLabel('', '')).toBeNull();
  });
});

describe('rangeQuery (ENG-294)', () => {
  it('test_should_send_only_given_ends_given_partial_range', () => {
    expect(rangeQuery({ desde: '2026-12-01', hasta: '' })).toBe('&from=2026-12-01');
    expect(rangeQuery({ desde: '2026-12-01', hasta: '2026-12-15' })).toBe(
      '&from=2026-12-01&to=2026-12-15',
    );
    expect(rangeQuery({ desde: '', hasta: '' })).toBe('');
    expect(rangeQuery(undefined)).toBe('');
  });
});
