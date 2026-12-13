import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { AiSummaryReview } from '../features/ai-summaries/components/AiSummaryReview';
import { ConfirmDialog } from '../shared/ui/ConfirmDialog';
import { DashboardLayout } from './DashboardLayout';

/** Espeja el `ParseUUIDPipe` del backend. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Revisión del resumen con IA de una consulta (ENG-214). Se llega desde el aviso
 * "Resumen listo para revisar" de la campanita.
 */
export function AiSummaryPage() {
  const { consultationId } = useParams<{ consultationId: string }>();
  if (!consultationId || !UUID.test(consultationId)) {
    return <Navigate to="/mis-turnos" replace />;
  }
  return <AiSummaryPageContent consultationId={consultationId} />;
}

function AiSummaryPageContent({ consultationId }: { consultationId: string }) {
  const navigate = useNavigate();
  // Salir con el borrador editado pierde los cambios: se confirma antes.
  const [conCambios, setConCambios] = useState(false);
  const [confirmarSalida, setConfirmarSalida] = useState(false);

  return (
    <DashboardLayout barTitle="Resumen de la consulta">
      <section
        aria-label="Resumen de la consulta"
        className="mx-auto grid w-full max-w-[720px] gap-5 rounded-[16px] border border-line bg-white p-7"
      >
        <AiSummaryReview consultationId={consultationId} onDirtyChange={setConCambios} />
        <Link
          to="/mis-turnos"
          onClick={(event) => {
            if (!conCambios) return;
            event.preventDefault();
            setConfirmarSalida(true);
          }}
          className="justify-self-start text-sm font-semibold text-brand-hover hover:underline"
        >
          Volver a mis turnos
        </Link>
      </section>
      <ConfirmDialog
        open={confirmarSalida}
        titulo="¿Salir sin guardar el resumen?"
        confirmar="Salir sin guardar"
        cancelar="Seguir revisando"
        destructivo
        onCancel={() => setConfirmarSalida(false)}
        onConfirm={() => {
          setConfirmarSalida(false);
          void navigate('/mis-turnos');
        }}
      >
        <p>Los cambios que hiciste en el borrador se pierden.</p>
      </ConfirmDialog>
    </DashboardLayout>
  );
}
