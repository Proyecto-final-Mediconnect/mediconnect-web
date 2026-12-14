import { useEffect, useRef, useState } from 'react';
import type { DailyCall } from '@daily-co/daily-js';
import {
  callStateFrom,
  counterpartAudio,
  type CallState,
  type Participant,
} from '../lib/callState';
import { splitRoomUrl } from '../lib/splitRoomUrl';

/**
 * ENG-268 — La sala del profesional, dibujada por MediConnect con el modo
 * "call object" de `@daily-co/daily-js`, en vez del iframe de Daily Prebuilt.
 *
 * Con Prebuilt las pistas de la llamada viven en un iframe de otro origen y la
 * página no puede leerlas. Acá sí: el navegador del profesional graba la voz del
 * paciente tal como le llega (`onCounterpartAudio`), y así hay transcripción
 * aunque el paciente entre desde la app mobile o desde un iPhone, que no graban
 * su micrófono. El paciente web sigue con Prebuilt (`DailyPrebuiltFrame`).
 *
 * Controles: micrófono, cámara, compartir pantalla y pantalla completa. Salir es
 * el "Finalizar" de la consulta, como antes.
 */

type Tracks = {
  audio?: MediaTrackState;
  video?: MediaTrackState;
  screenVideo?: MediaTrackState;
};
type MediaTrackState = { state?: string; persistentTrack?: MediaStreamTrack };
type RoomParticipant = Participant & { user_name?: string; tracks?: Tracks; video?: boolean };

type View = {
  local: RoomParticipant | null;
  remote: RoomParticipant | null;
  joined: boolean;
  sharing: boolean;
};

const CALL_EVENTS = [
  'joined-meeting',
  'participant-joined',
  'participant-updated',
  'participant-left',
  'left-meeting',
  'track-started',
  'track-stopped',
  'selected-devices-updated',
] as const;

/** La otra persona: la última sesión del otro rol que entró. */
function remoteOf(participants: Record<string, RoomParticipant>): RoomParticipant | null {
  const owner = Boolean(participants.local?.owner);
  return (
    Object.entries(participants)
      .filter(([key, p]) => key !== 'local' && !p.local && Boolean(p.owner) !== owner)
      .map(([, p]) => p)
      .sort(
        (a, b) => new Date(b.joined_at ?? 0).getTime() - new Date(a.joined_at ?? 0).getTime(),
      )[0] ?? null
  );
}

const playable = (t?: MediaTrackState) =>
  t?.state === 'playable' && t.persistentTrack ? t.persistentTrack : null;

/** Una sola instancia de Daily por página: espera el `destroy` anterior. */
let destroying: Promise<unknown> = Promise.resolve();

type DailyCallRoomProps = {
  /** URL de la sala **con** el meeting token (`?t=...`). */
  roomUrl: string;
  /** El nombre de la otra persona, para el video y los lectores de pantalla. */
  counterpartName: string;
  onCallState?: (state: CallState) => void;
  /** La voz de la otra persona tal como llega, o `null` si no está. */
  onCounterpartAudio?: (track: MediaStreamTrack | null) => void;
};

export function DailyCallRoom({
  roomUrl,
  counterpartName,
  onCallState,
  onCounterpartAudio,
}: DailyCallRoomProps) {
  const callbacks = useRef({ onCallState, onCounterpartAudio });
  useEffect(() => {
    callbacks.current = { onCallState, onCounterpartAudio };
  }, [onCallState, onCounterpartAudio]);
  const callRef = useRef<DailyCall | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({
    local: null,
    remote: null,
    joined: false,
    sharing: false,
  });
  // Por sala: si llega otra `roomUrl`, se vuelve a intentar.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = failedUrl === roomUrl;
  // Daily lo sacó de una llamada en la que ya estaba (venció el token, se
  // borró la sala, error fatal). Sin esto queda en "Conectando con la sala…".
  const [endedUrl, setEndedUrl] = useState<string | null>(null);
  const ended = endedUrl === roomUrl;
  const [deviceError, setDeviceError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let call: DailyCall | null = null;
    let lastAudio: MediaStreamTrack | null = null;

    const report = async (c: DailyCall) => {
      if (cancelled) return;
      const participants = (c.participants() ?? {}) as unknown as Record<string, RoomParticipant>;
      const joined = c.meetingState() === 'joined-meeting';
      const local = participants.local ?? null;
      setView({
        local,
        remote: remoteOf(participants),
        joined,
        sharing: Boolean(playable(local?.tracks?.screenVideo)),
      });
      const audio = joined ? counterpartAudio(participants) : null;
      if (audio !== lastAudio) {
        lastAudio = audio;
        callbacks.current.onCounterpartAudio?.(audio);
      }
      const devices = await c.getInputDevices().catch(() => null);
      if (cancelled) return;
      const mic = devices?.mic as { label?: string } | undefined;
      callbacks.current.onCallState?.({
        ...callStateFrom(participants, joined),
        micLabel: mic?.label || null,
      });
    };

    void import('@daily-co/daily-js')
      .then(async ({ default: Daily }) => {
        if (cancelled) return;
        const { url, token } = splitRoomUrl(roomUrl);
        await destroying;
        if (cancelled) return;
        try {
          await Daily.getCallInstance()?.destroy();
        } catch {
          // ya se estaba destruyendo
        }
        if (cancelled) return;

        call = Daily.createCallObject({ subscribeToTracksAutomatically: true });
        callRef.current = call;
        const c = call;
        CALL_EVENTS.forEach((event) => c.on(event, () => void report(c)));
        c.on('camera-error', () => setDeviceError(true));
        let wasJoined = false;
        c.on('joined-meeting', () => {
          wasJoined = true;
        });
        const endedByDaily = () => {
          // `cancelled`: es nuestro `destroy` al desmontar.
          if (cancelled || !wasJoined) return;
          wasJoined = false;
          setEndedUrl(roomUrl);
        };
        c.on('left-meeting', endedByDaily);
        c.on('error', endedByDaily);
        await c.join({ url, token });
        void report(c);
      })
      .catch(() => {
        if (cancelled) return;
        setFailedUrl(roomUrl);
      });

    return () => {
      cancelled = true;
      if (lastAudio) callbacks.current.onCounterpartAudio?.(null);
      if (call) {
        const c = call;
        destroying = Promise.resolve()
          .then(() => c.destroy())
          .catch(() => {});
        if (callRef.current === c) callRef.current = null;
      }
    };
  }, [roomUrl]);

  const micOn = view.local?.audio === true;
  const camOn = view.local?.video === true;
  const remoteVideo =
    playable(view.remote?.tracks?.screenVideo) ?? playable(view.remote?.tracks?.video);
  const remoteAudio = view.remote?.tracks?.audio?.persistentTrack ?? null;
  const localVideo = playable(view.local?.tracks?.video);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.current?.requestFullscreen?.();
  };

  return (
    <div
      ref={stage}
      aria-label={`Videoconsulta con ${counterpartName}`}
      title={`Videoconsulta con ${counterpartName}`}
      role="region"
      className="relative flex h-[70vh] min-h-[420px] w-full flex-col overflow-hidden rounded-[14px] border border-line bg-black"
    >
      <div className="relative min-h-0 flex-1">
        {failed ? (
          <p
            role="alert"
            className="flex h-full items-center justify-center px-6 text-center text-sm text-on-night"
          >
            No pudimos abrir la sala. Recargá la página e intentá de nuevo.
          </p>
        ) : ended ? (
          <p
            role="alert"
            className="flex h-full items-center justify-center px-6 text-center text-sm text-on-night"
          >
            La llamada se cortó. Recargá la página para volver a entrar, o tocá "Finalizar" si ya
            terminaste la consulta.
          </p>
        ) : remoteVideo ? (
          <TrackVideo
            track={remoteVideo}
            label={`Video de ${counterpartName}`}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-on-night">
            {!view.joined
              ? 'Conectando con la sala…'
              : view.remote
                ? `${counterpartName} tiene la cámara apagada.`
                : `Esperando a que ${counterpartName} entre a la sala…`}
          </div>
        )}
        {remoteAudio && <TrackAudio track={remoteAudio} />}

        <div className="absolute bottom-3 right-3 aspect-video w-40 overflow-hidden rounded-[10px] border border-white/20 bg-night sm:w-52">
          {localVideo ? (
            <TrackVideo
              track={localVideo}
              label="Tu cámara"
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-on-night">
              Tu cámara está apagada
            </div>
          )}
        </div>
        {view.remote && view.remote.audio === false && (
          <p className="absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
            {counterpartName} tiene el micrófono apagado
          </p>
        )}
      </div>

      {deviceError && (
        <p role="alert" className="bg-danger/90 px-4 py-2 text-xs text-white">
          No pudimos usar la cámara o el micrófono. Revisá los permisos del navegador.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2 bg-night px-4 py-3">
        <ControlButton
          pressed={micOn}
          disabled={!view.joined}
          onClick={() => callRef.current?.setLocalAudio(!micOn)}
        >
          {micOn ? 'Silenciar micrófono' : 'Activar micrófono'}
        </ControlButton>
        <ControlButton
          pressed={camOn}
          disabled={!view.joined}
          onClick={() => callRef.current?.setLocalVideo(!camOn)}
        >
          {camOn ? 'Apagar cámara' : 'Encender cámara'}
        </ControlButton>
        {canShareScreen() && (
          <ControlButton
            pressed={view.sharing}
            disabled={!view.joined}
            onClick={() =>
              view.sharing
                ? callRef.current?.stopScreenShare()
                : callRef.current?.startScreenShare()
            }
          >
            {view.sharing ? 'Dejar de compartir' : 'Compartir pantalla'}
          </ControlButton>
        )}
        <ControlButton pressed={false} onClick={toggleFullscreen}>
          Pantalla completa
        </ControlButton>
      </div>
    </div>
  );
}

function ControlButton({
  pressed,
  disabled,
  onClick,
  children,
}: {
  pressed: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="rounded-[9px] border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bright disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function TrackVideo({
  track,
  label,
  muted,
  className,
}: {
  track: MediaStreamTrack;
  label: string;
  muted?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = new MediaStream([track]);
    return () => {
      el.srcObject = null;
    };
  }, [track]);
  return (
    <video ref={ref} aria-label={label} autoPlay playsInline muted={muted} className={className} />
  );
}

/** La voz de la otra persona: en call object el audio remoto se reproduce a mano. */
function TrackAudio({ track }: { track: MediaStreamTrack }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = new MediaStream([track]);
    void el.play?.()?.catch(() => {});
    return () => {
      el.srcObject = null;
    };
  }, [track]);
  return <audio ref={ref} autoPlay />;
}

/** Compartir pantalla no existe en los navegadores de celular. */
function canShareScreen(): boolean {
  return typeof navigator !== 'undefined' && 'getDisplayMedia' in (navigator.mediaDevices ?? {});
}
