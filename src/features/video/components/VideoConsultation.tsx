import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useNow } from '../../../shared/hooks/useNow';
import { Button } from '../../../shared/ui/Button';
import { useMyAppointments } from '../../appointments/hooks/useAppointments';
import { counterpartOf } from '../../appointments/lib/myAppointments';
import { useSession } from '../../auth/hooks/useSession';
import { ConsultationClosing } from '../../reviews/components/ConsultationClosing';
import { useRecordingConsent } from '../hooks/useRecordingConsent';
import { useVideoConsultationAccess } from '../hooks/useVideoConsultation';
import { joinStateOf } from '../lib/joinWindow';
import { ConsultationEvolution } from './ConsultationEvolution';
import { LiveConsultation } from './LiveConsultation';
import { RecordingConsent } from './RecordingConsent';
import { WaitingRoom } from './WaitingRoom';

/**
 * Videoconsulta de un turno (ENG-56), con el diseño del canvas.
 *
 * Pide la sala al backend al montarse y después reparte entre las dos fases que
 * dibuja el canvas: la consulta en curso y el resumen de cierre. Todo lo que
 * decide si se puede entrar —el rol, el estado del turno, la ventana horaria— lo
 * resuelve el servidor: acá solo se muestra el resultado. Por eso los errores se
 * muestran tal cual vienen, incluidos los de negocio ("la sala se abre 10
 * minutos antes"), que son la explicación correcta para el usuario.
 *
 * El cierre es un cambio de vista, no un fin de llamada: **el iframe se
 * desmonta**, así que volver "a la consulta en curso" vuelve a cargar el
 * Prebuilt con la misma URL tokenizada. Eso funciona mientras la sala no haya
 * expirado, que es exactamente el caso en el que un profesional vuelve atrás
 * para chequear algo antes de firmar.
 *
 * **Se puede entrar antes de hora.** Si la ventana todavía no abrió se muestra la
 * sala de espera y NO se pide la sala: antes la pantalla llamaba al endpoint
 * apenas se montaba y el que llegaba temprano se comía un 409. La ventana se
 * calcula con el turno, que sale de `GET /appointments/me`; **el backend sigue
 * siendo la autoridad** y revalida lo mismo. Si el turno no aparece en esa lista
 * —está paginada— no se bloquea nada: se intenta entrar y decide el servidor.
 */

type VideoConsultationProps = {
  appointmentId: string;
};

/** `CIERRE`: la evolución que carga el profesional. `SALIDA`: el pedido de reseña del
 *  paciente al salir de la sala (ENG-190). */
type Fase = 'CURSO' | 'CIERRE' | 'SALIDA';

/** Cada cuánto se revisa si se acreditó el pago de un turno sin pagar. */
const UNPAID_REFETCH_MS = 5_000;

export function VideoConsultation({ appointmentId }: VideoConsultationProps) {
  const { user } = useSession();
  const appointments = useMyAppointments();
  // Un tick por segundo: la sala de espera muestra una cuenta regresiva y tiene
  // que entrar sola al llegar la hora.
  const now = useNow(1000);

  const appointment = appointments.data?.find((cita) => cita.id === appointmentId) ?? null;
  const ventana = appointment ? joinStateOf(appointment, now) : null;

  // El pago lo confirma un webhook de MercadoPago que puede tardar unos segundos:
  // si el paciente vuelve antes, el turno sigue sin pagar. Mientras se muestre
  // ese aviso se vuelve a pedir la lista, así entra solo apenas se acredita.
  const sinPagar = ventana?.kind === 'UNPAID';
  const { refetch } = appointments;
  useEffect(() => {
    if (!sinPagar) return;
    const id = setInterval(() => void refetch(), UNPAID_REFETCH_MS);
    return () => clearInterval(id);
  }, [sinPagar, refetch]);

  // Mientras la lista no llegó no se pide nada: pedir a ciegas es justo lo que
  // hacía que llegar temprano generara un 409.
  const habilitado = !appointments.isPending && (ventana === null || ventana.kind === 'OPEN');

  // El paciente decide sobre la grabación antes de que se pida la sala (ENG-125).
  const consent = useRecordingConsent(
    appointmentId,
    habilitado && appointment !== null && appointment.patient?.id === user?.id,
  );

  const { estado, reintentar } = useVideoConsultationAccess(
    appointmentId,
    habilitado && !consent.checking && !consent.ask,
  );

  const [fase, setFase] = useState<Fase>('CURSO');

  /**
   * Momento en que se abrió la pantalla: es el cero del cronómetro.
   *
   * Estado con inicializador perezoso y no un `useRef`: el cronómetro y el
   * encabezado del resumen lo LEEN al renderizar, y un ref leído en el render es
   * justamente lo que React desaconseja. El inicializador corre una sola vez, así
   * que el valor no se mueve entre renders.
   */
  const [joinedAt] = useState(() => new Date());

  const contraparte = appointment ? counterpartOf(appointment, user?.id ?? null) : null;
  const nombreContraparte = contraparte
    ? `${contraparte.firstName} ${contraparte.lastName}`
    : 'la otra persona';
  const esPaciente = appointment?.patient?.id === user?.id;

  // Los avisos de la ventana valen mientras no se entró. Una vez adentro, el
  // turno cambia de estado justamente por lo que pasa en la sala: "Finalizar"
  // lo deja COMPLETADO (ENG-189) y la lista se recarga. Sin este corte, la
  // pantalla saltaba a "Este turno no tiene videoconsulta" en vez de seguir al
  // cierre. Lo mismo si la ventana cierra con la llamada en curso.
  const adentro = estado.fase === 'LISTO';
  const aviso = adentro ? null : ventana;

  if (appointment && aviso?.kind === 'TOO_EARLY') {
    return (
      <WaitingRoom
        appointment={appointment}
        opensAt={aviso.opensAt}
        now={now}
        counterpartName={nombreContraparte}
        counterpartLabel={esPaciente ? 'Profesional' : 'Paciente'}
        viewer={esPaciente ? 'PACIENTE' : 'PROFESIONAL'}
      />
    );
  }

  if (appointment && aviso?.kind === 'CLOSED') {
    return (
      <Aviso titulo="Esta consulta ya terminó.">
        La sala se cerró. Si quedó algo pendiente, escribile a {nombreContraparte} o sacá un turno
        nuevo.
      </Aviso>
    );
  }

  if (appointment && aviso?.kind === 'UNPAID') {
    return esPaciente ? (
      // ENG-303: pagar es lo que hay que hacer, así que va como botón principal;
      // antes era un link chico y el botón grande decía «Volver a mis turnos».
      <Aviso
        titulo="Pagá el turno para entrar a la consulta."
        accion={{ to: `/turnos/${appointment.id}/pago`, label: 'Pagar el turno' }}
      >
        La sala se abre cuando el pago está confirmado. Si ya pagaste, la confirmación puede demorar
        unos segundos y vas a entrar solo.
      </Aviso>
    ) : (
      <Aviso titulo="El paciente todavía no pagó este turno.">
        La sala se abre cuando el pago está confirmado.
      </Aviso>
    );
  }

  if (appointment && aviso?.kind === 'NOT_APPLICABLE') {
    return (
      <Aviso titulo="Este turno no tiene videoconsulta.">
        El turno está {appointment.status === 'CANCELADO' ? 'cancelado' : 'sin vigencia'}, así que
        no hay sala que abrir.
      </Aviso>
    );
  }

  if (consent.ask && !adentro) {
    return (
      <RecordingConsent
        consent={consent.ask}
        pending={consent.pending}
        error={consent.error}
        onDecide={consent.decide}
      />
    );
  }

  if (estado.fase === 'CARGANDO') {
    return (
      <p role="status" aria-live="polite" className="text-muted">
        Abriendo la sala…
      </p>
    );
  }

  if (estado.fase === 'ERROR') {
    return (
      <div className="rounded-[14px] border border-danger/30 bg-danger/5 p-6">
        <p role="alert" className="text-danger">
          {estado.error.message}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" onClick={reintentar}>
            Reintentar
          </Button>
          <Link
            to="/mis-turnos"
            className="inline-flex items-center text-sm font-semibold text-brand-hover underline-offset-2 hover:underline"
          >
            Volver a mis turnos
          </Link>
        </div>
      </div>
    );
  }

  const { access } = estado;
  const counterpartName = access.counterpart
    ? `${access.counterpart.firstName} ${access.counterpart.lastName}`
    : access.role === 'PACIENTE'
      ? 'tu profesional'
      : 'tu paciente';

  if (fase === 'SALIDA') {
    return (
      <ConsultationClosing
        appointmentId={access.appointmentId}
        professionalName={
          access.counterpart
            ? `${access.counterpart.firstName} ${access.counterpart.lastName}`
            : null
        }
        onBack={() => setFase('CURSO')}
      />
    );
  }

  if (fase === 'CIERRE') {
    return (
      <ConsultationEvolution
        patientId={appointment?.patient?.id ?? null}
        consultationId={access.consultationId}
        counterpartName={counterpartName}
        onBack={() => setFase('CURSO')}
      />
    );
  }

  return (
    <LiveConsultation
      access={access}
      counterpartName={counterpartName}
      patientId={appointment?.patient?.id ?? null}
      joinedAt={joinedAt}
      endsAt={
        appointment
          ? new Date(Date.parse(appointment.scheduledAt) + appointment.durationMinutes * 60_000)
          : null
      }
      onFinish={() => setFase('CIERRE')}
      onLeave={() => setFase('SALIDA')}
    />
  );
}

/** Cartel de "acá no hay nada que hacer", con la salida a mano. */
function Aviso({
  titulo,
  accion,
  children,
}: {
  titulo: string;
  /** Lo que hay que hacer, si hay algo: va como botón y «Volver» pasa a link. */
  accion?: { to: string; label: string };
  children: React.ReactNode;
}) {
  const boton =
    'inline-flex items-center rounded-[9px] bg-brand-deep px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2';
  return (
    <div className="max-w-[620px] rounded-[14px] border border-line bg-white p-7">
      <h2 className="font-display text-[26px] leading-[1.2] text-brand-deep">{titulo}</h2>
      <p className="mt-2.5 text-sm leading-[1.7] text-muted">{children}</p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        {accion && (
          <Link to={accion.to} className={boton}>
            {accion.label}
          </Link>
        )}
        <Link
          to="/mis-turnos"
          className={
            accion
              ? 'text-sm font-semibold text-brand-hover underline-offset-2 hover:underline'
              : boton
          }
        >
          Volver a mis turnos
        </Link>
      </div>
    </div>
  );
}
