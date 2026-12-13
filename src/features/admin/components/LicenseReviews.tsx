import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { cuando } from '../../appointments/lib/timeline';
import { jurisdictionLabel } from '../../../shared/lib/licenseJurisdictions';
import type { LicenseReviewItem } from '../api/adminApi';
import { useDismissLicenseReview, useLicenseReviews } from '../hooks/useAdmin';
import { REGISTRO_PUBLICO_URL } from '../lib/refeps';

const QUE_PASO: Record<LicenseReviewItem['check']['mismatches'][number], string> = {
  MATRICULA: 'ya no figura una matrícula con ese número',
  JURISDICCION: 'la matrícula figura en otra jurisdicción',
  NO_HABILITADA: 'la matrícula ya no figura como habilitada',
  ESTADO_DESCONOCIDO: 'la matrícula tiene un estado que no sabemos leer',
  APELLIDO: 'el apellido es otro',
};

/** Va arriba de la cola de pendientes: sin tope, la taparía. */
const VISIBLES = 5;

function motivo(item: LicenseReviewItem): string {
  if (item.check.outcome === 'NO_FIGURA') return 'Ya no figura en el REFEPS.';
  // El backend puede sumar diferencias que esta versión todavía no conoce.
  const que = item.check.mismatches
    .map((m) => QUE_PASO[m])
    .filter(Boolean)
    .join('; ');
  return `En el REFEPS ${que || 'algo cambió'}.`;
}

/**
 * Matrículas a revisar (ENG-245, ADR-021): profesionales validados sobre los que,
 * al volver a consultar, el REFEPS cambió lo que informa. **No se suspende
 * solo**: el administrador mira el detalle y decide si suspender o dejarlo como
 * está ("Ya lo revisé").
 *
 * Sin nada para revisar no se dibuja.
 */
export function LicenseReviews() {
  const reviews = useLicenseReviews();
  const [todas, setTodas] = useState(false);
  const [aviso, setAviso] = useState('');
  const titulo = useRef<HTMLHeadingElement>(null);
  const items = Array.isArray(reviews.data) ? reviews.data : [];

  // La fila desaparece: se anuncia y el foco no queda en `body`.
  const revisada = (item: LicenseReviewItem) => {
    setAviso(`Marcaste como revisada la matrícula de ${item.firstName} ${item.lastName}.`);
    if (items.length > 1) titulo.current?.focus();
    else document.getElementById('panel-matriculas')?.focus();
  };

  return (
    <>
      <div aria-live="polite" className="sr-only">
        {aviso}
      </div>

      {reviews.isError && (
        <div
          role="alert"
          className="rounded-[14px] border border-danger/30 bg-danger/5 px-5 py-4 text-sm text-danger"
        >
          <p>{reviews.error.message}</p>
          <button
            type="button"
            onClick={() => void reviews.refetch()}
            className="mt-2 font-semibold underline"
          >
            Reintentar
          </button>
        </div>
      )}

      {items.length > 0 && (
        <section
          aria-labelledby="matriculas-a-revisar"
          className="grid gap-3 rounded-[14px] border border-tag-warm-dot/40 bg-tag-warm p-5"
        >
          <div className="grid gap-1">
            <h2
              id="matriculas-a-revisar"
              ref={titulo}
              tabIndex={-1}
              className="text-[16px] font-bold text-tag-warm-ink focus:outline-none"
            >
              Matrículas a revisar ({items.length})
            </h2>
            <p className="text-sm text-tag-warm-ink">
              Están validadas, pero el REFEPS cambió lo que informa sobre ellas. No se suspendió a
              nadie: revisalas y decidí.{' '}
              <a
                href={REGISTRO_PUBLICO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline"
              >
                Verificá en el buscador público ↗
              </a>
            </p>
          </div>
          <ul className="grid gap-2" aria-label="Matrículas a revisar">
            {(todas ? items : items.slice(0, VISIBLES)).map((item) => (
              <ReviewRow key={item.id} item={item} onDismissed={revisada} />
            ))}
          </ul>
          {items.length > VISIBLES && (
            <button
              type="button"
              aria-expanded={todas}
              onClick={() => setTodas((v) => !v)}
              className="justify-self-start text-sm font-semibold text-tag-warm-ink underline"
            >
              {todas ? 'Ver menos' : `Ver todas (${items.length})`}
            </button>
          )}
        </section>
      )}
    </>
  );
}

/** Cada fila tiene su mutación: descartar una no traba las otras. */
function ReviewRow({
  item,
  onDismissed,
}: {
  item: LicenseReviewItem;
  onDismissed: (item: LicenseReviewItem) => void;
}) {
  const dismiss = useDismissLicenseReview();
  const nombre = `${item.firstName} ${item.lastName}`;

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[10px] bg-white px-4 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-brand-deep">
          {nombre} · {item.licenseNumber} ({jurisdictionLabel(item.licenseJurisdiction)})
        </p>
        <p className="text-ink">{motivo(item)}</p>
        <p className="text-[12px] text-muted">
          Detectado el {cuando(item.flaggedAt) ?? item.flaggedAt}.
        </p>
      </div>
      <Link
        to={`/admin/profesionales/${item.id}`}
        aria-label={`Ver profesional: ${nombre}`}
        className="font-semibold text-brand-hover hover:underline"
      >
        Ver profesional
      </Link>
      <button
        type="button"
        onClick={() => {
          // `mutateAsync` y no el `onSuccess` de `mutate`: la fila se desmonta al
          // refrescar la lista. El error queda en `dismiss.error`.
          dismiss.mutateAsync(item.id).then(
            () => onDismissed(item),
            () => {},
          );
        }}
        disabled={dismiss.isPending}
        aria-label={`Ya lo revisé: ${nombre}`}
        className="rounded-[9px] border border-line-strong px-3 py-1.5 font-semibold text-brand-deep hover:border-brand disabled:opacity-60"
      >
        Ya lo revisé
      </button>
      {dismiss.isError && (
        <p role="alert" className="basis-full text-danger">
          {dismiss.error.message}
        </p>
      )}
    </li>
  );
}
