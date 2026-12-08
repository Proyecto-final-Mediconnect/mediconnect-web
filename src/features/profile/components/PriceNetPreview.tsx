import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { formatMoney } from '../../../shared/lib/formatMoney';
import { getPricePreview } from '../api/getPricePreview';

/** Espera a que deje de tipear antes de preguntarle al backend. */
const DEBOUNCE_MS = 400;

/**
 * ENG-212: mientras el profesional fija su precio, cuánto le queda de cada
 * consulta después de la comisión de MediConnect (ADR-019 §2). El cálculo y los
 * porcentajes son del backend. El cargo de MercadoPago depende del plazo de
 * cobro que elija en su cuenta, así que no se estima: se aclara.
 */
export function PriceNetPreview({ price, currency }: { price: number | null; currency: string }) {
  const [debounced, setDebounced] = useState(price);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(price), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [price]);

  const valid = debounced !== null && Number.isFinite(debounced) && debounced > 0;
  const { data, isError } = useQuery({
    queryKey: ['price-preview', debounced],
    queryFn: () => getPricePreview(debounced as number),
    enabled: valid,
    staleTime: 5 * 60_000,
  });

  if (!valid) return null;
  if (isError) {
    return (
      <p className="text-[13px] text-muted">
        No pudimos calcular lo que te queda. Probá de nuevo en un rato.
      </p>
    );
  }
  if (!data) return null;

  const plata = (monto: number) => formatMoney(monto, currency, 2);
  return (
    <div
      aria-live="polite"
      className="grid gap-2 rounded-[10px] border border-line bg-white px-4 py-3 text-[13px] leading-[1.6]"
    >
      <p className="font-semibold text-ink">Lo que te queda de cada consulta</p>
      <dl className="grid gap-1 tabular-nums">
        <div className="flex justify-between gap-3">
          <dt className="text-muted">
            Primera consulta de un paciente ({data.firstConsultation.commissionPercent} % de
            comisión)
          </dt>
          <dd className="font-semibold text-brand-deep">
            {plata(data.firstConsultation.netBeforeMercadoPago)}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">
            Consultas siguientes ({data.followUp.commissionPercent} % de comisión)
          </dt>
          <dd className="font-semibold text-brand-deep">
            {plata(data.followUp.netBeforeMercadoPago)}
          </dd>
        </div>
      </dl>
      <p className="text-muted">
        El paciente paga {plata(data.price)}, sin cargos extra. A eso se le resta el cargo de
        MercadoPago, que depende del plazo de cobro que elijas en tu cuenta.
      </p>
    </div>
  );
}
