import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { counterpartOf, formatLongDate } from '../../appointments/lib/myAppointments';
import { formatPrice } from '../../appointments/lib/weeks';
import type { Appointment } from '../../appointments/types/appointment';
import { horaAR } from '../../appointments/lib/timeline';
import { useSession } from '../../auth/hooks/useSession';
import { usePaymentStatus, useStartCheckout } from '../hooks/usePayment';
import { usePublicConfig } from '../../../shared/config/publicConfig';
import { useMediaQuery } from '../../../shared/hooks/useMediaQuery';
import { amountLinesFor, PAYMENT_METHODS, payabilityOf, paymentOutcomeOf } from '../lib/checkout';
import { abrirPestanaDePago, marcarPagoEnPestana, olvidarPagoEnPestana } from '../lib/checkoutTab';
import { PaymentWaiting } from './PaymentWaiting';

/**
 * Checkout de un turno (ENG-63).
 *
 * "Pagar" pide al backend el link de Checkout Pro (`POST
 * /appointments/:id/payment`) y abre MercadoPago **en otra pestaña** (ENG-199):
 * esta se queda esperando la confirmación (`PaymentWaiting`). Si el navegador
 * bloquea la pestaña nueva, se paga en esta, como antes. **MediConnect no
 * pide datos de tarjeta** (ADR-013): se cargan del lado de MercadoPago, que es lo
 * que deja a MediConnect fuera del alcance de PCI. Por eso acá no hay ni va a
 * haber campos de tarjeta, solo el resumen y el botón que lleva afuera.
 *
 * "Pagar con QR desde el celular" (ENG-211, ADR-019 §6) pide el **mismo** link
 * sin abrir pestaña y lo muestra como QR en la espera: el paciente lo escanea y
 * paga en la app de MercadoPago; esta pantalla se entera por la consulta de
 * estado, como con la pestaña. Solo en pantallas de escritorio: ver
 * {@link HANDHELD_QUERY}.
 *
 * La vuelta la maneja `PaymentReturn`. Si el pago no salió, vuelve a montar este
 * componente con `aviso` para que el paciente reintente.
 */

/** Por qué se vuelve a ofrecer el pago después de un intento. */
export type CheckoutNotice = 'RECHAZADO' | 'NO_COMPLETADO';

const AVISOS: Record<CheckoutNotice, string> = {
  RECHAZADO:
    'MercadoPago rechazó el pago. Tu turno sigue reservado: podés intentar de nuevo con otro medio.',
  NO_COMPLETADO:
    'El pago no se completó. Tu turno sigue reservado: podés intentar de nuevo cuando quieras.',
};

/** Dónde se paga: en otra pestaña de esta computadora o escaneando un QR con el celular. */
export type PaymentMode = 'tab' | 'qr';

/**
 * Celular o tablet: angosto o con puntero táctil. Ahí no se ofrece el QR, porque
 * no tiene sentido escanear la propia pantalla y el checkout ya abre la app de
 * MercadoPago del dispositivo. Al revés (ocultar en lo táctil, no mostrar en lo
 * ancho) para que sin `matchMedia` se ofrezca, como en una PC.
 */
export const HANDHELD_QUERY = '(max-width: 767px), (pointer: coarse)';

/** Sale de la SPA: el checkout es una página de MercadoPago, no una ruta nuestra. */
function irA(url: string) {
  window.location.assign(url);
}

function reabrir(url: string) {
  window.open(url, '_blank');
}

export function Checkout({
  appointment,
  aviso: avisoInicial,
  redirigir = irA,
  abrirPestana = abrirPestanaDePago,
}: {
  appointment: Appointment;
  aviso?: CheckoutNotice;
  /** Inyectable para los tests, que no pueden navegar fuera de jsdom. */
  redirigir?: (url: string) => void;
  /** Inyectable para los tests: abre la pestaña de MercadoPago. */
  abrirPestana?: () => Window | null;
}) {
  const { user } = useSession();
  const checkout = useStartCheckout();
  // El link de la pestaña de MercadoPago abierta: con él, se espera el pago.
  const [esperando, setEsperando] = useState<{ url: string; mode: PaymentMode } | null>(null);
  // Con qué se intentó por última vez: decide los textos de los botones al reintentar.
  const [lastMode, setLastMode] = useState<PaymentMode>('tab');
  // Si ya se mostró un QR: sin uno, reintentar no es "generar otro".
  const [qrShown, setQrShown] = useState(false);
  const [aviso, setAviso] = useState<CheckoutNotice | undefined>(avisoInicial);
  const qrAvailable = !useMediaQuery(HANDHELD_QUERY);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Al entrar, o al recargar con F5, el turno puede estar pago aunque la lista
  // de turnos diga que no: el aviso de MercadoPago pudo no llegar (pasó con un
  // pago con QR desde la app). Consultar el estado hace que el backend le
  // pregunte a MercadoPago, y si ya se acreditó no se ofrece pagar de nuevo.
  const previo = usePaymentStatus(appointment.id, false);
  const yaPago = previo.data ? paymentOutcomeOf(previo.data) === 'CONFIRMADO' : false;
  useEffect(() => {
    if (!yaPago) return;
    void queryClient.invalidateQueries({ queryKey: ['appointments', 'me'] });
    navigate(`/turnos/${appointment.id}/confirmado`, { replace: true });
  }, [yaPago, appointment.id, navigate, queryClient]);
  // Con el link en mano el navegador ya se está yendo: el botón no vuelve a
  // habilitarse, para que no se pida otro checkout en el medio.
  const yendo = checkout.isPending || (checkout.isSuccess && esperando === null);

  const noSalio = useCallback(
    (motivo: CheckoutNotice) => {
      setEsperando(null);
      setAviso(motivo);
      checkout.reset();
    },
    [checkout],
  );

  // Salvo que el paciente vuelva con "atrás". Chrome y Safari restauran la
  // página del bfcache con el estado de React tal cual, así que el botón se
  // quedaba trabado en "Te llevamos a MercadoPago…" hasta recargar. Pedir el
  // link de nuevo es seguro: el backend es idempotente y no genera un segundo
  // cobro.
  useEffect(() => {
    function alVolver(event: PageTransitionEvent) {
      if (event.persisted) checkout.reset();
    }
    window.addEventListener('pageshow', alVolver);
    return () => window.removeEventListener('pageshow', alVolver);
  }, [checkout]);

  function pagar() {
    // En el mismo click, o el navegador la bloquea como popup.
    const pestana = abrirPestana();
    setAviso(undefined);
    setLastMode('tab');
    checkout.mutate(appointment.id, {
      onSuccess: (link) => {
        if (pestana && !pestana.closed) {
          marcarPagoEnPestana(appointment.id);
          pestana.location.href = link.checkoutUrl;
          setEsperando({ url: link.checkoutUrl, mode: 'tab' });
        } else {
          redirigir(link.checkoutUrl);
        }
      },
      onError: () => pestana?.close(),
    });
  }

  /** Mismo link que `pagar`, sin abrir pestaña: se muestra como QR. */
  function payWithQr() {
    setAviso(undefined);
    setLastMode('qr');
    checkout.mutate(appointment.id, {
      onSuccess: (link) => {
        setQrShown(true);
        setEsperando({ url: link.checkoutUrl, mode: 'qr' });
      },
    });
  }

  /** El QR venció: se pide otro checkout, sea para otro QR o para pagar acá. */
  function restart(mode: PaymentMode) {
    setEsperando(null);
    checkout.reset();
    if (mode === 'qr') payWithQr();
    else pagar();
  }

  const reintento = Boolean(aviso || checkout.isError);
  const profesional = counterpartOf(appointment, user?.id ?? null);
  const lineas = amountLinesFor(appointment, usePublicConfig()?.commission);
  const pagable = payabilityOf(appointment);

  if (pagable.kind !== 'PAYABLE') {
    // ENG-295: una reserva vencida se puede volver a pedir con el mismo profesional.
    const reservarDeNuevo =
      appointment.status === 'LIBERADO' && appointment.professional
        ? appointment.professional
        : null;
    return (
      <div className="max-w-[620px] rounded-[14px] border border-line bg-white p-7">
        <h2 className="font-display text-[26px] leading-[1.2] text-brand-deep">
          {pagable.kind === 'ALREADY_PAID'
            ? 'Este turno ya está confirmado.'
            : reservarDeNuevo
              ? 'Tu reserva venció.'
              : 'Este turno no se puede pagar.'}
        </h2>
        <p className="mt-2.5 text-sm leading-[1.6] text-muted">
          {pagable.kind === 'ALREADY_PAID'
            ? 'El pago ya se acreditó. No hace falta que hagas nada más.'
            : pagable.reason}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {reservarDeNuevo && (
            <Link
              to={`/profesionales/${reservarDeNuevo.id}/turnos`}
              className="inline-flex items-center rounded-[9px] bg-brand-deep px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              Reservar de nuevo con {reservarDeNuevo.firstName}
            </Link>
          )}
          <Link
            to="/mis-turnos"
            className={
              reservarDeNuevo
                ? 'inline-flex items-center rounded-[9px] border border-line px-5 py-3 text-sm font-bold text-brand-deep transition-colors hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2'
                : 'inline-flex items-center rounded-[9px] bg-brand-deep px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2'
            }
          >
            Volver a mis turnos
          </Link>
        </div>
      </div>
    );
  }

  if (esperando) {
    return (
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
        <PaymentWaiting
          appointment={appointment}
          checkoutUrl={esperando.url}
          mode={esperando.mode}
          onRestart={restart}
          onReabrir={reabrir}
          onPagarAca={(url) => {
            // Se paga en esta pestaña: no queda otra de MediConnect esperando, así
            // que al volver no tiene que decir "ya podés cerrar esta pestaña".
            olvidarPagoEnPestana(appointment.id);
            redirigir(url);
          }}
          onNoSalio={noSalio}
        />
        <ResumenDelTurno appointment={appointment} profesional={profesional} />
      </div>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
      <div className="grid gap-5">
        <section
          aria-labelledby="medio-pago"
          className="overflow-hidden rounded-[14px] border border-line bg-white"
        >
          <header className="border-b border-line-soft px-[22px] py-[18px]">
            <h2
              id="medio-pago"
              className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted"
            >
              Cómo vas a pagar
            </h2>
          </header>

          <div className="px-[22px] py-[22px]">
            <p className="font-display text-[26px] leading-[1.2] text-brand-deep">
              Con MercadoPago
            </p>
            <p className="mt-2.5 max-w-[520px] text-sm leading-[1.7] text-muted">
              Abrimos MercadoPago en otra pestaña para que completes el pago; esta se queda
              esperando y te muestra la confirmación apenas se acredita.{' '}
              <strong className="font-bold text-brand-deep">
                Los datos de tu tarjeta no pasan por MediConnect
              </strong>
              : se cargan del lado de MercadoPago y nosotros nunca los vemos ni los guardamos.
              {qrAvailable &&
                ' Si preferís pagar desde la app de MercadoPago del celular, elegí pagar con QR y escanealo.'}
            </p>

            <ul className="mt-5 flex flex-wrap gap-2">
              {PAYMENT_METHODS.map((metodo) => (
                <li
                  key={metodo}
                  className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-[12px] font-semibold text-muted"
                >
                  {metodo}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          aria-labelledby="resumen-turno"
          className="overflow-hidden rounded-[14px] border border-line bg-white"
        >
          <header className="border-b border-line-soft px-[22px] py-[18px]">
            <h2
              id="resumen-turno"
              className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted"
            >
              Qué estás pagando
            </h2>
          </header>

          <dl className="grid gap-[11px] px-[22px] py-[18px] text-sm font-medium text-ink">
            <Fila titulo="Profesional">
              {profesional ? `${profesional.firstName} ${profesional.lastName}` : 'No disponible'}
            </Fila>
            <Fila titulo="Fecha">{formatLongDate(appointment.date)}</Fila>
            <Fila titulo="Hora">
              <span className="font-bold text-brand-deep">{appointment.startTime}</span>
            </Fila>
            <Fila titulo="Duración">{appointment.durationMinutes} min</Fila>
            <Fila titulo="Modalidad">Videoconsulta</Fila>
          </dl>
        </section>
      </div>

      <aside className="overflow-hidden rounded-[14px] border border-line bg-white lg:sticky lg:top-24">
        <header className="border-b border-line-soft px-[22px] py-[18px]">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
            Detalle del importe
          </h2>
        </header>

        <dl className="grid gap-3 px-[22px] py-[18px]">
          {lineas.map((linea) => (
            <div
              key={linea.label}
              className={`flex items-baseline justify-between gap-3 ${
                linea.isTotal ? 'border-t border-line-soft pt-3.5' : ''
              }`}
            >
              <dt
                className={
                  linea.isTotal ? 'text-[13px] font-semibold text-muted' : 'text-[13px] text-muted'
                }
              >
                {linea.label}
              </dt>
              <dd
                className={
                  linea.isTotal
                    ? 'text-[28px] font-bold text-brand-deep'
                    : 'text-sm font-semibold text-ink'
                }
              >
                {linea.display ?? formatPrice(linea.amount, appointment.currency)}
              </dd>
            </div>
          ))}
        </dl>

        <div className="grid gap-3.5 border-t border-line-soft px-[22px] py-[18px]">
          {checkout.isError ? (
            <p
              role="alert"
              className="rounded-[10px] border border-danger/30 bg-danger/5 px-4 py-3 text-[13px] leading-[1.6] text-danger"
            >
              {checkout.error.message}
            </p>
          ) : aviso && !yendo ? (
            <p
              role="alert"
              className="rounded-[10px] border border-danger/30 bg-danger/5 px-4 py-3 text-[13px] leading-[1.6] text-danger"
            >
              {AVISOS[aviso]}
            </p>
          ) : null}

          <button
            type="button"
            onClick={pagar}
            disabled={yendo}
            className="w-full rounded-[10px] bg-brand py-[15px] text-[15px] font-bold text-ink-deep transition-colors hover:bg-brand-hover hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {yendo && lastMode === 'tab'
              ? 'Abriendo MercadoPago…'
              : reintento
                ? lastMode === 'qr'
                  ? 'Pagar en esta computadora'
                  : 'Reintentar el pago'
                : `Pagar ${formatPrice(appointment.price, appointment.currency)}`}
          </button>

          {qrAvailable && (
            <button
              type="button"
              onClick={payWithQr}
              disabled={yendo}
              className="w-full rounded-[10px] border border-line bg-white py-[13px] text-[14px] font-bold text-brand-deep transition-colors hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {yendo && lastMode === 'qr'
                ? 'Generando el QR…'
                : reintento && lastMode === 'qr'
                  ? qrShown
                    ? 'Generar otro QR'
                    : 'Reintentar con QR'
                  : 'Pagar con QR desde el celular'}
            </button>
          )}

          <Link
            to="/mis-turnos"
            className="text-center text-[13px] font-semibold text-muted underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Pagar más tarde
          </Link>

          <p className="text-xs leading-[1.6] text-muted-soft">
            {appointment.paymentDueAt ? (
              <>
                Tenés hasta las{' '}
                <strong className="font-semibold">{horaAR(appointment.paymentDueAt)}</strong> para
                pagarlo
              </>
            ) : (
              'Tenés un plazo corto para pagarlo'
            )}
            : después el horario se libera y vuelve a estar disponible para otra persona. Vas a
            poder cancelarlo desde “Mis turnos”. El reembolso lo define cada profesional.
          </p>
        </div>
      </aside>
    </div>
  );
}

/** El turno que se está pagando, al costado de la espera. */
function ResumenDelTurno({
  appointment,
  profesional,
}: {
  appointment: Appointment;
  profesional: ReturnType<typeof counterpartOf>;
}) {
  return (
    <aside className="overflow-hidden rounded-[14px] border border-line bg-white lg:sticky lg:top-24">
      <header className="border-b border-line-soft px-[22px] py-[18px]">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          Qué estás pagando
        </h2>
      </header>
      <dl className="grid gap-[11px] px-[22px] py-[18px] text-sm font-medium text-ink">
        <Fila titulo="Profesional">
          {profesional ? `${profesional.firstName} ${profesional.lastName}` : 'No disponible'}
        </Fila>
        <Fila titulo="Fecha">{formatLongDate(appointment.date)}</Fila>
        <Fila titulo="Hora">
          <span className="font-bold text-brand-deep">{appointment.startTime}</span>
        </Fila>
        <Fila titulo="Total">
          <span className="font-bold text-brand-deep">
            {formatPrice(appointment.price, appointment.currency)}
          </span>
        </Fila>
      </dl>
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
