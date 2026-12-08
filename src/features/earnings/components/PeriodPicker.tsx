import { todayAR } from '../../../shared/lib/dates';
import {
  currentMonth,
  monthLabel,
  PERIOD_OPTIONS,
  shiftMonth,
  type PeriodKind,
} from '../lib/earnings';

const SELECT =
  'rounded-full border border-line-strong bg-white px-3.5 py-2 text-sm font-semibold text-brand-deep focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';

const FECHA =
  'rounded-full border border-line-strong bg-white px-3.5 py-1.5 text-sm font-semibold text-brand-deep focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';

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
      <label>
        <span className="sr-only">Período</span>
        <select
          value={tipo}
          onChange={(e) => set({ tipo: e.target.value as PeriodKind })}
          className={SELECT}
        >
          {PERIOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      {tipo === 'MES' && (
        <div
          role="group"
          aria-label="Mes"
          className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-white p-0.5"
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

      {tipo === 'RANGO' && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <label className="flex items-center gap-2">
            Desde
            <input
              type="date"
              value={desde}
              max={hasta || todayAR()}
              onChange={(e) => set({ desde: e.target.value })}
              className={FECHA}
            />
          </label>
          <label className="flex items-center gap-2">
            Hasta
            <input
              type="date"
              value={hasta}
              min={desde || undefined}
              max={todayAR()}
              onChange={(e) => set({ hasta: e.target.value })}
              className={FECHA}
            />
          </label>
        </div>
      )}
    </div>
  );
}
