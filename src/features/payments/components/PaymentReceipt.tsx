import { usePublicConfig } from '../../../shared/config/publicConfig';
import { chargeLines } from '../lib/checkout';
import { useState } from 'react';
import { cuando } from '../../appointments/lib/timeline';
import { formatPrice } from '../../appointments/lib/weeks';
import type { Appointment } from '../../appointments/types/appointment';
import { useDescargaPdf } from '../../../shared/lib/pdf/useDescargaPdf';
import { nombreDeArchivo } from '../../../shared/lib/pdf/hoja';
import { ExportPdfButton } from '../../../shared/ui/ExportPdfButton';
import { receiptPdf } from '../lib/receiptPdf';
import { paymentMethodLabel, receiptStatus, type ReceiptRefund } from '../lib/receipt';
import type { PaymentReceipt as Receipt } from '../types/payment';

/**
 * El comprobante del pago (ENG-199): importe, medio, cuándo se acreditó y el
 * número de operación de MercadoPago, que se puede copiar para un reclamo.
 *
 * Lo usan la confirmación de la reserva y el detalle del turno. Con el turno,
 * se puede descargar en PDF (`receiptPdf`).
 */
export function PaymentReceipt({
  receipt,
  confirmedAt,
  titulo = 'Comprobante',
  appointment,
  refund,
}: {
  receipt: Receipt;
  confirmedAt: string | null | undefined;
  titulo?: string;
  /** El turno pagado: sin él no hay datos para el PDF y no se ofrece. */
  appointment?: Appointment | null;
  /** ENG-288: la devolución del turno, si hubo. Cambia "Acreditado" por "Devuelto". */
  refund?: ReceiptRefund | null;
}) {
  const estado = receiptStatus(receipt.amount, refund);
  const fecha = cuando(confirmedAt);
  const pdf = useDescargaPdf();
  const commission = usePublicConfig()?.commission;

  return (
    <section
      aria-labelledby="comprobante"
      className="overflow-hidden rounded-[14px] border border-line bg-white"
    >
      <header className="flex items-center justify-between gap-3 border-b border-line-soft px-[22px] py-[18px]">
        <h2
          id="comprobante"
          className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted"
        >
          {titulo}
        </h2>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${ESTADO[estado.tone].pill}`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${ESTADO[estado.tone].dot}`}
          />
          {estado.label}
        </span>
      </header>
      <dl className="grid gap-[11px] px-[22px] py-[18px] text-sm font-medium text-ink">
        {/* ENG-212: el mismo desglose que en el checkout. */}
        {chargeLines(receipt.amount, 'Consulta', commission, 'Total pagado').map((linea) => (
          <Fila key={linea.label} titulo={linea.label}>
            <span className={linea.isTotal ? 'font-bold text-brand-deep' : undefined}>
              {linea.display ?? formatPrice(linea.amount, receipt.currency)}
            </span>
          </Fila>
        ))}
        <Fila titulo="Medio">{paymentMethodLabel(receipt.method)}</Fila>
        {fecha && <Fila titulo="Fecha">{fecha}</Fila>}
      </dl>
      {/* Al pie y en gris: no compite con el importe, pero está para un reclamo y
          coincide con el "Operación #…" del comprobante de MercadoPago. */}
      {receipt.operationId && <NumeroDeOperacion numero={receipt.operationId} />}
      {appointment && (
        <div className="border-t border-line-soft px-[22px] py-3">
          <ExportPdfButton
            onClick={() =>
              void pdf.descargar(() => ({
                doc: receiptPdf({ receipt, confirmedAt, appointment, commission }),
                archivo: `${nombreDeArchivo('comprobante mediconnect', appointment.date)}.pdf`,
              }))
            }
            generando={pdf.generando}
            error={pdf.error}
            label="Descargar comprobante"
          />
        </div>
      )}
    </section>
  );
}

/** Colores del estado: teal acreditado, gris devuelto, ámbar en curso. */
const ESTADO = {
  ok: { pill: 'bg-surface-teal text-brand-hover', dot: 'bg-brand' },
  neutral: { pill: 'bg-line-soft text-muted', dot: 'bg-muted-soft' },
  warm: { pill: 'bg-tag-warm text-tag-warm-ink', dot: 'bg-tag-warm-dot' },
} as const;

function NumeroDeOperacion({ numero }: { numero: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(numero);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sin permiso de portapapeles el número igual queda a la vista.
    }
  }

  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line-soft px-[22px] py-3 text-xs text-muted-soft">
      <span>
        N.º de operación de MercadoPago: <span className="tabular-nums">{numero}</span>
      </span>
      <button
        type="button"
        onClick={() => void copiar()}
        aria-label={`Copiar el número de operación ${numero}`}
        className="rounded-[6px] border border-line px-2 py-0.5 text-[11px] font-semibold text-brand-hover transition-colors hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        {copiado ? 'Copiado' : 'Copiar'}
      </button>
    </p>
  );
}

function Fila({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{titulo}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
