// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { useMicRecorder } from './useMicRecorder';

const upload = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('../api/videoApi', () => ({ uploadAudioChunk: upload }));

const track = { enabled: true, label: 'mic', stop: vi.fn() };

class FakeRecorder {
  static isTypeSupported = () => true;
  state = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['audio']) });
  }
}

const OPTIONS = {
  consultationId: 'c1',
  expiresAt: '2026-12-10T16:00:00.000Z',
  micLabel: null,
};

describe('useMicRecorder', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('copia el silencio de Daily y sube el último fragmento al salir', async () => {
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    vi.stubGlobal('navigator', {
      userAgent: 'Chrome',
      platform: 'Linux',
      maxTouchPoints: 0,
      mediaDevices: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [track],
          getAudioTracks: () => [track],
        }),
      },
    });

    const { result, rerender, unmount } = renderHook(
      ({ micOn }) => useMicRecorder({ ...OPTIONS, active: true, micOn }),
      { initialProps: { micOn: true } },
    );
    await waitFor(() => expect(result.current).toBe('recording'));
    rerender({ micOn: false });
    expect(track.enabled).toBe(false);
    unmount();

    await waitFor(() => expect(upload).toHaveBeenCalledWith('c1', expect.anything()));
    expect(track.stop).toHaveBeenCalled();
  });

  it('avisa si el navegador no puede grabar', () => {
    vi.stubGlobal('MediaRecorder', undefined);

    const { result } = renderHook(() => useMicRecorder({ ...OPTIONS, active: true, micOn: true }));

    expect(result.current).toBe('unavailable');
  });
});
