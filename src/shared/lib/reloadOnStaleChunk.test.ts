import { describe, expect, it, vi } from 'vitest';
import { reloadOnStaleChunk, STALE_CHUNK_KEY } from './reloadOnStaleChunk';

function preparar(guardado: string | null = null, ahora = 100_000) {
  const listeners: ((e: Event) => void)[] = [];
  const reload = vi.fn();
  const datos = new Map<string, string>(guardado ? [[STALE_CHUNK_KEY, guardado]] : []);
  const win = {
    addEventListener: (_: string, fn: (e: Event) => void) => listeners.push(fn),
    location: { reload },
  } as unknown as Window;
  const storage = {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
  };
  reloadOnStaleChunk(win, storage, () => ahora);
  const disparar = () => {
    const evento = new Event('vite:preloadError', { cancelable: true });
    listeners.forEach((fn) => fn(evento));
    return evento;
  };
  return { reload, datos, disparar };
}

describe('reloadOnStaleChunk', () => {
  it('recarga la página cuando falta un pedazo del build', () => {
    const { reload, datos, disparar } = preparar();

    const evento = disparar();

    expect(reload).toHaveBeenCalledOnce();
    expect(evento.defaultPrevented).toBe(true);
    expect(datos.get(STALE_CHUNK_KEY)).toBe('100000');
  });

  it('no recarga en bucle si vuelve a fallar enseguida después de recargar', () => {
    const { reload, disparar } = preparar('95000');

    const evento = disparar();

    expect(reload).not.toHaveBeenCalled();
    expect(evento.defaultPrevented).toBe(false);
  });

  it('vuelve a recargar si el fallo anterior fue hace rato (otro deploy)', () => {
    const { reload, disparar } = preparar('1000');

    disparar();

    expect(reload).toHaveBeenCalledOnce();
  });
});
