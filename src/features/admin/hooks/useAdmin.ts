import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PUBLIC_CONFIG_KEY } from '../../../shared/config/publicConfig';
import {
  getAdminDebts,
  getManualRefunds,
  markManualRefundReturned,
  settleAdminDebt,
} from '../api/adminDebtsApi';
import { getAdminEarnings } from '../api/adminEarningsApi';
import { getReconciliationIssues } from '../api/adminReconciliationApi';
import {
  getPlatformSettings,
  updatePlatformSettings,
  type PlatformSettingsValues,
} from '../api/adminSettingsApi';
import {
  checkLicenseRegistry,
  dismissLicenseReview,
  getLicenseReviews,
  changeAccountStatus,
  decideLicense,
  getAdminProfessional,
  getAdminProfessionals,
  getAdminProfile,
  getLicenseQueue,
  getPlatformStats,
  getSuspensionPreview,
  type LicenseDecision,
  type LicenseQueueStatus,
  type ProfessionalsFilter,
} from '../api/adminApi';

const LICENSES_KEY = ['admin', 'licenses'] as const;
const PROFESSIONALS_KEY = ['admin', 'professionals'] as const;
const DEBTS_KEY = ['admin', 'debts'] as const;

/** Las deudas abiertas de los profesionales (ENG-253). */
export function useAdminDebts() {
  return useQuery({ queryKey: DEBTS_KEY, queryFn: getAdminDebts });
}

/**
 * Registrar el pago manual de una deuda. Después se vuelven a pedir las deudas,
 * la recaudación (saldo adeudado) y los profesionales (pueden volver al catálogo).
 */
export function useSettleDebt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; note: string }) => settleAdminDebt(input.id, input.note),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: DEBTS_KEY }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'earnings'] }),
        queryClient.invalidateQueries({ queryKey: PROFESSIONALS_KEY }),
      ]),
  });
}

const MANUAL_REFUNDS_KEY = ['admin', 'manual-refunds'] as const;

/** Reembolsos que hay que devolverle al paciente por fuera (ENG-261). */
export function useManualRefunds() {
  return useQuery({ queryKey: MANUAL_REFUNDS_KEY, queryFn: getManualRefunds });
}

/** Registrar que ya se le devolvió al paciente. */
export function useMarkRefundReturned() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; note: string; verifiedWithoutMercadoPago?: boolean }) =>
      markManualRefundReturned(input.id, input.note, input.verifiedWithoutMercadoPago),
    onSettled: () => queryClient.invalidateQueries({ queryKey: MANUAL_REFUNDS_KEY }),
  });
}

/** El administrador que entra al panel (ENG-240). */
export function useAdminProfile() {
  return useQuery({
    queryKey: ['admin', 'me'],
    queryFn: getAdminProfile,
    retry: false,
  });
}

/** La cola de matrículas en un estado (ENG-192). */
export function useLicenseQueue(status: LicenseQueueStatus) {
  return useQuery({
    queryKey: [...LICENSES_KEY, status],
    queryFn: () => getLicenseQueue(status),
    retry: false,
  });
}

/**
 * Valida o rechaza una matrícula. Al terminar se vuelven a pedir las tres
 * pestañas: el profesional sale de pendientes y entra en otra.
 */
export function useDecideLicense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { professionalId: string; decision: LicenseDecision; reason?: string }) =>
      decideLicense(input.professionalId, input.decision, input.reason),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LICENSES_KEY }),
  });
}

/**
 * Vuelve a consultar la matrícula en el REFEPS (ENG-244). Al terminar se vuelve
 * a pedir la cola, que trae el resultado nuevo.
 */
export function useCheckLicenseRegistry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: checkLicenseRegistry,
    onSettled: () => queryClient.invalidateQueries({ queryKey: LICENSES_KEY }),
  });
}

const REVIEWS_KEY = ['admin', 'license-reviews'] as const;

/** Las matrículas validadas a revisar (ENG-245). */
export function useLicenseReviews() {
  return useQuery({ queryKey: REVIEWS_KEY, queryFn: getLicenseReviews, retry: false });
}

/** "Ya lo revisé": sale de la lista y la matrícula sigue validada. */
export function useDismissLicenseReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: dismissLicenseReview,
    onSettled: () => queryClient.invalidateQueries({ queryKey: REVIEWS_KEY }),
  });
}

/** El listado de profesionales (ENG-241). */
export function useAdminProfessionals(filter: ProfessionalsFilter) {
  return useQuery({
    queryKey: [...PROFESSIONALS_KEY, 'list', filter],
    queryFn: () => getAdminProfessionals(filter),
    retry: false,
    // Al cambiar de página o de filtro se sigue viendo la anterior hasta que llega la nueva.
    placeholderData: (previous) => previous,
  });
}

/** El detalle de un profesional (ENG-241). */
export function useAdminProfessional(id: string) {
  return useQuery({
    queryKey: [...PROFESSIONALS_KEY, 'detail', id],
    queryFn: () => getAdminProfessional(id),
    retry: false,
  });
}

/** Lo que resolvería suspenderlo. Se pide recién al abrir el diálogo. */
export function useSuspensionPreview(id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...PROFESSIONALS_KEY, 'suspension-preview', id],
    queryFn: () => getSuspensionPreview(id),
    enabled,
    retry: false,
    // Los turnos cambian: cada vez que se abre el diálogo, el número de ahora.
    staleTime: 0,
    gcTime: 0,
  });
}

/** Suspender o reactivar. Al terminar se vuelven a pedir el listado, el detalle y las matrículas. */
export function useChangeAccountStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; action: 'suspension' | 'reactivation'; reason: string }) =>
      changeAccountStatus(input.id, input.action, input.reason),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: PROFESSIONALS_KEY }),
        queryClient.invalidateQueries({ queryKey: LICENSES_KEY }),
      ]),
  });
}

/** Las métricas de la plataforma de un período (ENG-195). */
export function usePlatformStats(range: { from: string; to: string }) {
  return useQuery({
    queryKey: ['admin', 'stats', range.from, range.to],
    queryFn: () => getPlatformStats(range),
    retry: false,
    placeholderData: (previous) => previous,
  });
}

/** Recaudación por profesional del período (ENG-251). */
export function useAdminEarnings(range: { from: string; to: string }, enabled = true) {
  return useQuery({
    queryKey: ['admin', 'earnings', range.from, range.to],
    queryFn: () => getAdminEarnings(range),
    retry: false,
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Diferencias con MercadoPago abiertas (ENG-254). No dependen del período. */
export function useReconciliationIssues() {
  return useQuery({
    queryKey: ['admin', 'reconciliation-issues'],
    queryFn: getReconciliationIssues,
    retry: false,
  });
}

const SETTINGS_KEY = ['admin', 'settings'] as const;

/** La comisión y las reglas de deuda vigentes (ENG-258). */
export function usePlatformSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: getPlatformSettings,
    retry: false,
  });
}

/**
 * Guarda la comisión y las reglas de deuda. Al terminar se vuelve a pedir la
 * configuración pública y el desglose del precio del profesional, que muestran
 * los porcentajes.
 */
export function useUpdatePlatformSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: Partial<PlatformSettingsValues>) => updatePlatformSettings(values),
    onSuccess: (settings) => queryClient.setQueryData(SETTINGS_KEY, settings),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }),
        queryClient.invalidateQueries({ queryKey: PUBLIC_CONFIG_KEY }),
        queryClient.invalidateQueries({ queryKey: ['price-preview'] }),
      ]),
  });
}
