import { Link } from 'react-router-dom';
import { Button } from '../../../shared/ui/Button';
import { useReconciliationIssues } from '../hooks/useAdmin';
import { FIELD_LABELS, formatDateTime, formatIssueValue } from '../lib/reconciliation';

/**
 * Diferencias con MercadoPago (ENG-254): lo que encontró la conciliación diaria
 * entre lo que tenemos registrado de cada pago y lo que informa MercadoPago, y
 * sigue abierto. Una diferencia se cierra sola cuando los dos lados vuelven a
 * coincidir. No depende del período de la recaudación.
 */
export function ReconciliationIssues() {
  const diferencias = useReconciliationIssues();

  return (
    <section
      aria-labelledby="diferencias-mercadopago"
      aria-busy={diferencias.isFetching}
      className="overflow-hidden rounded-[14px] border border-line bg-white"
    >
      <header className="border-b border-line-soft px-5 py-4">
        <h2 id="diferencias-mercadopago" className="text-[15px] font-semibold text-brand-deep">
          Diferencias con MercadoPago
        </h2>
        <p className="mt-1 text-[13px] leading-[1.6] text-muted">
          Todos los días se compara cada pago con lo que informa MercadoPago. Acá quedan las
          diferencias que siguen abiertas.
        </p>
      </header>

      {diferencias.isPending ? (
        <div
          role="status"
          aria-label="Cargando las diferencias con MercadoPago"
          className="m-5 h-[96px] animate-pulse rounded-[10px] bg-line-soft"
        />
      ) : diferencias.isError ? (
        <div role="alert" className="grid justify-items-start gap-3 px-5 py-4">
          <p className="text-sm text-danger">{diferencias.error.message}</p>
          <Button variant="secondary" onClick={() => void diferencias.refetch()}>
            Reintentar
          </Button>
        </div>
      ) : diferencias.data.length === 0 ? (
        <p role="status" className="px-5 py-8 text-center text-sm text-muted">
          No hay diferencias con MercadoPago
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table
            aria-labelledby="diferencias-mercadopago"
            className="w-full min-w-[880px] whitespace-nowrap text-left text-sm"
          >
            <thead className="border-b border-line-soft text-[11px] uppercase tracking-[0.1em] text-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold">
                  Pago / turno
                </th>
                <th scope="col" className="px-5 py-3 font-semibold">
                  Profesional
                </th>
                <th scope="col" className="px-5 py-3 font-semibold">
                  Campo
                </th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">
                  Esperado
                </th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">
                  Real
                </th>
                <th scope="col" className="px-5 py-3 font-semibold">
                  Detectada
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft tabular-nums">
              {diferencias.data.map((d) => (
                <tr key={d.id}>
                  <td className="px-5 py-3">
                    <span className="block font-semibold text-ink">
                      {d.payment.mercadopagoPaymentId
                        ? `MP ${d.payment.mercadopagoPaymentId}`
                        : 'Sin id de MercadoPago'}
                      {d.payment.model === 'SPLIT' && (
                        <span className="ml-2 rounded-full bg-tag-warm px-2 py-0.5 text-[11px] font-semibold text-tag-warm-ink">
                          {/* ENG-303: «Split» era jerga de MercadoPago. */}
                          Cobro directo al profesional
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-muted">
                      Turno del {formatDateTime(d.appointment.scheduledAt)}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <Link
                      to={`/admin/profesionales/${d.professional.id}`}
                      className="font-semibold text-brand-deep hover:text-brand-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {d.professional.firstName} {d.professional.lastName}
                    </Link>
                  </td>
                  <td className="px-5 py-3 text-ink">{FIELD_LABELS[d.field] ?? d.field}</td>
                  <td className="px-5 py-3 text-right text-ink">
                    {formatIssueValue(d.field, d.expected)}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-danger">
                    {formatIssueValue(d.field, d.actual)}
                  </td>
                  <td className="px-5 py-3 text-muted">{formatDateTime(d.detectedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-line-soft px-5 py-3 text-xs text-muted">
            <span className="font-semibold">Esperado:</span> lo que tenemos registrado.{' '}
            <span className="font-semibold">Real:</span> lo que informa MercadoPago.
          </p>
        </div>
      )}
    </section>
  );
}
