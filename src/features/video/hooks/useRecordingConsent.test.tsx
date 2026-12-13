// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useRecordingConsent } from './useRecordingConsent';

const api = vi.hoisted(() => ({
  getRecordingConsent: vi.fn(),
  decideRecordingConsent: vi.fn(),
}));
vi.mock('../api/videoApi', () => api);

const CONSENT = {
  available: true,
  version: 'v1',
  text: ['Se graba el audio.'],
  status: 'PENDING' as const,
  canChange: true,
  recording: false,
};

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const conflict = () => Object.assign(new Error('La consulta ya empezó.'), { status: 409 });

describe('useRecordingConsent', () => {
  beforeEach(() => {
    api.getRecordingConsent.mockReset();
    api.decideRecordingConsent.mockReset();
    vi.stubGlobal('MediaRecorder', undefined);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('con un 409 vuelve a leer y se cierra si la decisión ya no se puede cambiar', async () => {
    api.getRecordingConsent
      .mockResolvedValueOnce(CONSENT)
      .mockResolvedValueOnce({ ...CONSENT, canChange: false });
    api.decideRecordingConsent.mockRejectedValue(conflict());

    const { result } = renderHook(() => useRecordingConsent('t1', true), { wrapper });
    await waitFor(() => expect(result.current.ask).not.toBeNull());
    act(() => result.current.decide(true));

    await waitFor(() => expect(result.current.ask).toBeNull());
    expect(api.getRecordingConsent).toHaveBeenCalledTimes(2);
  });

  it('con un 409 por texto nuevo, la próxima decisión manda la versión nueva', async () => {
    api.getRecordingConsent
      .mockResolvedValueOnce(CONSENT)
      .mockResolvedValueOnce({ ...CONSENT, version: 'v2' });
    api.decideRecordingConsent.mockRejectedValueOnce(conflict()).mockResolvedValue(CONSENT);

    const { result } = renderHook(() => useRecordingConsent('t1', true), { wrapper });
    await waitFor(() => expect(result.current.ask?.version).toBe('v1'));
    act(() => result.current.decide(false));
    await waitFor(() => expect(result.current.ask?.version).toBe('v2'));
    act(() => result.current.decide(false));

    await waitFor(() =>
      expect(api.decideRecordingConsent).toHaveBeenLastCalledWith('t1', {
        accepted: false,
        version: 'v2',
      }),
    );
  });

  it('si el entorno no graba no pregunta', async () => {
    api.getRecordingConsent.mockResolvedValue({ ...CONSENT, available: false });

    const { result } = renderHook(() => useRecordingConsent('t1', true), { wrapper });

    await waitFor(() => expect(result.current.checking).toBe(false));
    expect(result.current.ask).toBeNull();
  });
});
