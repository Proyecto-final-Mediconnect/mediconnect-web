import type { AdminEarningsRow } from '../api/adminEarningsApi';

/** Columnas por las que se puede ordenar la tabla de recaudación. */
export type EarningsColumn =
  | 'name'
  | 'turnos'
  | 'cobrado'
  | 'reembolsado'
  | 'comision'
  | 'costoMercadoPago'
  | 'neto'
  | 'aLiberar'
  | 'saldoAdeudado';

export interface EarningsSort {
  column: EarningsColumn;
  direction: 'asc' | 'desc';
}

/** Por defecto, quien más recaudó primero. */
export const DEFAULT_SORT: EarningsSort = { column: 'cobrado', direction: 'desc' };

/** Ordena sin tocar el array original. El nombre desempata, así el orden es estable. */
export function sortEarnings(rows: AdminEarningsRow[], sort: EarningsSort): AdminEarningsRow[] {
  const signo = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const diff =
      sort.column === 'name' ? a.name.localeCompare(b.name, 'es') : a[sort.column] - b[sort.column];
    return diff * signo || a.name.localeCompare(b.name, 'es');
  });
}

/**
 * Al tocar una columna: la misma invierte el sentido; una nueva arranca de
 * mayor a menor (o de la A a la Z, si es el nombre).
 */
export function nextSort(actual: EarningsSort, column: EarningsColumn): EarningsSort {
  if (actual.column === column) {
    return { column, direction: actual.direction === 'asc' ? 'desc' : 'asc' };
  }
  return { column, direction: column === 'name' ? 'asc' : 'desc' };
}
