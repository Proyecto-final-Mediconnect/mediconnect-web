import { useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useMyAppointments } from '../features/appointments/hooks/useAppointments';
import { useSession } from '../features/auth/hooks/useSession';
import { ClinicalEntryForm } from '../features/clinical-records/components/ClinicalEntryForm';
import { ClinicalRecord } from '../features/clinical-records/components/ClinicalRecord';
import { CorrectEntryForm } from '../features/clinical-records/components/CorrectEntryForm';
import { useClinicalRecord } from '../features/clinical-records/hooks/useClinicalRecord';
import type { ClinicalEntry } from '../features/clinical-records/types/clinicalRecord';
import { Button } from '../shared/ui/Button';
import { Modal } from '../shared/ui/Modal';
import { PatientDocumentsPanel } from '../features/patient-documents/components/PatientDocumentsPanel';
import { DashboardLayout } from './DashboardLayout';

/** Espeja el `@IsUUID('4')` del DTO del backend. */
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Historia clínica de un paciente, desde el profesional (ENG-58, ENG-60).
 *
 * Se llega desde "Mis turnos", que es lo que satisface el "durante y después
 * de la consulta" del criterio: durante, el profesional la abre en otra pestaña
 * mientras está en la videoconsulta; después, entra por el mismo lugar.
 *
 * **ENG-60 amplió lo que se ve acá.** Con ENG-58 el profesional leía solo las
 * entradas que él había firmado; hoy, teniendo un turno con el paciente, lee la
 * historia completa —también lo que escribieron otros profesionales—.
 *
 * `?consultation=<uuid>` asocia la entrada a la consulta en curso. Es opcional
 * porque una entrada cargada al otro día no tiene una consulta de la que colgar.
 *
 * **ENG-100 suma la corrección.** Cada entrada que el profesional firmó y que
 * todavía no tiene corrección ofrece "Corregir esta entrada", que abre el mismo
 * formulario con el contenido original cargado. La entrada corregida no se
 * modifica: la corrección es un asiento nuevo vinculado a ella.
 *
 * Hoy **nadie pasa ese parámetro**: la videoconsulta (ENG-56) ya está mergeada,
 * pero `POST /appointments/:id/video` devuelve la contraparte sin `id` y no
 * devuelve el `consultationId`, así que la pantalla de la consulta no tiene con
 * qué armar el enlace. El parámetro se acepta igual —la ruta funciona si alguien
 * lo pone— y el link queda pendiente de esos dos campos en el backend.
 */
export function PatientClinicalRecordPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const [searchParams] = useSearchParams();
  const nombre = useNombreDelPaciente(patientId);
  const { user } = useSession();
  const [altaAbierta, setAltaAbierta] = useState(false);
  // La entrada que se está corrigiendo, o `null` si el diálogo está cerrado. Se
  // guarda la entrada entera y no su id porque el formulario arranca con el
  // contenido original cargado.
  const [corrigiendo, setCorrigiendo] = useState<ClinicalEntry | null>(null);
  // ENG-303: sin turno con el paciente el backend responde 403. `ClinicalRecord`
  // ya lo explica; el panel de documentos lo repetía y «Agregar entrada» seguía
  // ofreciendo algo que el backend iba a rechazar. Es la misma query (react-query
  // la comparte), así que no suma un request.
  const record = useClinicalRecord(patientId ?? '');
  const sinAcceso = (record.error as Partial<{ status: number }> | null)?.status === 403;

  if (!patientId) return <Navigate to="/mis-turnos" replace />;

  // Se descarta si no tiene forma de UUID en vez de mandarlo igual: el backend
  // lo valida con `@IsUUID('4')` y rechaza el request entero, con un mensaje que
  // no corresponde a ningún campo visible del formulario. Quien escribió una
  // evolución larga la perdería sin entender por qué, y sin poder arreglarlo
  // desde la pantalla. Asociar la entrada a una consulta es un extra: no vale
  // perder el asiento por un parámetro mal copiado.
  const consultationId = UUID_V4.test(searchParams.get('consultation') ?? '')
    ? (searchParams.get('consultation') ?? undefined)
    : undefined;

  return (
    <DashboardLayout
      barTitle="Historia clínica"
      greeting={nombre ?? undefined}
      action={
        sinAcceso ? undefined : (
          <Button type="button" onClick={() => setAltaAbierta(true)}>
            Agregar entrada
          </Button>
        )
      }
    >
      {/* Lo que trajo el paciente (ENG-164), arriba y aparte de lo firmado. */}
      {!sinAcceso && (
        <div className="mb-6 empty:hidden">
          <PatientDocumentsPanel patientId={patientId} />
        </div>
      )}

      <ClinicalRecord
        patientId={patientId}
        paciente={nombre ?? undefined}
        // Con ENG-60 el vacío pasó a ser literal: si no hay entradas, este
        // paciente no tiene historia clínica. Antes podía haber una historia
        // entera escrita por otros e invisible para quien miraba, y por eso el
        // texto no podía decir "no hay entradas" a secas.
        emptyText="Este paciente todavía no tiene entradas en su historia clínica. La primera la podés cargar desde “Agregar entrada”."
        scopeNote="Ves la historia completa, incluidas las entradas firmadas por otros profesionales. Los registros cerrados no se editan: si hubo una corrección, aparece como una entrada nueva vinculada al original."
        viewerId={user?.id}
        onCorregir={setCorrigiendo}
      />

      {/* El alta vive acá y no adentro de `ClinicalRecord`: es de esta pantalla,
          no de la historia. El paciente ve la misma lista y no la tiene, porque
          quien firma un asiento clínico es el profesional. */}
      <Modal
        open={altaAbierta}
        titulo="Agregar una entrada"
        descripcion={
          nombre
            ? `Se guarda en la historia clínica de ${nombre}, firmada por vos.`
            : 'Se guarda firmada por vos.'
        }
        onClose={() => setAltaAbierta(false)}
      >
        <ClinicalEntryForm
          patientId={patientId}
          consultationId={consultationId}
          onSaved={() => setAltaAbierta(false)}
          onCancel={() => setAltaAbierta(false)}
        />
      </Modal>

      {/* La corrección (ENG-100). El diálogo se monta solo cuando hay una entrada
          elegida: así el formulario arranca de cero cada vez y no queda con el
          contenido de la entrada anterior cargado. */}
      <Modal
        open={corrigiendo !== null}
        titulo="Corregir una entrada"
        descripcion="La entrada original se conserva. Esto agrega un registro nuevo vinculado a ella, firmado por vos."
        onClose={() => setCorrigiendo(null)}
      >
        {corrigiendo && (
          <CorrectEntryForm
            patientId={patientId}
            entry={corrigiendo}
            onSaved={() => setCorrigiendo(null)}
            onCancel={() => setCorrigiendo(null)}
          />
        )}
      </Modal>
    </DashboardLayout>
  );
}

/**
 * De quién es esta historia.
 *
 * La URL trae un UUID y las entradas dicen quién las firmó, pero **ninguna dice
 * el nombre del titular**: el endpoint de la HC no lo devuelve. Sin esto la
 * pantalla decía "Historia clínica" a secas, y un profesional con dos pestañas
 * abiertas no tenía cómo saber cuál era cuál — en un asiento clínico eso es
 * escribirle en la historia equivocada a alguien.
 *
 * Sale de `/appointments/me`, que ya devuelve la contraparte de cada turno y es
 * la misma lista por la que se llegó hasta acá: no hace falta endpoint nuevo. Si
 * no aparece —un profesional que escribió entradas pero cuyo turno ya no está en
 * la lista— se devuelve `null` y la pantalla se muestra sin nombre, que es
 * preferible a no mostrar la historia.
 */
function useNombreDelPaciente(patientId: string | undefined): string | null {
  const { data } = useMyAppointments(!!patientId);

  if (!patientId || !data) return null;

  const turno = data.find((a) => a.patient?.id === patientId);
  return turno?.patient ? `${turno.patient.firstName} ${turno.patient.lastName}` : null;
}
