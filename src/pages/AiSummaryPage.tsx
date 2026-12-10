import { Link, Navigate, useParams } from 'react-router-dom';
import { AiSummaryReview } from '../features/ai-summaries/components/AiSummaryReview';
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

  return (
    <DashboardLayout barTitle="Resumen de la consulta">
      <section
        aria-label="Resumen de la consulta"
        className="mx-auto grid w-full max-w-[720px] gap-5 rounded-[16px] border border-line bg-white p-7"
      >
        <AiSummaryReview consultationId={consultationId} />
        <Link
          to="/mis-turnos"
          className="justify-self-start text-sm font-semibold text-brand-hover hover:underline"
        >
          Volver a mis turnos
        </Link>
      </section>
    </DashboardLayout>
  );
}
