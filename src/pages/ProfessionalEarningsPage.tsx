import { useState } from 'react';
import { formatDate, formatPrice } from '../features/appointments/lib/weeks';
import { cuando } from '../features/appointments/lib/timeline';
import { downloadEarningsXlsx } from '../features/earnings/api/earningsApi';
import { useMyDebts, useMyEarnings } from '../features/earnings/hooks/useEarnings';
import { PaymentAccountCard } from '../features/payment-account/components/PaymentAccountCard';
import { SplitActivationBanner } from '../features/payment-account/components/SplitActivationBanner';
import {
  currentMonth,
  earningChip,
  monthLabel,
  ORDER_OPTIONS,
  periodRange,
  releaseLabel,
  shortDateAR,
  STATE_OPTIONS,
  type PeriodKind,
} from '../features/earnings/lib/earnings';
import type {
  EarningRow,
  EarningsFilters,
  EarningsView,
  MyDebtsView,
} from '../features/earnings/types';
import { formatMoney } from '../shared/lib/formatMoney';
import { PeriodPicker } from '../features/earnings/components/PeriodPicker';
import { Button } from '../shared/ui/Button';
import { useMediaQuery } from '../shared/hooks/useMediaQuery';
import { DashboardLayout } from './DashboardLayout';

/** Menos que `md`: no entra la tabla de cobros (ENG-298). */
const NARROW_QUERY = '(max-width: 767px)';

const TONOS = {
  ok: 'bg-surface-teal text-brand-hover',
  warn: 'bg-tag-warm text-tag-warm-ink',
  neutral: 'bg-line-soft text-muted',
  bad: 'bg-danger/10 text-danger',
} as const;

const SELECT =
  'rounded-full border border-line-strong bg-white px-3.5 py-2 text-sm font-semibold text-brand-deep focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';

/**
 * Mis cobros (ENG-194): lo cobrado, lo reembolsado y el neto del período, y el
 * detalle por turno, con la descarga en Excel.
 *
 * El período se elige por mes, por los últimos 30 o 90 días, el año o un rango
 * a mano. Estado, paciente y orden filtran la tabla, y los totales y el Excel
 * siguen a lo que se ve: "cuánto le cobré a Fulano este año".
 *
 * Conciliación (ENG-213): por turno, la comisión de MediConnect, el costo de
 * MercadoPago, la deuda descontada y el neto, y cuándo se libera la plata. Los
 * números salen todos del backend; acá no se calcula nada. Si tiene un saldo
 * con MediConnect (ADR-019 §5), se avisa arriba con la fecha de baja.
 *
 * Solo muestra: el cobro va directo a la cuenta de MercadoPago del profesional,
 * sin liquidaciones de MediConnect. El período es por fecha de acreditación.
 */
export function ProfessionalEarningsPage() {
  const [tipo, setTipo] = useState<PeriodKind>('MES');
  const [mes, setMes] = useState(() => currentMonth());
  const [rango, setRango] = useState({ desde: '', hasta: '' });
  const [filtros, setFiltros] = useState<EarningsFilters>({});
  const [pagina, setPagina] = useState(1);
  const [excel, setExcel] = useState<{ cargando: boolean; error: string | null }>({
    cargando: false,
    error: null,
  });
  const periodo = periodRange(tipo, { mes, ...rango });
  const valido = 'from' in periodo;
  const { from, to } = valido ? periodo : { from: '', to: '' };
  const cobros = useMyEarnings(from, to, pagina, filtros, valido);
  const deudas = useMyDebts();
  const hayFiltros = !!(filtros.estado || filtros.paciente);

  function cambiar(cambio: () => void) {
    cambio();
    setPagina(1);
  }

  async function descargar() {
    setExcel({ cargando: true, error: null });
    try {
      const blob = await downloadEarningsXlsx(from, to, filtros);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `mis-cobros-${from}-a-${to}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      setExcel({ cargando: false, error: null });
    } catch (err) {
      setExcel({ cargando: false, error: (err as Error).message });
    }
  }

  return (
    <DashboardLayout barTitle="Mis cobros">
      <div className="grid gap-5">
        {/* ENG-255: el botón para vincular es la tarjeta de abajo. */}
        <SplitActivationBanner />
        <PaymentAccountCard />
        {deudas.data && deudas.data.totalBalance > 0 && (
          <AvisoDeuda deuda={deudas.data} moneda={cobros.data?.currency ?? 'ARS'} />
        )}
        <section
          aria-label="Período y filtros"
          className="grid gap-3 rounded-[14px] border border-line bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PeriodPicker
              value={{ tipo, mes, ...rango }}
              onChange={(p) =>
                cambiar(() => {
                  setTipo(p.tipo);
                  setMes(p.mes);
                  setRango({ desde: p.desde, hasta: p.hasta });
                })
              }
            />

            <Button
              variant="secondary"
              onClick={() => void descargar()}
              disabled={
                !valido || excel.cargando || !cobros.data || cobros.data.totals.turnos === 0
              }
            >
              {excel.cargando ? 'Generando…' : 'Exportar a Excel'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
            <label>
              <span className="sr-only">Estado</span>
              <select
                value={filtros.estado ?? ''}
                onChange={(e) =>
                  cambiar(() =>
                    setFiltros((f) => ({
                      ...f,
                      estado: (e.target.value || undefined) as EarningsFilters['estado'],
                    })),
                  )
                }
                className={SELECT}
              >
                <option value="">Todos los estados</option>
                {STATE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Paciente</span>
              <select
                value={filtros.paciente ?? ''}
                onChange={(e) =>
                  cambiar(() =>
                    setFiltros((f) => ({ ...f, paciente: e.target.value || undefined })),
                  )
                }
                className={SELECT}
              >
                <option value="">Todos los pacientes</option>
                {(cobros.data?.pacientes ?? []).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Orden</span>
              <select
                value={filtros.orden ?? 'RECIENTES'}
                onChange={(e) =>
                  cambiar(() =>
                    setFiltros((f) => ({
                      ...f,
                      orden: e.target.value as EarningsFilters['orden'],
                    })),
                  )
                }
                className={SELECT}
              >
                {ORDER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {hayFiltros && (
              <button
                type="button"
                onClick={() => cambiar(() => setFiltros((f) => ({ orden: f.orden })))}
                className="text-sm font-bold text-brand-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </section>

        {!valido ? (
          <p role="status" className="text-sm text-muted">
            {periodo.error}
          </p>
        ) : (
          <>
            {excel.error && (
              <p role="alert" className="text-sm text-danger">
                {excel.error}
              </p>
            )}
            {cobros.isPending ? (
              <Esqueleto />
            ) : cobros.isError && !cobros.data ? (
              <div role="alert" className="grid justify-items-start gap-3">
                <p className="text-sm text-danger">{cobros.error.message}</p>
                <Button variant="secondary" onClick={() => void cobros.refetch()}>
                  Reintentar
                </Button>
              </div>
            ) : (
              <Contenido
                datos={cobros.data}
                vacio={
                  hayFiltros
                    ? 'Ningún cobro coincide con los filtros'
                    : tipo === 'MES'
                      ? `No tuviste cobros en ${monthLabel(mes).toLowerCase()}`
                      : 'No tuviste cobros en este período'
                }
                pagina={pagina}
                onPagina={setPagina}
                actualizando={cobros.isFetching}
              />
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

function Contenido({
  datos,
  vacio,
  pagina,
  onPagina,
  actualizando,
}: {
  datos: EarningsView;
  vacio: string;
  pagina: number;
  onPagina: (p: number) => void;
  actualizando: boolean;
}) {
  const precio = (n: number) => formatPrice(n, datos.currency);
  // El desglose va con centavos: los renglones tienen que sumar exacto.
  const monto = (n: number) => formatMoney(n, datos.currency, 2);
  const { totals } = datos;
  const angosta = useMediaQuery(NARROW_QUERY);
  const descuentos = totals.comision + totals.costoMercadoPago + totals.deudaRecuperada;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Total
          etiqueta="Cobrado"
          valor={precio(totals.cobrado)}
          detalle={`${totals.turnos} ${totals.turnos === 1 ? 'turno' : 'turnos'}`}
        />
        <Total
          etiqueta="Reembolsado"
          valor={precio(totals.reembolsado)}
          detalle={[
            totals.pendiente > 0
              ? `${precio(totals.pendiente)} pendiente de devolver`
              : 'Devuelto a pacientes',
            totals.contracargos ? `${precio(totals.contracargos)} en contracargos` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
        <Total
          etiqueta="Comisión y costos"
          valor={monto(descuentos)}
          detalle={[
            `MediConnect ${monto(totals.comision)}`,
            `MercadoPago ${monto(totals.costoMercadoPago)}`,
            totals.deudaRecuperada > 0 ? `Saldo ${monto(totals.deudaRecuperada)}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
        <Total
          etiqueta="Neto"
          valor={monto(totals.neto)}
          detalle={
            totals.aLiberar > 0
              ? `${monto(totals.aLiberar)} a liberar · ${monto(totals.liberado)} disponible`
              : 'Lo que te queda'
          }
          destacado
        />
      </div>

      {totals.turnos === 0 ? (
        <section className="grid justify-items-center gap-1.5 rounded-[14px] border border-line bg-white px-6 py-10 text-center">
          <h2 className="text-[15px] font-semibold text-brand-deep">{vacio}</h2>
          <p className="max-w-[420px] text-[13px] leading-[1.6] text-muted">
            Cuando un paciente pague un turno, el cobro aparece acá con su fecha de acreditación.
          </p>
        </section>
      ) : (
        <section
          aria-labelledby="detalle-cobros"
          aria-busy={actualizando}
          className="overflow-hidden rounded-[14px] border border-line bg-white"
        >
          <h2 id="detalle-cobros" className="sr-only">
            Cobros por turno
          </h2>
          {/* ENG-298: en el celular la tabla de 9 columnas se corría de costado;
              ahí se ve una tarjeta por cobro (abajo). */}
          {angosta ? (
            <CobrosEnTarjetas filas={datos.rows} currency={datos.currency} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] whitespace-nowrap text-left text-sm">
                <thead className="border-b border-line-soft text-[11px] uppercase tracking-[0.1em] text-muted">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Cobro</th>
                    <th className="px-5 py-3 font-semibold">Turno</th>
                    <th className="px-5 py-3 font-semibold">Paciente</th>
                    <th className="px-5 py-3 text-right font-semibold">Monto</th>
                    <th className="px-5 py-3 text-right font-semibold">Reembolso</th>
                    <th className="px-5 py-3 text-right font-semibold">Comisión</th>
                    <th className="px-5 py-3 text-right font-semibold">Cargo de MercadoPago</th>
                    <th className="px-5 py-3 text-right font-semibold">Neto</th>
                    <th className="px-5 py-3 font-semibold">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-soft tabular-nums">
                  {datos.rows.map((fila) => {
                    const chip = earningChip(fila);
                    const liberacion = releaseLabel(fila);
                    return (
                      <tr key={fila.appointmentId}>
                        <td className="px-5 py-3 text-muted">{cuando(fila.paidAt)}</td>
                        <td className="px-5 py-3 text-ink">
                          {formatDate(fila.date)} · {fila.startTime}
                        </td>
                        <td className="px-5 py-3 font-semibold text-brand-deep">{fila.patient}</td>
                        <td
                          className={`px-5 py-3 text-right ${
                            fila.state === 'CONTRACARGO' ? 'text-muted line-through' : 'text-ink'
                          }`}
                        >
                          {precio(fila.amount)}
                        </td>
                        <td className="px-5 py-3 text-right text-muted">
                          {fila.refunded > 0 ? `− ${precio(fila.refunded)}` : '—'}
                        </td>
                        <td className="px-5 py-3 text-right text-muted">
                          {fila.commission == null ? (
                            <span
                              className="text-[12px]"
                              title="Pago anterior a la comisión de MediConnect"
                            >
                              Sin comisión
                            </span>
                          ) : (
                            <>
                              − {monto(fila.commission)}
                              <span className="block text-[11px]">{fila.commissionPercent} %</span>
                            </>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right text-muted">
                          {fila.mercadopagoFee == null ? (
                            <span className="text-[12px]">Sin informar</span>
                          ) : (
                            `− ${monto(fila.mercadopagoFee)}`
                          )}
                        </td>
                        <td className="px-5 py-3 text-right font-bold text-brand-deep">
                          {monto(fila.net)}
                          {fila.debtRecovered > 0 && (
                            <span className="block text-[11px] font-normal text-muted">
                              Saldo descontado − {monto(fila.debtRecovered)}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${TONOS[chip.tone]}`}
                          >
                            {chip.label}
                          </span>
                          {fila.state === 'CONTRACARGO' ? (
                            <span className="mt-1 block max-w-[220px] whitespace-normal text-[11px] text-muted">
                              El paciente desconoció el pago ante su banco. MercadoPago retuvo el
                              monto.
                            </span>
                          ) : (
                            liberacion && (
                              <span className="mt-1 block text-[11px] text-muted">
                                {liberacion}
                              </span>
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t border-line-soft px-5 py-3 text-xs text-muted">
            <span className="font-semibold">Cargo de MercadoPago:</span> lo que cobra MercadoPago
            por procesar el pago. Lo descuenta solo al acreditarse el cobro.
          </p>
          {(pagina > 1 || datos.hayMas) && (
            <div className="flex items-center justify-between border-t border-line-soft px-5 py-3 text-sm">
              <Button variant="ghost" onClick={() => onPagina(pagina - 1)} disabled={pagina === 1}>
                Anteriores
              </Button>
              <span className="text-muted">Página {pagina}</span>
              <Button variant="ghost" onClick={() => onPagina(pagina + 1)} disabled={!datos.hayMas}>
                Siguientes
              </Button>
            </div>
          )}
        </section>
      )}
    </>
  );
}

/**
 * Saldo con MediConnect por reembolsos que cubrió la plataforma (ADR-019 §5):
 * cuánto es, cuánto se descuenta de cada cobro y qué pasa si no se salda.
 */
/**
 * Mis cobros en el celular (ENG-298): la tabla de 9 columnas se corría de
 * costado. Una tarjeta por cobro, con el mismo desglose que la tabla.
 */
function CobrosEnTarjetas({ filas, currency }: { filas: EarningRow[]; currency: string }) {
  const precio = (n: number) => formatPrice(n, currency);
  const monto = (n: number) => formatMoney(n, currency, 2);
  return (
    <ul className="divide-y divide-line-soft tabular-nums">
      {filas.map((fila) => {
        const chip = earningChip(fila);
        const liberacion = releaseLabel(fila);
        return (
          <li key={fila.appointmentId} className="grid gap-2 px-4 py-3.5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-brand-deep">{fila.patient}</span>
                <span className="block text-[12px] text-muted">
                  Turno {formatDate(fila.date)} · {fila.startTime}
                </span>
              </span>
              <span
                className={`inline-flex flex-none rounded-full px-2.5 py-1 text-xs font-semibold ${TONOS[chip.tone]}`}
              >
                {chip.label}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
              <dt className="text-muted">Cobrado</dt>
              <dd
                className={`text-right ${
                  fila.state === 'CONTRACARGO' ? 'text-muted line-through' : 'text-ink'
                }`}
              >
                {precio(fila.amount)}
              </dd>
              {fila.refunded > 0 && (
                <>
                  <dt className="text-muted">Reembolso</dt>
                  <dd className="text-right text-muted">− {precio(fila.refunded)}</dd>
                </>
              )}
              <dt className="text-muted">Comisión</dt>
              <dd className="text-right text-muted">
                {fila.commission == null
                  ? 'Sin comisión'
                  : `− ${monto(fila.commission)} (${fila.commissionPercent} %)`}
              </dd>
              <dt className="text-muted">Cargo de MercadoPago</dt>
              <dd className="text-right text-muted">
                {fila.mercadopagoFee == null ? 'Sin informar' : `− ${monto(fila.mercadopagoFee)}`}
              </dd>
              {fila.debtRecovered > 0 && (
                <>
                  <dt className="text-muted">Saldo descontado</dt>
                  <dd className="text-right text-muted">− {monto(fila.debtRecovered)}</dd>
                </>
              )}
              <dt className="font-semibold text-brand-deep">Neto</dt>
              <dd className="text-right font-bold text-brand-deep">{monto(fila.net)}</dd>
            </dl>
            <p className="text-[11px] text-muted">
              {fila.state === 'CONTRACARGO'
                ? 'El paciente desconoció el pago ante su banco. MercadoPago retuvo el monto.'
                : [`Cobrado ${cuando(fila.paidAt)}`, liberacion].filter(Boolean).join(' · ')}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function AvisoDeuda({ deuda, moneda }: { deuda: MyDebtsView; moneda: string }) {
  const saldo = formatMoney(deuda.totalBalance, moneda, 2);
  return (
    <section
      role={deuda.delisted ? 'alert' : 'status'}
      aria-label="Saldo con MediConnect"
      className="grid gap-1 rounded-[14px] border border-line bg-tag-warm px-5 py-4 text-tag-warm-ink"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em]">Saldo con MediConnect</p>
      <p className="text-sm leading-[1.6]">
        Debés <strong className="tabular-nums">{saldo}</strong> por reembolsos que les hicimos a tus
        pacientes cuando tu cuenta de MercadoPago no tenía saldo. Lo vamos descontando de tus
        próximos cobros, hasta el {deuda.recoveryCapPercent} % de cada uno, o podés transferirlo y
        avisarnos.
      </p>
      <p className="text-sm font-semibold leading-[1.6]">
        {deuda.delisted
          ? 'Tu perfil no aparece en el catálogo hasta que se salde.'
          : deuda.nextDelistAt
            ? `Si no se salda antes del ${shortDateAR(deuda.nextDelistAt)}, tu perfil deja de aparecer en el catálogo.`
            : null}
      </p>
    </section>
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
      className={`rounded-[14px] border p-5 ${
        destacado ? 'border-night bg-night text-white' : 'border-line bg-white'
      }`}
    >
      <p
        className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${
          destacado ? 'text-brand-bright' : 'text-muted'
        }`}
      >
        {etiqueta}
      </p>
      <p
        className={`font-display mt-2 text-[32px] leading-none tabular-nums ${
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
    <div role="status" aria-label="Cargando tus cobros" className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[112px] animate-pulse rounded-[14px] bg-line-soft" />
        ))}
      </div>
      <div className="h-[240px] animate-pulse rounded-[14px] bg-line-soft" />
    </div>
  );
}
