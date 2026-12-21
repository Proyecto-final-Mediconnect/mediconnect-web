import { describe, expect, it } from 'vitest';
import {
  netParts,
  releaseLabel,
  currentMonth,
  earningChip,
  monthLabel,
  periodFromQuery,
  monthRange,
  periodRange,
  shiftMonth,
} from './earnings';
import type { EarningRow } from '../types';

describe('Mis cobros: el mes (ENG-194)', () => {
  it('arma el período del mes, con febrero y años bisiestos', () => {
    expect(monthRange('2026-11')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('pasa de mes cruzando el año', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });

  it('el mes de hoy es el de Argentina', () => {
    // 1 de diciembre a las 01:00 UTC: en Argentina todavía es 30 de noviembre.
    expect(currentMonth(new Date('2026-12-01T01:00:00Z'))).toBe('2026-11');
    expect(monthLabel('2026-11')).toBe('Noviembre de 2026');
  });

  it('el chip dice el porcentaje de un reembolso parcial', () => {
    const fila = { state: 'REEMBOLSO_PARCIAL', refundPercent: 50 } as EarningRow;
    expect(earningChip(fila)).toEqual({ label: 'Reembolsado 50 %', tone: 'warn' });
  });

  it('test_should_mark_chargeback_as_bad_given_charged_back_row', () => {
    const fila = { state: 'CONTRACARGO', refundPercent: null } as EarningRow;
    expect(earningChip(fila)).toEqual({ label: 'Contracargo', tone: 'bad' });
  });
});

describe('Mis cobros: otros períodos (ENG-194)', () => {
  const NOW = new Date('2026-11-20T15:00:00Z');
  const sin = { mes: '2026-11', desde: '', hasta: '' };

  it('últimos 30 y 90 días cuentan hoy; el año arranca el 1 de enero', () => {
    expect(periodRange('30D', sin, NOW)).toEqual({ from: '2026-10-22', to: '2026-11-20' });
    expect(periodRange('90D', sin, NOW)).toEqual({ from: '2026-08-23', to: '2026-11-20' });
    expect(periodRange('ANIO', sin, NOW)).toEqual({ from: '2026-01-01', to: '2026-11-20' });
  });

  it('un rango a mano incompleto, al revés o de más de un año da un mensaje', () => {
    expect(periodRange('RANGO', { ...sin, desde: '2026-11-01' }, NOW)).toEqual({
      error: 'Elegí las dos fechas.',
    });
    expect(
      periodRange('RANGO', { ...sin, desde: '2026-11-10', hasta: '2026-11-01' }, NOW),
    ).toHaveProperty('error');
    expect(periodRange('RANGO', { ...sin, desde: '2025-01-01', hasta: '2026-11-01' }, NOW)).toEqual(
      { error: 'Elegí un rango de hasta un año.' },
    );
    expect(periodRange('RANGO', { ...sin, desde: '2026-10-01', hasta: '2026-10-15' }, NOW)).toEqual(
      { from: '2026-10-01', to: '2026-10-15' },
    );
  });
});

describe('periodFromQuery (ENG-301)', () => {
  it('test_should_open_month_given_whole_month_range', () => {
    expect(periodFromQuery('2026-11-01', '2026-11-30')).toEqual({
      tipo: 'MES',
      mes: '2026-11',
      desde: '',
      hasta: '',
    });
  });

  it('test_should_open_range_given_several_months', () => {
    expect(periodFromQuery('2026-07-01', '2026-12-31')).toMatchObject({
      tipo: 'RANGO',
      desde: '2026-07-01',
      hasta: '2026-12-31',
    });
  });

  it('test_should_ignore_query_given_missing_or_invalid_dates', () => {
    expect(periodFromQuery(null, '2026-12-31')).toBeNull();
    expect(periodFromQuery('ayer', '2026-12-31')).toBeNull();
    expect(periodFromQuery('2026-12-31', '2026-01-01')).toBeNull();
  });
});

describe('releaseLabel (ENG-281)', () => {
  const COBRO = { state: 'COBRADO' as const, net: 15120 };

  it('test_should_name_mercadopago_given_pending_release_with_date', () => {
    expect(
      releaseLabel({ ...COBRO, release: 'A_LIBERAR', releaseAt: '2026-11-25T15:00:00Z' }),
    ).toBe('MercadoPago lo libera el 25/11');
  });

  it('test_should_not_show_available_given_pending_release_without_date', () => {
    expect(releaseLabel({ ...COBRO, release: 'A_LIBERAR', releaseAt: null })).toBe(
      'Pendiente de liberación',
    );
  });

  it('test_should_say_disponible_given_released', () => {
    expect(releaseLabel({ ...COBRO, release: 'LIBERADO', releaseAt: '2026-11-25T15:00:00Z' })).toBe(
      'Disponible',
    );
  });

  it.each([
    ['REEMBOLSADO', 0],
    ['CONTRACARGO', 0],
  ] as const)('test_should_hide_release_given_%s', (state, net) => {
    expect(
      releaseLabel({ state, net, release: 'A_LIBERAR', releaseAt: '2027-01-01T15:00:00Z' }),
    ).toBeNull();
  });

  it('test_should_keep_release_given_partial_refund_with_net_left', () => {
    expect(
      releaseLabel({
        state: 'REEMBOLSO_PARCIAL',
        net: 7560,
        release: 'A_LIBERAR',
        releaseAt: '2026-11-25T15:00:00Z',
      }),
    ).toBe('MercadoPago lo libera el 25/11');
  });
});

describe('netParts (ENG-281)', () => {
  it('test_should_add_up_to_neto_given_rows_without_release_date', () => {
    // 100 de neto: 30 pendiente, 50 disponible y 20 sin fecha de MercadoPago.
    expect(netParts({ neto: 100, aLiberar: 30, liberado: 50 })).toEqual({
      aLiberar: 30,
      liberado: 50,
      sinFecha: 20,
    });
  });

  it('test_should_have_no_sin_fecha_given_all_rows_with_date', () => {
    expect(netParts({ neto: 22680, aLiberar: 15120, liberado: 7560 }).sinFecha).toBe(0);
  });

  it('test_should_ignore_rounding_given_float_sums', () => {
    expect(netParts({ neto: 0.3, aLiberar: 0.1, liberado: 0.2 }).sinFecha).toBe(0);
  });
});
