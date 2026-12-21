import { todayAR } from '../../../shared/lib/dates';
import { DateRangeDropdown } from '../../../shared/ui/FilterDropdown';
import {
  currentMonth,
  monthLabel,
  PERIOD_OPTIONS,
  shiftMonth,
  type PeriodKind,
} from '../lib/earnings';

export interface PeriodValue {
  tipo: PeriodKind;
  mes: string;
  desde: string;
  hasta: string;
}

/**
 * Período de cobros: por mes (con flechas), los últimos 30 o 90 días, el año o
 * un rango a mano. Lo comparten "Mis cobros" (ENG-194) y la recaudación del
 * administrador (ENG-251).
 */
export function PeriodPicker({
  value,
  onChange,
}: {
  value: PeriodValue;
  onChange: (next: PeriodValue) => void;
}) {
  const { tipo, mes, desde, hasta } = value;
  const set = (cambio: Partial<PeriodValue>) => onChange({ ...value, ...cambio });
  const esteMes = mes >= currentMonth();

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* ENG-294: atajos y rango propio en un solo desplegable, con el
        calendario compartido en vez de dos campos de fecha nativos. */}
      <DateRangeDropdown
        label="Período"
        value={tipo}
        presets={PERIOD_OPTIONS.filter((o) => o.value !== 'RANGO')}
        customValue="RANGO"
        from={desde}
        to={hasta}
        max={todayAR()}
        onPreset={(t) => set({ tipo: t })}
        onRange={(d, h) => set({ tipo: 'RANGO', desde: d, hasta: h })}
      />
      {tipo === 'MES' && (
        <div
          role="group"
          aria-label="Mes"
          className="inline-flex h-10 items-center gap-1 rounded-full border border-line-strong bg-white p-1"
        >
          <button
            type="button"
            onClick={() => set({ mes: shiftMonth(mes, -1) })}
            aria-label="Mes anterior"
            className="rounded-full px-3 py-1 text-sm font-bold text-brand-deep hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            ‹
          </button>
          <span className="min-w-[140px] text-center text-sm font-semibold text-brand-deep">
            {monthLabel(mes)}
          </span>
          <button
            type="button"
            onClick={() => set({ mes: shiftMonth(mes, 1) })}
            disabled={esteMes}
            aria-label="Mes siguiente"
            className="rounded-full px-3 py-1 text-sm font-bold text-brand-deep hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-40"
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}
