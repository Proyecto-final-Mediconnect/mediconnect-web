import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isClientError, type ApiError } from '../../../shared/api/apiError';
import {
  confirmStudyDraft,
  discardStudyDraft,
  getStudyDraft,
  getStudyDrafts,
  requestStudyDraft,
  retryStudyDraft,
  signStudyDraft,
} from '../api/studyDraftsApi';
import { isInProgress } from '../lib/studyDrafts';
import type { SignStudyDraftPayload, StudyDraft } from '../studyDraftTypes';

/** Cada cuánto se vuelve a preguntar mientras el servidor trabaja. */
export const STUDY_DRAFT_POLL_MS = 10_000;

const listKey = (patientId: string) => ['study-drafts', 'patient', patientId] as const;
const draftKey = (draftId: string) => ['study-drafts', 'draft', draftId] as const;

const retryServerErrorsOnly = (failureCount: number, error: Error) =>
  !isClientError(error) && failureCount < 1;

export function useStudyDrafts(patientId: string, enabled: boolean) {
  return useQuery({
    queryKey: listKey(patientId),
    queryFn: () => getStudyDrafts(patientId),
    enabled,
    retry: retryServerErrorsOnly,
    refetchInterval: (query) =>
      query.state.data?.drafts.some((d) => isInProgress(d.state)) ? STUDY_DRAFT_POLL_MS : false,
  });
}

/**
 * Un borrador. Trae datos clínicos: `gcTime: 0` para que no queden en memoria al
 * cerrar el panel. Cada lectura queda auditada, así que fuera del polling no se
 * vuelve a pedir solo (tampoco pisa lo que se está editando).
 */
export function useStudyDraft(draftId: string) {
  return useQuery({
    queryKey: draftKey(draftId),
    queryFn: () => getStudyDraft(draftId),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: retryServerErrorsOnly,
    refetchInterval: (query) =>
      isInProgress(query.state.data?.state) ? STUDY_DRAFT_POLL_MS : false,
  });
}

export function useRequestStudyDraft(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: requestStudyDraft,
    gcTime: 0,
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey(patientId) }),
  });
}

/**
 * Confirmar, firmar, descartar y reintentar. Sin reintento automático: firmar
 * agrega una entrada a la HC que no se puede borrar. Un 409 quiere decir que lo
 * que se ve quedó viejo, así que se vuelve a pedir.
 */
export function useStudyDraftActions(patientId: string, draftId: string) {
  const queryClient = useQueryClient();
  const refreshList = () => void queryClient.invalidateQueries({ queryKey: listKey(patientId) });
  const options = {
    gcTime: 0,
    retry: false,
    onSuccess: (draft: StudyDraft) => {
      queryClient.setQueryData(draftKey(draftId), draft);
      refreshList();
    },
    onError: (error: Error) => {
      if ((error as Partial<ApiError>).status !== 409) return;
      void queryClient.invalidateQueries({ queryKey: draftKey(draftId) });
      refreshList();
    },
  };

  const confirm = useMutation({
    ...options,
    mutationFn: (textSha256: string) => confirmStudyDraft(draftId, textSha256),
  });
  const sign = useMutation({
    ...options,
    mutationFn: (payload: SignStudyDraftPayload) => signStudyDraft(draftId, payload),
    onSuccess: (draft) => {
      options.onSuccess(draft);
      // La entrada nueva tiene que aparecer en la HC del paciente.
      void queryClient.invalidateQueries({ queryKey: ['clinical-record'] });
    },
  });
  const discard = useMutation({ ...options, mutationFn: () => discardStudyDraft(draftId) });
  const retry = useMutation({ ...options, mutationFn: () => retryStudyDraft(draftId) });

  return { confirm, sign, discard, retry };
}
