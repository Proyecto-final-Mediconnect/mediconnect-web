/** Marca de la última recarga por un pedazo que faltaba, en `sessionStorage`. */
export const STALE_CHUNK_KEY = 'mediconnect:recarga-por-deploy';

/** Si recargamos hace menos que esto y vuelve a fallar, no es un deploy: no se insiste. */
const MIN_ENTRE_RECARGAS_MS = 10_000;

/**
 * Recarga la página una vez cuando falta un pedazo del build.
 *
 * Las pantallas pesadas y pdfmake se bajan recién cuando se usan (`import()`
 * dinámico). Si alguien tiene la web abierta durante un deploy, los archivos que
 * conoce su pestaña ya no existen y el `import()` falla al cambiar de pantalla o
 * al bajar un PDF. Vite avisa con `vite:preloadError`: recargando, la pestaña
 * trae el `index.html` nuevo, que apunta a los archivos nuevos.
 *
 * Una sola vez por ventana de tiempo: si después de recargar sigue fallando, el
 * problema es otro (red caída, archivo roto) y el error sigue su curso hasta el
 * `ErrorBoundary`, en vez de recargar en bucle.
 */
export function reloadOnStaleChunk(
  win: Pick<Window, 'addEventListener' | 'location'> = window,
  storage: Pick<Storage, 'getItem' | 'setItem'> = window.sessionStorage,
  now: () => number = Date.now,
): void {
  win.addEventListener('vite:preloadError', (event) => {
    try {
      const ultima = Number(storage.getItem(STALE_CHUNK_KEY)) || 0;
      if (now() - ultima < MIN_ENTRE_RECARGAS_MS) return;
      storage.setItem(STALE_CHUNK_KEY, String(now()));
    } catch {
      // Sin storage (modo privado estricto) no hay cómo evitar el bucle: no se recarga.
      return;
    }
    event.preventDefault();
    win.location.reload();
  });
}
