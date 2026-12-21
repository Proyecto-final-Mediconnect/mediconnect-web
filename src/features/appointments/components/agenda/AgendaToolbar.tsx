import {
  DateRangeDropdown,
  FilterDropdown,
  type DropdownOption,
} from '../../../../shared/ui/FilterDropdown';
import {
  EMPTY_AGENDA_FILTERS,
  isFilteringAgenda,
  ORDER_LABELS,
  PERIOD_LABELS,
  STATUS_FILTER_LABELS,
  type AgendaFilters,
} from '../../lib/agenda';

const opciones = <T extends string>(labels: Record<T, string>): DropdownOption<T>[] =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));

// Pocos atajos a la vista (ENG-294): para cualquier otro período está
// "Elegir fechas…". Los demás períodos siguen existiendo en `agenda.ts`.
const ATAJOS = (['todos', 'hoy', 'esta-semana', 'este-mes'] as const).map((value) => ({
  value,
  label: PERIOD_LABELS[value],
}));
const ESTADOS = opciones(STATUS_FILTER_LABELS);
const ORDENES = opciones(ORDER_LABELS);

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

  return (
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
          className="h-10 w-full rounded-full border border-line-strong bg-white pl-10 pr-4 text-sm text-ink placeholder:text-muted-soft focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        />
      </label>

      {/* Rango propio (ENG-294): desde/hasta viven en el mismo panel que los
        atajos, así la barra no gana una segunda fila. */}
      <DateRangeDropdown
        label="Fecha"
        value={filters.period}
        presets={ATAJOS}
        customValue="personalizado"
        from={filters.from}
        to={filters.to}
        defaultValue="todos"
        onPreset={(period) => onChange({ ...filters, period, from: '', to: '' })}
        onRange={(from, to) => onChange({ ...filters, period: 'personalizado', from, to })}
      />

      <FilterDropdown
        label="Estado"
        value={filters.status}
        options={ESTADOS}
        defaultValue="todos"
        onChange={(status) => onChange({ ...filters, status })}
      />

      {filtrando && (
        <button
          type="button"
          onClick={() => onChange(EMPTY_AGENDA_FILTERS)}
          className="h-10 rounded-full px-2 text-sm font-semibold text-brand-hover underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          Limpiar
        </button>
      )}

      {/* El orden va aparte, a la derecha: no recorta la lista. */}
      <div className="ml-auto">
        <FilterDropdown
          label="Orden"
          variant="sort"
          value={filters.order}
          options={ORDENES}
          align="right"
          onChange={(order) => onChange({ ...filters, order })}
        />
      </div>
    </div>
  );
}
