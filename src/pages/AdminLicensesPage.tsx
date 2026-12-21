import { useState, type KeyboardEvent } from 'react';
import { formatDate } from '../features/appointments/lib/weeks';
import { cuando } from '../features/appointments/lib/timeline';
import type {
  LicenseDecision,
  LicenseQueueItem,
  LicenseQueueStatus,
} from '../features/admin/api/adminApi';
import { LicenseDecisionDialog } from '../features/admin/components/LicenseDecisionDialog';
import { LicenseReviews } from '../features/admin/components/LicenseReviews';
import { RegistryCheck } from '../features/admin/components/RegistryCheck';
import { useLicenseQueue } from '../features/admin/hooks/useAdmin';
import { REGISTRO_PUBLICO_URL } from '../features/admin/lib/refeps';
import {
  filterLicenses,
  LICENSE_ORDER_LABELS,
  REGISTRATION_PERIODS,
  registrationRange,
  type RegistrationPeriod,
  type LicenseOrder,
} from '../features/admin/lib/adminFilters';
import { DateRangeDropdown, FilterDropdown } from '../shared/ui/FilterDropdown';
import { todayAR } from '../shared/lib/dates';
import { DashboardLayout } from './DashboardLayout';
import { jurisdictionLabel } from '../shared/lib/licenseJurisdictions';

const PESTANAS: { id: LicenseQueueStatus; label: string }[] = [
  { id: 'PENDIENTE_VALIDACION_MATRICULA', label: 'Pendientes' },
  { id: 'VALIDADO', label: 'Validadas' },
  { id: 'RECHAZADO', label: 'Rechazadas' },
];

const VACIO: Record<LicenseQueueStatus, string> = {
  PENDIENTE_VALIDACION_MATRICULA: 'No hay profesionales esperando validación.',
  VALIDADO: 'Todavía no hay matrículas validadas.',
  RECHAZADO: 'No hay matrículas rechazadas.',
};

/** `2026-11-20T10:00:00Z` → `20 de noviembre`, en el día argentino. */
function fechaDe(iso: string): string {
  return cuando(iso)?.split(' · ')[0] ?? formatDate(iso.slice(0, 10));
}

/**
 * Matrículas (ENG-192): el administrador valida o rechaza la matrícula de los
 * profesionales que se registraron. Hasta que se valida, el profesional no
 * aparece en el catálogo y no se le puede reservar.
 *
 * Tres pestañas: las pendientes (del que más esperó al más nuevo) y las ya
 * decididas, con la fecha y el motivo del rechazo. La verificación se hace en
 * el registro público, que abre en otra pestaña.
 */
export function AdminLicensesPage() {
  const [tab, setTab] = useState<LicenseQueueStatus>('PENDIENTE_VALIDACION_MATRICULA');
  const [decidiendo, setDecidiendo] = useState<{
    professional: LicenseQueueItem;
    decision: LicenseDecision;
  } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cola = useLicenseQueue(tab);
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState<LicenseOrder>('antiguas');
  // ENG-271: el día de alta, con los atajos y el calendario compartidos.
  const [alta, setAlta] = useState<RegistrationPeriod>('TODAS');
  const [rango, setRango] = useState({ desde: '', hasta: '' });
  const visibles = cola.data
    ? filterLicenses(cola.data, busqueda, orden, registrationRange(alta, rango))
    : [];
  // El contador de la pestaña de pendientes se ve desde cualquier pestaña.
  const pendientes = useLicenseQueue('PENDIENTE_VALIDACION_MATRICULA');

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = PESTANAS.findIndex((p) => p.id === tab);
    const siguiente = PESTANAS[(i + (e.key === 'ArrowRight' ? 1 : PESTANAS.length - 1)) % 3];
    setTab(siguiente.id);
    document.getElementById(`tab-matriculas-${siguiente.id}`)?.focus();
  };

  return (
    <DashboardLayout barTitle="Matrículas">
      <div className="grid gap-4">
        {/* ENG-245: validadas sobre las que el REFEPS cambió lo que informa. */}
        <LicenseReviews />

        {aviso && (
          <p
            role="status"
            className="rounded-[12px] bg-surface-teal px-4 py-3 text-sm font-semibold text-brand-hover"
          >
            {aviso}
          </p>
        )}

        <div
          role="tablist"
          aria-label="Matrículas por estado"
          onKeyDown={onKeyDown}
          // ENG-303: a 350 px las tres pestañas medían ~340 px y la página se
          // corría de costado; en el celular van más juntas y un punto más chicas.
          className="flex gap-0.5 border-b border-line sm:gap-2"
        >
          {PESTANAS.map((p) => {
            const activa = p.id === tab;
            const cuantos =
              p.id === 'PENDIENTE_VALIDACION_MATRICULA' ? pendientes.data?.length : undefined;
            return (
              <button
                key={p.id}
                id={`tab-matriculas-${p.id}`}
                type="button"
                role="tab"
                aria-selected={activa}
                aria-controls="panel-matriculas"
                tabIndex={activa ? 0 : -1}
                onClick={() => setTab(p.id)}
                className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2 py-2.5 text-[13px] font-semibold sm:gap-2 sm:px-3 sm:text-sm transition-colors focus:outline-none focus-visible:bg-surface ${
                  activa
                    ? 'border-brand text-brand-deep'
                    : 'border-transparent text-muted hover:text-brand-deep'
                }`}
              >
                {p.label}
                {cuantos !== undefined && cuantos > 0 && (
                  <span className="rounded-full bg-tag-warm px-2 py-0.5 text-xs font-bold text-tag-warm-ink">
                    {cuantos}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ENG-294: buscar y ordenar dentro de la pestaña. En el cliente: la
            cola viene entera (tope de 200). */}
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="min-w-[240px] flex-1">
            <span className="sr-only">Buscar matrícula</span>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre, matrícula, DNI o mail"
              className="h-10 w-full rounded-full border border-line-strong bg-white px-4 text-sm text-ink placeholder:text-muted-soft focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </label>
          <DateRangeDropdown
            label="Alta"
            value={alta}
            presets={REGISTRATION_PERIODS}
            customValue="RANGO"
            from={rango.desde}
            to={rango.hasta}
            max={todayAR()}
            defaultValue="TODAS"
            onPreset={setAlta}
            onRange={(desde, hasta) => {
              setRango({ desde, hasta });
              setAlta('RANGO');
            }}
          />
          <FilterDropdown
            label="Orden"
            variant="sort"
            align="right"
            value={orden}
            options={(Object.keys(LICENSE_ORDER_LABELS) as LicenseOrder[]).map((o) => ({
              value: o,
              label: LICENSE_ORDER_LABELS[o],
            }))}
            onChange={setOrden}
          />
        </div>

        <div
          id="panel-matriculas"
          role="tabpanel"
          aria-labelledby={`tab-matriculas-${tab}`}
          tabIndex={0}
          className="focus:outline-none"
        >
          {cola.isPending ? (
            <p role="status" aria-live="polite" className="text-sm text-muted">
              Cargando las matrículas…
            </p>
          ) : cola.isError ? (
            <div
              role="alert"
              className="rounded-[14px] border border-danger/30 bg-danger/5 px-5 py-4 text-sm text-danger"
            >
              <p>{cola.error.message}</p>
              <button
                type="button"
                onClick={() => void cola.refetch()}
                className="mt-2 font-semibold underline"
              >
                Reintentar
              </button>
            </div>
          ) : cola.data.length === 0 ? (
            <p className="rounded-[14px] border border-dashed border-line-strong bg-white px-5 py-6 text-sm text-muted">
              {VACIO[tab]}
            </p>
          ) : visibles.length === 0 ? (
            <p className="rounded-[14px] border border-dashed border-line-strong bg-white px-5 py-6 text-sm text-muted">
              {busqueda.trim()
                ? `Ninguna matrícula coincide con «${busqueda.trim()}».`
                : 'Ninguna matrícula se registró en esas fechas.'}
            </p>
          ) : (
            <ul className="grid gap-3" aria-label="Profesionales">
              {visibles.map((pro) => (
                <li
                  key={pro.id}
                  className="grid gap-3 rounded-[14px] border border-line bg-white p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[16px] font-bold text-brand-deep">
                        {pro.firstName} {pro.lastName}
                      </p>
                      <p className="text-sm text-muted">
                        {pro.specialties.length > 0
                          ? pro.specialties.join(', ')
                          : 'Sin especialidad cargada'}
                      </p>
                    </div>
                    <p className="rounded-[9px] bg-surface px-3 py-1.5 font-mono text-[15px] font-bold tracking-[0.04em] text-brand-deep">
                      {pro.licenseNumber}
                    </p>
                  </div>

                  <p className="text-sm text-ink">
                    <span className="text-muted">Jurisdicción:</span>{' '}
                    <span className="font-semibold">
                      {jurisdictionLabel(pro.licenseJurisdiction)}
                    </span>
                    {' · '}
                    <span className="text-muted">DNI:</span>{' '}
                    <span className="font-mono font-semibold">{pro.dni ?? 'Sin cargar'}</span>
                  </p>

                  <p className="text-sm text-muted">
                    {pro.email} · Se registró el {fechaDe(pro.registeredAt)}
                    {pro.decision &&
                      ` · ${tab === 'RECHAZADO' ? 'Rechazada' : 'Validada'} el ${fechaDe(pro.decision.at)}`}
                  </p>
                  {pro.decision?.reason && (
                    <p className="text-sm text-ink">Motivo: {pro.decision.reason}</p>
                  )}

                  {/* ENG-244: lo que dijo el REFEPS. Informa, no decide. */}
                  <RegistryCheck
                    professional={pro}
                    canRecheck={tab === 'PENDIENTE_VALIDACION_MATRICULA'}
                  />

                  {tab === 'PENDIENTE_VALIDACION_MATRICULA' && (
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={REGISTRO_PUBLICO_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-semibold text-brand-hover hover:underline"
                      >
                        Verificar en el REFEPS ↗
                      </a>
                      <span className="flex-1" />
                      <button
                        type="button"
                        onClick={() => {
                          setAviso(null);
                          setDecidiendo({ professional: pro, decision: 'RECHAZADO' });
                        }}
                        className="rounded-[9px] border border-line-strong px-4 py-2 text-sm font-bold text-danger transition-colors hover:border-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-danger"
                      >
                        Rechazar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAviso(null);
                          setDecidiendo({ professional: pro, decision: 'VALIDADO' });
                        }}
                        className="rounded-[9px] bg-brand-deep px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                      >
                        Validar
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <LicenseDecisionDialog
        professional={decidiendo?.professional ?? null}
        decision={decidiendo?.decision ?? 'VALIDADO'}
        onClose={() => setDecidiendo(null)}
        onDecided={setAviso}
      />
    </DashboardLayout>
  );
}
