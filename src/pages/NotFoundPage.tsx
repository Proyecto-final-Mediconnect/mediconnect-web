import { Link, useLocation } from 'react-router-dom';
import { useSession } from '../features/auth/hooks/useSession';
import { dashboardPathFor, isKnownRole } from '../features/auth/types/session';
import { PUBLIC_SHELL, PublicHeader } from '../shared/ui/PublicHeader';

/**
 * Una dirección que no existe (ENG-297). Antes se redirigía al inicio sin
 * avisar, y quien siguió un link roto no sabía qué había pasado. Ahora lo dice
 * y ofrece volver: al panel si hay sesión, al inicio si no.
 */
export function NotFoundPage() {
  const { pathname } = useLocation();
  const { user } = useSession();
  const panel = user && isKnownRole(user.role) ? dashboardPathFor(user.role) : null;

  return (
    <div className="min-h-svh bg-white">
      <PublicHeader />
      <main className={`${PUBLIC_SHELL} grid justify-items-start gap-4 py-20`}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          Error 404
        </p>
        <h1 className="font-display text-[34px] leading-[1.15] text-brand-deep text-balance">
          Esta página no existe.
        </h1>
        <p className="max-w-[60ch] text-[15px] leading-[1.6] text-muted">
          No encontramos <span className="break-all font-semibold text-ink">{pathname}</span>. Puede
          que el link esté mal escrito o que la página ya no esté disponible.
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Link
            to={panel ?? '/'}
            className="rounded-[9px] bg-brand-deep px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            {panel ? 'Ir a mi panel' : 'Volver al inicio'}
          </Link>
          <Link
            to="/profesionales"
            className="rounded-[9px] border border-line px-5 py-3 text-sm font-bold text-brand-deep transition-colors hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Buscar profesionales
          </Link>
        </div>
      </main>
    </div>
  );
}
