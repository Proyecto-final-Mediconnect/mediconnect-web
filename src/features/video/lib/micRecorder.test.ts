import { describe, expect, it, vi } from 'vitest';
import { MAX_PENDING_CHUNKS, uploadQueue } from './micRecorder';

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
