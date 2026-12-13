import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { subscribeToNotifications } from '../../chat/lib/realtime';
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notificationsApi';
import type { InAppInbox } from '../types/notification';

const INBOX_KEY = ['notifications', 'me'] as const;

/**
 * La bandeja de avisos. Llega al instante por Realtime (`useLiveNotifications`);
 * el refetch de cada minuto y al volver a la pestaña queda de respaldo, por si
 * el socket no conecta.
 */
export function useMyNotifications(enabled = true) {
  return useQuery({
    queryKey: INBOX_KEY,
    queryFn: getMyNotifications,
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
}

/**
 * Marca un aviso como leído. Optimista: el contador baja al tocar, sin esperar
 * al servidor; si el pedido falla, vuelve a lo que había.
 */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: markNotificationRead,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: INBOX_KEY });
      const previous = queryClient.getQueryData<InAppInbox>(INBOX_KEY);
      if (previous) {
        const now = new Date().toISOString();
        let marked = 0;
        const notifications = previous.notifications.map((n) => {
          if (n.id !== id || n.readAt) return n;
          marked += 1;
          return { ...n, readAt: now };
        });
        queryClient.setQueryData<InAppInbox>(INBOX_KEY, {
          unreadCount: Math.max(0, previous.unreadCount - marked),
          notifications,
        });
      }
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(INBOX_KEY, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: INBOX_KEY }),
  });
}

/** Varios eventos seguidos (un pago que genera dos avisos) piden la bandeja una vez. */
const LIVE_COALESCE_MS = 300;

/**
 * Avisos en vivo (ENG-264): un aviso nuevo, o uno leído en otra pestaña, vuelve
 * a pedir la bandeja sin esperar el refetch de cada minuto. Se usa una vez, en
 * la campanita.
 */
export function useLiveNotifications(enabled = true) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = subscribeToNotifications(() => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        void queryClient.invalidateQueries({ queryKey: INBOX_KEY });
      }, LIVE_COALESCE_MS);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [enabled, queryClient]);
}

/**
 * "Marcar todas como leídas" (ENG-264). Optimista, como marcar una: el contador
 * queda en 0 al tocar; si el pedido falla, vuelve a lo que había.
 */
export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: markAllNotificationsRead,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: INBOX_KEY });
      const previous = queryClient.getQueryData<InAppInbox>(INBOX_KEY);
      if (previous) {
        const now = new Date().toISOString();
        queryClient.setQueryData<InAppInbox>(INBOX_KEY, {
          unreadCount: 0,
          notifications: previous.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now })),
        });
      }
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(INBOX_KEY, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: INBOX_KEY }),
  });
}
