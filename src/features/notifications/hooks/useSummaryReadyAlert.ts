import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { InAppNotification } from '../types/notification';

export const SUMMARY_READY_TYPE = 'RESUMEN_IA_LISTO';
/** Cuánto queda el cartel a la vista si no se toca. */
export const SUMMARY_READY_ALERT_MS = 20_000;

/**
 * El cartel de "resumen listo" (ENG-214): cuando llega en vivo un aviso de
 * resumen con IA que no se había visto, se muestra en cualquier pantalla.
 *
 * Los que ya estaban al cargar no se muestran: no es "llegó algo", es la bandeja.
 * Si la pantalla de ese resumen está abierta, se vuelve a pedir en el momento en
 * vez de esperar el refetch de cada 15 s. Solo esa consulta: cada lectura de un
 * borrador listo queda auditada.
 */
export function useSummaryReadyAlert(
  notifications: InAppNotification[],
  loaded: boolean,
  currentPath: string,
) {
  const queryClient = useQueryClient();
  const seen = useRef<Set<string> | null>(null);
  const [alert, setAlert] = useState<InAppNotification | null>(null);

  useEffect(() => {
    if (!loaded) return;
    const ready = notifications.filter(
      (n) => n.type === SUMMARY_READY_TYPE && n.consultationId && !n.readAt,
    );
    if (seen.current === null) {
      seen.current = new Set(ready.map((n) => n.id));
      return;
    }
    const fresh = ready.filter((n) => !seen.current!.has(n.id));
    if (fresh.length === 0) return;
    fresh.forEach((n) => seen.current!.add(n.id));

    for (const n of fresh) {
      void queryClient.invalidateQueries({ queryKey: ['ai-summary', n.consultationId] });
    }
    // En la pantalla de ese resumen ya se ve que está listo: no hace falta el cartel.
    const latest = fresh.find((n) => !currentPath.includes(n.consultationId!));
    if (latest) setAlert(latest);
  }, [notifications, loaded, currentPath, queryClient]);

  useEffect(() => {
    if (!alert) return;
    const timer = setTimeout(() => setAlert(null), SUMMARY_READY_ALERT_MS);
    return () => clearTimeout(timer);
  }, [alert]);

  return { alert, dismiss: () => setAlert(null) };
}
