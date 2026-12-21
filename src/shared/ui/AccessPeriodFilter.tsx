import { addDays, todayAR, type DateRange } from '../lib/dates';
import { DateRangeDropdown } from './FilterDropdown';

/** Los atajos de los historiales de accesos: lo que un paciente suele revisar. */
const ATAJOS: { label: string; dias: number }[] = [
  { label: 'Últimos 7 días', dias: 7 },
  { label: 'Último mes', dias: 30 },
  { label: 'Últimos 3 meses', dias: 91 },
];

const OPCIONES = [
  { value: 'todo', label: 'Cualquier fecha' },
  ...ATAJOS.map((a) => ({ value: a.label, label: a.label })),
];

/** Qué opción corresponde al rango: un atajo, «Cualquier fecha» o el rango propio. */
function opcionDe({ desde, hasta }: DateRange): string {
  if (!desde && !hasta) return 'todo';
  const atajo = !hasta && ATAJOS.find((a) => addDays(todayAR(), -a.dias) === desde);
  return atajo ? atajo.label : 'rango';
}

/**
 * Filtro por fecha de Quién vio mi historia y del historial del MediPass
 * (ENG-294). Usa el desplegable de fechas del resto de la web: atajos y un
 * calendario para elegir el primer y el último día.
 */
export function AccessPeriodFilter({
  value,
  onChange,
}: {
  value: DateRange;
  onChange: (rango: DateRange) => void;
}) {
  return (
    <DateRangeDropdown
      label="Fecha"
      value={opcionDe(value)}
      presets={OPCIONES}
      customValue="rango"
      from={value.desde}
      to={value.hasta}
      max={todayAR()}
      defaultValue="todo"
      onPreset={(opcion) => {
        const atajo = ATAJOS.find((a) => a.label === opcion);
        onChange({ desde: atajo ? addDays(todayAR(), -atajo.dias) : '', hasta: '' });
      }}
      onRange={(desde, hasta) => onChange({ desde, hasta })}
    />
  );
}
