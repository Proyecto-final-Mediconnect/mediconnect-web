import { Link } from 'react-router-dom';
import { cuando } from '../../appointments/lib/timeline';
import { jurisdictionLabel } from '../../../shared/lib/licenseJurisdictions';
import type { LicenseReviewItem } from '../api/adminApi';
import { useDismissLicenseReview, useLicenseReviews } from '../hooks/useAdmin';

const QUE_PASO: Record<LicenseReviewItem['check']['mismatches'][number], string> = {
  MATRICULA: 'ya no figura una matrícula con ese número',
  JURISDICCION: 'la matrícula figura en otra jurisdicción',
  NO_HABILITADA: 'la matrícula ya no figura como habilitada',
  APELLIDO: 'el apellido es otro',
};

function motivo(item: LicenseReviewItem): string {
  if (item.check.outcome === 'NO_FIGURA') return 'Ya no figura en el REFEPS.';
  const que = item.check.mismatches.map((m) => QUE_PASO[m]).join('; ');
  return `En el REFEPS ${que || 'algo cambió'}.`;
}

/**
 * Matrículas a revisar (ENG-245, ADR-021): profesionales validados que, al
 * volver a consultar el REFEPS, ya no figuran como habilitados. **No se
 * suspende solo**: el administrador mira el detalle y decide si suspender o
 * dejarlo como está ("Ya lo revisé").
 *
 * Sin nada para revisar no se dibuja.
 */
export function LicenseReviews() {
  const reviews = useLicenseReviews();
  const dismiss = useDismissLicenseReview();

  if (!Array.isArray(reviews.data) || reviews.data.length === 0) return null;

  return (
    <section
      aria-labelledby="matriculas-a-revisar"
      className="grid gap-3 rounded-[14px] border border-tag-warm-dot/40 bg-tag-warm p-5"
    >
      <div className="grid gap-1">
        <h2 id="matriculas-a-revisar" className="text-[16px] font-bold text-tag-warm-ink">
          Matrículas a revisar ({reviews.data.length})
        </h2>
        <p className="text-sm text-tag-warm-ink">
          Están validadas, pero el REFEPS ya no las da como habilitadas. No se suspendió a nadie:
          revisalas y decidí.
        </p>
      </div>
      <ul className="grid gap-2" aria-label="Matrículas a revisar">
        {reviews.data.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center gap-3 rounded-[10px] bg-white px-4 py-3 text-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-brand-deep">
                {item.firstName} {item.lastName} · {item.licenseNumber} (
                {jurisdictionLabel(item.licenseJurisdiction)})
              </p>
              <p className="text-ink">{motivo(item)}</p>
              <p className="text-[12px] text-muted">
                Detectado el {cuando(item.flaggedAt) ?? item.flaggedAt}.
              </p>
            </div>
            <Link
              to={`/admin/profesionales/${item.id}`}
              className="font-semibold text-brand-hover hover:underline"
            >
              Ver profesional
            </Link>
            <button
              type="button"
              onClick={() => dismiss.mutate(item.id)}
              disabled={dismiss.isPending}
              className="rounded-[9px] border border-line-strong px-3 py-1.5 font-semibold text-brand-deep hover:border-brand disabled:opacity-60"
            >
              Ya lo revisé
            </button>
          </li>
        ))}
      </ul>
      {dismiss.isError && (
        <p role="alert" className="text-sm text-danger">
          {dismiss.error.message}
        </p>
      )}
    </section>
  );
}
