import { withDeadlines } from '../testing/withDeadlines';
import { describe, expect, it } from 'vitest';
import {
  agendaSections,
  EMPTY_AGENDA_FILTERS,
  filterAgenda,
  formatMonthYear,
  inPeriod,
  isFilteringAgenda,
  rangeError,
  type AgendaFilters,
} from './agenda';
import type { Appointment } from '../types/appointment';

const NOW = new Date('2026-10-22T15:00:00Z');

function turno(id: string, date: string, status: string, name = 'Ana Médica'): Appointment {
  const [first, last] = name.split(' ');
  return withDeadlines({
    id,
    scheduledAt: `${date}T13:00:00.000Z`,
    date,
    startTime: '10:00',
    durationMinutes: 30,
    price: 15000,
    currency: 'ARS',
    status,
    professional: { id: 'pro', firstName: first, lastName: last },
    patient: { id: 'pac', firstName: 'Juan', lastName: 'Paciente' },
  });
}

const pro = (a: Appointment) => a.professional;

describe('agenda (ENG-178)', () => {
  it('agrupa: próximos vigentes primero, después la historia por mes', () => {
    const secciones = agendaSections(
      [
        turno('a', '2026-10-30', 'CONFIRMADO'),
        turno('b', '2026-10-25', 'RESERVADO_SIN_PAGAR'),
        turno('c', '2026-10-28', 'CANCELADO'),
        turno('d', '2026-09-10', 'COMPLETADO'),
      ],
      NOW,
    );

    expect(secciones.map((s) => [s.title, s.data.map((d) => d.id)])).toEqual([
      ['Próximos', ['b', 'a']],
      ['Octubre 2026', ['c']],
      ['Septiembre 2026', ['d']],
    ]);
  });

  it('busca por nombre sin tildes ni mayúsculas', () => {
    const turnos = [
      turno('a', '2026-10-30', 'CONFIRMADO', 'Martín Olivares'),
      turno('b', '2026-10-30', 'CONFIRMADO'),
    ];
    expect(
      filterAgenda(
        turnos,
        { ...EMPTY_AGENDA_FILTERS, search: 'martin', period: 'todos', status: 'todos' },
        pro,
        NOW,
      ).map((t) => t.id),
    ).toEqual(['a']);
  });

  it('filtra por estado', () => {
    const turnos = [turno('a', '2026-10-30', 'CONFIRMADO'), turno('b', '2026-10-01', 'LIBERADO')];
    expect(
      filterAgenda(
        turnos,
        { ...EMPTY_AGENDA_FILTERS, search: '', period: 'todos', status: 'cancelados' },
        pro,
        NOW,
      ).map((t) => t.id),
    ).toEqual(['b']);
  });

  it('filtra los turnos a reprogramar (ENG-204) sin mezclarlos con los cancelados', () => {
    const turnos = [
      turno('a', '2026-10-30', 'A_REPROGRAMAR'),
      turno('b', '2026-10-01', 'CANCELADO'),
    ];
    const ids = (status: 'a-reprogramar' | 'cancelados') =>
      filterAgenda(
        turnos,
        { ...EMPTY_AGENDA_FILTERS, search: '', period: 'todos', status },
        pro,
        NOW,
      ).map((t) => t.id);
    expect(ids('a-reprogramar')).toEqual(['a']);
    expect(ids('cancelados')).toEqual(['b']);
  });

  it.each([
    ['este-mes', '2026-10-02', true],
    ['este-mes', '2026-09-30', false],
    ['mes-pasado', '2026-09-15', true],
    ['ultimos-3-meses', '2026-08-01', true],
    ['ultimos-3-meses', '2026-07-31', false],
    ['este-anio', '2026-01-01', true],
  ] as const)('%s incluye %s: %s', (period, date, esperado) => {
    expect(inPeriod(turno('x', date, 'COMPLETADO'), period, NOW)).toBe(esperado);
  });

  it('el mes de la historia lleva el año', () => {
    expect(formatMonthYear('2026-01')).toBe('Enero 2026');
  });
});

describe('rango de fechas y orden (ENG-294)', () => {
  // NOW = jueves 22/10/2026 (mediodía en Argentina).
  const turnos = [
    turno('lun', '2026-10-19', 'COMPLETADO'),
    turno('hoy', '2026-10-22', 'CONFIRMADO'),
    turno('dom', '2026-10-25', 'CONFIRMADO'),
    turno('mie', '2026-10-28', 'CONFIRMADO'),
    turno('sep', '2026-09-10', 'COMPLETADO'),
  ];
  const ids = (f: Partial<AgendaFilters>) =>
    filterAgenda(turnos, { ...EMPTY_AGENDA_FILTERS, ...f }, pro, NOW).map((t) => t.id);

  it('hoy, esta semana (lunes a domingo) y próximos 7 días', () => {
    expect(ids({ period: 'hoy' })).toEqual(['hoy']);
    expect(ids({ period: 'esta-semana' })).toEqual(['lun', 'hoy', 'dom']);
    expect(ids({ period: 'proximos-7-dias' })).toEqual(['hoy', 'dom', 'mie']);
  });

  it('test_should_filter_by_custom_range_given_from_and_to', () => {
    expect(ids({ period: 'personalizado', from: '2026-10-19', to: '2026-10-25' })).toEqual([
      'lun',
      'hoy',
      'dom',
    ]);
    expect(ids({ period: 'personalizado', from: '2026-10-26' })).toEqual(['mie']);
    expect(ids({ period: 'personalizado', to: '2026-09-30' })).toEqual(['sep']);
  });

  it('test_should_reject_range_given_to_before_from', () => {
    const f = {
      ...EMPTY_AGENDA_FILTERS,
      period: 'personalizado' as const,
      from: '2026-10-25',
      to: '2026-10-19',
    };
    expect(rangeError(f)).toMatch(/anterior/);
    // No se aplica: la lista queda entera en vez de vaciarse.
    expect(filterAgenda(turnos, f, pro, NOW)).toHaveLength(5);
  });

  it('"Elegir fechas" sin fechas todavía no cuenta como filtro', () => {
    expect(isFilteringAgenda({ ...EMPTY_AGENDA_FILTERS, period: 'personalizado' })).toBe(false);
    expect(
      isFilteringAgenda({ ...EMPTY_AGENDA_FILTERS, period: 'personalizado', from: '2026-10-01' }),
    ).toBe(true);
  });

  it('test_should_sort_oldest_first_given_order_asc', () => {
    // El turno de hoy (10:00) ya terminó a las 12:00: va a la historia.
    const historia = (order: AgendaFilters['order']) =>
      agendaSections(turnos, NOW, order)
        .filter((s) => s.kind === 'history')
        .flatMap((s) => s.data.map((t) => t.id));
    expect(historia('recientes')).toEqual(['hoy', 'lun', 'sep']);
    expect(historia('antiguos')).toEqual(['sep', 'lun', 'hoy']);
    // Próximos no cambia: siempre del más cercano al más lejano.
    expect(agendaSections(turnos, NOW, 'antiguos')[0].data.map((t) => t.id)).toEqual([
      'dom',
      'mie',
    ]);
  });
});
