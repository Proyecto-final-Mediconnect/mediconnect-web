import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isClientError, type ApiError } from '../../../shared/api/apiError';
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

/** El backend responde 409 cuando el resumen ya no está en el estado esperado. */
export function isConflict(error: unknown): boolean {
  return (error as Partial<ApiError> | null)?.status === 409;
}

/**
 * Aceptar, descartar y reintentar. Sin reintento automático: aceptar agrega una
 * entrada a la HC que no se puede borrar.
 *
 * Un 409 quiere decir que la cache quedó vieja: el resumen se aceptó o se
 * descartó en otra pestaña, la primera respuesta se perdió, o la consulta ya
 * tiene una entrada en la HC (backend #180). Como no hay refetch al volver el
 * foco, se invalida para que la pantalla pase al estado real y no insista con
 * el mismo 409.
 */
export function useAiSummaryActions(consultationId: string) {
  const queryClient = useQueryClient();
  const store = (summary: AiSummary) =>
    queryClient.setQueryData(summaryKey(consultationId), summary);
  const onError = (error: Error) => {
    if (!isConflict(error)) return;
    void queryClient.invalidateQueries({ queryKey: summaryKey(consultationId) });
    void queryClient.invalidateQueries({ queryKey: ['clinical-record'] });
  };

  const accept = useMutation({
    mutationFn: (payload: AcceptSummaryPayload) => acceptAiSummary(consultationId, payload),
    onSuccess: (summary) => {
      store(summary);
      // La entrada nueva tiene que aparecer en la HC del paciente.
      void queryClient.invalidateQueries({ queryKey: ['clinical-record'] });
    },
    onError,
  });
  const discard = useMutation({
    mutationFn: () => discardAiSummary(consultationId),
    onSuccess: store,
    onError,
  });
  const retry = useMutation({
    mutationFn: () => retryAiSummary(consultationId),
    onSuccess: store,
    onError,
  });

  return { accept, discard, retry };
}
