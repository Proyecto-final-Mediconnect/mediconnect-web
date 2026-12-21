import { describe, expect, it } from 'vitest';
import { monthGrid, pickRange, shiftMonthKey } from './calendar';

describe('calendario (ENG-294)', () => {
  it('arma las semanas del mes de lunes a domingo', () => {
    const semanas = monthGrid('2026-12');
    // El 1/12/2026 es martes: la grilla arranca el lunes 30/11.
    expect(semanas[0][0]).toBe('2026-11-30');
    expect(semanas.at(-1)?.at(-1)).toBe('2027-01-03');
    expect(semanas.every((s) => s.length === 7)).toBe(true);
  });

  it('corre meses cruzando el año', () => {
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
  });

  it('el primer toque marca el comienzo y el segundo el final', () => {
    const a = pickRange({ from: '', to: '' }, '2026-12-16');
    expect(a).toEqual({ from: '2026-12-16', to: '' });
    const b = pickRange(a, '2026-12-18');
    expect(b).toEqual({ from: '2026-12-16', to: '2026-12-18' });
    // Con el rango armado, otro toque empieza uno nuevo.
    expect(pickRange(b, '2026-12-20')).toEqual({ from: '2026-12-20', to: '' });
  });

  it('un día anterior al comienzo pasa a ser el comienzo: no hay rangos al revés', () => {
    expect(pickRange({ from: '2026-12-16', to: '' }, '2026-12-10')).toEqual({
      from: '2026-12-10',
      to: '',
    });
  });
});
