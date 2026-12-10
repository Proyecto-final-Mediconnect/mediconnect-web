import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isClientError } from '../../../shared/api/apiError';
import {
  acceptAiSummary,
  discardAiSummary,
  getAiSummary,
  retryAiSummary,
} from '../api/aiSummariesApi';
import type { AcceptSummaryPayload, AiSummary } from '../types/aiSummary';

const summaryKey = (consultationId: string) => ['ai-summary', consultationId] as const;

/** Cada cuánto se vuelve a preguntar mientras se prepara. */
export const AI_SUMMARY_POLL_MS = 15_000;

/**
 * El resumen de una consulta. Mientras está en curso se vuelve a pedir solo;
 * después no: cada lectura de un borrador listo queda auditada, y volver a la
 * pestaña no puede sumar un acceso cada vez.
 */
export function useAiSummary(consultationId: string, enabled = true) {
  return useQuery({
    queryKey: summaryKey(consultationId),
    queryFn: () => getAiSummary(consultationId),
    enabled,
    staleTime: 60 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: (query) =>
      query.state.data?.state === 'EN_CURSO' ? AI_SUMMARY_POLL_MS : false,
    retry: (failureCount, error) => !isClientError(error) && failureCount < 1,
  });
}

/**
 * Aceptar, descartar y reintentar. Sin reintento automático: aceptar agrega una
 * entrada a la HC que no se puede borrar.
 */
export function useAiSummaryActions(consultationId: string) {
  const queryClient = useQueryClient();
  const store = (summary: AiSummary) =>
    queryClient.setQueryData(summaryKey(consultationId), summary);

  const accept = useMutation({
    mutationFn: (payload: AcceptSummaryPayload) => acceptAiSummary(consultationId, payload),
    onSuccess: (summary) => {
      store(summary);
      // La entrada nueva tiene que aparecer en la HC del paciente.
      void queryClient.invalidateQueries({ queryKey: ['clinical-record'] });
    },
  });
  const discard = useMutation({
    mutationFn: () => discardAiSummary(consultationId),
    onSuccess: store,
  });
  const retry = useMutation({
    mutationFn: () => retryAiSummary(consultationId),
    onSuccess: store,
  });

  return { accept, discard, retry };
}
