import type { EarningRow, EarningState, EarningsOrder, EarningsTotals } from '../types';
import { AR_TIME_ZONE, addDays, todayAR } from '../../../shared/lib/dates';

/**
 * El mes de "Mis cobros" (ENG-194): `YYYY-MM`, con sus días primero y último.
 * Puro para testearlo sin React.
 */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(ultimo).padStart(2, '0')}` };
}

/** `2026-11` + `delta` meses. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const fecha = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** El mes de hoy en Argentina. */
export function currentMonth(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: AR_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).format(now);
}

/** `Noviembre de 2026`: solo la primera letra en mayúscula. */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const texto = new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Cómo se elige el período: un mes, los últimos días, el año o un rango a mano. */
export type PeriodKind = 'MES' | '30D' | '90D' | 'ANIO' | 'RANGO';

export const PERIOD_OPTIONS: { value: PeriodKind; label: string }[] = [
  { value: 'MES', label: 'Por mes' },
  { value: '30D', label: 'Últimos 30 días' },
  { value: '90D', label: 'Últimos 90 días' },
  { value: 'ANIO', label: 'Este año' },
  { value: 'RANGO', label: 'Elegir fechas' },
];

/** El rango más largo que acepta el backend. */
export const MAX_RANGE_DAYS = 366;

/**
 * `from`/`to` del período elegido, o un mensaje si el rango a mano no sirve
 * (incompleto, al revés o más largo que un año).
 */
export function periodRange(
  kind: PeriodKind,
  opts: { mes: string; desde: string; hasta: string },
  now: Date = new Date(),
): { from: string; to: string } | { error: string } {
  const hoy = todayAR(now);
  switch (kind) {
    case 'MES':
      return monthRange(opts.mes);
    case '30D':
      return { from: addDays(hoy, -29), to: hoy };
    case '90D':
      return { from: addDays(hoy, -89), to: hoy };
    case 'ANIO':
      return { from: `${hoy.slice(0, 4)}-01-01`, to: hoy };
    case 'RANGO': {
      if (!opts.desde || !opts.hasta) return { error: 'Elegí las dos fechas.' };
      if (opts.desde > opts.hasta) {
        return { error: 'La fecha de inicio tiene que ser anterior a la de fin.' };
      }
      const dias = (Date.parse(opts.hasta) - Date.parse(opts.desde)) / 86_400_000 + 1;
      if (dias > MAX_RANGE_DAYS) return { error: 'Elegí un rango de hasta un año.' };
      return { from: opts.desde, to: opts.hasta };
    }
  }
}

export const STATE_OPTIONS: { value: EarningState; label: string }[] = [
  { value: 'COBRADO', label: 'Cobrado' },
  { value: 'REEMBOLSO_PARCIAL', label: 'Reembolsado en parte' },
  { value: 'REEMBOLSADO', label: 'Reembolsado' },
  { value: 'REEMBOLSO_PENDIENTE', label: 'Reembolso pendiente' },
  { value: 'CONTRACARGO', label: 'Contracargo' },
];

export const ORDER_OPTIONS: { value: EarningsOrder; label: string }[] = [
  { value: 'RECIENTES', label: 'Más recientes' },
  { value: 'ANTIGUOS', label: 'Más antiguos' },
  { value: 'MAYOR_MONTO', label: 'Mayor monto' },
];

/** El chip de cada cobro: qué pasó con la plata. */
export function earningChip(row: EarningRow): {
  label: string;
  tone: 'ok' | 'warn' | 'neutral' | 'bad';
} {
  switch (row.state) {
    case 'COBRADO':
      return { label: 'Cobrado', tone: 'ok' };
    case 'REEMBOLSO_PARCIAL':
      return { label: `Reembolsado ${row.refundPercent ?? 0} %`, tone: 'warn' };
    case 'REEMBOLSADO':
      return { label: 'Reembolsado', tone: 'neutral' };
    case 'REEMBOLSO_PENDIENTE':
      return { label: 'Reembolso pendiente', tone: 'warn' };
    case 'CONTRACARGO':
      return { label: 'Contracargo', tone: 'bad' };
  }
}

const AR_DATE = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'America/Argentina/Buenos_Aires',
});

/** Cuándo se puede usar la plata del cobro (ENG-213). `null` si MercadoPago no lo informó. */
export function releaseLabel(
  row: Pick<EarningRow, 'release' | 'releaseAt' | 'state' | 'net'>,
): string | null {
  // Un cobro devuelto entero o retenido por contracargo no deja nada para
  // liberar: MercadoPago igual informa una fecha, pero mostrarla confunde.
  if (row.state === 'REEMBOLSADO' || row.state === 'CONTRACARGO' || row.net <= 0) return null;
  if (row.release === 'LIBERADO') return 'Disponible';
  // ENG-281: lo libera MercadoPago solo; el profesional no tiene que hacer nada.
  // Sin fecha conocida no se presenta como disponible.
  if (row.release === 'A_LIBERAR') {
    return row.releaseAt
      ? `MercadoPago lo libera el ${AR_DATE.format(new Date(row.releaseAt))}`
      : 'Pendiente de liberación';
  }
  return null;
}

/** Una fecha ISO como `dd/mm`, en hora de Argentina. */
export function shortDateAR(iso: string): string {
  return AR_DATE.format(new Date(iso));
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * ENG-301: el período con el que abre Recaudación cuando se llega desde
 * Plataforma con `?desde=…&hasta=…`. Un mes entero se muestra como ese mes (con
 * sus flechas); cualquier otro tramo, como rango. Sin fechas válidas, `null`.
 */
export function periodFromQuery(
  desde: string | null,
  hasta: string | null,
): { tipo: 'MES' | 'RANGO'; mes: string; desde: string; hasta: string } | null {
  if (!desde || !hasta || !FECHA.test(desde) || !FECHA.test(hasta) || desde > hasta) return null;
  const mes = desde.slice(0, 7);
  const entero = monthRange(mes);
  if (entero.from === desde && entero.to === hasta) {
    return { tipo: 'MES', mes, desde: '', hasta: '' };
  }
  return { tipo: 'RANGO', mes: currentMonth(), desde, hasta };
}

/**
 * En qué está el neto (ENG-281): pendiente de liberación, disponible y, si hay
 * cobros sin fecha de MercadoPago (cobros viejos o que MercadoPago no informó),
 * esa parte también. Sin ella las partes no sumaban el neto. En centavos para
 * no mostrar restos de redondeo como "$0,01 sin fecha".
 */
export function netParts(totals: Pick<EarningsTotals, 'neto' | 'aLiberar' | 'liberado'>): {
  aLiberar: number;
  liberado: number;
  sinFecha: number;
} {
  const centavos = (n: number) => Math.round(n * 100);
  const sinFecha = centavos(totals.neto) - centavos(totals.aLiberar) - centavos(totals.liberado);
  return {
    aLiberar: totals.aLiberar,
    liberado: totals.liberado,
    sinFecha: sinFecha > 0 ? sinFecha / 100 : 0,
  };
}
