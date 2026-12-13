import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUDIO_BITS_PER_SECOND,
  MAX_PENDING_CHUNKS,
  MIC_CONSTRAINTS,
  openMic,
  recordStream,
  uploadQueue,
} from './micRecorder';

const chunk = (sequence: number) => ({
  blob: new Blob(['a']),
  sequence,
  recordingId: 'r1',
  startedAt: 0,
});

describe('uploadQueue', () => {
  it('sube en orden y reintenta una caída', async () => {
    const enviados: number[] = [];
    const upload = vi
      .fn()
      .mockRejectedValueOnce({ status: 0 })
      .mockImplementation(async (c: { sequence: number }) => void enviados.push(c.sequence));
    const push = uploadQueue(upload, undefined, [0]);

    void push(chunk(1));
    await push(chunk(2));

    expect(enviados).toEqual([1, 2]);
    expect(upload).toHaveBeenCalledTimes(3);
  });

  it('no descarta el fragmento aunque la red esté caída muchos intentos', async () => {
    // El primer fragmento es el único con la cabecera: perderlo es perder la grabación.
    const upload = vi.fn();
    for (let i = 0; i < 10; i++) upload.mockRejectedValueOnce({ status: 503 });
    upload.mockResolvedValue(undefined);
    const health = vi.fn();

    await uploadQueue(upload, health, [0])(chunk(1));

    expect(upload).toHaveBeenCalledTimes(11);
    expect(health).toHaveBeenCalledWith('failing');
    expect(health).toHaveBeenLastCalledWith('ok');
  });

  it('reintenta un 429 y un 408', async () => {
    const upload = vi
      .fn()
      .mockRejectedValueOnce({ status: 429 })
      .mockRejectedValueOnce({ status: 408 })
      .mockResolvedValue(undefined);

    await uploadQueue(upload, undefined, [0])(chunk(1));

    expect(upload).toHaveBeenCalledTimes(3);
  });

  it('no insiste si el backend rechaza el fragmento', async () => {
    const upload = vi.fn().mockRejectedValue({ status: 409 });

    await uploadQueue(upload, undefined, [0, 0])(chunk(1));

    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('deja de aceptar fragmentos con la cola llena', async () => {
    let release: () => void = () => {};
    const upload = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const health = vi.fn();
    const push = uploadQueue(upload, health, [0]);

    for (let i = 0; i <= MAX_PENDING_CHUNKS; i++) void push(chunk(i));

    expect(health).toHaveBeenCalledWith('failing');
    release();
  });
});

describe('openMic', () => {
  afterEach(() => vi.unstubAllGlobals());

  const track = (label: string) => ({ label, stop: vi.fn() });

  it('test_should_ask_for_echo_cancellation_and_noise_suppression_given_default_mic', async () => {
    const getUserMedia = vi.fn().mockResolvedValue({
      getAudioTracks: () => [track('Mic')],
      getTracks: () => [],
    });
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });

    await openMic(null);

    expect(getUserMedia).toHaveBeenCalledWith({ audio: MIC_CONSTRAINTS });
    expect(MIC_CONSTRAINTS).toMatchObject({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    });
  });

  it('test_should_keep_the_constraints_given_the_daily_mic_is_another_device', async () => {
    const getUserMedia = vi.fn().mockResolvedValue({
      getAudioTracks: () => [track('Default')],
      getTracks: () => [track('Default')],
    });
    const enumerateDevices = vi
      .fn()
      .mockResolvedValue([{ kind: 'audioinput', label: 'USB', deviceId: 'usb-1' }]);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, enumerateDevices } });

    await openMic('USB');

    expect(getUserMedia).toHaveBeenLastCalledWith({
      audio: { ...MIC_CONSTRAINTS, deviceId: { exact: 'usb-1' } },
    });
  });
});

describe('recordStream', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('test_should_record_at_32_kbps_given_a_new_recording', () => {
    const created: unknown[] = [];
    class FakeRecorder {
      state = 'recording';
      ondataavailable: unknown = null;
      constructor(_stream: unknown, options: unknown) {
        created.push(options);
      }
      start() {}
      stop() {}
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder);

    const stop = recordStream({ getTracks: () => [] } as unknown as MediaStream, 0, () => {});
    stop();

    expect(AUDIO_BITS_PER_SECOND).toBe(32_000);
    expect(created).toEqual([
      { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: AUDIO_BITS_PER_SECOND },
    ]);
  });
});
