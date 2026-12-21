import { Link } from 'react-router-dom';
import { PUBLIC_SHELL as SHELL, PublicHeader } from '../shared/ui/PublicHeader';

/**
 * Dirección que no existe (ENG-299). Antes la ruta `*` llevaba al inicio sin
 * decir nada, y parecía que el link había funcionado y mostraba otra cosa.
 */
export function NotFoundPage() {
  return (
    <div className="min-h-svh bg-white">
      <PublicHeader />
      <main className={`${SHELL} grid justify-items-start gap-4 py-20`}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          Error 404
        </p>
        <h1 className="font-display text-[34px] leading-tight text-brand-deep">
          Esta página no existe
        </h1>
        <p className="max-w-[520px] text-base leading-[1.7] text-muted">
          Puede que el link esté mal escrito o que la página ya no esté. Podés volver al inicio o
          buscar un profesional.
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Link
            to="/"
            className="rounded-[9px] bg-brand-deep px-[22px] py-[13px] text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Ir al inicio
          </Link>
          <Link
            to="/profesionales"
            className="rounded-[9px] border border-line-strong px-[22px] py-[13px] text-sm font-semibold text-brand-deep transition-colors hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Buscar profesionales
          </Link>
        </div>
      </main>
    </div>
  );
}
