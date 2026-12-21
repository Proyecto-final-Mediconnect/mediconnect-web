import { withDeadlines } from '../testing/withDeadlines';
import { describe, expect, it } from 'vitest';
import {
  awaitsPatientChoice,
  canCancel,
  canCancelAsProfessional,
  canMarkNoShow,
  canReportTechnicalFailure,
  counterpartOf,
  formatLongDate,
  isActive,
  isSettled,
  relevantWithProfessional,
  splitByTime,
  statusLabel,
} from './myAppointments';
import type { Appointment } from '../types/appointment';

const PATIENT_ID = '11111111-1111-4111-8111-111111111111';
const PRO_ID = '22222222-2222-4222-8222-222222222222';

/** Lunes 17/08/2026 a las 08:00 locales. */
const NOW = new Date('2026-08-17T11:00:00Z');

function appointment(overrides: Partial<Appointment> = {}): Appointment {
  return withDeadlines({
    id: 'a1',
    scheduledAt: '2026-08-17T13:00:00.000Z', // 10:00 local, futuro respecto de NOW
    date: '2026-08-17',
    startTime: '10:00',
    durationMinutes: 30,
    price: 15000,
    currency: 'ARS',
    status: 'RESERVADO_SIN_PAGAR',
    professional: { id: PRO_ID, firstName: 'Ana', lastName: 'Médica' },
    patient: { id: PATIENT_ID, firstName: 'Juan', lastName: 'Paciente' },
    ...overrides,
  });
}

describe('splitByTime', () => {
  it('separa por instante: lo que todavía no pasó va a próximos', () => {
    const future = appointment({ id: 'futuro' });
    const past = appointment({
      id: 'pasado',
      scheduledAt: '2026-08-17T10:00:00.000Z',
    });

    const { upcoming, past: pastList } = splitByTime([past, future], NOW);

    expect(upcoming.map((a) => a.id)).toEqual(['futuro']);
    expect(pastList.map((a) => a.id)).toEqual(['pasado']);
  });

  it('un turno cancelado pero futuro sigue en próximos', () => {
    // Si fuera a "Pasados", el paciente no encontraría la confirmación de que
    // canceló justo donde la busca.
    const cancelled = appointment({ id: 'cancelado', status: 'CANCELADO' });

    const { upcoming, past } = splitByTime([cancelled], NOW);

    expect(upcoming).toHaveLength(1);
    expect(past).toHaveLength(0);
  });

  it('el turno que está empezando ahora mismo ya no es próximo', () => {
    const starting = appointment({ scheduledAt: NOW.toISOString() });

    expect(splitByTime([starting], NOW).past).toHaveLength(1);
  });

  it('los pasados quedan del más reciente al más viejo', () => {
    // El backend devuelve todo ascendente; en un historial se lee al revés.
    const older = appointment({ id: 'viejo', scheduledAt: '2026-01-05T13:00:00.000Z' });
    const newer = appointment({ id: 'reciente', scheduledAt: '2026-08-10T13:00:00.000Z' });

    const { past } = splitByTime([older, newer], NOW);

    expect(past.map((a) => a.id)).toEqual(['reciente', 'viejo']);
  });

  it('sin turnos devuelve las dos listas vacías', () => {
    expect(splitByTime([], NOW)).toEqual({ upcoming: [], past: [] });
  });
});

describe('canCancel', () => {
  it('el paciente puede cancelar su turno futuro y activo', () => {
    expect(canCancel(appointment(), PATIENT_ID, NOW)).toBe(true);
  });

  it('un turno confirmado también se puede cancelar', () => {
    expect(canCancel(appointment({ status: 'CONFIRMADO' }), PATIENT_ID, NOW)).toBe(true);
  });

  it('el profesional no ve el botón, aunque vea el turno', () => {
    expect(canCancel(appointment(), PRO_ID, NOW)).toBe(false);
  });

  it('un turno pasado no se cancela', () => {
    const past = appointment({ scheduledAt: '2026-08-17T10:00:00.000Z' });

    expect(canCancel(past, PATIENT_ID, NOW)).toBe(false);
  });

  it('un turno ya cancelado no se vuelve a cancelar', () => {
    expect(canCancel(appointment({ status: 'CANCELADO' }), PATIENT_ID, NOW)).toBe(false);
  });

  it('sin sesión cargada todavía no se ofrece cancelar', () => {
    expect(canCancel(appointment(), null, NOW)).toBe(false);
  });
});

describe('canMarkNoShow (ENG-189)', () => {
  // Turno confirmado de 30 minutos a las 13:00 UTC.
  const confirmado = appointment({ status: 'CONFIRMADO' });
  const at = (minutes: number) => new Date(Date.parse('2026-08-17T13:00:00Z') + minutes * 60_000);

  it('el profesional puede desde la hora del turno', () => {
    expect(canMarkNoShow(confirmado, PRO_ID, at(0))).toBe(true);
  });

  it('antes de la hora no', () => {
    expect(canMarkNoShow(confirmado, PRO_ID, at(-1))).toBe(false);
  });

  it('hasta 24 horas después del final, no más', () => {
    expect(canMarkNoShow(confirmado, PRO_ID, at(30 + 24 * 60))).toBe(true);
    expect(canMarkNoShow(confirmado, PRO_ID, at(30 + 24 * 60 + 1))).toBe(false);
  });

  it('el paciente nunca', () => {
    expect(canMarkNoShow(confirmado, PATIENT_ID, at(10))).toBe(false);
  });

  it('el plazo es el que manda el backend en el turno (ENG-229)', () => {
    const conOtroPlazo = appointment({
      status: 'CONFIRMADO',
      manualCloseUntil: '2026-08-17T15:30:00.000Z',
    });
    expect(canMarkNoShow(conOtroPlazo, PRO_ID, at(150))).toBe(true);
    expect(canMarkNoShow(conOtroPlazo, PRO_ID, at(151))).toBe(false);
  });

  it('solo con el turno confirmado', () => {
    expect(canMarkNoShow(appointment({ status: 'COMPLETADO' }), PRO_ID, at(10))).toBe(false);
  });
});

describe('counterpartOf', () => {
  it('el paciente ve al profesional', () => {
    expect(counterpartOf(appointment(), PATIENT_ID)?.lastName).toBe('Médica');
  });

  it('el profesional ve al paciente', () => {
    expect(counterpartOf(appointment(), PRO_ID)?.lastName).toBe('Paciente');
  });
});

describe('statusLabel', () => {
  it('aclara que un turno reservado todavía no está pago', () => {
    expect(statusLabel('RESERVADO_SIN_PAGAR')).toBe('Sin pagar');
  });

  it('test_should_say_reserva_vencida_given_liberado', () => {
    // ENG-303: «Liberado» no le decía nada al paciente.
    expect(statusLabel('LIBERADO')).toBe('Reserva vencida');
  });

  it('un estado desconocido se muestra crudo en vez de romper la fila', () => {
    expect(statusLabel('ESTADO_NUEVO')).toBe('ESTADO_NUEVO');
  });
});

describe('isActive', () => {
  it('solo los estados que ocupan el horario están activos', () => {
    expect(isActive(appointment({ status: 'CONFIRMADO' }))).toBe(true);
    expect(isActive(appointment({ status: 'LIBERADO' }))).toBe(false);
    expect(isActive(appointment({ status: 'COMPLETADO' }))).toBe(false);
  });
});

describe('formatLongDate', () => {
  it('incluye el año', () => {
    expect(formatLongDate('2026-08-17')).toBe('17 de agosto de 2026');
  });
});

describe('relevantWithProfessional', () => {
  const pasado = (id: string, dia: string, status: Appointment['status']) =>
    appointment({
      id,
      scheduledAt: `2026-08-${dia}T13:00:00.000Z`,
      date: `2026-08-${dia}`,
      status,
    });

  it('los próximos primero y solo las últimas 3 consultas completadas', () => {
    const lista = [
      appointment({ id: 'prox-2', scheduledAt: '2026-08-24T13:00:00.000Z', status: 'CONFIRMADO' }),
      appointment({ id: 'prox-1', status: 'CONFIRMADO' }),
      pasado('c1', '03', 'COMPLETADO'),
      pasado('c2', '05', 'COMPLETADO'),
      pasado('c3', '07', 'COMPLETADO'),
      pasado('c4', '10', 'COMPLETADO'),
      pasado('lib', '12', 'LIBERADO'),
      pasado('can', '14', 'CANCELADO'),
    ];

    const { shown, hidden } = relevantWithProfessional(lista, NOW);

    expect(shown.map((a) => a.id)).toEqual(['prox-1', 'prox-2', 'c4', 'c3', 'c2']);
    expect(hidden).toBe(3);
  });

  it('un liberado futuro no cuenta como próximo', () => {
    const { shown } = relevantWithProfessional([appointment({ status: 'LIBERADO' })], NOW);
    expect(shown).toEqual([]);
  });
});

describe('turnos que canceló el profesional (ENG-204)', () => {
  const NOW_204 = new Date('2026-10-22T15:00:00Z');
  const turno = (overrides: Partial<Appointment> = {}): Appointment =>
    withDeadlines({
      id: 't',
      scheduledAt: '2026-10-28T13:30:00.000Z',
      date: '2026-10-28',
      startTime: '10:30',
      durationMinutes: 30,
      price: 15000,
      currency: 'ARS',
      status: 'CONFIRMADO',
      professional: { id: 'pro', firstName: 'Ana', lastName: 'Pérez' },
      patient: { id: 'pac', firstName: 'Julián', lastName: 'Paciente' },
      ...overrides,
    });

  it('un turno a reprogramar espera la elección y no se muestra apagado', () => {
    const a = turno({ status: 'A_REPROGRAMAR' });
    expect(awaitsPatientChoice(a)).toBe(true);
    expect(isActive(a)).toBe(false);
    expect(isSettled(a)).toBe(false);
    expect(statusLabel('A_REPROGRAMAR')).toBe('A reprogramar');
  });

  it('cancelado o liberado sí se muestra apagado', () => {
    expect(isSettled(turno({ status: 'CANCELADO' }))).toBe(true);
    expect(isSettled(turno({ status: 'LIBERADO' }))).toBe(true);
    expect(isSettled(turno())).toBe(false);
  });

  it('el profesional puede cancelar su turno futuro, pagado o sin pagar', () => {
    expect(canCancelAsProfessional(turno(), 'pro', NOW_204)).toBe(true);
    expect(canCancelAsProfessional(turno({ status: 'RESERVADO_SIN_PAGAR' }), 'pro', NOW_204)).toBe(
      true,
    );
  });

  it.each([
    ['el paciente', turno(), 'pac'],
    ['otro profesional', turno(), 'otro'],
    ['sin sesión', turno(), null],
    ['un turno que ya empezó', turno({ scheduledAt: '2026-10-22T15:00:00.000Z' }), 'pro'],
    ['un turno ya cancelado', turno({ status: 'CANCELADO' }), 'pro'],
    ['un turno a reprogramar', turno({ status: 'A_REPROGRAMAR' }), 'pro'],
  ])('no ofrece cancelar a/con %s', (_caso, a, userId) => {
    expect(canCancelAsProfessional(a, userId, NOW_204)).toBe(false);
  });
});

describe('canReportTechnicalFailure (ENG-237)', () => {
  // Turno completado de 30 minutos a las 13:00 UTC: termina 13:30.
  const completado = appointment({ status: 'COMPLETADO' });
  const at = (minutes: number) => new Date(Date.parse('2026-08-17T13:00:00Z') + minutes * 60_000);

  it('el profesional puede hasta 24 h después del final', () => {
    expect(canReportTechnicalFailure(completado, PRO_ID, at(30 + 24 * 60))).toBe(true);
    expect(canReportTechnicalFailure(completado, PRO_ID, at(31 + 24 * 60))).toBe(false);
  });

  it('solo de una consulta completada y solo el profesional', () => {
    expect(canReportTechnicalFailure(appointment({ status: 'NO_ASISTIO' }), PRO_ID, at(60))).toBe(
      false,
    );
    expect(canReportTechnicalFailure(completado, PATIENT_ID, at(60))).toBe(false);
    expect(canReportTechnicalFailure(completado, null, at(60))).toBe(false);
  });
});
