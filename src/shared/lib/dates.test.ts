import { describe, expect, it } from 'vitest';
import { addDays, greetingAR, mondayOf, rangeLabel, todayAR, weekdayOf } from './dates';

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

describe('greetingAR (ENG-288)', () => {
  // Argentina es UTC-3 todo el año.
  it.each([
    ['2026-12-21T08:00:00Z', 'Buen día'], // 05:00
    ['2026-12-21T07:59:00Z', 'Buenas noches'], // 04:59
    ['2026-12-21T11:30:00Z', 'Buen día'], // 08:30
    ['2026-12-21T15:00:00Z', 'Buenas tardes'], // 12:00
    ['2026-12-21T22:59:00Z', 'Buenas tardes'], // 19:59
    ['2026-12-21T23:00:00Z', 'Buenas noches'], // 20:00
    ['2026-12-22T02:30:00Z', 'Buenas noches'], // 23:30
  ])('test_should_greet_by_argentine_hour_given_%s', (iso, saludo) => {
    expect(greetingAR(new Date(iso))).toBe(saludo);
  });
});
