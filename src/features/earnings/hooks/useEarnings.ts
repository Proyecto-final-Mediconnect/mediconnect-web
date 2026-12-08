import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getMyDebts, getMyEarnings } from '../api/earningsApi';
import type { EarningsFilters } from '../types';

/** Cobros del período y filtros elegidos. Mantiene la vista anterior mientras carga la otra. */
export function useMyEarnings(
  from: string,
  to: string,
  pagina: number,
  filtros: EarningsFilters = {},
  enabled = true,
) {
  return useQuery({
    queryKey: ['earnings', from, to, pagina, filtros] as const,
    queryFn: () => getMyEarnings(from, to, pagina, filtros),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Saldo adeudado a MediConnect, si hay (ENG-213). */
export function useMyDebts() {
  return useQuery({ queryKey: ['earnings', 'debts'] as const, queryFn: getMyDebts });
}
