import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { decideRecordingConsent, getRecordingConsent } from '../api/videoApi';

/**
 * El paso de consentimiento del paciente antes de entrar (ENG-125).
 *
 * Se vuelve a mostrar en cada ingreso mientras la decisión se pueda cambiar: es
 * la forma de revocarla antes de que empiece la consulta. Si la consulta del
 * estado falla no bloquea el ingreso: sin consentimiento registrado no se graba.
 *
 * @param enabled Solo para el paciente y con la ventana de ingreso abierta.
 */
export function useRecordingConsent(appointmentId: string, enabled: boolean) {
  const [done, setDone] = useState(false);
  const query = useQuery({
    queryKey: ['recording-consent', appointmentId],
    queryFn: () => getRecordingConsent(appointmentId),
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  const decision = useMutation({
    mutationFn: (input: { accepted: boolean; version: string }) =>
      decideRecordingConsent(appointmentId, input),
    onSuccess: () => setDone(true),
  });

  const consent = query.data;
  const ask = enabled && !done && consent?.available && consent.canChange ? consent : null;

  return {
    /** Todavía no se sabe si hay que preguntar: no pedir la sala. */
    checking: enabled && query.isPending,
    ask,
    pending: decision.isPending,
    error: decision.error?.message ?? null,
    decide: (accepted: boolean) => {
      if (ask) decision.mutate({ accepted, version: ask.version });
    },
  };
}
