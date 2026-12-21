import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useMyClinicalRecordAccesses } from '../hooks/useClinicalRecord';
import { agruparAccesos } from '../lib/agruparAccesos';
import { AR_TIME_ZONE, type DateRange } from '../../../shared/lib/dates';
import { AccessPeriodFilter } from '../../../shared/ui/AccessPeriodFilter';

const HORA = new Intl.DateTimeFormat('es-AR', {
  timeZone: AR_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const CUANDO = new Intl.DateTimeFormat('es-AR', {
  timeZone: AR_TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * Quién vio mi historia clínica (ENG-165): los profesionales que la abrieron,
 * del más reciente al más viejo. Sale de `audit_logs`, que registra cada
 * lectura y no se puede borrar ni editar (ENG-87). Las aperturas seguidas del
 * mismo profesional se muestran juntas, con la cantidad (ENG-297).
 *
 * Colapsada por defecto: es para chequear de vez en cuando, no lo primero que
 * se busca al abrir la historia. Pide la lista recién al abrirla.
 *
 * Si la URL trae `#accesos` (el tile "Accesos a tu información" del resumen del
 * paciente), se abre sola y se scrollea hasta ella: React Router no hace scroll
 * al ancla por su cuenta, y la sección plegada no tendría nada que mostrar.
 */
export function RecordAccesses() {
  const { hash, key } = useLocation();
  const iraAcceso = hash === '#accesos';
  const [abierta, setAbierta] = useState(iraAcceso);
  const [pagina, setPagina] = useState(1);
  // ENG-294: filtro por fecha. Cambiarlo vuelve a la primera página.
  const [rango, setRango] = useState<DateRange>({ desde: '', hasta: '' });
  const filtrando = Boolean(rango.desde || rango.hasta);
  // Cada navegación trae un `key` nuevo: si es hacia `#accesos`, se abre aunque
  // la sección ya estuviera montada y cerrada. (Ajuste de estado durante el
  // render, no en un efecto: React lo reevalúa antes de pintar.)
  const [navegacion, setNavegacion] = useState(key);
  if (navegacion !== key) {
    setNavegacion(key);
    if (iraAcceso) setAbierta(true);
  }
  const accesos = useMyClinicalRecordAccesses(pagina, abierta, rango);
  const seccion = useRef<HTMLElement>(null);

  useEffect(() => {
    if (iraAcceso) seccion.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [iraAcceso, key]);

  return (
    <section
      id="accesos"
      ref={seccion}
      // Sin overflow-hidden: recortaría el desplegable de fechas (ENG-294).
      className="scroll-mt-24 rounded-[14px] border border-line bg-white print:hidden"
    >
      <button
        type="button"
        aria-expanded={abierta}
        aria-controls="quien-vio"
        onClick={() => setAbierta((v) => !v)}
        className={`flex w-full items-center gap-3.5 px-5 py-4 text-left transition-colors hover:bg-surface focus:outline-none focus-visible:bg-surface ${abierta ? 'rounded-t-[14px]' : 'rounded-[14px]'}`}
      >
        <span
          aria-hidden="true"
          className="grid size-9 flex-none place-items-center rounded-full bg-surface-teal text-brand-hover"
        >
          <svg
            viewBox="0 0 20 20"
            className="size-[18px]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path
              d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z"
              strokeLinejoin="round"
            />
            <circle cx="10" cy="10" r="2.3" />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-brand-deep">
            Quién vio mi historia clínica
          </span>
          <span className="block text-[13px] text-muted">
            Cada vez que un profesional la abre queda registrado, y nadie lo puede borrar.
          </span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className={`size-4 flex-none text-muted-soft transition-transform ${abierta ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {abierta && (
        <div id="quien-vio" className="border-t border-line-soft">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-line-soft px-5 py-3">
            <AccessPeriodFilter
              value={rango}
              onChange={(r) => {
                setRango(r);
                setPagina(1);
              }}
            />
          </div>
          {accesos.isPending ? (
            <p role="status" className="px-5 py-4 text-[13px] text-muted">
              Buscando los accesos…
            </p>
          ) : accesos.isError ? (
            // El mensaje del servidor puede ser técnico ("Cannot GET …"): al
            // paciente le sirve saber que falló y cómo reintentar.
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <p className="text-[13px] text-danger">
                No pudimos cargar quién vio tu historia clínica.
              </p>
              <button
                type="button"
                onClick={() => void accesos.refetch()}
                className="rounded-full border border-line-strong px-3.5 py-1.5 text-[13px] font-semibold text-brand-deep transition-colors hover:border-brand hover:bg-surface-teal focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                Probá de nuevo
              </button>
            </div>
          ) : accesos.data.accesos.length === 0 ? (
            <p className="px-5 py-5 text-[13px] leading-[1.6] text-muted">
              {filtrando
                ? 'Nadie abrió tu historia clínica en esas fechas.'
                : 'Todavía nadie más que vos abrió tu historia clínica.'}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-line-soft" aria-busy={accesos.isFetching}>
                {agruparAccesos(accesos.data.accesos).map((acceso) => (
                  <li key={acceso.id} className="flex items-center gap-3.5 px-5 py-3">
                    <span
                      aria-hidden="true"
                      className="grid size-9 flex-none place-items-center rounded-full bg-surface-teal text-[12px] font-bold text-brand-deep"
                    >
                      {iniciales(acceso.profesional?.nombre)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold text-brand-deep">
                        {acceso.profesional?.nombre ?? 'Un profesional sin perfil'}
                      </span>
                      <span className="block truncate text-[12px] text-muted">
                        {[
                          acceso.profesional?.especialidad,
                          acceso.profesional && `Matrícula ${acceso.profesional.matricula}`,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Abrió tu historia clínica'}
                      </span>
                      {acceso.veces > 1 && (
                        <span className="block truncate text-[12px] text-muted">
                          La abrió {acceso.veces} veces seguidas, desde las{' '}
                          {HORA.format(new Date(acceso.desde))}
                        </span>
                      )}
                    </span>
                    <time
                      dateTime={acceso.hasta}
                      className="flex-none text-right text-[12px] tabular-nums text-muted-soft"
                    >
                      {CUANDO.format(new Date(acceso.hasta))}
                    </time>
                  </li>
                ))}
              </ul>
              {(pagina > 1 || accesos.data.hayMas) && (
                <div className="flex items-center justify-between gap-3 border-t border-line-soft px-5 py-3">
                  <button
                    type="button"
                    onClick={() => setPagina((p) => p - 1)}
                    disabled={pagina === 1}
                    // ENG-303: en la primera página no hay «más recientes»; se
                    // oculta pero guarda el lugar para que el resto no salte.
                    className={`${PAGINA} ${pagina === 1 ? 'invisible' : ''}`}
                  >
                    ← Más recientes
                  </button>
                  <span className="text-[12px] text-muted">Página {pagina}</span>
                  <button
                    type="button"
                    onClick={() => setPagina((p) => p + 1)}
                    disabled={!accesos.data.hayMas}
                    className={`${PAGINA} ${accesos.data.hayMas ? '' : 'invisible'}`}
                  >
                    Más viejos →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function iniciales(nombre: string | undefined): string {
  if (!nombre) return '·';
  const partes = nombre.split(' ').filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes.at(-1)?.[0] ?? '')).toUpperCase();
}

const PAGINA =
  'rounded-full border border-line-strong px-3.5 py-1.5 text-[13px] font-semibold text-brand-deep transition-colors hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-40';
