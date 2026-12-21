import type { LicenseQueueItem } from '../api/adminApi';
import { addDays, todayAR } from '../../../shared/lib/dates';
import type { DropdownOption } from '../../../shared/ui/FilterDropdown';

/**
 * Búsqueda de las listas chicas del admin (ENG-294). Se filtra en el cliente:
 * la cola de matrículas tiene tope de 200 y la recaudación es una fila por
 * profesional, así que ya está todo en pantalla.
 */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Todas las palabras de `busqueda` aparecen en alguno de los `campos`. */
export function matchesAll(busqueda: string, campos: (string | null | undefined)[]): boolean {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return true;
  const texto = normalizar(campos.filter(Boolean).join(' '));
  return palabras.every((p) => texto.includes(p));
}

export type LicenseOrder = 'antiguas' | 'recientes';

export const LICENSE_ORDER_LABELS: Record<LicenseOrder, string> = {
  antiguas: 'Alta más vieja primero',
  recientes: 'Alta más nueva primero',
};

/**
 * Período de alta (ENG-271): atajos cortos, porque lo que importa son las
 * solicitudes recientes, y "Elegir fechas…" con el calendario compartido.
 */
export type RegistrationPeriod = 'TODAS' | '7D' | '30D' | '90D' | 'RANGO';

export const REGISTRATION_PERIODS: DropdownOption<RegistrationPeriod>[] = [
  { value: 'TODAS', label: 'Cualquier fecha' },
  { value: '7D', label: 'Últimos 7 días' },
  { value: '30D', label: 'Últimos 30 días' },
  { value: '90D', label: 'Últimos 90 días' },
];

const DIAS: Partial<Record<RegistrationPeriod, number>> = { '7D': 7, '30D': 30, '90D': 90 };

/** Un rango de días de Argentina (`YYYY-MM-DD`), los dos incluidos y opcionales. */
export interface DayRange {
  desde?: string;
  hasta?: string;
}

/** Los días que cubre un período de alta, contando hoy. */
export function registrationRange(
  periodo: RegistrationPeriod,
  propio: { desde: string; hasta: string },
  now: Date = new Date(),
): DayRange {
  if (periodo === 'RANGO') {
    return { desde: propio.desde || undefined, hasta: propio.hasta || undefined };
  }
  const dias = DIAS[periodo];
  if (!dias) return {};
  const hoy = todayAR(now);
  return { desde: addDays(hoy, -(dias - 1)), hasta: hoy };
}

/** Si un instante cae en el rango, mirando el día de Argentina. */
export function inDayRange(iso: string, { desde, hasta }: DayRange): boolean {
  const dia = todayAR(new Date(iso));
  return (!desde || dia >= desde) && (!hasta || dia <= hasta);
}

/** Matrículas por nombre, matrícula, DNI o mail y día de alta, ordenadas por fecha de alta. */
export function filterLicenses(
  items: LicenseQueueItem[],
  busqueda: string,
  orden: LicenseOrder,
  alta: DayRange = {},
): LicenseQueueItem[] {
  const signo = orden === 'antiguas' ? 1 : -1;
  return items
    .filter((p) => matchesAll(busqueda, [p.firstName, p.lastName, p.licenseNumber, p.dni, p.email]))
    .filter((p) => inDayRange(p.registeredAt, alta))
    .sort((a, b) => (Date.parse(a.registeredAt) - Date.parse(b.registeredAt)) * signo);
}

/** Orden del listado de profesionales (ENG-271); lo resuelve el backend. */
export type ProfessionalsOrder = 'apellido' | 'alta-reciente' | 'alta-antigua';

export const PROFESSIONALS_ORDER_LABELS: Record<ProfessionalsOrder, string> = {
  apellido: 'Por apellido',
  'alta-reciente': 'Alta más nueva primero',
  'alta-antigua': 'Alta más vieja primero',
};
