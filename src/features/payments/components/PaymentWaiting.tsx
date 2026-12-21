import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { formatPrice } from '../../appointments/lib/weeks';
import type { Appointment } from '../../appointments/types/appointment';
import { useNow } from '../../../shared/hooks/useNow';
import { usePaymentStatus } from '../hooks/usePayment';
import { paymentOutcomeOf } from '../lib/checkout';
import { escucharVueltas } from '../lib/checkoutTab';
import { formatRestante, restanteParaPagar } from '../lib/waiting';
import type { CheckoutResult } from '../types/payment';
import type { CheckoutNotice, PaymentMode } from './Checkout';

/** El texto que acompaña al QR (ENG-211). */
export const QR_INSTRUCTIONS =
  'Escaneá con la cámara o con la app de MercadoPago y pagá desde el celular. Esta pantalla se actualiza sola cuando se acredite.';

/**
 * La pestaña de MediConnect mientras el paciente paga en la de MercadoPago
 * (ENG-199).
 *
 * Pregunta el estado aunque esté en segundo plano y, si la pestaña de vuelta
 * avisa, pregunta en el momento. Con el turno `CONFIRMADO` pasa sola a "Listo".
 * Igual que `PaymentReturn`, **no confirma nada por su cuenta**: lo confirma el
 * webhook.
 *
 * Con `mode="qr"` (ENG-211, ADR-019 §6) muestra el mismo link de Checkout Pro
 * como QR para pagar desde el celular: mismo cobro, misma consulta de estado y
 * mismo webhook. El QR vence con la retención; vencida, ofrece generar otro o
 * pagar en esta computadora.
 */
export function PaymentWaiting({
  appointment,
  checkoutUrl,
  onReabrir,
  onPagarAca,
  onNoSalio,
  mode = 'tab',
  onRestart,
  onTerminado,
}: {
  appointment: Appointment;
  checkoutUrl: string;
  onReabrir: (url: string) => void;
  onPagarAca: (url: string) => void;
  onNoSalio: (aviso: CheckoutNotice) => void;
  /** Cómo se está pagando: en otra pestaña o escaneando el QR desde el celular. */
  mode?: PaymentMode;
  /** Pide un checkout nuevo (el QR venció): otro QR o pagar en esta computadora. */
  onRestart?: (mode: PaymentMode) => void;
  /**
   * ENG-303: el turno ya no se va a pagar (se liberó o se canceló mientras se
   * esperaba). Quien la contiene saca lo que habla del pago: el resumen y el paso.
   */
  onTerminado?: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const now = useNow(1_000);
  // Lo que contó la pestaña de vuelta. Sin noticias se espera como un éxito:
  // un `RECHAZADO` de un intento anterior no tiene que cortar esta espera.
  const [resultado, setResultado] = useState<CheckoutResult>('exito');

  const status = usePaymentStatus(appointment.id, true, resultado, true);
  const outcome = status.data ? paymentOutcomeOf(status.data, resultado) : null;
  const { refetch } = status;
  const terminado = outcome === 'SIN_TURNO' || outcome === 'TURNO_VENCIDO';
  useEffect(() => {
    if (terminado) onTerminado?.();
  }, [terminado, onTerminado]);

  useEffect(
    () =>
      escucharVueltas((vuelta) => {
        if (vuelta.appointmentId !== appointment.id) return;
        setResultado(vuelta.resultado);
        void refetch();
      }),
    [appointment.id, refetch],
  );

  useEffect(() => {
    if (outcome === 'CONFIRMADO') {
      void queryClient.invalidateQueries({ queryKey: ['appointments', 'me'] });
      navigate(`/turnos/${appointment.id}/confirmado`, { replace: true });
    } else if (outcome === 'RECHAZADO') {
      onNoSalio('RECHAZADO');
    } else if (resultado === 'fallo' && outcome === 'ESPERANDO') {
      onNoSalio('NO_COMPLETADO');
    }
  }, [outcome, resultado, appointment.id, navigate, queryClient, onNoSalio]);

  const restante = restanteParaPagar(appointment.createdAt, now);
  const qrExpired = mode === 'qr' && restante === 0;
  // Con el QR no hay vuelta a esta pestaña que diga si el rechazo es de este
  // intento o de uno anterior, y desde el celular se puede reintentar con otro
  // medio: se avisa y se sigue esperando, sin sacar el QR.
  const qrRejected =
    mode === 'qr' && status.data?.status === 'RECHAZADO' && outcome === 'ESPERANDO';

  // El polling se corta con estos dos resultados: si no se muestran acá, la
  // pantalla queda en "Esperando el pago" para siempre. Mismos textos que
  // `PaymentReturn`.
  if (outcome === 'SIN_TURNO' || outcome === 'TURNO_VENCIDO') {
    return (
      <section
        aria-labelledby="pago-sin-turno"
        className="grid gap-4 rounded-[14px] border border-line bg-white p-7 lg:p-9"
      >
        <h2 id="pago-sin-turno" className="font-display text-[26px] leading-[1.2] text-brand-deep">
          {outcome === 'SIN_TURNO'
            ? 'El pago se acreditó, pero el turno ya no estaba reservado.'
            : 'El turno se liberó porque no se pagó a tiempo.'}
        </h2>
        <p className="text-sm leading-[1.6] text-muted">
          {outcome === 'SIN_TURNO'
            ? 'El turno se canceló o se liberó mientras pagabas, así que no lo pudimos confirmar. Vamos a devolverte el pago. Si no lo ves en unos días, escribinos con el comprobante de MercadoPago.'
            : 'El horario volvió a estar disponible y no pudimos confirmarlo. Si llegaste a pagar, vamos a devolverte el pago; si no lo ves en unos días, escribinos con el comprobante de MercadoPago. Podés reservar otro horario cuando quieras.'}
        </p>
        <Link
          to="/mis-turnos"
          className="inline-flex w-fit items-center rounded-[9px] bg-brand-deep px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          Volver a mis turnos
        </Link>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="esperando-pago"
      aria-live="polite"
      className="grid gap-5 rounded-[14px] border border-night bg-night p-7 text-white lg:p-9"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 animate-pulse rounded-full bg-brand-bright motion-reduce:animate-none"
        />
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-bright">
          Esperando el pago
        </p>
      </div>

      {mode === 'qr' ? (
        <QrPayment
          checkoutUrl={checkoutUrl}
          amount={formatPrice(appointment.price, appointment.currency)}
          expired={qrExpired}
          rejected={qrRejected}
        />
      ) : (
        <div>
          <h2
            id="esperando-pago"
            className="font-display text-[30px] leading-[1.1] text-white lg:text-[38px]"
          >
            Completá el pago en la pestaña de MercadoPago.
          </h2>
          <p className="mt-4 max-w-[540px] text-[15px] leading-[1.7] text-on-night">
            Cuando MercadoPago nos avise que se acreditó{' '}
            <strong className="font-bold text-white">
              {formatPrice(appointment.price, appointment.currency)}
            </strong>
            , esta pantalla pasa sola a la confirmación. No hace falta que vuelvas a cargar nada.
          </p>
        </div>
      )}

      {restante !== null && (
        <p className="text-sm text-on-night-strong">
          {restante > 0 ? (
            <>
              Te quedan{' '}
              <strong className="font-bold tabular-nums text-white">
                {formatRestante(restante)}
              </strong>{' '}
              para pagar antes de que se libere el horario.
            </>
          ) : (
            'Se terminó el tiempo para pagar: si no llegaste, el horario se libera en breve.'
          )}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {mode === 'qr' ? (
          qrExpired || qrRejected ? (
            <>
              <button type="button" onClick={() => onRestart?.('qr')} className={PRIMARY_BUTTON}>
                Generar otro QR
              </button>
              <button type="button" onClick={() => onRestart?.('tab')} className={SECONDARY_BUTTON}>
                Pagar en esta computadora
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onPagarAca(checkoutUrl)}
              className={SECONDARY_BUTTON}
            >
              Pagar en esta computadora
            </button>
          )
        ) : (
          <>
            <button type="button" onClick={() => onReabrir(checkoutUrl)} className={PRIMARY_BUTTON}>
              Volver a abrir MercadoPago
            </button>
            <button
              type="button"
              onClick={() => onPagarAca(checkoutUrl)}
              className={SECONDARY_BUTTON}
            >
              Pagar en esta pestaña
            </button>
          </>
        )}
      </div>

      <Link
        to="/mis-turnos"
        className="justify-self-start text-[13px] font-semibold text-on-night-soft underline-offset-2 hover:text-white hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bright"
      >
        Pagar más tarde
      </Link>
    </section>
  );
}

const PRIMARY_BUTTON =
  'inline-flex items-center rounded-[9px] bg-brand px-5 py-3 text-sm font-bold text-ink-deep transition-colors hover:bg-brand-bright focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bright focus-visible:ring-offset-2 focus-visible:ring-offset-night';

const SECONDARY_BUTTON =
  'inline-flex items-center rounded-[9px] border border-white/25 px-5 py-3 text-sm font-bold text-white transition-colors hover:border-brand-bright focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bright focus-visible:ring-offset-2 focus-visible:ring-offset-night';

/**
 * El QR con el link de Checkout Pro y, para quien no lo puede escanear, el
 * mismo link para copiar. Vencido no se muestra: el link ya no cobra.
 */
function QrPayment({
  checkoutUrl,
  amount,
  expired,
  rejected,
}: {
  checkoutUrl: string;
  amount: string;
  expired: boolean;
  rejected: boolean;
}) {
  // Sin `navigator.clipboard` (HTTP, permisos) o si falla, se avisa: el link
  // queda abajo para seleccionarlo a mano.
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');

  function copyLink() {
    const clipboard = navigator.clipboard as Clipboard | undefined;
    if (!clipboard) {
      setCopy('failed');
      return;
    }
    clipboard.writeText(checkoutUrl).then(
      () => setCopy('copied'),
      () => setCopy('failed'),
    );
  }

  if (expired) {
    return (
      <div>
        <h2
          id="esperando-pago"
          className="font-display text-[30px] leading-[1.1] text-white lg:text-[38px]"
        >
          El QR venció.
        </h2>
        <p className="mt-4 max-w-[540px] text-[15px] leading-[1.7] text-on-night">
          Si ya pagaste desde el celular, esta pantalla se actualiza sola cuando se acredite. Si no,
          generá otro QR o pagá en esta computadora mientras el horario siga reservado.
        </p>
      </div>
    );
  }

  return (
    <>
      <div>
        <h2
          id="esperando-pago"
          className="font-display text-[30px] leading-[1.1] text-white lg:text-[38px]"
        >
          Escaneá el QR para pagar {amount}.
        </h2>
        <p className="mt-4 max-w-[540px] text-[15px] leading-[1.7] text-on-night">
          {QR_INSTRUCTIONS}
        </p>
        {rejected && (
          <p
            role="alert"
            className="mt-4 max-w-[540px] rounded-[10px] border border-white/20 bg-white/5 px-4 py-3 text-[13px] leading-[1.6] text-on-night-strong"
          >
            MercadoPago rechazó el último intento de pago. Podés reintentar desde el celular con
            otro medio, generar otro QR o pagar en esta computadora.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <div className="rounded-[12px] bg-white p-3">
          <QRCodeSVG
            value={checkoutUrl}
            size={208}
            level="M"
            marginSize={1}
            fgColor="#0b4f6c"
            bgColor="#ffffff"
            role="img"
            aria-label={`Código QR para pagar ${amount} con MercadoPago desde el celular`}
            data-qr-value={checkoutUrl}
          />
        </div>

        <div className="grid min-w-0 max-w-[300px] flex-1 gap-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-on-night-soft">
            ¿No lo podés escanear?
          </p>
          <p className="text-[13px] leading-[1.6] text-on-night">
            Copiá el link y abrilo en el celular.
          </p>
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex w-fit items-center rounded-[9px] border border-white/25 px-4 py-2 text-[13px] font-bold text-white transition-colors hover:border-brand-bright focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bright focus-visible:ring-offset-2 focus-visible:ring-offset-night"
          >
            Copiar el link
          </button>
          <p role="status" aria-live="polite" className="text-[12px] leading-[1.5] text-on-night">
            {copy === 'copied'
              ? 'Link copiado.'
              : copy === 'failed'
                ? 'No se pudo copiar el link. Seleccionalo y copialo a mano.'
                : ''}
          </p>
          <p className="select-all break-all font-mono text-[11px] leading-[1.5] text-on-night-faint">
            {checkoutUrl}
          </p>
        </div>
      </div>
    </>
  );
}
