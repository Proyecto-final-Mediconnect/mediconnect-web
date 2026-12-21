import { isActive } from './myAppointments';
import type { Appointment, AppointmentParty } from '../types/appointment';
import { addDays, mondayOf, todayAR } from '../../../shared/lib/dates';

/**
 * "Mis turnos" en una sola lista (ENG-178), con la misma lógica que la app
 * (ENG-169): arriba los próximos vigentes; abajo el resto —lo que ya pasó y lo
 * que se canceló— agrupado por mes, del más reciente al más viejo.
 */

export type Period =
  | 'todos'
  | 'hoy'
  | 'esta-semana'
  | 'proximos-7-dias'
  | 'este-mes'
  | 'mes-pasado'
  | 'ultimos-3-meses'
  | 'este-anio'
  | 'personalizado';

/** Orden de lo que ya pasó (ENG-294). "Próximos" va siempre del más cercano al
 *  más lejano: es lo que viene, y al revés no tiene sentido. */
export type AgendaOrder = 'recientes' | 'antiguos';
export type StatusFilter =
  | 'todos'
  | 'confirmados'
  | 'sin-pagar'
  | 'a-reprogramar'
  | 'completados'
  | 'cancelados';

export interface AgendaFilters {
  search: string;
  period: Period;
  status: StatusFilter;
  /** Rango propio (`YYYY-MM-DD`), solo con `period: 'personalizado'`. Vacío =
   *  sin límite de ese lado. */
  from: string;
  to: string;
  order: AgendaOrder;
}

export const EMPTY_AGENDA_FILTERS: AgendaFilters = {
  search: '',
  period: 'todos',
  status: 'todos',
  from: '',
  to: '',
  order: 'recientes',
};

export const ORDER_LABELS: Record<AgendaOrder, string> = {
  recientes: 'Más recientes primero',
  antiguos: 'Más antiguos primero',
};

/** Si hay algún filtro que recorta la lista (el orden no recorta nada). */
export function isFilteringAgenda(filters: AgendaFilters): boolean {
  return (
    filters.search.trim() !== '' ||
    filters.status !== 'todos' ||
    (filters.period !== 'todos' &&
      (filters.period !== 'personalizado' || filters.from !== '' || filters.to !== ''))
  );
}

/** El problema del rango propio, o `null` si se puede aplicar (ENG-294). */
export function rangeError(filters: AgendaFilters): string | null {
  if (filters.period !== 'personalizado') return null;
  if (filters.from && filters.to && filters.to < filters.from) {
    return 'La fecha «hasta» es anterior a «desde».';
  }
  return null;
}

export const PERIOD_LABELS: Record<Period, string> = {
  todos: 'Cualquier fecha',
  hoy: 'Hoy',
  'esta-semana': 'Esta semana',
  'proximos-7-dias': 'Próximos 7 días',
  'este-mes': 'Este mes',
  'mes-pasado': 'Mes pasado',
  'ultimos-3-meses': 'Últimos 3 meses',
  'este-anio': 'Este año',
  personalizado: 'Elegir fechas…',
};

export const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  todos: 'Todos los estados',
  confirmados: 'Confirmados',
  'sin-pagar': 'Sin pagar',
  'a-reprogramar': 'A reprogramar',
  completados: 'Completados',
  cancelados: 'Cancelados o liberados',
};

const ESTADOS: Record<Exclude<StatusFilter, 'todos'>, string[]> = {
  confirmados: ['CONFIRMADO'],
  'sin-pagar': ['RESERVADO_SIN_PAGAR'],
  'a-reprogramar': ['A_REPROGRAMAR'],
  completados: ['COMPLETADO', 'NO_ASISTIO'],
  cancelados: ['CANCELADO', 'LIBERADO'],
};

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/** `2026-10` → `Octubre 2026`. La historia cruza años: el año va siempre. */
export function formatMonthYear(yearMonth: string): string {
  return `${MESES[Number(yearMonth.slice(5, 7)) - 1]} ${yearMonth.slice(0, 4)}`;
}

/** `YYYY-MM` corrido `meses` hacia atrás (negativo) o adelante. */
function mesRelativo(yearMonth: string, meses: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const total = y * 12 + (m - 1) + meses;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Si el turno cae en el período, según su fecha local (`date`): "este mes" es el
 *  mes del calendario argentino. */
export function inPeriod(
  appointment: Appointment,
  period: Period,
  now: Date,
  range: { from: string; to: string } = { from: '', to: '' },
): boolean {
  if (period === 'todos') return true;
  const hoy = todayAR(now);
  const mes = hoy.slice(0, 7);
  const dia = appointment.date;
  const delTurno = dia.slice(0, 7);

  switch (period) {
    case 'hoy':
      return dia === hoy;
    case 'esta-semana': {
      const lunes = mondayOf(hoy);
      return dia >= lunes && dia <= addDays(lunes, 6);
    }
    case 'proximos-7-dias':
      return dia >= hoy && dia <= addDays(hoy, 6);
    case 'personalizado':
      return (!range.from || dia >= range.from) && (!range.to || dia <= range.to);
    case 'este-mes':
      return delTurno === mes;
    case 'mes-pasado':
      return delTurno === mesRelativo(mes, -1);
    case 'ultimos-3-meses':
      return delTurno >= mesRelativo(mes, -2) && delTurno <= mes;
    case 'este-anio':
      return appointment.date.slice(0, 4) === hoy.slice(0, 4);
  }
}

function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function nombre(persona: AppointmentParty | null): string {
  return persona ? `${persona.firstName} ${persona.lastName}` : '';
}

/**
 * Filtra por nombre de la otra persona del turno (el profesional para el
 * paciente, el paciente para el profesional), período y estado.
 */
export function filterAgenda(
  appointments: Appointment[],
  filters: AgendaFilters,
  counterpart: (a: Appointment) => AppointmentParty | null,
  now: Date = new Date(),
): Appointment[] {
  const buscado = sinTildes(filters.search);
  // Un rango invertido no se aplica: se avisa en la barra y la lista no se
  // vacía de golpe por un error de tipeo.
  const period = rangeError(filters) ? 'todos' : filters.period;
  return appointments.filter(
    (a) =>
      (buscado === '' || sinTildes(nombre(counterpart(a))).includes(buscado)) &&
      inPeriod(a, period, now, filters) &&
      (filters.status === 'todos' || ESTADOS[filters.status].includes(a.status)),
  );
}

export interface AgendaSection {
  key: string;
  title: string;
  /** `upcoming`: tarjetas con acciones. `history`: filas compactas de un mes. */
  kind: 'upcoming' | 'history';
  data: Appointment[];
}

function finDe(a: Appointment): number {
  return Date.parse(a.scheduledAt) + a.durationMinutes * 60_000;
}

/**
 * "Próximos" con los vigentes que todavía no terminaron, del más cercano al más
 * lejano, y después un grupo por mes con el resto. Un turno cancelado de la
 * semana que viene va a su mes y no a "Próximos": no se va a realizar.
 */
export function agendaSections(
  appointments: Appointment[],
  now: Date = new Date(),
  order: AgendaOrder = 'recientes',
): AgendaSection[] {
  const ahora = now.getTime();
  const vigente = (a: Appointment) => isActive(a) && finDe(a) > ahora;
  const proximos = appointments
    .filter(vigente)
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const resto = appointments
    .filter((a) => !vigente(a))
    .sort((a, b) =>
      order === 'antiguos'
        ? Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)
        : Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt),
    );

  const secciones: AgendaSection[] = [];
  if (proximos.length > 0) {
    secciones.push({ key: 'proximos', title: 'Próximos', kind: 'upcoming', data: proximos });
  }
  for (const turno of resto) {
    const mes = turno.date.slice(0, 7);
    const ultima = secciones[secciones.length - 1];
    if (ultima?.key === mes) ultima.data.push(turno);
    else secciones.push({ key: mes, title: formatMonthYear(mes), kind: 'history', data: [turno] });
  }
  return secciones;
}
