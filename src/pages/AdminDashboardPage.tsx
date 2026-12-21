import { Link } from 'react-router-dom';
import {
  useAdminDebts,
  useAdminProfile,
  useLicenseQueue,
  useManualRefunds,
} from '../features/admin/hooks/useAdmin';
import { DashboardLayout } from './DashboardLayout';

/**
 * Panel del administrador (ENG-240): el equipo de MediConnect, que administra a
 * los profesionales (ENG-220).
 *
 * Confirma el acceso con `GET /admin/me` en lugar de confiar solo en el rol que
 * la web tiene en memoria: si el backend dice que no, el panel no se muestra.
 * Se llena con la gestión de médicos: validar matrículas (ENG-192), el listado y
 * la suspensión de profesionales (ENG-241) y el panel de plataforma (ENG-195).
 * Lleva a las seis secciones del menú, y avisa arriba de todo si hay
 * reembolsos para devolver a mano (ENG-297).
 */
export function AdminDashboardPage() {
  const admin = useAdminProfile();
  const pendientes = useLicenseQueue('PENDIENTE_VALIDACION_MATRICULA');
  const cuantos = pendientes.data?.length ?? 0;
  const deudas = useAdminDebts();
  const abiertas = (deudas.data ?? []).filter((d) => d.status === 'ABIERTA').length;
  const reembolsos = useManualRefunds();
  const aDevolver = (reembolsos.data ?? []).filter((r) => !r.returnedAt).length;

  return (
    <DashboardLayout barTitle="Panel">
      {admin.isPending ? (
        <p role="status" aria-live="polite" className="text-sm text-muted">
          Cargando el panel…
        </p>
      ) : admin.isError ? (
        <div
          role="alert"
          className="rounded-[14px] border border-danger/30 bg-danger/5 px-5 py-4 text-sm text-danger"
        >
          <p>{admin.error.message}</p>
          <button
            type="button"
            onClick={() => void admin.refetch()}
            className="mt-2 font-semibold underline"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <div className="grid gap-5">
          {/* ENG-297: lo que hay que devolver a mano no puede quedar escondido en
              Deudas; es plata de un paciente esperando. */}
          {aDevolver > 0 && (
            <Link
              to="/admin/deudas#reembolsos-a-mano"
              role="alert"
              className="flex max-w-[1060px] items-center justify-between gap-4 rounded-[14px] border border-tag-warm-ink/30 bg-tag-warm px-5 py-4 transition-colors hover:border-tag-warm-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <span>
                <span className="block text-[15px] font-bold text-tag-warm-ink">
                  {aDevolver === 1
                    ? 'Hay 1 reembolso para devolver a mano'
                    : `Hay ${aDevolver} reembolsos para devolver a mano`}
                </span>
                <span className="block text-sm text-tag-warm-ink">
                  MercadoPago no pudo devolverlo solo: hay que transferirle al paciente y marcarlo
                  como devuelto.
                </span>
              </span>
              <span aria-hidden="true" className="text-tag-warm-ink">
                ›
              </span>
            </Link>
          )}

          <div className="grid max-w-[1060px] gap-4 sm:grid-cols-2">
            {/* Lo que espera una acción: un profesional pendiente no aparece en el
                catálogo hasta que se valida su matrícula (ENG-192). */}
            <Tarjeta
              to="/admin/matriculas"
              titulo="Matrículas"
              detalle={
                pendientes.isPending
                  ? 'Cargando…'
                  : cuantos === 0
                    ? 'No hay profesionales esperando validación.'
                    : cuantos === 1
                      ? '1 profesional espera la validación de su matrícula.'
                      : `${cuantos} profesionales esperan la validación de su matrícula.`
              }
            />
            <Tarjeta
              to="/admin/profesionales"
              titulo="Profesionales"
              detalle="Todos los profesionales, su actividad, y suspenderlos o reactivarlos."
            />
            <Tarjeta
              to="/admin/plataforma"
              titulo="Plataforma"
              detalle="Cómo se usa MediConnect y si la historia clínica sigue íntegra."
            />
            <Tarjeta
              to="/admin/recaudacion"
              titulo="Recaudación"
              detalle="Lo cobrado por la plataforma y lo que queda por conciliar con MercadoPago."
            />
            <Tarjeta
              to="/admin/comisiones"
              titulo="Comisiones"
              detalle="El porcentaje que se queda MediConnect de cada consulta."
            />
            <Tarjeta
              to="/admin/deudas"
              titulo="Deudas"
              detalle={
                deudas.isPending
                  ? 'Cargando…'
                  : abiertas === 0
                    ? 'Ningún profesional debe plata a la plataforma.'
                    : abiertas === 1
                      ? '1 deuda abierta de un profesional.'
                      : `${abiertas} deudas abiertas de profesionales.`
              }
            />
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

function Tarjeta({ to, titulo, detalle }: { to: string; titulo: string; detalle: string }) {
  return (
    <Link
      to={to}
      className="flex items-center justify-between gap-4 rounded-[14px] border border-line bg-white px-5 py-4 transition-colors hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <span>
        <span className="block text-[15px] font-bold text-brand-deep">{titulo}</span>
        <span className="block text-sm text-muted">{detalle}</span>
      </span>
      <span aria-hidden="true" className="text-muted-soft">
        ›
      </span>
    </Link>
  );
}
