import { useEffect, useRef, useState } from 'react';
import { uploadAudioChunk } from '../api/videoApi';
import { canRecordMic, openMic, recordStream, uploadQueue } from '../lib/micRecorder';

export type MicRecorderStatus = 'idle' | 'recording' | 'unavailable';

type Options = {
  /** Hay consentimiento y las dos personas están en la sala. */
  active: boolean;
  consultationId: string;
  /** Cierre de la sala (ISO): ancla la numeración de los fragmentos. */
  expiresAt: string;
  /** Silenciado en Daily = silenciado en la grabación. */
  micOn: boolean;
  micLabel: string | null;
};

export function useMicRecorder({
  active,
  consultationId,
  expiresAt,
  micOn,
  micLabel,
}: Options): MicRecorderStatus {
  const [status, setStatus] = useState<MicRecorderStatus>('idle');
  const stream = useRef<MediaStream | null>(null);
  const micOnRef = useRef(micOn);

  useEffect(() => {
    micOnRef.current = micOn;
    stream.current?.getAudioTracks().forEach((track) => (track.enabled = micOn));
  }, [micOn]);

  useEffect(() => {
    if (!active || !canRecordMic()) return;
    let cancelled = false;
    let stop: (() => void) | null = null;
    const push = uploadQueue((chunk) => uploadAudioChunk(consultationId, chunk));

    openMic(micLabel).then(
      (media) => {
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        media.getAudioTracks().forEach((track) => (track.enabled = micOnRef.current));
        stream.current = media;
        const origin = Date.parse(expiresAt) - 24 * 3_600_000;
        stop = recordStream(media, origin, (chunk) => void push(chunk));
        setStatus('recording');
      },
      () => {
        if (!cancelled) setStatus('unavailable');
      },
    );

    return () => {
      cancelled = true;
      stop?.();
      stream.current = null;
      setStatus('idle');
    };
  }, [active, consultationId, expiresAt, micLabel]);

  return active && !canRecordMic() ? 'unavailable' : status;
}
