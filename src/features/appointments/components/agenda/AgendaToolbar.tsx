import {
  EMPTY_AGENDA_FILTERS,
  isFilteringAgenda,
  ORDER_LABELS,
  PERIOD_LABELS,
  rangeError,
  STATUS_FILTER_LABELS,
  type AgendaFilters,
  type AgendaOrder,
  type Period,
  type StatusFilter,
} from '../../lib/agenda';

const DATE_INPUT =
  'rounded-full border border-line-strong bg-white px-3.5 py-1.5 text-sm font-semibold text-brand-deep focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand aria-[invalid=true]:border-danger';

const SELECT =
  'rounded-full border border-line-strong bg-white px-3.5 py-2 text-sm font-semibold text-brand-deep focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';

/**
 * Búsqueda y filtros de "Mis turnos" (ENG-178), separados del encabezado. Los
 * filtros se ven siempre —dos selectores— en vez de esconderse en un panel: en
 * la web hay lugar, y así se ve de un vistazo qué se está filtrando.
 */
export function AgendaToolbar({
  filters,
  onChange,
  searchLabel,
}: {
  filters: AgendaFilters;
  onChange: (filters: AgendaFilters) => void;
  searchLabel: string;
}) {
  const filtrando = isFilteringAgenda(filters) || filters.order !== EMPTY_AGENDA_FILTERS.order;
  const error = rangeError(filters);
  const personalizado = filters.period === 'personalizado';

  return (
    <div className="grid gap-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">{searchLabel}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-soft"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="9" cy="9" r="6" />
            <path d="m14 14 4 4" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder={searchLabel}
            className="w-full rounded-full border border-line-strong bg-white py-2 pl-10 pr-4 text-sm text-ink placeholder:text-muted-soft focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
        </label>

        <label>
          <span className="sr-only">Fecha</span>
          <select
            value={filters.period}
            onChange={(e) => onChange({ ...filters, period: e.target.value as Period })}
            className={SELECT}
          >
            {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
              <option key={p} value={p}>
                {PERIOD_LABELS[p]}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="sr-only">Estado</span>
          <select
            value={filters.status}
            onChange={(e) => onChange({ ...filters, status: e.target.value as StatusFilter })}
            className={SELECT}
          >
            {(Object.keys(STATUS_FILTER_LABELS) as StatusFilter[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_FILTER_LABELS[s]}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="sr-only">Orden</span>
          <select
            value={filters.order}
            onChange={(e) => onChange({ ...filters, order: e.target.value as AgendaOrder })}
            className={SELECT}
          >
            {(Object.keys(ORDER_LABELS) as AgendaOrder[]).map((o) => (
              <option key={o} value={o}>
                {ORDER_LABELS[o]}
              </option>
            ))}
          </select>
        </label>

        {filtrando && (
          <button
            type="button"
            onClick={() => onChange(EMPTY_AGENDA_FILTERS)}
            className="px-2 text-sm font-semibold text-brand-hover underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Limpiar
          </button>
        )}
      </div>

      {/* Rango propio (ENG-294): aparece solo al elegir "Elegir fechas…", con
        los dos extremos opcionales. Uno invertido no se aplica y se dice por
        qué, en vez de vaciar la lista. */}
      {personalizado && (
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-sm font-semibold text-muted">
            Desde
            <input
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => onChange({ ...filters, from: e.target.value })}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'agenda-rango-error' : undefined}
              className={DATE_INPUT}
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold text-muted">
            Hasta
            <input
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => onChange({ ...filters, to: e.target.value })}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'agenda-rango-error' : undefined}
              className={DATE_INPUT}
            />
          </label>
          {error && (
            <p id="agenda-rango-error" role="alert" className="text-sm font-semibold text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
