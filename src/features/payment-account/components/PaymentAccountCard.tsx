import { useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePublicConfig } from '../../../shared/config/publicConfig';
import { Button } from '../../../shared/ui/Button';
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog';
import {
  useMyPaymentAccount,
  useStartPaymentAccountLink,
  useUnlinkPaymentAccount,
} from '../hooks/usePaymentAccount';
import type { LinkOutcome, PaymentAccountView } from '../types';

const RESULTADOS: Record<LinkOutcome, { texto: string; ok: boolean }> = {
  ok: { texto: 'Listo: tu cuenta de MercadoPago quedó vinculada.', ok: true },
  cancelado: { texto: 'Cancelaste la vinculación en MercadoPago.', ok: false },
  vencido: { texto: 'El pedido de vinculación venció. Volvé a intentarlo.', ok: false },
  'en-uso': {
    texto: 'Esa cuenta de MercadoPago ya está vinculada a otro profesional.',
    ok: false,
  },
  'turnos-pendientes': {
    texto:
      'No cambiamos la cuenta: tenés turnos pagados con la actual que todavía se pueden cancelar, y sus reembolsos salen de ella.',
    ok: false,
  },
  error: { texto: 'MercadoPago no confirmó la vinculación. Volvé a intentarlo.', ok: false },
};

const ESTADOS = {
  VINCULADA: { chip: 'Vinculada', tono: 'bg-surface-teal text-brand-hover' },
  REVOCADA: { chip: 'Sin permiso', tono: 'bg-tag-warm text-tag-warm-ink' },
  ERROR: { chip: 'Con problemas', tono: 'bg-tag-warm text-tag-warm-ink' },
  SIN_VINCULAR: { chip: 'Sin vincular', tono: 'bg-line-soft text-muted' },
} as const;

/**
 * Cuenta de cobro del profesional (ENG-209, ADR-019 punto 3).
 *
 * El profesional vincula su cuenta de MercadoPago por OAuth: el pago del turno
 * le llega directo y MediConnect descuenta su comisión en la misma operación.
 * Al vincular acepta los términos de cobro. Vuelve de MercadoPago a esta misma
 * pantalla con `?vinculacion=` y se muestra el resultado.
 */

const FECHA_VINCULADA = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function PaymentAccountCard() {
  const cuenta = useMyPaymentAccount();
  const vincular = useStartPaymentAccountLink();
  const desvincular = useUnlinkPaymentAccount();
  const [params, setParams] = useSearchParams();
  const [acepta, setAcepta] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  // Los porcentajes salen de `platform_settings` (vía /config): el texto que
  // acepta el profesional no puede decir otros.
  const comision = usePublicConfig()?.commission;

  const resultado = RESULTADOS[params.get('vinculacion') as LinkOutcome] ?? null;
  const view = cuenta.data;
  const pendientes = view?.upcomingSplitAppointments ?? 0;
  // ENG-261: con turnos pagados con split por venir, el backend no deja
  // desvincular ni cambiar la cuenta. Una revocada sí: con ella no se devuelve nada.
  const bloqueada = pendientes > 0 && (view?.status === 'VINCULADA' || view?.status === 'ERROR');
  const bloqueoId = useId();
  // Un cuerpo sin `status` no es una cuenta: no se muestra nada inventado.
  if (cuenta.isPending || (view && !('status' in view))) return null;

  function cerrarResultado() {
    const next = new URLSearchParams(params);
    next.delete('vinculacion');
    setParams(next, { replace: true });
  }

  return (
    <section
      aria-label="Cuenta de cobro"
      className="grid gap-3 rounded-[14px] border border-line bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          Cuenta de cobro
        </h2>
        {view && (
          <span
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${ESTADOS[view.status].tono}`}
          >
            {ESTADOS[view.status].chip}
          </span>
        )}
      </div>

      {resultado && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-[10px] px-3 py-2 text-sm ${
            resultado.ok ? 'bg-surface-teal text-brand-hover' : 'bg-tag-warm text-tag-warm-ink'
          }`}
        >
          <span>{resultado.texto}</span>
          <button
            type="button"
            onClick={cerrarResultado}
            aria-label="Cerrar aviso"
            className="font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            ×
          </button>
        </div>
      )}

      {cuenta.isError && <p className="text-sm text-muted">{cuenta.error.message}</p>}

      {view && <Detalle view={view} />}

      {view?.available && (
        <div className="grid gap-3">
          {view.status !== 'VINCULADA' && (
            <label className="flex items-start gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={acepta}
                onChange={(e) => setAcepta(e.target.checked)}
                className="mt-0.5 size-[18px] shrink-0 accent-brand"
              />
              <span>
                Acepto los términos de cobro: MediConnect descuenta su comisión de cada pago
                {comision &&
                  ` (${porcentaje(comision.firstConsultationPercent)} en la primera consulta de cada paciente y ${porcentaje(comision.followUpPercent)} en las siguientes)`}
                , y las deudas por reembolsos se descuentan de mis próximos cobros.
              </span>
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => vincular.mutate()}
              disabled={
                vincular.isPending ||
                (view.status !== 'VINCULADA' && !acepta) ||
                (view.status === 'VINCULADA' && bloqueada)
              }
              variant={view.status === 'VINCULADA' ? 'secondary' : 'primary'}
            >
              {vincular.isPending
                ? 'Abriendo MercadoPago…'
                : view.status === 'VINCULADA'
                  ? 'Cambiar de cuenta'
                  : view.status === 'SIN_VINCULAR'
                    ? 'Vincular MercadoPago'
                    : 'Volver a vincular'}
            </Button>
            {view.status !== 'SIN_VINCULAR' && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirmando(true)}
                disabled={bloqueada}
                aria-describedby={bloqueada ? bloqueoId : undefined}
              >
                Desvincular
              </Button>
            )}
          </div>
          {bloqueada && (
            <p id={bloqueoId} className="text-sm text-muted">
              {pendientes === 1
                ? 'Tenés 1 turno pagado que todavía se puede cancelar.'
                : `Tenés ${pendientes} turnos pagados que todavía se pueden cancelar.`}{' '}
              Hasta que pasen o se cancelen no podés desvincular ni cambiar la cuenta: si se
              cancelan, el reembolso al paciente sale de ella.
            </p>
          )}
          {vincular.isError && (
            <p role="alert" className="text-sm text-tag-warm-ink">
              {vincular.error.message}
            </p>
          )}
          {desvincular.isError && (
            <p role="alert" className="text-sm text-tag-warm-ink">
              {desvincular.error.message}
            </p>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmando}
        titulo="¿Desvincular tu cuenta de MercadoPago?"
        confirmar="Desvincular"
        destructivo
        pendiente={desvincular.isPending}
        onConfirm={() => desvincular.mutate(undefined, { onSettled: () => setConfirmando(false) })}
        onCancel={() => setConfirmando(false)}
      >
        <p>
          Mientras no vincules otra cuenta, tus pacientes no van a poder pagar turnos nuevos. Los
          turnos ya pagados no cambian.
        </p>
      </ConfirmDialog>
    </section>
  );
}

function Detalle({ view }: { view: PaymentAccountView }) {
  if (!view.available && view.status === 'SIN_VINCULAR') {
    return (
      <p className="text-sm text-muted">
        La vinculación con MercadoPago todavía no está habilitada. Te avisamos cuando puedas
        hacerlo.
      </p>
    );
  }
  switch (view.status) {
    case 'SIN_VINCULAR':
      return (
        <p className="text-sm text-ink">
          Vinculá tu cuenta de MercadoPago para que el pago de tus turnos te llegue directo. Vas a
          entrar a MercadoPago con tu usuario y autorizar a MediConnect a cobrar en tu nombre.
        </p>
      );
    case 'VINCULADA':
      return (
        <p className="text-sm text-ink">
          {view.holderName || view.holderEmail ? (
            <>
              Cobrás en la cuenta de MercadoPago de{' '}
              <strong>{view.holderName ?? view.holderEmail}</strong>
              {view.holderName && view.holderEmail && <> ({view.holderEmail})</>}
            </>
          ) : (
            // Vinculada antes de que se guardara el titular: se completa en la
            // próxima renovación del token.
            <>
              Cobrás en la cuenta de MercadoPago <strong>N.º {view.mpUserId}</strong>
            </>
          )}
          {view.linkedAt && (
            // ENG-299: como el resto de Mis cobros, "14 de diciembre de 2026".
            <>, vinculada el {FECHA_VINCULADA.format(new Date(view.linkedAt))}</>
          )}
          .{view.liveMode === false && ' Es una cuenta de prueba: los cobros no son reales.'}
        </p>
      );
    case 'REVOCADA':
      return (
        <p className="text-sm text-ink">
          MercadoPago ya no nos deja cobrar en tu cuenta (se quitó el permiso). Volvé a vincularla
          para seguir recibiendo pagos.
        </p>
      );
    case 'ERROR':
      return (
        <p className="text-sm text-ink">
          No pudimos renovar el acceso a tu cuenta de MercadoPago. Lo reintentamos solos; si sigue
          así, volvé a vincularla.
        </p>
      );
  }
}

function porcentaje(valor: number): string {
  return `${valor.toLocaleString('es-AR', { maximumFractionDigits: 2 })} %`;
}
