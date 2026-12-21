import { describe, expect, it } from 'vitest';
import type { LicenseQueueItem } from '../api/adminApi';
import { filterLicenses, matchesAll } from './adminFilters';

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
