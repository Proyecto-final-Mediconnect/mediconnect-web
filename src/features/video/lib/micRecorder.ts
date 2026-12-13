/**
 * Graba el micrófono propio mientras dura la consulta (ENG-125).
 *
 * Daily Prebuilt corre en un iframe de otro origen y sus pistas de audio no se
 * pueden leer desde la página, así que cada participante abre su micrófono y
 * graba el suyo. De ahí que haya que copiar a mano el silencio de Daily.
 */

const MIME_TYPE = 'audio/webm;codecs=opus';
/**
 * Opus a 32 kbps: voz clara para transcribir (a 24 se perdían consonantes) y
 * ~240 KB por minuto, debajo del tope de 384 KB por fragmento del backend.
 */
export const AUDIO_BITS_PER_SECOND = 32_000;
/**
 * Se piden explícitas: el eco de los parlantes y el ruido de fondo son lo que
 * más confunde al transcriptor. Mono, porque es una sola voz.
 */
export const MIC_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
} satisfies MediaTrackConstraints;
/**
 * Un fragmento por minuto. Si se cierra la pestaña se pierde el minuto en curso
 * (al ocultarse la página se intenta mandar, sin garantía) y lo que siga en la
 * cola de subida.
 */
export const CHUNK_MS = 60_000;
/** Espera entre reintentos; el último se repite hasta que el backend conteste. */
const RETRY_DELAYS_MS = [2_000, 8_000, 20_000, 30_000];
/**
 * Tope de la cola de subida: ~30 min de audio (~7 MB). Con más, la red está
 * caída hace rato y se dejan de aceptar fragmentos nuevos.
 */
export const MAX_PENDING_CHUNKS = 30;

export type AudioChunk = {
  blob: Blob;
  sequence: number;
  /** La grabación (un `MediaRecorder`) a la que pertenece: la agrupa el backend. */
  recordingId: string;
  /** Cuándo empezó la grabación, en el reloj local. La edad se calcula al mandar. */
  startedAt: number;
};

/** Cómo viene la subida: `failing` = hay fragmentos esperando y el último intento falló. */
export type UploadHealth = 'ok' | 'failing';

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
  const stream = await navigator.mediaDevices.getUserMedia({ audio: MIC_CONSTRAINTS });
  if (!label || stream.getAudioTracks()[0]?.label === label) return stream;

  const device = (await navigator.mediaDevices.enumerateDevices()).find(
    (d) => d.kind === 'audioinput' && d.label === label,
  );
  if (!device) return stream;
  stream.getTracks().forEach((track) => track.stop());
  return navigator.mediaDevices.getUserMedia({
    audio: { ...MIC_CONSTRAINTS, deviceId: { exact: device.deviceId } },
  });
}

/**
 * Sube de a uno y en orden. Las caídas (red, 5xx, 408, 429) se reintentan sin
 * límite: perder el primer fragmento es perder la grabación entera, porque es el
 * único que trae la cabecera. Termina cuando el backend lo acepta o lo rechaza
 * (4xx), por ejemplo cuando la consulta ya no recibe audio.
 */
export function uploadQueue(
  upload: (chunk: AudioChunk) => Promise<void>,
  onHealth: (health: UploadHealth) => void = () => {},
  delays: number[] = RETRY_DELAYS_MS,
) {
  let tail: Promise<void> = Promise.resolve();
  let pending = 0;

  async function send(chunk: AudioChunk) {
    for (let attempt = 0; ; attempt++) {
      try {
        await upload(chunk);
        onHealth('ok');
        return;
      } catch (error) {
        const status = (error as { status?: number }).status ?? 0;
        const permanent = status >= 400 && status < 500 && status !== 408 && status !== 429;
        if (permanent) return;
        onHealth('failing');
        const delay = delays[Math.min(attempt, delays.length - 1)] ?? 0;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  return (chunk: AudioChunk) => {
    if (pending >= MAX_PENDING_CHUNKS) {
      onHealth('failing');
      return tail;
    }
    pending++;
    tail = tail.then(() => send(chunk)).finally(() => pending--);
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
  const recorder = new MediaRecorder(stream, {
    mimeType: MIME_TYPE,
    audioBitsPerSecond: AUDIO_BITS_PER_SECOND,
  });
  const recordingId = crypto.randomUUID();
  const startedAt = Date.now();
  let last = -1;

  recorder.ondataavailable = ({ data }) => {
    if (data.size === 0) return;
    last = Math.max(last + 1, Math.floor((Date.now() - origin) / 100));
    onChunk({ blob: data, sequence: last, recordingId, startedAt });
  };
  recorder.start(CHUNK_MS);

  return () => {
    if (recorder.state !== 'inactive') recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  };
}
