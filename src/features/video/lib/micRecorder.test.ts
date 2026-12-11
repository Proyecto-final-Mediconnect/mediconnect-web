import { describe, expect, it, vi } from 'vitest';
import { uploadQueue } from './micRecorder';

const chunk = (sequence: number) => ({ blob: new Blob(['a']), sequence, ageMs: 0 });

describe('uploadQueue', () => {
  it('sube en orden y reintenta una caída', async () => {
    const enviados: number[] = [];
    const upload = vi
      .fn()
      .mockRejectedValueOnce({ status: 0 })
      .mockImplementation(async (c: { sequence: number }) => void enviados.push(c.sequence));
    const push = uploadQueue(upload, [0]);

    void push(chunk(1));
    await push(chunk(2));

    expect(enviados).toEqual([1, 2]);
    expect(upload).toHaveBeenCalledTimes(3);
  });

  it('no insiste si el backend rechaza el fragmento', async () => {
    const upload = vi.fn().mockRejectedValue({ status: 409 });

    await uploadQueue(upload, [0, 0])(chunk(1));

    expect(upload).toHaveBeenCalledTimes(1);
  });
});
