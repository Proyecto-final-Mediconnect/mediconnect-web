import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  useAvailability,
  useBookAppointment,
  useMyAppointments,
  useRescheduleAppointment,
} from '../hooks/useAppointments';
import { relevantWithProfessional, statusLabel } from '../lib/myAppointments';
import { cuando, horaAR } from '../lib/timeline';
import {
  daysOfPage,
  firstAvailableIndex,
  formatDate,
  formatPrice,
  formatRange,
  horizonRange,
  indexOfDate,
  lastPageFor,
  pageOfIndex,
} from '../lib/weeks';
import { usePublicConfig } from '../../../shared/config/publicConfig';
import { DateJumper } from './DateJumper';
import type { Appointment, AvailabilitySlot } from '../types/appointment';
import { PASO_HORARIO, PASO_LISTO, PASO_REVISION } from '../lib/bookingSteps';
import { BookingStepper } from './BookingStepper';
import { WeeklyAvailabilityCalendar } from './WeeklyAvailabilityCalendar';
import { usePublicProfile } from '../../catalog/hooks/usePublicProfile';
import { PolicyNotice } from '../../cancellation-policy/components/PolicyNotice';
import type { CancellationPolicy } from '../../cancellation-policy/types/cancellationPolicy';

/**
 * Ver la disponibilidad de un profesional y reservar un turno (ENG-54), con el
 * diseño del canvas.
 *
 * El paciente elige un horario, confirma y el turno queda en
 * `RESERVADO_SIN_PAGAR`. La confirmación es un paso aparte a propósito: un click
 * en la grilla no puede comprometer una consulta paga.
 *
 * El panel de revisión queda pegado al hacer scroll: mientras se recorren los
 * días hay que poder ver qué se está por reservar y cuánto sale.
 *
 * Los dos últimos pasos del stepper —Pago y Listo— son la pantalla de pago con
 * MercadoPago (ENG-63) y la confirmación, que llega cuando el webhook de ENG-64
 * pasa el turno a `CONFIRMADO`.
 */

type BookAppointmentProps = {
  professionalId: string;
  /** Turno a reprogramar (ENG-66). Sin esto, la pantalla reserva uno nuevo. */
  rescheduleId?: string;
};

type SelectedSlot = { date: string; startTime: string; durationMinutes: number };

/** En qué paso está la pantalla. Reservado ya salta al pago, que es lo que
 *  sigue: "Listo" se alcanza recién en la pantalla de confirmación. */
function pasoActual(hasSelection: boolean, booked: boolean): number {
  if (booked) return PASO_LISTO - 1;
  return hasSelection ? PASO_REVISION : PASO_HORARIO;
}

export function BookAppointment({ professionalId, rescheduleId }: BookAppointmentProps) {
  /** Página que eligió el paciente con las flechas o el selector. `null` =
   *  todavía no tocó nada, así que manda el salto al primer día con lugar. */
  const [pageElegida, setPageElegida] = useState<number | null>(null);
  /** Día abierto. `null` = el que elija la página por defecto. */
  const [diaAbierto, setDiaAbierto] = useState<string | null>(null);
  const [selected, setSelected] = useState<SelectedSlot | null>(null);
  const [booked, setBooked] = useState<Appointment | null>(null);

  // Todo el horizonte de una sola vez. Paginar en el cliente hace que las flechas
  // sean instantáneas y, sobre todo, permite saber en qué página está el primer
  // día con lugar antes de que el paciente la abra. El horizonte lo informa el
  // backend (ENG-229): hasta tenerlo, la disponibilidad espera.
  const config = usePublicConfig();
  const horizonDays = config?.booking.horizonDays;
  const { from, to } = useMemo(
    () => (horizonDays === undefined ? { from: '', to: '' } : horizonRange(horizonDays)),
    [horizonDays],
  );
  const availability = useAvailability(professionalId, from, to, horizonDays !== undefined);

  const todosLosDias = useMemo(() => availability.data?.days ?? [], [availability.data]);

  /**
   * Dónde abrir: la página del primer día con algo que reservar.
   *
   * Se DERIVA de los datos en vez de sincronizarse con un efecto. Un efecto que
   * llama a `setPage` renderiza dos veces —una con la página equivocada— y el
   * paciente llega a ver la página que no era. Además hay que acordarse de
   * apagarlo para no pisar la navegación del usuario, que es un estado más que
   * mantener. Derivar no tiene ninguno de los dos problemas.
   *
   * Sin días con lugar cae en 0: mostrar el principio y dejar que el paciente
   * recorra es mejor que abrir en una página arbitraria.
   */
  /**
   * Horarios libres por día, para que el calendario del mes pueda apagar los que
   * no tienen lugar. Se calcula una vez sobre los 60 días, no por celda.
   *
   * Va acá arriba y no junto al resto de los derivados porque abajo hay returns
   * tempranos —carga y error—, y un hook después de un `return` cambia el orden
   * de los hooks entre renders. React lo detecta y rompe la pantalla entera.
   */
  const libresPorFecha = useMemo(
    () =>
      Object.fromEntries(
        todosLosDias.map((d) => [d.date, d.slots.filter((s) => s.status === 'AVAILABLE').length]),
      ),
    [todosLosDias],
  );

  const paginaInicial = useMemo(() => {
    const i = firstAvailableIndex(todosLosDias);
    return i > 0 ? pageOfIndex(i) : 0;
  }, [todosLosDias]);

  // Lo que eligió el paciente gana; si no eligió nada todavía, el salto.
  const page = pageElegida ?? paginaInicial;
  const book = useBookAppointment();
  const reschedule = useRescheduleAppointment();
  const myAppointments = useMyAppointments();
  /** El turno que se está moviendo (ENG-66), o `null` si se reserva uno nuevo. */
  const rescheduling =
    rescheduleId !== undefined
      ? ((myAppointments.data ?? []).find(
          (a) => a.id === rescheduleId && a.professional?.id === professionalId,
        ) ?? null)
      : null;
  const mutation = rescheduleId !== undefined ? reschedule : book;

  const professional = availability.data?.professional;
  const price = professional?.consultationPrice ?? null;
  // La disponibilidad no trae la política: sale del perfil público, que casi
  // siempre ya está en caché porque el paciente llegó desde ahí.
  const policy = usePublicProfile(professionalId).data?.cancellationPolicy;

  /** Turnos ya reservados con ESTE profesional, que es lo que el paciente quiere
   *  ver acá. La lista completa es "Mis turnos" (ENG-55). */
  const withThisProfessional = (myAppointments.data ?? []).filter(
    (appointment) => appointment.professional?.id === professionalId,
  );

  function selectSlot(date: string, slot: AvailabilitySlot) {
    setBooked(null);
    mutation.reset();
    setSelected({
      date,
      startTime: slot.startTime,
      durationMinutes: slot.durationMinutes,
    });
  }

  function confirm() {
    if (!selected) return;

    if (rescheduleId !== undefined) {
      // Sin el turno resuelto no se puede reprogramar, y caer a `book` crearía
      // un segundo turno.
      if (!rescheduling) return;
      reschedule.mutate(
        { appointmentId: rescheduling.id, date: selected.date, startTime: selected.startTime },
        {
          onSuccess: (appointment) => {
            setBooked(appointment);
            setSelected(null);
          },
        },
      );
      return;
    }

    book.mutate(
      {
        professionalId,
        date: selected.date,
        startTime: selected.startTime,
      },
      {
        onSuccess: (appointment) => {
          setBooked(appointment);
          setSelected(null);
        },
      },
    );
  }

  if (availability.isPending) {
    return (
      <p role="status" aria-live="polite" className="text-muted">
        Cargando disponibilidad…
      </p>
    );
  }

  // Mientras no se sabe cuál es el turno a mover no se muestra el flujo de
  // reserva: confirmar ahí crearía un turno nuevo en vez de reprogramar.
  if (rescheduleId !== undefined && myAppointments.isPending) {
    return (
      <p role="status" aria-live="polite" className="text-muted">
        Cargando tu turno…
      </p>
    );
  }

  if (rescheduleId !== undefined && myAppointments.isError) {
    return (
      <div role="alert" className="text-danger">
        <p>{myAppointments.error.message}</p>
        <button
          type="button"
          onClick={() => void myAppointments.refetch()}
          className="mt-2 font-semibold underline"
        >
          Reintentar
        </button>
      </div>
    );
  }

  // Se pidió reprogramar un turno que no está en la lista: no es del paciente, es de
  // otro profesional, ya no existe, o la URL quedó vieja. Reservar uno nuevo en su lugar sería
  // sorprender al paciente con un segundo turno.
  if (rescheduleId !== undefined && myAppointments.isSuccess && !rescheduling) {
    return (
      <p role="alert" className="text-danger">
        No encontramos el turno que querés reprogramar.{' '}
        <Link to="/mis-turnos" className="font-semibold underline">
          Volver a mis turnos
        </Link>
      </p>
    );
  }

  if (availability.isError) {
    return (
      <p role="alert" className="text-danger">
        {availability.error.message}
      </p>
    );
  }

  const diasVisibles = daysOfPage(todosLosDias, page);
  const lastPage = lastPageFor(todosLosDias.length);
  const fechas = todosLosDias.map((d) => d.date);

  /**
   * Día abierto: el que eligió el paciente, o el primero de la página que tenga
   * un horario RESERVABLE.
   *
   * Se mira `AVAILABLE` y no "que tenga horarios": un día completo o ya pasado
   * tiene horarios y ninguno sirve, y abrirlo mostraba una fila entera en gris
   * como si el profesional no atendiera. Si en la página no hay ninguno libre se
   * cae al primero con horarios, que al menos explica por qué no hay lugar.
   */
  const conLugar = firstAvailableIndex(diasVisibles);
  const porDefecto =
    conLugar >= 0
      ? diasVisibles[conLugar].date
      : (diasVisibles.find((d) => d.slots.length > 0)?.date ?? null);
  const activeDate =
    diaAbierto !== null && diasVisibles.some((d) => d.date === diaAbierto)
      ? diaAbierto
      : porDefecto;

  /** Lleva la vista al día pedido: cambia de página si hace falta y lo abre.
   *  Una fecha fuera del horizonte se ignora — el input ya la acota, pero eso es
   *  una comodidad del navegador, no una garantía. */
  const irADia = (date: string) => {
    const i = indexOfDate(fechas, date);
    if (i < 0) return;
    setPageElegida(pageOfIndex(i));
    setDiaAbierto(date);
  };

  // El rótulo sale de los días que se están mostrando, no de recalcular fechas
  // con el reloj del navegador: los días los arma el backend en hora argentina, y
  // un paciente conectado desde otro huso vería un encabezado corrido un día
  // respecto de las tarjetas que tiene debajo.
  const primero = diasVisibles[0]?.date;
  const ultimo = diasVisibles[diasVisibles.length - 1]?.date;
  const rangeLabel = `${
    primero && ultimo ? formatRange(primero, ultimo) : 'Sin días para mostrar'
  }${availability.isFetching ? ' · actualizando…' : ''}`;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
      <div className="grid gap-5">
        <BookingStepper actual={pasoActual(selected !== null, booked !== null)} />

        <WeeklyAvailabilityCalendar
          days={diasVisibles}
          selected={selected}
          onSelect={selectSlot}
          rangeLabel={rangeLabel}
          activeDate={activeDate}
          onOpenDate={setDiaAbierto}
          // El horizonte arranca hoy en hora argentina, calculada al abrir la
          // pantalla (no se actualiza si queda abierta pasada la medianoche).
          today={fechas[0]}
          jumper={
            <DateJumper
              dates={fechas}
              libresPorFecha={libresPorFecha}
              activeDate={activeDate}
              onJump={irADia}
            />
          }
          onPreviousWeek={() => {
            setPageElegida(page - 1);
            setDiaAbierto(null);
          }}
          onNextWeek={() => {
            setPageElegida(page + 1);
            setDiaAbierto(null);
          }}
          canGoBack={page > 0}
          canGoForward={page < lastPage}
        />

        {page >= lastPage && horizonDays !== undefined && (
          <p className="text-xs text-muted">
            La agenda se publica hasta {horizonDays} días adelante.
          </p>
        )}

        {withThisProfessional.length > 0 && (
          <MyAppointmentsWithProfessional appointments={withThisProfessional} />
        )}
      </div>

      <PanelRevision
        professional={professional}
        price={price}
        policy={policy}
        rescheduling={rescheduling}
        selected={selected}
        booked={booked}
        isPending={mutation.isPending}
        errorMessage={mutation.isError ? mutation.error.message : undefined}
        onConfirm={confirm}
        onCancel={() => setSelected(null)}
      />
    </div>
  );
}

function PanelRevision({
  professional,
  price,
  policy,
  rescheduling,
  selected,
  booked,
  isPending,
  errorMessage,
  onConfirm,
  onCancel,
}: {
  professional: { firstName: string; lastName: string; currency: string } | undefined;
  price: number | null;
  policy: CancellationPolicy | undefined;
  rescheduling: Appointment | null;
  selected: SelectedSlot | null;
  booked: Appointment | null;
  isPending: boolean;
  errorMessage?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const config = usePublicConfig();
  const platformCurrency = config?.currency;
  const paidByProfessional = config?.commission.paidBy === 'PROFESIONAL';
  const currency = rescheduling?.currency ?? professional?.currency ?? platformCurrency ?? '';
  const fullName = professional ? `${professional.firstName} ${professional.lastName}` : '—';
  // Al reprogramar, el precio es el que quedó congelado en el turno, no el
  // vigente del profesional: no se vuelve a cobrar.
  const total = rescheduling ? rescheduling.price : price;
  // ENG-203: el turno que canceló el profesional también está pagado.
  const desdeCancelacion = rescheduling?.status === 'A_REPROGRAMAR';
  const pagado = rescheduling?.status === 'CONFIRMADO' || desdeCancelacion;
  const plazo = desdeCancelacion ? cuando(rescheduling?.reprogramDeadline) : null;
  // Recién reservado ya no hay horario elegido, pero el resumen sigue mostrando
  // el turno que quedó (ENG-199: antes volvía a "—").
  const turno = selected ?? booked;

  return (
    <aside className="overflow-hidden rounded-[14px] border border-line bg-white lg:sticky lg:top-24">
      <header className="border-b border-line-soft px-[22px] py-[18px]">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          Revisá la información
        </h2>
      </header>

      <dl className="grid gap-[11px] border-b border-line-soft px-[22px] py-[18px] text-sm font-medium text-ink">
        <Fila titulo="Profesional">{fullName}</Fila>
        {rescheduling && (
          <Fila titulo={desdeCancelacion ? 'Turno cancelado' : 'Turno actual'}>
            {formatDate(rescheduling.date)} · {rescheduling.startTime}
          </Fila>
        )}
        <Fila titulo="Duración">{turno ? `${turno.durationMinutes} min` : 'Elegí un horario'}</Fila>
        <Fila titulo="Fecha">{turno ? formatDate(turno.date) : '—'}</Fila>
        <Fila titulo="Hora">
          {turno ? <span className="font-bold text-brand-deep">{turno.startTime}</span> : '—'}
        </Fila>
        {/* ENG-212: la comisión la paga el profesional; el paciente paga el precio. */}
        {!rescheduling && paidByProfessional && <Fila titulo="Cargo de servicio">Sin cargo</Fila>}
      </dl>

      <div className="grid gap-3.5 px-[22px] py-[18px]">
        {/* El estado inicial no es un detalle que se pueda ocultar: el turno
            queda reservado pero sin pagar hasta que se pague (ENG-63). */}
        {desdeCancelacion ? (
          <p className="rounded-[10px] border border-brand/30 bg-surface-teal px-4 py-3 text-[13px] leading-[1.6] text-brand-deep">
            {rescheduling?.reprogramCause
              ? 'Esta consulta no se realizó'
              : `${fullName} canceló este turno`}
            : elegís el horario nuevo <strong className="font-bold">sin volver a pagar</strong>, con
            el mismo precio, y <strong className="font-bold">no cuenta</strong> como tu
            reprogramación.
            {plazo ? ` Tenés hasta el ${plazo}.` : ''}
          </p>
        ) : rescheduling ? (
          <p className="rounded-[10px] border border-brand/30 bg-surface-teal px-4 py-3 text-[13px] leading-[1.6] text-brand-deep">
            Es el <strong className="font-bold">mismo turno</strong> en otro horario:{' '}
            {pagado
              ? 'ya está pagado y no se vuelve a cobrar, con el mismo precio.'
              : `lo seguís pagando con el mismo plazo${
                  rescheduling.paymentDueAt
                    ? `: tenés hasta las ${horaAR(rescheduling.paymentDueAt)}`
                    : ''
                }.`}{' '}
            Un turno se puede reprogramar una sola vez.
          </p>
        ) : booked ? (
          // ENG-299: ya reservado, "lo pagás en el paso siguiente" no aplica.
          <p className="rounded-[10px] border border-brand/30 bg-surface-teal px-4 py-3 text-[13px] leading-[1.6] text-brand-deep">
            El turno quedó <strong className="font-bold">reservado sin pagar</strong>. Se confirma
            cuando lo pagás con MercadoPago.
          </p>
        ) : (
          <p className="rounded-[10px] border border-brand/30 bg-surface-teal px-4 py-3 text-[13px] leading-[1.6] text-brand-deep">
            El turno queda <strong className="font-bold">reservado sin pagar</strong>. Lo pagás en
            el paso siguiente, con MercadoPago.
          </p>
        )}

        <div className="flex items-baseline justify-between">
          <span className="text-[13px] font-semibold text-muted">Total</span>
          {/* Sin precio publicado no hay total que mostrar: una raya es más
              honesta que un $ 0, que se leería como una consulta gratis. */}
          <span className="text-[28px] font-bold text-brand-deep">
            {total === null ? '—' : formatPrice(total, currency)}
          </span>
        </div>

        {!rescheduling && price === null && (
          <p className="text-[13px] leading-[1.6] text-muted">
            El profesional todavía no publicó su precio de consulta, así que no se puede reservar.
          </p>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="rounded-[10px] border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
          >
            {errorMessage}
          </p>
        )}

        {booked ? (
          <>
            <p
              role="status"
              className="rounded-[10px] border border-brand/40 bg-surface-teal px-4 py-3 text-sm text-ink"
            >
              {rescheduling ? 'Movimos' : 'Reservamos'} tu turno para el {formatDate(booked.date)} a
              las {booked.startTime}.
            </p>
            {rescheduling && booked.status === 'CONFIRMADO' ? (
              <Link
                to="/mis-turnos"
                className="w-full rounded-[10px] bg-brand py-[15px] text-center text-[15px] font-bold text-ink-deep transition-colors hover:bg-brand-hover hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              >
                Ver mis turnos
              </Link>
            ) : (
              <Link
                to={`/turnos/${booked.id}/pago`}
                className="w-full rounded-[10px] bg-brand py-[15px] text-center text-[15px] font-bold text-ink-deep transition-colors hover:bg-brand-hover hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              >
                Pagar la consulta
              </Link>
            )}
          </>
        ) : (
          <>
            <h3 className="sr-only">Confirmar turno</h3>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isPending || total === null || selected === null}
              className="w-full rounded-[10px] bg-brand py-[15px] text-[15px] font-bold text-ink-deep transition-colors hover:bg-brand-hover hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {rescheduling
                ? isPending
                  ? 'Reprogramando…'
                  : 'Confirmar nuevo horario'
                : isPending
                  ? 'Reservando…'
                  : 'Confirmar reserva'}
            </button>
            {selected && (
              <button
                type="button"
                onClick={onCancel}
                disabled={isPending}
                className="text-[13px] font-semibold text-muted underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                Elegir otro horario
              </button>
            )}
          </>
        )}

        <PolicyNotice policy={policy} />
      </div>
    </aside>
  );
}

function Fila({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{titulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Confirma el criterio "el turno aparece en la lista del paciente" sin invadir
 *  la pantalla de "Mis turnos", que es ENG-55: solo los próximos y las últimas
 *  consultas, con un link a la lista entera. */
function MyAppointmentsWithProfessional({ appointments }: { appointments: Appointment[] }) {
  const { shown, hidden } = relevantWithProfessional(appointments);
  if (shown.length === 0 && hidden === 0) return null;

  return (
    <section
      aria-labelledby="mis-turnos-profesional"
      className="rounded-[14px] border border-line bg-white p-6"
    >
      <h2 id="mis-turnos-profesional" className="text-base font-bold text-brand-deep">
        Tus turnos con este profesional
      </h2>
      {shown.length > 0 ? (
        <ul className="mt-3 space-y-2 text-sm">
          {shown.map((appointment) => (
            <li
              key={appointment.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-2 last:border-0 last:pb-0"
            >
              <span className="text-ink">
                {formatDate(appointment.date)} · {appointment.startTime}
              </span>
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs text-muted">
                {statusLabel(appointment.status)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">No tenés turnos próximos con este profesional.</p>
      )}
      {hidden > 0 && (
        <Link
          to="/mis-turnos"
          className="mt-3 inline-flex text-sm font-semibold text-brand-hover hover:underline"
        >
          Ver todos en Mis turnos
        </Link>
      )}
    </section>
  );
}
