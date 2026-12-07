import { formatMoney } from '../../../shared/lib/formatMoney';
import type { AppointmentEarnings } from '../types/appointment';

/**
 * ENG-212 (ADR-019 §2 y §7): cuánto le queda al profesional de este turno.
 *
 * Todos los números vienen calculados del backend (`earnings` del turno), con el
 * mismo cálculo que guarda la conciliación: acá solo se muestran. El costo de
 * MercadoPago se conoce recién cuando acredita el pago; antes no se estima.
 */
export function EarningsBreakdown({
  price,
  currency,
  earnings,
}: {
  price: number;
  currency: string;
  earnings: AppointmentEarnings;
}) {
  const plata = (monto: number) => formatMoney(monto, currency, 2);
  const tipo = earnings.isFirstConsultation ? 'primera consulta' : 'consulta siguiente';

  return (
    <section
      aria-labelledby="lo-que-te-queda"
      className="grid gap-3 rounded-[12px] border border-line bg-white px-5 py-4 text-sm"
    >
      <h3
        id="lo-que-te-queda"
        className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted"
      >
        Lo que te queda
      </h3>
      <dl className="grid gap-2 tabular-nums">
        <Linea titulo="Precio de la consulta">{plata(price)}</Linea>
        <Linea titulo={`Comisión de MediConnect (${earnings.commissionPercent} %, ${tipo})`}>
          − {plata(earnings.commission)}
        </Linea>
        <Linea titulo="Costo de MercadoPago">
          {earnings.mercadopagoFee === null
            ? 'Se informa al acreditarse el pago'
            : `− ${plata(earnings.mercadopagoFee)}`}
        </Linea>
        {earnings.debtRecovered > 0 && (
          <Linea titulo="Saldo pendiente descontado">− {plata(earnings.debtRecovered)}</Linea>
        )}
        <div className="flex items-baseline justify-between gap-3 border-t border-line-soft pt-2.5">
          <dt className="font-semibold text-ink">
            {earnings.net === null ? 'Te queda, antes del costo de MercadoPago' : 'Te queda'}
          </dt>
          <dd className="text-[17px] font-bold text-brand-deep">
            {plata(earnings.net ?? earnings.netBeforeMercadoPago)}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function Linea({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{titulo}</dt>
      <dd className="text-right text-ink">{children}</dd>
    </div>
  );
}
