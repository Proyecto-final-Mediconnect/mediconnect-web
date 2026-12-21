import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { RequireAuth } from './features/auth/components/RequireAuth';
import { AppointmentConfirmedPage } from './pages/AppointmentConfirmedPage';
import { AppointmentDetailPage } from './pages/AppointmentDetailPage';
import { BookAppointmentPage } from './pages/BookAppointmentPage';
import { CatalogPage } from './pages/CatalogPage';
import { EmergencyViewPage } from './pages/EmergencyViewPage';
import { MediPassPage } from './pages/MediPassPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { MessagesPage } from './pages/MessagesPage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { LegalPage } from './pages/LegalPage';
import { LoginPage } from './pages/LoginPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { MyAppointmentsPage } from './pages/MyAppointmentsPage';
import { MyClinicalRecordPage } from './pages/MyClinicalRecordPage';
import { PatientDashboardPage } from './pages/PatientDashboardPage';
import { PaymentPage } from './pages/PaymentPage';
import { ProfessionalDashboardPage } from './pages/ProfessionalDashboardPage';
import { ProfessionalPublicProfilePage } from './pages/ProfessionalPublicProfilePage';
import { ProfessionalRegisterPage } from './pages/ProfessionalRegisterPage';
import { ProfessionalProfilePage } from './pages/ProfessionalProfilePage';
import { ProfessionalEarningsPage } from './pages/ProfessionalEarningsPage';
import { ProfessionalPatientsPage } from './pages/ProfessionalPatientsPage';
import { ProfessionalReviewsPage } from './pages/ProfessionalReviewsPage';
import { ProfessionalSchedulePage } from './pages/ProfessionalSchedulePage';
import { PatientCatalogPage } from './pages/PatientCatalogPage';
import { PatientClinicalRecordPage } from './pages/PatientClinicalRecordPage';
import { PatientProfessionalProfilePage } from './pages/PatientProfessionalProfilePage';
import { PatientProfilePage } from './pages/PatientProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { LazyRoute } from './shared/ui/LazyRoute';

/**
 * Pantallas que se bajan recién cuando se abren (`lazy`): las del administrador,
 * que usa una sola persona, y la videoconsulta, que trae la integración con Daily.
 * El resto va en el paquete principal: separarlas todas agrega una espera en
 * cada navegación y casi no achica la primera carga, que es React, el router y
 * Sentry.
 */
const VideoConsultationPreviewPage = lazy(() =>
  import('./dev/VideoConsultationPreviewPage').then((m) => ({
    default: m.VideoConsultationPreviewPage,
  })),
);
const AdminCommissionsPage = lazy(() =>
  import('./pages/AdminCommissionsPage').then((m) => ({ default: m.AdminCommissionsPage })),
);
const AdminDebtsPage = lazy(() =>
  import('./pages/AdminDebtsPage').then((m) => ({ default: m.AdminDebtsPage })),
);
const AdminEarningsPage = lazy(() =>
  import('./pages/AdminEarningsPage').then((m) => ({ default: m.AdminEarningsPage })),
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminLicensesPage = lazy(() =>
  import('./pages/AdminLicensesPage').then((m) => ({ default: m.AdminLicensesPage })),
);
const AdminPlatformPage = lazy(() =>
  import('./pages/AdminPlatformPage').then((m) => ({ default: m.AdminPlatformPage })),
);
const AdminProfessionalDetailPage = lazy(() =>
  import('./pages/AdminProfessionalDetailPage').then((m) => ({
    default: m.AdminProfessionalDetailPage,
  })),
);
const AdminProfessionalsPage = lazy(() =>
  import('./pages/AdminProfessionalsPage').then((m) => ({ default: m.AdminProfessionalsPage })),
);
// La revisión del resumen con IA (ENG-214) se abre solo desde su aviso.
const AiSummaryPage = lazy(() =>
  import('./pages/AiSummaryPage').then((m) => ({ default: m.AiSummaryPage })),
);
const VideoConsultationPage = lazy(() =>
  import('./pages/VideoConsultationPage').then((m) => ({ default: m.VideoConsultationPage })),
);

function App() {
  return (
    <Routes>
      {/* Públicas */}
      <Route path="/" element={<LandingPage />} />
      {/* Catálogo público (ENG-49): la búsqueda de profesionales no requiere
          sesión, así que va sin guard. */}
      <Route path="/profesionales" element={<CatalogPage />} />
      {/* Perfil público de un profesional (ENG-50): tampoco requiere sesión.
          Es el paso intermedio entre el catálogo y la reserva. Convive con
          `/profesionales/:professionalId/turnos` — React Router ordena por
          especificidad, no por declaración, así que la ruta de turnos gana
          sobre esta cuando el path tiene el segmento extra. */}
      <Route path="/profesionales/:professionalId" element={<ProfessionalPublicProfilePage />} />
      <Route path="/ingresar" element={<LoginPage />} />
      <Route path="/registro" element={<RegisterPage />} />
      <Route path="/recuperar-contrasena" element={<ForgotPasswordPage />} />
      <Route path="/restablecer-contrasena" element={<ResetPasswordPage />} />
      <Route path="/registro/profesional" element={<ProfessionalRegisterPage />} />
      {/* Pública: se lee antes de crear la cuenta (ENG-140). */}
      <Route path="/legales" element={<LegalPage />} />

      {/* Privadas — un dashboard por rol (ENG-44) */}
      {/* Los dos perfiles quedaron sin guard desde antes de que existiera
          `RequireAuth`, y se defendían solos redirigiendo ante el 401. Andaba,
          pero dejaba cinco pantallas privadas con dos criterios distintos y nada
          que explicara por qué estas dos eran la excepción. */}
      <Route
        path="/perfil"
        element={
          <RequireAuth allow={['PROFESIONAL']}>
            <ProfessionalProfilePage />
          </RequireAuth>
        }
      />
      <Route
        path="/perfil/paciente"
        element={
          <RequireAuth allow={['PACIENTE']}>
            <PatientProfilePage />
          </RequireAuth>
        }
      />
      <Route
        path="/paciente"
        element={
          <RequireAuth allow={['PACIENTE']}>
            <PatientDashboardPage />
          </RequireAuth>
        }
      />
      <Route
        path="/profesional"
        element={
          <RequireAuth allow={['PROFESIONAL']}>
            <ProfessionalDashboardPage />
          </RequireAuth>
        }
      />
      {/* Panel del administrador (ENG-240): el equipo de MediConnect. */}
      <Route
        path="/admin"
        element={
          <RequireAuth allow={['ADMINISTRADOR']}>
            <LazyRoute title="Panel">
              <AdminDashboardPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      {/* Listado y detalle de profesionales; suspender y reactivar (ENG-241). */}
      <Route
        path="/admin/profesionales"
        element={
          <RequireAuth allow={['ADMINISTRADOR']}>
            <LazyRoute title="Profesionales">
              <AdminProfessionalsPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      <Route
        path="/admin/profesionales/:professionalId"
        element={
          <RequireAuth allow={['ADMINISTRADOR']}>
            <LazyRoute title="Profesionales">
              <AdminProfessionalDetailPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      {/* Métricas de la plataforma e integridad de la historia clínica (ENG-195). */}
      <Route
        path="/admin/plataforma"
        element={
          <RequireAuth allow={['ADMINISTRADOR']}>
            <LazyRoute title="Plataforma">
              <AdminPlatformPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      {/* Recaudación por profesional (ENG-251). */}
      <Route
        path="/admin/recaudacion"
        element={
          <RequireAuth allow={['ADMINISTRADOR']}>
            <LazyRoute title="Recaudación">
              <AdminEarningsPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      {/* Comisiones y reglas de deuda (ENG-258). */}
      <Route
        path="/admin/comisiones"
        element={
          <RequireAuth allow={['ADMINISTRADOR']}>
            <LazyRoute title="Comisiones">
              <AdminCommissionsPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      {/* Deudas de los profesionales (ENG-253). */}
      <Route
        path="/admin/deudas"
        element={
          <RequireAuth allow={['ADMINISTRADOR']}>
            <LazyRoute title="Deudas">
              <AdminDebtsPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      {/* Validar o rechazar matrículas (ENG-192). */}
      <Route
        path="/admin/matriculas"
        element={
          <RequireAuth allow={['ADMINISTRADOR']}>
            <LazyRoute title="Matrículas">
              <AdminLicensesPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      {/* La agenda es del profesional: va protegida por rol, a diferencia de
          /perfil, que quedó público por la deuda que arrastra ENG-48. */}
      <Route
        path="/profesional/agenda"
        element={
          <RequireAuth allow={['PROFESIONAL']}>
            <ProfessionalSchedulePage />
          </RequireAuth>
        }
      />
      {/* Mis pacientes (ENG-197). */}
      <Route
        path="/profesional/pacientes"
        element={
          <RequireAuth allow={['PROFESIONAL']}>
            <ProfessionalPatientsPage />
          </RequireAuth>
        }
      />
      {/* Reservar un turno con un profesional (ENG-54). Solo PACIENTE: es la
          historia "como paciente autenticado". Se entra desde el catálogo
          (ENG-49) o el perfil público (ENG-50), los dos en revisión. */}
      <Route
        path="/profesionales/:professionalId/turnos"
        element={
          <RequireAuth allow={['PACIENTE']}>
            <BookAppointmentPage />
          </RequireAuth>
        }
      />
      {/* Mis turnos (ENG-55). Los dos roles, una sola ruta: `/appointments/me`
          devuelve los turnos donde el usuario es paciente o profesional. */}
      <Route
        path="/mis-turnos"
        element={
          <RequireAuth allow={['PACIENTE', 'PROFESIONAL']}>
            <MyAppointmentsPage />
          </RequireAuth>
        }
      />
      {/* Mensajes (ENG-70). Los dos roles: el chat es entre paciente y
          profesional. Con `:conversationId` abre esa conversación; `nuevo/…` es
          el borrador de un chat que se crea con el primer mensaje. La ruta
          estática le gana a la dinámica, así "nuevo" no se lee como un id. */}
      <Route
        path="/mensajes/:conversationId?"
        element={
          <RequireAuth allow={['PACIENTE', 'PROFESIONAL']}>
            <MessagesPage />
          </RequireAuth>
        }
      />
      <Route
        path="/mensajes/nuevo/:contraparteId"
        element={
          <RequireAuth allow={['PACIENTE', 'PROFESIONAL']}>
            <MessagesPage />
          </RequireAuth>
        }
      />
      {/* El catálogo dentro de la app: mismo contenido que `/profesionales`,
          pero con la barra lateral. La pública sigue existiendo para quien llega
          sin cuenta, y no pide la sesión a propósito — por eso son dos rutas y no
          una que elija el marco. */}
      <Route
        path="/buscar"
        element={
          <RequireAuth allow={['PACIENTE', 'PROFESIONAL']}>
            <PatientCatalogPage />
          </RequireAuth>
        }
      />
      <Route
        path="/buscar/:professionalId"
        element={
          <RequireAuth allow={['PACIENTE', 'PROFESIONAL']}>
            <PatientProfessionalProfilePage />
          </RequireAuth>
        }
      />
      {/* Mi historia clínica (ENG-59). Solo PACIENTE: el profesional llega a la
          HC de un paciente por `/pacientes/:patientId/historia-clinica`, que es
          otra pantalla y otro alcance. Acá no hay parámetro — la única historia
          que un paciente puede ver es la suya, y el id sale de la sesión. */}
      <Route
        path="/mi-historia-clinica"
        element={
          <RequireAuth allow={['PACIENTE']}>
            <MyClinicalRecordPage />
          </RequireAuth>
        }
      />
      {/* MediPass (EP-05). Es del paciente. */}
      <Route
        path="/medipass"
        element={
          <RequireAuth allow={['PACIENTE']}>
            <MediPassPage />
          </RequireAuth>
        }
      />
      {/* Pública: la abre un médico de guardia que escaneó el QR con la cámara,
          sin cuenta (ENG-135, ENG-73). Entra con el código, no con sesión. */}
      <Route path="/medipass/emergencia" element={<EmergencyViewPage />} />

      {/* Derechos ARCO (ENG-86), para los tres roles y sin exigir la aceptación. */}
      <Route
        path="/privacidad"
        element={
          <RequireAuth skipLegal>
            <PrivacyPage />
          </RequireAuth>
        }
      />
      {/* Pago del turno con MercadoPago (ENG-63) y confirmación (ENG-64). Solo
          PACIENTE: el que paga la consulta es quien la reservó. La ruta de pago es
          también la vuelta desde MercadoPago (`?resultado=…`). */}
      {/* Detalle de un turno (ENG-178): datos, qué pasó y acciones. */}
      <Route
        path="/turnos/:appointmentId"
        element={
          <RequireAuth allow={['PACIENTE', 'PROFESIONAL']}>
            <AppointmentDetailPage />
          </RequireAuth>
        }
      />
      <Route
        path="/turnos/:appointmentId/pago"
        element={
          <RequireAuth allow={['PACIENTE']}>
            <PaymentPage />
          </RequireAuth>
        }
      />
      <Route
        path="/turnos/:appointmentId/confirmado"
        element={
          <RequireAuth allow={['PACIENTE']}>
            <AppointmentConfirmedPage />
          </RequireAuth>
        }
      />
      {/* Videoconsulta de un turno (ENG-56). Los dos roles comparten la ruta: el
          backend decide quién entra y con qué permisos leyendo el turno, no la
          URL. Se llega desde "Mis turnos" dentro de la ventana de ingreso. */}
      <Route
        path="/turnos/:appointmentId/videoconsulta"
        element={
          <RequireAuth allow={['PACIENTE', 'PROFESIONAL']}>
            <LazyRoute title="Videoconsulta">
              <VideoConsultationPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      {/* Revisión del resumen con IA de una consulta (ENG-214). Se llega desde
          el aviso de la campanita. Que la consulta sea suya lo valida el backend. */}
      <Route
        path="/consultas/:consultationId/resumen-ia"
        element={
          <RequireAuth allow={['PROFESIONAL']}>
            <LazyRoute title="Resumen de la consulta">
              <AiSummaryPage />
            </LazyRoute>
          </RequireAuth>
        }
      />
      {/* Historia clínica de un paciente, desde el profesional (ENG-58). Solo
          PROFESIONAL: la vista del paciente sobre su propia HC es ENG-59 y va
          por su propia ruta. Quién puede escribir en qué HC lo valida el
          backend, que exige un turno entre los dos. */}
      <Route
        path="/pacientes/:patientId/historia-clinica"
        element={
          <RequireAuth allow={['PROFESIONAL']}>
            <PatientClinicalRecordPage />
          </RequireAuth>
        }
      />
      <Route
        path="/profesional/resenas"
        element={
          <RequireAuth allow={['PROFESIONAL']}>
            <ProfessionalReviewsPage />
          </RequireAuth>
        }
      />
      {/* Mis cobros (ENG-194). */}
      <Route
        path="/profesional/cobros"
        element={
          <RequireAuth allow={['PROFESIONAL']}>
            <ProfessionalEarningsPage />
          </RequireAuth>
        }
      />

      {/* Banco de pruebas de la videoconsulta. Solo en desarrollo: la pantalla
          real necesita DAILY_API_KEY en el backend y un turno dentro de la
          ventana de ingreso, así que sin esto no se puede ni mirar mientras se
          la construye. `import.meta.env.DEV` es false en el build, así que la
          ruta no existe en producción. */}
      {import.meta.env.DEV && (
        <Route
          path="/dev/videoconsulta"
          element={
            <LazyRoute>
              <VideoConsultationPreviewPage />
            </LazyRoute>
          }
        />
      )}

      {/* ENG-297: avisa que la dirección no existe en vez de llevar al inicio sin decir nada. */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default App;
