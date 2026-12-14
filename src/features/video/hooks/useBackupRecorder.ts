import { useEffect, useMemo, useState } from 'react';
import { uploadAudioChunk } from '../api/videoApi';
import { recordStream, uploadQueue, type AudioChunk, type UploadHealth } from '../lib/micRecorder';

type Options = {
  /** Hay consentimiento, están los dos en la sala y esta pestaña es la que graba. */
  active: boolean;
  consultationId: string;
  /** Cierre de la sala (ISO): ancla la numeración de los fragmentos. */
  expiresAt: string;
  /** La voz del paciente tal como llega por la llamada. */
  track: MediaStreamTrack | null;
};

/**
 * ENG-268 — Graba en el navegador del profesional la voz del paciente que le
 * llega por la llamada, y la sube como `PACIENTE_RESPALDO`. Es el respaldo para
 * cuando el paciente no graba su micrófono: entra desde la app mobile o desde un
 * iPhone. Si el paciente sí grabó, el pipeline usa la suya, que suena mejor.
 *
 * Si el paciente sale y vuelve, llega otra pista: se cierra la grabación y se
 * abre otra. El backend las ubica en el tiempo por su hora de inicio.
 */
export function useBackupRecorder({ active, consultationId, expiresAt, track }: Options): {
  recording: boolean;
  upload: UploadHealth;
} {
  const [upload, setUpload] = useState<UploadHealth>('ok');

  const push = useMemo<(chunk: AudioChunk) => Promise<void>>(
    () =>
      uploadQueue(
        (chunk) => uploadAudioChunk(consultationId, chunk, 'PACIENTE_RESPALDO'),
        setUpload,
      ),
    [consultationId],
  );

  useEffect(() => {
    if (!active || !track || typeof MediaRecorder === 'undefined') return;
    // Una copia: al parar, `recordStream` corta las pistas que graba, y la
    // original es la que se escucha en la llamada.
    const copy = track.clone();
    const origin = Date.parse(expiresAt) - 24 * 3_600_000;
    let stop: (() => void) | null;
    try {
      stop = recordStream(new MediaStream([copy]), origin, (chunk) => void push(chunk));
    } catch {
      copy.stop();
      return;
    }

    const flush = () => {
      stop?.();
      stop = null;
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [active, track, push, expiresAt]);

  const recording = active && track !== null && typeof MediaRecorder !== 'undefined';
  return { recording, upload };
}
