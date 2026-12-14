// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useBackupRecorder } from './useBackupRecorder';

const upload = vi.hoisted(() => vi.fn());
vi.mock('../api/videoApi', () => ({ uploadAudioChunk: upload }));

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  state = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  constructor() {
    FakeRecorder.instances.push(this);
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['audio']) });
  }
}

class FakeStream {
  tracks: { stop: () => void }[];
  constructor(tracks: { stop: () => void }[]) {
    this.tracks = tracks;
  }
  getTracks = () => this.tracks;
}

function remoteTrack() {
  const copy = { stop: vi.fn() };
  return { stop: vi.fn(), clone: vi.fn(() => copy), copy } as unknown as MediaStreamTrack & {
    copy: { stop: ReturnType<typeof vi.fn> };
    stop: ReturnType<typeof vi.fn>;
  };
}

const base = {
  consultationId: 'c1',
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
};

beforeEach(() => {
  FakeRecorder.instances = [];
  upload.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('MediaStream', FakeStream);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useBackupRecorder', () => {
  it('test_should_upload_patient_voice_as_backup_given_professional_records', async () => {
    const track = remoteTrack();
    const { result, unmount } = renderHook(() =>
      useBackupRecorder({ ...base, active: true, track }),
    );

    expect(result.current.recording).toBe(true);
    expect(FakeRecorder.instances).toHaveLength(1);
    unmount();
    await vi.waitFor(() => expect(upload).toHaveBeenCalled());
    expect(upload.mock.calls[0][0]).toBe('c1');
    expect(upload.mock.calls[0][2]).toBe('PACIENTE_RESPALDO');
  });

  it('test_should_stop_only_the_copy_given_recording_ends', () => {
    const track = remoteTrack();
    const { unmount } = renderHook(() => useBackupRecorder({ ...base, active: true, track }));

    unmount();

    // La pista original es la que se escucha en la llamada: no se corta.
    expect(track.copy.stop).toHaveBeenCalled();
    expect(track.stop).not.toHaveBeenCalled();
  });

  it('test_should_not_record_given_no_consent_or_patient_absent', () => {
    const { result, rerender } = renderHook(
      (props: { active: boolean; track: MediaStreamTrack | null }) =>
        useBackupRecorder({ ...base, ...props }),
      { initialProps: { active: false, track: remoteTrack() as MediaStreamTrack | null } },
    );
    expect(result.current.recording).toBe(false);

    rerender({ active: true, track: null });
    expect(result.current.recording).toBe(false);
    expect(FakeRecorder.instances).toHaveLength(0);
  });

  it('test_should_start_new_recording_given_patient_rejoined', () => {
    const { rerender } = renderHook(
      (props: { track: MediaStreamTrack }) =>
        useBackupRecorder({ ...base, active: true, ...props }),
      { initialProps: { track: remoteTrack() } },
    );

    rerender({ track: remoteTrack() });

    expect(FakeRecorder.instances).toHaveLength(2);
    expect(FakeRecorder.instances[0].state).toBe('inactive');
    expect(FakeRecorder.instances[1].state).toBe('recording');
  });
});
