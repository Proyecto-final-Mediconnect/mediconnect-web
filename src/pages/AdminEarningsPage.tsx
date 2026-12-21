import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  downloadAdminEarningsXlsx,
  type AdminEarningsView,
} from '../features/admin/api/adminEarningsApi';
import { ReconciliationIssues } from '../features/admin/components/ReconciliationIssues';
import { useAdminEarnings } from '../features/admin/hooks/useAdmin';
import {
  DEFAULT_SORT,
  nextSort,
  sortEarnings,
  type EarningsColumn,
  type EarningsSort,
} from '../features/admin/lib/earnings';
import { PeriodPicker, type PeriodValue } from '../features/earnings/components/PeriodPicker';
import {
  currentMonth,
  monthLabel,
  periodFromQuery,
  periodRange,
} from '../features/earnings/lib/earnings';
import { formatMoney } from '../shared/lib/formatMoney';
import { Button } from '../shared/ui/Button';
import { matchesAll } from '../features/admin/lib/adminFilters';
import { DashboardLayout } from './DashboardLayout';

const ROTULO = 'text-[11px] font-semibold uppercase tracking-[0.12em]';

const COLUMNAS: { key: EarningsColumn; label: string; numero: boolean }[] = [
  { key: 'name', label: 'Profesional', numero: false },
  { key: 'turnos', label: 'Turnos', numero: true },
  { key: 'cobrado', label: 'Cobrado', numero: true },
  { key: 'reembolsado', label: 'Reembolsado', numero: true },
  { key: 'comision', label: 'Comisión', numero: true },
  { key: 'costoMercadoPago', label: 'Cargo de MercadoPago', numero: true },
  { key: 'neto', label: 'Neto profesional', numero: true },
  { key: 'aLiberar', label: 'Pendiente de liberación', numero: true },
  { key: 'saldoAdeudado', label: 'Saldo adeudado', numero: true },
];

/**
 * Recaudación (ENG-251): cuánto se cobró por cada profesional en el período,
 * cuánto se llevó MediConnect, cuánto le quedó al profesional y si debe algo.
 *
 * Es la misma cuenta que "Mis cobros" de cada profesional, sumada: lo que ve el
 * administrador de una fila es lo que ve ese profesional. Los números salen
 * todos del backend; acá solo se ordenan.
 *
 * Con el split no hay liquidaciones: el neto va directo a la cuenta de
 * MercadoPago del profesional. "Pendiente de liberación" es lo que MercadoPago
 * todavía retiene y libera solo, sin que nadie haga nada; "Saldo adeudado", lo que el profesional le debe a MediConnect por
 * reembolsos que cubrió (ADR-019 §5).
 *
 * Al pie, las diferencias con MercadoPago que encontró la conciliación diaria
 * (ENG-254), que no dependen del período.
 */
export function AdminEarningsPage() {
  // ENG-301: desde Plataforma llega el período que se estaba mirando.
  const [params] = useSearchParams();
  const [periodo, setPeriodo] = useState<PeriodValue>(
    () =>
      periodFromQuery(params.get('desde'), params.get('hasta')) ?? {
        tipo: 'MES',
        mes: currentMonth(),
        desde: '',
        hasta: '',
      },
  );
  const [orden, setOrden] = useState<EarningsSort>(DEFAULT_SORT);
  const [excel, setExcel] = useState<{ cargando: boolean; error: string | null }>({
    cargando: false,
    error: null,
  });
  const rango = periodRange(periodo.tipo, periodo);
  const valido = 'from' in rango;
  const { from, to } = valido ? rango : { from: '', to: '' };
  const recaudacion = useAdminEarnings({ from, to }, valido);

  async function descargar() {
    setExcel({ cargando: true, error: null });
    try {
      const blob = await downloadAdminEarningsXlsx({ from, to });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `recaudacion-${from}-a-${to}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      setExcel({ cargando: false, error: null });
    } catch (err) {
      setExcel({ cargando: false, error: (err as Error).message });
    }
  }

  return (
    <DashboardLayout barTitle="Recaudación">
      <div className="grid gap-5">
        <section
          aria-label="Período"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-white p-4"
        >
          <PeriodPicker value={periodo} onChange={setPeriodo} />
          <Button
            variant="secondary"
            onClick={() => void descargar()}
            disabled={
              !valido || excel.cargando || !recaudacion.data || recaudacion.data.rows.length === 0
            }
          >
            {excel.cargando ? 'Generando…' : 'Exportar a Excel'}
          </Button>
        </section>

        {excel.error && (
          <p role="alert" className="text-sm text-danger">
            {excel.error}
          </p>
        )}

        {!valido ? (
          <p role="status" className="text-sm text-muted">
            {rango.error}
          </p>
        ) : recaudacion.isPending ? (
          <Esqueleto />
        ) : recaudacion.isError && !recaudacion.data ? (
          <div
            role="alert"
            className="grid justify-items-start gap-3 rounded-[14px] border border-danger/30 bg-danger/5 px-5 py-4"
          >
            <p className="text-sm text-danger">{recaudacion.error.message}</p>
            <Button variant="secondary" onClick={() => void recaudacion.refetch()}>
              Reintentar
            </Button>
          </div>
        ) : (
          <Contenido
            datos={recaudacion.data}
            orden={orden}
            onOrden={(c) => setOrden((o) => nextSort(o, c))}
            vacio={
              periodo.tipo === 'MES'
                ? `No hay cobros en ${monthLabel(periodo.mes).toLowerCase()}`
                : 'No hay cobros en este período'
            }
            actualizando={recaudacion.isFetching}
          />
        )}

        <ReconciliationIssues />
      </div>
    </DashboardLayout>
  );
}

function Contenido({
  datos,
  orden,
  onOrden,
  vacio,
  actualizando,
}: {
  datos: AdminEarningsView;
  orden: EarningsSort;
  onOrden: (c: EarningsColumn) => void;
  vacio: string;
  actualizando: boolean;
}) {
  const monto = (n: number) => formatMoney(n, datos.currency, 2);
  const { totals } = datos;
  // ENG-294: buscar un profesional en la tabla. Los totales de arriba siguen
  // siendo los del período entero.
  const [busqueda, setBusqueda] = useState('');
  const filas = sortEarnings(
    datos.rows.filter((r) => matchesAll(busqueda, [r.name])),
    orden,
  );

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Total
          etiqueta="Cobrado"
          valor={monto(totals.cobrado)}
          detalle={`${totals.turnos} ${totals.turnos === 1 ? 'turno' : 'turnos'} · ${totals.profesionales} ${totals.profesionales === 1 ? 'profesional' : 'profesionales'}`}
        />
        <Total
          etiqueta="Reembolsado"
          valor={monto(totals.reembolsado)}
          detalle={[
            totals.pendiente > 0
              ? `${monto(totals.pendiente)} pendiente de devolver`
              : 'Devuelto a pacientes',
            totals.contracargos ? `${monto(totals.contracargos)} en contracargos` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
        <Total
          etiqueta="Neto profesional"
          valor={monto(totals.neto)}
          detalle={`Cargo de MercadoPago ${monto(totals.costoMercadoPago)}${
            totals.aLiberar > 0 ? ` · ${monto(totals.aLiberar)} pendiente de liberación` : ''
          }`}
        />
        <Total
          etiqueta="Comisión MediConnect"
          valor={monto(totals.comision)}
          detalle={
            totals.saldoAdeudado > 0
              ? `Saldo adeudado por profesionales ${monto(totals.saldoAdeudado)}`
              : 'Lo que le quedó a la plataforma'
          }
          destacado
        />
      </div>

      {datos.rows.length === 0 ? (
        <section className="grid justify-items-center gap-1.5 rounded-[14px] border border-line bg-white px-6 py-10 text-center">
          <h2 className="text-[15px] font-semibold text-brand-deep">{vacio}</h2>
          <p className="max-w-[420px] text-[13px] leading-[1.6] text-muted">
            Cuando un paciente pague un turno, el cobro aparece acá en la fila de su profesional.
          </p>
        </section>
      ) : (
        <section
          aria-labelledby="recaudacion-por-profesional"
          aria-busy={actualizando}
          className="overflow-hidden rounded-[14px] border border-line bg-white"
        >
          <h2 id="recaudacion-por-profesional" className="sr-only">
            Recaudación por profesional
          </h2>
          <div className="border-b border-line-soft p-3">
            <label className="block max-w-[360px]">
              <span className="sr-only">Buscar profesional</span>
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar profesional"
                className="h-10 w-full rounded-full border border-line-strong bg-white px-4 text-sm text-ink placeholder:text-muted-soft focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              />
            </label>
          </div>
          <div className="overflow-x-auto">
            <table
              aria-labelledby="recaudacion-por-profesional"
              className="w-full min-w-[1040px] whitespace-nowrap text-left text-sm"
            >
              <thead className="border-b border-line-soft text-[11px] uppercase tracking-[0.1em] text-muted">
                <tr>
                  {COLUMNAS.map((c) => {
                    const activa = orden.column === c.key;
                    return (
                      <th
                        key={c.key}
                        scope="col"
                        aria-sort={
                          activa ? (orden.direction === 'asc' ? 'ascending' : 'descending') : 'none'
                        }
                        className={`px-4 py-2 font-semibold ${c.numero ? 'text-right' : ''}`}
                      >
                        <button
                          type="button"
                          onClick={() => onOrden(c.key)}
                          className={`inline-flex items-center gap-1 rounded-md px-1 py-1 uppercase tracking-[0.1em] hover:text-brand-deep focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                            c.numero ? 'flex-row-reverse' : ''
                          } ${activa ? 'text-brand-deep' : ''}`}
                        >
                          {c.label}
                          <span aria-hidden="true" className={activa ? '' : 'opacity-0'}>
                            {orden.direction === 'asc' && activa ? '↑' : '↓'}
                          </span>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft tabular-nums">
                {filas.length === 0 && (
                  <tr>
                    <td colSpan={COLUMNAS.length} className="px-5 py-6 text-center text-muted">
                      Ningún profesional coincide con «{busqueda.trim()}».
                    </td>
                  </tr>
                )}
                {filas.map((f) => (
                  <tr key={f.professionalId}>
                    <td className="px-5 py-3">
                      <Link
                        to={`/admin/profesionales/${f.professionalId}`}
                        className="font-semibold text-brand-deep hover:text-brand-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        {f.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-right text-ink">{f.turnos}</td>
                    <td className="px-5 py-3 text-right text-ink">{monto(f.cobrado)}</td>
                    <td className="px-5 py-3 text-right text-muted">
                      {f.reembolsado > 0 ? `− ${monto(f.reembolsado)}` : '—'}
                      {f.contracargos ? (
                        <span className="block text-[11px] text-danger">
                          Contracargos − {monto(f.contracargos)}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold text-brand-hover">
                      {monto(f.comision)}
                    </td>
                    <td className="px-5 py-3 text-right text-muted">
                      {f.costoMercadoPago > 0 ? `− ${monto(f.costoMercadoPago)}` : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-bold text-brand-deep">
                      {monto(f.neto)}
                      {f.deudaRecuperada > 0 && (
                        <span className="block text-[11px] font-normal text-muted">
                          Saldo descontado − {monto(f.deudaRecuperada)}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right text-muted">
                      {f.aLiberar > 0 ? monto(f.aLiberar) : '—'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {f.saldoAdeudado > 0 ? (
                        <span className="inline-flex rounded-full bg-tag-warm px-2.5 py-1 text-xs font-semibold text-tag-warm-ink">
                          {monto(f.saldoAdeudado)}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-line bg-surface tabular-nums">
                <tr className="font-bold text-brand-deep">
                  <th scope="row" className="px-5 py-3 text-left">
                    Total
                  </th>
                  <td className="px-5 py-3 text-right">{totals.turnos}</td>
                  <td className="px-5 py-3 text-right">{monto(totals.cobrado)}</td>
                  <td className="px-5 py-3 text-right">{monto(totals.reembolsado)}</td>
                  <td className="px-5 py-3 text-right text-brand-hover">
                    {monto(totals.comision)}
                  </td>
                  <td className="px-5 py-3 text-right">{monto(totals.costoMercadoPago)}</td>
                  <td className="px-5 py-3 text-right">{monto(totals.neto)}</td>
                  <td className="px-5 py-3 text-right">{monto(totals.aLiberar)}</td>
                  <td className="px-5 py-3 text-right">{monto(totals.saldoAdeudado)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="border-t border-line-soft px-5 py-3 text-xs text-muted">
            <span className="font-semibold">Cargo de MercadoPago:</span> lo que cobra MercadoPago
            por procesar cada pago. Lo descuenta solo, del lado del profesional.
          </p>
        </section>
      )}
    </>
  );
}

function Total({
  etiqueta,
  valor,
  detalle,
  destacado = false,
}: {
  etiqueta: string;
  valor: string;
  detalle: string;
  destacado?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={etiqueta}
      className={`rounded-[14px] border p-5 ${
        destacado ? 'border-night bg-night text-white' : 'border-line bg-white'
      }`}
    >
      <p className={`${ROTULO} ${destacado ? 'text-brand-bright' : 'text-muted'}`}>{etiqueta}</p>
      <p
        className={`font-display mt-2 text-[30px] leading-none tabular-nums ${
          destacado ? 'text-white' : 'text-brand-deep'
        }`}
      >
        {valor}
      </p>
      <p className={`mt-2 text-xs ${destacado ? 'text-on-night' : 'text-muted'}`}>{detalle}</p>
    </div>
  );
}

function Esqueleto() {
  return (
    <div role="status" aria-label="Cargando la recaudación" className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[112px] animate-pulse rounded-[14px] bg-line-soft" />
        ))}
      </div>
      <div className="h-[240px] animate-pulse rounded-[14px] bg-line-soft" />
    </div>
  );
}
