/**
 * Graba el micrófono propio mientras dura la consulta (ENG-125).
 *
 * Daily Prebuilt corre en un iframe de otro origen y sus pistas de audio no se
 * pueden leer desde la página, así que cada participante abre su micrófono y
 * graba el suyo. De ahí que haya que copiar a mano el silencio de Daily.
 */

const MIME_TYPE = 'audio/webm;codecs=opus';
/** Un fragmento por minuto: si se cierra la pestaña se pierde a lo sumo uno. */
export const CHUNK_MS = 60_000;
const RETRY_DELAYS_MS = [2_000, 8_000, 20_000];

export type AudioChunk = { blob: Blob; sequence: number; ageMs: number };

/**
 * En iOS, abrir otra vez el micrófono puede cortarle el audio a la llamada: ahí
 * no se graba.
 */
export function canRecordMic(): boolean {
  const ios =
    /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return (
    !ios &&
    typeof MediaRecorder !== 'undefined' &&
    MediaRecorder.isTypeSupported(MIME_TYPE) &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

/**
 * El micrófono elegido en Daily. Los `deviceId` cambian según el origen, así que
 * se busca por nombre; si no aparece, queda el predeterminado.
 */
export async function openMic(label: string | null): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (!label || stream.getAudioTracks()[0]?.label === label) return stream;

  const device = (await navigator.mediaDevices.enumerateDevices()).find(
    (d) => d.kind === 'audioinput' && d.label === label,
  );
  if (!device) return stream;
  stream.getTracks().forEach((track) => track.stop());
  return navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: device.deviceId } } });
}

/** Sube de a uno y en orden. Reintenta las caídas; un rechazo 4xx no. */
export function uploadQueue(
  upload: (chunk: AudioChunk) => Promise<void>,
  delays: number[] = RETRY_DELAYS_MS,
) {
  let tail: Promise<void> = Promise.resolve();

  async function send(chunk: AudioChunk) {
    for (let attempt = 0; ; attempt++) {
      try {
        await upload(chunk);
        return;
      } catch (error) {
        const status = (error as { status?: number }).status ?? 0;
        const permanent = status >= 400 && status < 500 && status !== 429;
        if (permanent || attempt >= delays.length) return;
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }
  }

  return (chunk: AudioChunk) => {
    tail = tail.then(() => send(chunk));
    return tail;
  };
}

/**
 * Graba `stream` y entrega los fragmentos. `sequence` son las décimas de segundo
 * desde `origin`: así sigue creciendo aunque se recargue la página.
 *
 * @returns Cómo parar: entrega el último fragmento y suelta el micrófono.
 */
export function recordStream(
  stream: MediaStream,
  origin: number,
  onChunk: (chunk: AudioChunk) => void,
): () => void {
  const recorder = new MediaRecorder(stream, { mimeType: MIME_TYPE, audioBitsPerSecond: 24_000 });
  const startedAt = Date.now();
  let last = -1;

  recorder.ondataavailable = ({ data }) => {
    if (data.size === 0) return;
    last = Math.max(last + 1, Math.floor((Date.now() - origin) / 100));
    onChunk({ blob: data, sequence: last, ageMs: Date.now() - startedAt });
  };
  recorder.start(CHUNK_MS);

  return () => {
    if (recorder.state !== 'inactive') recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  };
}
