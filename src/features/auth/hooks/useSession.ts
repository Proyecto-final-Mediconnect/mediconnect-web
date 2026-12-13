import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getMe, UnauthenticatedError } from '../api/getMe';
import { disconnectRealtime } from '../../chat/lib/realtime';
import { logout as logoutRequest } from '../api/logout';
import { recordarSesion } from '../lib/sessionHint';
import type { SessionUser } from '../types/session';

export const SESSION_QUERY_KEY = ['session'] as const;

/**
 * Sesión actual del usuario, hidratada desde `GET /me`. Devuelve `user: null`
 * cuando no hay sesión (401), sin tratarlo como error.
 *
 * `enabled: false` no consulta `/me` y devuelve solo lo que ya esté en caché.
 */
export function useSession({ enabled = true }: { enabled?: boolean } = {}) {
  const query = useQuery<SessionUser | null>({
    queryKey: SESSION_QUERY_KEY,
    enabled,
    queryFn: async () => {
      try {
        return await getMe();
      } catch (err) {
        // Sin sesión no es un fallo: es un estado válido (deslogueado).
        if (err instanceof UnauthenticatedError) return null;
        throw err;
      }
    },
    // Un 401 no se reintenta; los errores de red sí, una vez.
    retry: (failureCount, err) => !(err instanceof UnauthenticatedError) && failureCount < 1,
    staleTime: 5 * 60 * 1000,
  });

  // Cubre también el login y el logout, que escriben la caché sin pasar por `/me`.
  // Con la sesión muerta por cualquier motivo (refresh fallido, no solo el
  // logout), el socket del chat no puede seguir con el token del usuario anterior.
  useEffect(() => {
    if (query.data === undefined) return;
    recordarSesion(query.data !== null);
    if (query.data === null) disconnectRealtime();
  }, [query.data]);

  return {
    user: query.data ?? null,
    isLoading: query.isPending,
    isAuthenticated: !!query.data,
  };
}

/** Cierra sesión y limpia la sesión cacheada. */
export function useLogout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: logoutRequest,
    onSuccess: () => {
      queryClient.setQueryData(SESSION_QUERY_KEY, null);
      // El socket del chat (ENG-70) tiene el token de esta sesión en memoria.
      disconnectRealtime();
      // Cualquier dato del usuario anterior deja de ser válido, y no alcanza con
      // invalidarlo: `invalidateQueries` conserva el `data`, y en un equipo
      // compartido el próximo que ingrese vería por un instante el código
      // MediPass, las alergias o los turnos del anterior. Se borra todo menos la
      // sesión, que ya quedó en null.
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== SESSION_QUERY_KEY[0],
      });
    },
  });
}
