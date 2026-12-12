import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { AdminDebt } from '../features/admin/api/adminDebtsApi';
import { SettleDebtDialog } from '../features/admin/components/SettleDebtDialog';
import { useAdminDebts } from '../features/admin/hooks/useAdmin';
import { formatMoney } from '../shared/lib/formatMoney';
import { Button } from '../shared/ui/Button';
import { DashboardLayout } from './DashboardLayout';

const FECHA = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'America/Argentina/Buenos_Aires',
});

const monto = (n: number) => formatMoney(n, 'ARS', 2);

/**
 * Deudas de los profesionales (ENG-253, ADR-019 §5).
 *
 * Una deuda nace cuando MediConnect le devuelve al paciente un reembolso que no
 * pudo salir de la cuenta del profesional. Se recupera sola de sus cobros
 * siguientes; si a la fecha de baja sigue abierta, el profesional sale del
 * catálogo. Acá el administrador las ve y registra las que se pagaron por fuera.
 */
export function AdminDebtsPage() {
  const deudas = useAdminDebts();
  const [aSaldar, setASaldar] = useState<AdminDebt | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; tipo: 'ok' | 'conflict' } | null>(null);

  return (
    <DashboardLayout
      barTitle="Deudas"
      greeting="Deudas de profesionales"
      subtitle="Lo que los profesionales le deben a MediConnect por reembolsos que la plataforma cubrió. Se descuenta solo de sus próximos cobros."
    >
      <div className="grid gap-5">
        {aviso && (
          <div
            role="status"
            className={`flex items-start justify-between gap-3 rounded-[14px] border px-4 py-3 text-sm ${
              aviso.tipo === 'ok'
                ? 'border-brand/30 bg-surface-teal text-brand-deep'
                : 'border-tag-warm-dot/40 bg-tag-warm text-tag-warm-ink'
            }`}
          >
            <p>{aviso.texto}</p>
            <button
              type="button"
              onClick={() => setAviso(null)}
              aria-label="Cerrar aviso"
              className="font-semibold hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              ✕
            </button>
          </div>
        )}

        {deudas.isPending ? (
          <div className="h-48 animate-pulse rounded-[14px] bg-line-soft" aria-hidden="true" />
        ) : deudas.isError ? (
          <div
            role="alert"
            className="grid justify-items-start gap-3 rounded-[14px] border border-danger/30 bg-danger/5 px-5 py-4"
          >
            <p className="text-sm text-danger">{deudas.error.message}</p>
            <Button variant="secondary" onClick={() => void deudas.refetch()}>
              Reintentar
            </Button>
          </div>
        ) : deudas.data.length === 0 ? (
          <section className="grid justify-items-center gap-1.5 rounded-[14px] border border-line bg-white px-6 py-10 text-center">
            <h2 className="text-[15px] font-semibold text-brand-deep">No hay deudas abiertas</h2>
            <p className="max-w-[440px] text-[13px] leading-[1.6] text-muted">
              Si un reembolso no puede salir de la cuenta de un profesional, MediConnect se lo
              devuelve al paciente y la deuda aparece acá.
            </p>
          </section>
        ) : (
          <Tabla deudas={deudas.data} onSaldar={setASaldar} />
        )}
      </div>

      <SettleDebtDialog
        debt={aSaldar}
        onClose={() => setASaldar(null)}
        onDone={(texto, tipo) => {
          setAviso({ texto, tipo });
          if (tipo === 'conflict') void deudas.refetch();
        }}
      />
    </DashboardLayout>
  );
}

function Tabla({ deudas, onSaldar }: { deudas: AdminDebt[]; onSaldar: (d: AdminDebt) => void }) {
  const total = deudas.reduce((s, d) => s + d.balance, 0);
  const vencidas = deudas.filter((d) => d.overdue).length;

  return (
    <section
      aria-labelledby="deudas-abiertas"
      className="overflow-hidden rounded-[14px] border border-line bg-white"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line-soft px-5 py-4">
        <h2 id="deudas-abiertas" className="text-[15px] font-semibold text-brand-deep">
          {deudas.length === 1 ? '1 deuda abierta' : `${deudas.length} deudas abiertas`}
        </h2>
        <p className="text-sm text-muted tabular-nums">
          Saldo total <span className="font-semibold text-ink">{monto(total)}</span>
          {vencidas > 0 && (
            <>
              {' · '}
              <span className="font-semibold text-danger">
                {vencidas === 1 ? '1 vencida' : `${vencidas} vencidas`}
              </span>
            </>
          )}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] whitespace-nowrap text-left text-sm">
          <thead className="border-b border-line-soft text-[11px] uppercase tracking-[0.1em] text-muted">
            <tr>
              <th scope="col" className="px-5 py-3 font-semibold">
                Profesional
              </th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">
                Monto
              </th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">
                Recuperado
              </th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">
                Saldo
              </th>
              <th scope="col" className="px-5 py-3 font-semibold">
                Catálogo
              </th>
              <th scope="col" className="px-5 py-3">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft tabular-nums">
            {deudas.map((d) => {
              const nombre = `${d.professional.firstName} ${d.professional.lastName}`;
              const recuperado = d.amount - d.balance;
              return (
                <tr key={d.id}>
                  <td className="px-5 py-3">
                    <Link
                      to={`/admin/profesionales/${d.professional.id}`}
                      className="font-semibold text-brand-deep hover:text-brand-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {nombre}
                    </Link>
                    <p className="text-xs text-muted">
                      Desde el {FECHA.format(new Date(d.createdAt))}
                    </p>
                  </td>
                  <td className="px-5 py-3 text-right text-ink">{monto(d.amount)}</td>
                  <td className="px-5 py-3 text-right text-muted">
                    {recuperado > 0 ? monto(recuperado) : '—'}
                  </td>
                  <td className="px-5 py-3 text-right font-semibold text-ink">
                    {monto(d.balance)}
                  </td>
                  <td className="px-5 py-3">
                    {d.overdue ? (
                      <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-semibold text-danger">
                        Dado de baja del catálogo
                      </span>
                    ) : (
                      <span className="rounded-full bg-tag-warm px-2.5 py-0.5 text-xs font-semibold text-tag-warm-ink">
                        Vence el {FECHA.format(new Date(d.delistAt))}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button
                      variant="secondary"
                      onClick={() => onSaldar(d)}
                      aria-label={`Registrar pago de ${nombre}`}
                    >
                      Registrar pago
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
