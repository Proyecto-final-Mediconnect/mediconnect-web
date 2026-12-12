import { useEffect, useMemo, useRef, useState } from 'react';
import { uploadAudioChunk } from '../api/videoApi';
import {
  canRecordMic,
  openMic,
  recordStream,
  uploadQueue,
  type AudioChunk,
  type UploadHealth,
} from '../lib/micRecorder';

/**
 * - `unsupported`: el navegador no puede grabar (iOS, sin `MediaRecorder`).
 * - `denied`: no se pudo abrir el micrófono (permiso negado, sin dispositivo).
 */
export type MicRecorderStatus = 'idle' | 'recording' | 'unsupported' | 'denied';

export type MicRecorderState = {
  status: MicRecorderStatus;
  /** `failing`: hay audio esperando para subir y el último intento falló. */
  upload: UploadHealth;
};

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
}: Options): MicRecorderState {
  const [status, setStatus] = useState<MicRecorderStatus>('idle');
  const [upload, setUpload] = useState<UploadHealth>('ok');
  // Si el micrófono se desconecta, se vuelve a abrir con el que esté elegido.
  const [restarts, setRestarts] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  const micOnRef = useRef(micOn);
  // El nombre del micrófono se lee al abrirlo: un cambio (o un null pasajero de
  // `getInputDevices`) no reinicia la grabación.
  const micLabelRef = useRef(micLabel);
  useEffect(() => {
    micLabelRef.current = micLabel;
  }, [micLabel]);

  // Una sola cola por consulta: al reiniciar la grabación, los fragmentos
  // pendientes de la anterior siguen en la misma fila y no en paralelo.
  const push = useMemo<(chunk: AudioChunk) => Promise<void>>(
    () => uploadQueue((chunk) => uploadAudioChunk(consultationId, chunk), setUpload),
    [consultationId],
  );

  useEffect(() => {
    micOnRef.current = micOn;
    stream.current?.getAudioTracks().forEach((track) => (track.enabled = micOn));
  }, [micOn]);

  useEffect(() => {
    if (!active || !canRecordMic()) return;
    let cancelled = false;
    let stop: (() => void) | null = null;

    openMic(micLabelRef.current).then(
      (media) => {
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        media.getAudioTracks().forEach((track) => {
          track.enabled = micOnRef.current;
          track.addEventListener('ended', () => {
            if (!cancelled) setRestarts((n) => n + 1);
          });
        });
        stream.current = media;
        const origin = Date.parse(expiresAt) - 24 * 3_600_000;
        stop = recordStream(media, origin, (chunk) => void push(chunk));
        setStatus('recording');
      },
      () => {
        if (!cancelled) setStatus('denied');
      },
    );

    // Al cerrar o salir de la pestaña se entrega el minuto en curso.
    const flush = () => {
      stop?.();
      stop = null;
    };
    window.addEventListener('pagehide', flush);

    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', flush);
      flush();
      stream.current = null;
      setStatus('idle');
    };
  }, [active, push, expiresAt, restarts]);

  if (active && !canRecordMic()) return { status: 'unsupported', upload };
  return { status: active ? status : 'idle', upload };
}
