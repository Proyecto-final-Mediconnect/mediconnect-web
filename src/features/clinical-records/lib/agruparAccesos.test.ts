import { describe, expect, it } from 'vitest';
import { agruparAccesos } from './agruparAccesos';
import type { ClinicalRecordAccess } from '../types/clinicalRecord';

const ANA = { nombre: 'Ana García', especialidad: 'Clínica', matricula: 'MN 1' };
const LUIS = { nombre: 'Luis Pérez', especialidad: null, matricula: 'MN 2' };

function acceso(
  id: string,
  el: string,
  profesional: ClinicalRecordAccess['profesional'] = ANA,
): ClinicalRecordAccess {
  return { id, el, profesional };
}

describe('agruparAccesos (ENG-297)', () => {
  it('test_should_merge_consecutive_openings_given_same_professional_within_an_hour', () => {
    const visitas = agruparAccesos([
      acceso('a3', '2026-12-20T13:20:00.000Z'),
      acceso('a2', '2026-12-20T13:05:00.000Z'),
      acceso('a1', '2026-12-20T13:00:00.000Z'),
    ]);

    expect(visitas).toEqual([
      {
        id: 'a3',
        profesional: ANA,
        hasta: '2026-12-20T13:20:00.000Z',
        desde: '2026-12-20T13:00:00.000Z',
        veces: 3,
      },
    ]);
  });

  it('test_should_keep_apart_given_another_professional_in_between', () => {
    const visitas = agruparAccesos([
      acceso('a3', '2026-12-20T13:20:00.000Z'),
      acceso('l1', '2026-12-20T13:10:00.000Z', LUIS),
      acceso('a1', '2026-12-20T13:00:00.000Z'),
    ]);

    expect(visitas.map((v) => [v.id, v.veces])).toEqual([
      ['a3', 1],
      ['l1', 1],
      ['a1', 1],
    ]);
  });

  it('test_should_keep_apart_given_more_than_an_hour_between_openings', () => {
    const visitas = agruparAccesos([
      acceso('a2', '2026-12-20T15:00:00.000Z'),
      acceso('a1', '2026-12-20T13:00:00.000Z'),
    ]);

    expect(visitas).toHaveLength(2);
  });

  it('test_should_chain_openings_given_each_within_an_hour_of_the_previous', () => {
    const visitas = agruparAccesos([
      acceso('a3', '2026-12-20T14:40:00.000Z'),
      acceso('a2', '2026-12-20T13:50:00.000Z'),
      acceso('a1', '2026-12-20T13:00:00.000Z'),
    ]);

    expect(visitas).toHaveLength(1);
    expect(visitas[0]?.veces).toBe(3);
  });
});
