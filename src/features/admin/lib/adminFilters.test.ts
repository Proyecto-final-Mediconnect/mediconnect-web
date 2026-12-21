import { describe, expect, it } from 'vitest';
import type { LicenseQueueItem } from '../api/adminApi';
import { filterLicenses, inDayRange, matchesAll, registrationRange } from './adminFilters';

const pro = (
  id: string,
  nombre: string,
  registeredAt: string,
  extra: Partial<LicenseQueueItem> = {},
) =>
  ({
    id,
    firstName: nombre,
    lastName: 'Pérez',
    email: `${id}@mail.test`,
    licenseNumber: `MN-${id}`,
    dni: null,
    licenseJurisdiction: null,
    specialties: [],
    registeredAt,
    status: 'PENDIENTE_VALIDACION_MATRICULA',
    decision: null,
    ...extra,
  }) as LicenseQueueItem;

describe('búsqueda del admin (ENG-294)', () => {
  it('sin tildes, sin mayúsculas y con todas las palabras', () => {
    expect(matchesAll('perez lucia', ['Lucía', 'Pérez'])).toBe(true);
    expect(matchesAll('perez juan', ['Lucía', 'Pérez'])).toBe(false);
    expect(matchesAll('  ', ['x'])).toBe(true);
  });

  it('matrículas por nombre, matrícula o DNI, y en el orden elegido', () => {
    const lista = [
      pro('1', 'Lucía', '2026-12-02T10:00:00Z', { dni: '30111222' }),
      pro('2', 'Martín', '2026-12-01T10:00:00Z'),
    ];
    expect(filterLicenses(lista, '30111', 'antiguas').map((p) => p.id)).toEqual(['1']);
    expect(filterLicenses(lista, 'mn-2', 'antiguas').map((p) => p.id)).toEqual(['2']);
    expect(filterLicenses(lista, '', 'antiguas').map((p) => p.id)).toEqual(['2', '1']);
    expect(filterLicenses(lista, '', 'recientes').map((p) => p.id)).toEqual(['1', '2']);
  });
});

describe('fecha de alta (ENG-271)', () => {
  const NOW = new Date('2026-12-21T15:00:00.000Z');

  it('test_should_compute_preset_ranges_given_reference_date', () => {
    const vacio = { desde: '', hasta: '' };
    expect(registrationRange('TODAS', vacio, NOW)).toEqual({});
    expect(registrationRange('7D', vacio, NOW)).toEqual({
      desde: '2026-12-15',
      hasta: '2026-12-21',
    });
    expect(registrationRange('90D', vacio, NOW)).toEqual({
      desde: '2026-09-23',
      hasta: '2026-12-21',
    });
    expect(registrationRange('RANGO', { desde: '2026-12-01', hasta: '' }, NOW)).toEqual({
      desde: '2026-12-01',
      hasta: undefined,
    });
  });

  it('test_should_include_bounds_given_argentine_day', () => {
    // 01:00 UTC del 2/12 es todavía el 1/12 en Argentina.
    expect(
      inDayRange('2026-12-02T01:00:00.000Z', { desde: '2026-12-01', hasta: '2026-12-01' }),
    ).toBe(true);
    expect(inDayRange('2026-12-02T03:00:00.000Z', { hasta: '2026-12-01' })).toBe(false);
    expect(inDayRange('2026-11-30T12:00:00.000Z', {})).toBe(true);
  });

  it('test_should_keep_search_given_date_range', () => {
    const items = [
      pro('1', 'Ana Pérez', '2026-12-10T12:00:00.000Z'),
      pro('2', 'Ana Gómez', '2026-10-01T12:00:00.000Z'),
      pro('3', 'Luis Pérez', '2026-12-12T12:00:00.000Z'),
    ];

    const res = filterLicenses(items, 'ana', 'antiguas', { desde: '2026-12-01' });

    expect(res.map((p) => p.id)).toEqual(['1']);
  });
});
