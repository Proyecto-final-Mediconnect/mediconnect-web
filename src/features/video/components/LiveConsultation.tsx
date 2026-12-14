import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog';
import { useNow } from '../../../shared/hooks/useNow';
import { useCompleteAppointment } from '../../appointments/hooks/useAppointments';
import { getRecordingConsent } from '../api/videoApi';
import { useBackupRecorder } from '../hooks/useBackupRecorder';
import { useMicRecorder } from '../hooks/useMicRecorder';
import { formatElapsed } from '../lib/elapsed';
import type { VideoConsultationAccess } from '../types/dailyRoom';
import { DailyCallRoom } from './DailyCallRoom';
import { DailyPrebuiltFrame, type CallState } from './DailyPrebuiltFrame';
import { PatientBrief } from './PatientBrief';

/**
 * Consulta en curso (ENG-56), con el diseño del canvas.
 *
 * **La sala del profesional es propia** (ENG-268, `DailyCallRoom`): así su
 * navegador puede grabar la voz del paciente tal como le llega, de respaldo para
 * cuando el paciente no graba la suya (app mobile, iPhone). **La del paciente
 * sigue siendo Daily Prebuilt**, con sus controles dentro del iframe.
 *
 * El panel lateral es **solo del profesional**. En el canvas se llama "Info de
 * la paciente" y existe para que el médico tenga las alergias a la vista
 * mientras habla; al paciente no le aporta nada y le comería la mitad del video,
 * así que en su vista la llamada ocupa todo el ancho.
 */

type LiveConsultationProps = {
  access: VideoConsultationAccess;
  counterpartName: string;
  /** El paciente del turno, para su ficha al costado (ENG-191). `null` si el
   *  turno no está en la lista: la columna lo dice en vez de inventar. */
  patientId: string | null;
  /** Momento en que se abrió la sala: el cronómetro cuenta desde acá. */
  joinedAt: Date;
  /** Hora de fin del turno. Antes de esa hora, "Finalizar" pide confirmación.
   *  `null` si el turno no está en la lista: se confirma siempre. */
  endsAt: Date | null;
  onFinish: () => void;
  /** El paciente sale de la sala, o Daily lo saca: va a la pantalla de cierre (ENG-190). */
  onLeave: () => void;
};

export function LiveConsultation({
  access,
  counterpartName,
  patientId,
  joinedAt,
  endsAt,
  onFinish,
  onLeave,
}: LiveConsultationProps) {
  // Un tick por segundo: es un cronómetro a la vista, no un botón que aparece.
  const now = useNow(1000);
  const esProfesional = access.role === 'PROFESIONAL';
  // El paciente puede decidir después de que el profesional ya entró: se
  // consulta hasta que la grabación quede confirmada (ENG-125).
  const consent = useQuery({
    queryKey: ['recording-consent', access.appointmentId, 'live'],
    queryFn: () => getRecordingConsent(access.appointmentId),
    // Si la consulta falla, se sigue intentando: el profesional que entra
    // primero recibe `recording.enabled` en false, y sin esto no grabaría nunca.
    refetchInterval: (query) =>
      query.state.data?.canChange || query.state.status === 'error' ? 10_000 : false,
    retry: false,
    gcTime: 0,
  });
  const grabacion = consent.data?.recording ?? access.recording.enabled;
  const [call, setCall] = useState<CallState>({
    bothPresent: false,
    recordHere: true,
    micOn: false,
    micLabel: null,
  });
  // La voz del paciente tal como le llega al profesional (ENG-268).
  const [patientAudio, setPatientAudio] = useState<MediaStreamTrack | null>(null);
  const backup = useBackupRecorder({
    active: esProfesional && grabacion && call.bothPresent && call.recordHere,
    consultationId: access.consultationId,
    expiresAt: access.expiresAt,
    track: patientAudio,
  });
  const recorder = useMicRecorder({
    active: grabacion && call.bothPresent && call.recordHere,
    consultationId: access.consultationId,
    expiresAt: access.expiresAt,
    micOn: call.micOn,
    micLabel: call.micLabel,
  });
  // "Finalizar" cierra el turno en el backend (ENG-189) antes de pasar al
  // resumen: es lo que deja al paciente reseñar. Si falla, se queda en la
  // llamada con el error a la vista y se puede reintentar (es idempotente).
  const complete = useCompleteAppointment();
  const cerrarTurno = () =>
    complete.mutate(access.appointmentId, {
      onSuccess: () => {
        setConfirmando(false);
        onFinish();
      },
      // El error se muestra en la pantalla de la llamada, no detrás del modal.
      onError: () => setConfirmando(false),
    });
  // Cerrar el turno no tiene vuelta atrás: con el turno completado la sala ya
  // no deja entrar. Antes de la hora de fin se confirma, por si fue un click de
  // más (review de #75); después, la consulta ya terminó y se cierra directo.
  const [confirmando, setConfirmando] = useState(false);
  const finalizar = () => {
    if (endsAt === null || now < endsAt) setConfirmando(true);
    else cerrarTurno();
  };

  return (
    <div
      className={`grid items-start gap-4 ${
        esProfesional ? 'xl:grid-cols-[minmax(0,1fr)_340px]' : ''
      }`}
    >
      <div className="grid gap-3">
        <BarraDeEstado
          transcurrido={formatElapsed(now.getTime() - joinedAt.getTime())}
          grabando={recorder.status === 'recording' || backup.recording}
        />

        {esProfesional ? (
          // El profesional se queda al terminar la llamada: todavía tiene que
          // tocar "Finalizar".
          <DailyCallRoom
            roomUrl={access.roomUrl}
            counterpartName={counterpartName}
            onCallState={setCall}
            onCounterpartAudio={setPatientAudio}
          />
        ) : (
          <DailyPrebuiltFrame
            roomUrl={access.roomUrl}
            title={`Videoconsulta con ${counterpartName}`}
            onCallState={setCall}
            onEnded={onLeave}
          />
        )}

        <RecordingNotice
          estado={
            !grabacion || recorder.status === 'unsupported' || recorder.status === 'denied'
              ? 'no'
              : recorder.status === 'recording'
                ? 'grabando'
                : !call.recordHere
                  ? 'otra-pestana'
                  : 'esperando'
          }
        />
        {grabacion && recorder.status === 'unsupported' && (
          <p role="alert" className="text-sm text-danger">
            Tu voz no se está grabando: este navegador no permite grabar el micrófono.
          </p>
        )}
        {grabacion && recorder.status === 'denied' && (
          <p role="alert" className="text-sm text-danger">
            Tu voz no se está grabando: no pudimos usar el micrófono. Revisá el permiso del
            navegador y recargá la página.
          </p>
        )}
        {((recorder.status === 'recording' && recorder.upload === 'failing') ||
          (backup.recording && backup.upload === 'failing')) && (
          <p role="alert" className="text-sm text-danger">
            El audio no se está subiendo por un problema de conexión. Lo seguimos intentando.
          </p>
        )}

        {/* El aviso vive acá y no en el subtítulo de la pantalla porque solo es
            cierto durante la llamada: en el resumen la consulta ya terminó. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">
            La sala se cierra automáticamente al terminar la consulta.
          </p>

          {/* Cerrar la consulta es del profesional: es quien después firma el
              resumen. El paciente sale de la sala y listo. */}
          {esProfesional ? (
            <button
              type="button"
              onClick={finalizar}
              disabled={complete.isPending}
              aria-busy={complete.isPending}
              className="inline-flex items-center gap-2 rounded-[9px] bg-brand-deep px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
            >
              {complete.isPending && (
                <span
                  aria-hidden="true"
                  className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
                />
              )}
              {complete.isPending ? 'Cerrando la consulta…' : 'Finalizar'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onLeave}
              className="rounded-[9px] border border-line-strong bg-white px-5 py-3 text-sm font-bold text-brand-deep transition-colors hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              Salir de la consulta
            </button>
          )}
        </div>

        {complete.isError && (
          <p role="alert" className="text-sm text-danger">
            {complete.error.message} Podés reintentar sin salir de la llamada.
          </p>
        )}
      </div>

      <ConfirmDialog
        open={confirmando}
        titulo="¿Finalizar la consulta?"
        confirmar={complete.isPending ? 'Cerrando…' : 'Sí, finalizar'}
        cancelar="Seguir en la consulta"
        pendiente={complete.isPending}
        onCancel={() => setConfirmando(false)}
        onConfirm={cerrarTurno}
      >
        <p>
          Todavía no es la hora de fin del turno. Si finalizás, el turno queda completado y ya no se
          puede volver a entrar a la sala. Después vas a poder cargar la evolución en la historia
          clínica.
        </p>
      </ConfirmDialog>

      {esProfesional && (
        <aside className="grid gap-4">
          {patientId ? (
            <PatientBrief patientId={patientId} nombre={counterpartName} />
          ) : (
            <p className="rounded-[14px] border border-line bg-white px-5 py-4 text-[13px] text-muted">
              No pudimos identificar al paciente de este turno. Abrí su historia clínica desde
              &quot;Mis turnos&quot;.
            </p>
          )}
        </aside>
      )}
    </div>
  );
}

/** Cabecera oscura: cuánto hace que estás en la sala y bajo qué condiciones. */
function BarraDeEstado({ transcurrido, grabando }: { transcurrido: string; grabando: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-night px-5 py-3.5">
      <p className="flex items-center gap-2.5 text-[13px] font-semibold text-on-night-strong">
        <span aria-hidden="true" className="flex h-2 w-2">
          <span className="absolute inline-flex h-2 w-2 animate-ping rounded-full bg-brand-bright opacity-70 motion-reduce:animate-none" />
          <span className="inline-flex h-2 w-2 rounded-full bg-brand-bright" />
        </span>
        En consulta
        {/* `tabular-nums` para que los dígitos no bailen al cambiar el segundo. */}
        <span
          role="timer"
          aria-label={`Tiempo en consulta: ${transcurrido}`}
          className="font-bold tabular-nums text-white"
        >
          {transcurrido}
        </span>
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Chip tono={grabando ? 'aviso' : 'neutro'}>
          {grabando ? 'Grabando audio' : 'Sin grabar'}
        </Chip>
      </div>
    </div>
  );
}

function Chip({ tono, children }: { tono: 'ok' | 'aviso' | 'neutro'; children: React.ReactNode }) {
  const tonos = {
    ok: 'bg-brand/15 text-brand-bright',
    aviso: 'bg-amber-400/15 text-amber-200',
    neutro: 'bg-white/10 text-on-night',
  };

  return (
    <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${tonos[tono]}`}>
      {children}
    </span>
  );
}

/**
 * Aviso de grabación. Dice lo que pasa con el micrófono propio, no solo si hay
 * consentimiento.
 *
 * Se muestra **siempre**, diga lo que diga: que una consulta médica no se esté
 * grabando también es información que el paciente tiene derecho a tener antes de
 * hablar. Un aviso que solo aparece cuando se graba entrena a no leerlo.
 */
function RecordingNotice({ estado }: { estado: 'no' | 'grabando' | 'esperando' | 'otra-pestana' }) {
  if (estado === 'no') {
    return (
      <p className="rounded-[10px] border border-line bg-surface px-4 py-2.5 text-xs text-muted">
        Esta consulta <span className="font-semibold">no se está grabando</span>.
      </p>
    );
  }
  if (estado === 'esperando' || estado === 'otra-pestana') {
    return (
      <p
        role="status"
        className="rounded-[10px] border border-line bg-surface px-4 py-2.5 text-xs text-muted"
      >
        {estado === 'esperando' ? (
          <>
            Tu audio <span className="font-semibold">todavía no se está grabando</span>: empieza
            cuando estén los dos en la sala.
          </>
        ) : (
          <>
            Tu audio <span className="font-semibold">no se graba en esta pestaña</span>: tenés la
            consulta abierta en otra, que es la que graba.
          </>
        )}
      </p>
    );
  }

  return (
    <p
      role="status"
      className="rounded-[10px] border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
    >
      <span className="font-semibold">Se está grabando el audio</span> de esta consulta para generar
      la transcripción y el resumen clínico. El resumen lo revisa el profesional antes de
      incorporarse a la historia clínica.
    </p>
  );
}
