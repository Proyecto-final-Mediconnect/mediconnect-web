import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { decideRecordingConsent, getRecordingConsent } from '../api/videoApi';
import { canRecordMic } from '../lib/micRecorder';

/**
 * Pide el permiso del micrófono acá y no al entrar a la sala: si se niega, que
 * sea antes de decidir y no en silencio a mitad de la consulta. Se suelta enseguida.
 */
async function askMicPermission(): Promise<void> {
  if (!canRecordMic()) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
  } catch {
    // Sin permiso igual se entra; en la sala el aviso dice que no se graba.
  }
}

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
    mutationFn: async (input: { accepted: boolean; version: string }) => {
      if (input.accepted) await askMicPermission();
      return decideRecordingConsent(appointmentId, input);
    },
    onSuccess: () => setDone(true),
    // Un 409 es que cambió el texto o que la consulta ya empezó: se vuelve a
    // leer. Con la versión nueva se puede decidir; si ya no se puede cambiar,
    // la pantalla se cierra sola y se entra a la sala.
    onError: (error) => {
      if ((error as { status?: number }).status === 409) void query.refetch();
    },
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
