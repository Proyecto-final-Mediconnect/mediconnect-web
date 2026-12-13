// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { CHUNK_MS } from '../lib/micRecorder';
import { useMicRecorder } from './useMicRecorder';

const upload = vi.hoisted(() => vi.fn());
vi.mock('../api/videoApi', () => ({ uploadAudioChunk: upload }));

type Chunk = { blob: Blob; sequence: number; recordingId: string; startedAt: number };

/** Un `MediaRecorder` que respeta el timeslice: entrega un fragmento por intervalo. */
class FakeRecorder {
  static isTypeSupported = () => true;
  static instances: FakeRecorder[] = [];
  state = 'inactive';
  timeslice = 0;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  constructor() {
    FakeRecorder.instances.push(this);
  }
  start(timeslice: number) {
    this.state = 'recording';
    this.timeslice = timeslice;
    this.timer = setInterval(
      () => this.ondataavailable?.({ data: new Blob(['audio']) }),
      timeslice,
    );
  }
  stop() {
    clearInterval(this.timer);
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['audio']) });
  }
}

function fakeTrack() {
  const listeners: Record<string, () => void> = {};
  return {
    enabled: true,
    label: 'mic',
    stop: vi.fn(),
    addEventListener: (event: string, fn: () => void) => (listeners[event] = fn),
    end: () => listeners.ended?.(),
  };
}

function stubMic(getUserMedia: () => Promise<unknown>) {
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('navigator', {
    userAgent: 'Chrome',
    platform: 'Linux',
    maxTouchPoints: 0,
    mediaDevices: { getUserMedia: vi.fn(getUserMedia) },
  });
}

function streamOf(track: ReturnType<typeof fakeTrack>) {
  return { getTracks: () => [track], getAudioTracks: () => [track] };
}

const OPTIONS = {
  consultationId: 'c1',
  expiresAt: '2026-12-10T16:00:00.000Z',
  micLabel: null,
};

const sent = () => upload.mock.calls.map(([, chunk]) => chunk as Chunk);

describe('useMicRecorder', () => {
  beforeEach(() => {
    upload.mockReset().mockResolvedValue(undefined);
    FakeRecorder.instances = [];
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('copia el silencio de Daily y sube el último fragmento al salir', async () => {
    const track = fakeTrack();
    stubMic(() => Promise.resolve(streamOf(track)));

    const { result, rerender, unmount } = renderHook(
      ({ micOn }) => useMicRecorder({ ...OPTIONS, active: true, micOn }),
      { initialProps: { micOn: true } },
    );
    await waitFor(() => expect(result.current.status).toBe('recording'));
    rerender({ micOn: false });
    expect(track.enabled).toBe(false);
    unmount();

    await waitFor(() => expect(upload).toHaveBeenCalledWith('c1', expect.anything()));
    expect(track.stop).toHaveBeenCalled();
  });

  it('numera los fragmentos en orden y con el id de su grabación', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    stubMic(() => Promise.resolve(streamOf(fakeTrack())));

    const { result } = renderHook(() => useMicRecorder({ ...OPTIONS, active: true, micOn: true }));
    await waitFor(() => expect(result.current.status).toBe('recording'));
    expect(FakeRecorder.instances[0].timeslice).toBe(CHUNK_MS);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHUNK_MS * 3);
    });

    const chunks = sent();
    expect(chunks).toHaveLength(3);
    expect(new Set(chunks.map((c) => c.recordingId)).size).toBe(1);
    const sequences = chunks.map((c) => c.sequence);
    expect([...sequences].sort((a, b) => a - b)).toEqual(sequences);
  });

  it('al desconectarse el micrófono abre una grabación nueva', async () => {
    const first = fakeTrack();
    const second = fakeTrack();
    const media = [streamOf(first), streamOf(second)];
    stubMic(() => Promise.resolve(media.shift()));

    const { result, unmount } = renderHook(() =>
      useMicRecorder({ ...OPTIONS, active: true, micOn: true }),
    );
    await waitFor(() => expect(result.current.status).toBe('recording'));
    act(() => first.end());
    await waitFor(() => expect(FakeRecorder.instances).toHaveLength(2));
    unmount();

    await waitFor(() => expect(sent()).toHaveLength(2));
    const [a, b] = sent();
    expect(a.recordingId).not.toBe(b.recordingId);
  });

  it('un cambio de micrófono en Daily no reinicia la grabación', async () => {
    stubMic(() => Promise.resolve(streamOf(fakeTrack())));

    const { result, rerender } = renderHook(
      ({ micLabel }: { micLabel: string | null }) =>
        useMicRecorder({ ...OPTIONS, micLabel, active: true, micOn: true }),
      { initialProps: { micLabel: 'mic' as string | null } },
    );
    await waitFor(() => expect(result.current.status).toBe('recording'));
    rerender({ micLabel: null });
    rerender({ micLabel: 'otro' });

    expect(FakeRecorder.instances).toHaveLength(1);
  });

  it('dice que no graba si se negó el micrófono', async () => {
    stubMic(() => Promise.reject(new Error('NotAllowedError')));

    const { result } = renderHook(() => useMicRecorder({ ...OPTIONS, active: true, micOn: true }));

    await waitFor(() => expect(result.current.status).toBe('denied'));
  });

  it('avisa si el navegador no puede grabar', () => {
    vi.stubGlobal('MediaRecorder', undefined);

    const { result } = renderHook(() => useMicRecorder({ ...OPTIONS, active: true, micOn: true }));

    expect(result.current.status).toBe('unsupported');
  });

  it('avisa cuando el audio no se está subiendo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    upload.mockReset().mockRejectedValue({ status: 0 });
    stubMic(() => Promise.resolve(streamOf(fakeTrack())));

    const { result } = renderHook(() => useMicRecorder({ ...OPTIONS, active: true, micOn: true }));
    await waitFor(() => expect(result.current.status).toBe('recording'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHUNK_MS);
    });

    await waitFor(() => expect(result.current.upload).toBe('failing'));
  });
});
