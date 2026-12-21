import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { AdminDebt, ManualRefund } from '../features/admin/api/adminDebtsApi';
import { ReturnRefundDialog } from '../features/admin/components/ReturnRefundDialog';
import { SettleDebtDialog } from '../features/admin/components/SettleDebtDialog';
import { useAdminDebts, useManualRefunds } from '../features/admin/hooks/useAdmin';
import { formatMoney } from '../shared/lib/formatMoney';
import { Button } from '../shared/ui/Button';
import { matchesAll } from '../features/admin/lib/adminFilters';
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
  const reembolsos = useManualRefunds();
  const [aSaldar, setASaldar] = useState<AdminDebt | null>(null);
  const [aDevolver, setADevolver] = useState<ManualRefund | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; tipo: 'ok' | 'conflict' } | null>(null);

  return (
    <DashboardLayout
      // ENG-303: el título va una vez (antes «Deudas» arriba y «Deudas de
      // profesionales» abajo, con dos tipografías).
      barTitle="Deudas de profesionales"
      subtitle="Lo que los profesionales le deben a MediConnect por reembolsos que la plataforma cubrió. Se descuenta solo de sus próximos cobros."
    >
      {/* `minmax(0,1fr)`: sin esto la columna crece al ancho mínimo de las tablas
          y en el celular la página se mueve de costado (ENG-288). */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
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

        {reembolsos.isError ? (
          <p role="alert" className="text-sm text-danger">
            {reembolsos.error.message}
          </p>
        ) : (
          reembolsos.data &&
          reembolsos.data.length > 0 && (
            <Reembolsos reembolsos={reembolsos.data} onDevolver={setADevolver} />
          )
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

      <ReturnRefundDialog
        refund={aDevolver}
        onClose={() => setADevolver(null)}
        onDone={(texto, tipo) => {
          setAviso({ texto, tipo });
          if (tipo === 'conflict') void reembolsos.refetch();
        }}
      />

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

/**
 * ENG-261: reembolsos que MercadoPago no pudo devolver (con split, porque se
 * perdió el acceso a la cuenta del profesional). Hay que transferirle al paciente
 * y registrarlo. Solo aparece si hay alguno.
 */
function Reembolsos({
  reembolsos,
  onDevolver,
}: {
  reembolsos: ManualRefund[];
  onDevolver: (r: ManualRefund) => void;
}) {
  const total = reembolsos.reduce((s, r) => s + r.amount, 0);
  return (
    <section
      aria-labelledby="reembolsos-a-mano"
      className="overflow-hidden rounded-[14px] border border-tag-warm-dot/40 bg-white"
    >
      <div className="grid gap-1 border-b border-line-soft bg-tag-warm px-5 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="reembolsos-a-mano" className="text-[15px] font-semibold text-tag-warm-ink">
            {reembolsos.length === 1
              ? '1 reembolso para devolver a mano'
              : `${reembolsos.length} reembolsos para devolver a mano`}
          </h2>
          <p className="text-sm text-tag-warm-ink tabular-nums">
            Total <span className="font-semibold">{monto(total)}</span>
          </p>
        </div>
        <p className="text-[13px] leading-[1.6] text-tag-warm-ink">
          MercadoPago no pudo devolverlos. Transferile al paciente y registralo acá.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-line-soft text-[11px] uppercase tracking-[0.1em] text-muted">
            <tr>
              <th scope="col" className="px-5 py-3 font-semibold">
                Paciente
              </th>
              <th scope="col" className="px-5 py-3 font-semibold">
                Profesional
              </th>
              <th scope="col" className="px-5 py-3 text-right font-semibold">
                Monto
              </th>
              <th scope="col" className="px-5 py-3 font-semibold">
                Motivo
              </th>
              <th scope="col" className="px-5 py-3">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft tabular-nums">
            {reembolsos.map((r) => {
              const paciente = `${r.patient.firstName} ${r.patient.lastName}`;
              return (
                <tr key={r.id}>
                  <td className="whitespace-nowrap px-5 py-3">
                    <p className="font-semibold text-ink">{paciente}</p>
                    <p className="text-xs text-muted">
                      Turno del {FECHA.format(new Date(r.appointment.scheduledAt))}
                    </p>
                    <p className="mt-1 grid gap-0.5 text-xs">
                      <a
                        href={`mailto:${r.patient.email}`}
                        className="text-brand-deep hover:text-brand-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        {r.patient.email}
                      </a>
                      {r.patient.phone && (
                        <a
                          href={`tel:${r.patient.phone.replace(/[^\d+]/g, '')}`}
                          className="text-brand-deep hover:text-brand-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          {r.patient.phone}
                        </a>
                      )}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3">
                    <Link
                      to={`/admin/profesionales/${r.professional.id}`}
                      className="text-brand-deep hover:text-brand-hover hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {r.professional.firstName} {r.professional.lastName}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-ink">
                    {monto(r.amount)}
                  </td>
                  <td className="max-w-[280px] px-5 py-3 text-xs text-muted">
                    {/* ENG-303: sin motivo guardado la celda quedaba vacía. Con id de
                        MercadoPago es que lo rechazó sin decir por qué; sin id,
                        nunca se le llegó a pedir. */}
                    {r.reason ??
                      (r.mercadopagoRefundId
                        ? 'MercadoPago lo rechazó sin informar el motivo.'
                        : 'No se llegó a pedir a MercadoPago: devolverlo a mano.')}
                    {r.mercadopagoRefundId && (
                      <p className="mt-1 font-semibold text-tag-warm-ink">
                        Verificá en MercadoPago el reembolso {r.mercadopagoRefundId} antes de
                        transferir: lo puede acreditar igual.
                      </p>
                    )}
                    {r.manualCheck === 'CONFIRMADO_CON_EL_PACIENTE' && (
                      <p className="mt-1 font-semibold text-tag-warm-ink">
                        Sin la cuenta del profesional: confirmá con el paciente que no reclamó el
                        pago a su banco.
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <Button
                      variant="secondary"
                      onClick={() => onDevolver(r)}
                      aria-label={`Registrar devolución a ${paciente}`}
                    >
                      Registrar devolución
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

function Tabla({
  deudas: todas,
  onSaldar,
}: {
  deudas: AdminDebt[];
  onSaldar: (d: AdminDebt) => void;
}) {
  const total = todas.reduce((s, d) => s + d.balance, 0);
  const vencidas = todas.filter((d) => d.overdue).length;
  // ENG-294: buscar por profesional y ver solo las vencidas. El encabezado
  // sigue contando todas las abiertas.
  const [busqueda, setBusqueda] = useState('');
  const [soloVencidas, setSoloVencidas] = useState(false);
  const deudas = todas.filter(
    (d) =>
      (!soloVencidas || d.overdue) &&
      matchesAll(busqueda, [d.professional.firstName, d.professional.lastName]),
  );

  return (
    <section
      aria-labelledby="deudas-abiertas"
      className="overflow-hidden rounded-[14px] border border-line bg-white"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line-soft px-5 py-4">
        <h2 id="deudas-abiertas" className="text-[15px] font-semibold text-brand-deep">
          {todas.length === 1 ? '1 deuda abierta' : `${todas.length} deudas abiertas`}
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
      <div className="flex flex-wrap items-center gap-3 border-b border-line-soft px-5 py-3">
        <label className="min-w-[220px] flex-1">
          <span className="sr-only">Buscar profesional</span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar profesional"
            className="h-10 w-full max-w-[360px] rounded-full border border-line-strong bg-white px-4 text-sm text-ink placeholder:text-muted-soft focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
        </label>
        {vencidas > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-brand-deep">
            <input
              type="checkbox"
              checked={soloVencidas}
              onChange={(e) => setSoloVencidas(e.target.checked)}
              className="size-4 accent-brand-deep"
            />
            Solo vencidas
          </label>
        )}
      </div>
      {deudas.length === 0 && (
        <p className="px-5 py-6 text-center text-sm text-muted">
          Ninguna deuda coincide con la búsqueda.
        </p>
      )}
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
                        Suspendido del catálogo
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
