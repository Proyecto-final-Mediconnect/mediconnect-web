import { apiFetch } from '../../../shared/api/apiFetch';
import { apiError, toApiError } from '../../../shared/api/apiError';
import type { ProfessionalStats } from '../../activity/types';

/** Quién administra, como lo devuelve `GET /admin/me` (ENG-240). */
export interface AdminProfile {
  id: string;
  email: string;
  role: 'ADMINISTRADOR';
}

/** Los estados de la cola de matrículas (ENG-192). */
export type LicenseQueueStatus = 'PENDIENTE_VALIDACION_MATRICULA' | 'VALIDADO' | 'RECHAZADO';

/** Un profesional en la cola de matrículas, como lo devuelve el backend. */
export interface LicenseQueueItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  licenseNumber: string;
  /** ENG-243. `null` en los que se registraron antes de pedirlo. */
  dni: string | null;
  /** Código de `LICENSE_JURISDICTIONS`, o `null` si no lo cargó. */
  licenseJurisdiction: string | null;
  specialties: string[];
  /** ISO-8601: cuándo se registró. */
  registeredAt: string;
  status: LicenseQueueStatus;
  /** La última decisión, o `null` en un pendiente o en uno validado antes del panel. */
  decision: { at: string; reason: string | null } | null;
  /** ENG-244: la última consulta al REFEPS, o `null` si nunca se consultó. */
  registryCheck: LicenseRegistryCheck | null;
}

/**
 * El resultado de consultar la matrícula en el REFEPS (ENG-244, ADR-021). Es
 * evidencia para decidir: nunca valida ni rechaza sola.
 */
export interface LicenseRegistryCheck {
  outcome: 'COINCIDE' | 'NO_COINCIDE' | 'NO_FIGURA' | 'NO_DISPONIBLE';
  /** Qué no coincidió, en `NO_COINCIDE`. */
  mismatches: (
    | 'MATRICULA'
    | 'JURISDICCION'
    | 'NO_HABILITADA'
    | 'ESTADO_DESCONOCIDO'
    | 'APELLIDO'
  )[];
  /** Por qué no se pudo consultar, en `NO_DISPONIBLE`. */
  reason:
    | 'SIN_CREDENCIALES'
    | 'SIN_DNI'
    | 'AUTENTICACION'
    | 'CUOTA'
    | 'ERROR'
    | 'TIMEOUT'
    | 'FORMATO'
    | null;
  /** ISO-8601. */
  at: string;
}

/** `POST /admin/professionals/:id/license/registry-check` (ENG-244): consultar de nuevo. */
export async function checkLicenseRegistry(professionalId: string): Promise<LicenseRegistryCheck> {
  const response = await apiFetch(
    `/admin/professionals/${encodeURIComponent(professionalId)}/license/registry-check`,
    { method: 'POST' },
  );
  // El 429 es del throttle del backend: su mensaje ("ThrottlerException…") no le
  // sirve a nadie.
  if (response.status === 429) {
    throw apiError(429, 'Hiciste muchas consultas seguidas. Esperá un minuto y probá de nuevo.');
  }
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos consultar el REFEPS. Probá de nuevo.');
  }
  return (await response.json()) as LicenseRegistryCheck;
}

/**
 * Una matrícula validada sobre la que el REFEPS cambió lo que informa (ENG-245).
 * La marca un proceso semanal; nunca suspende sola.
 */
export interface LicenseReviewItem {
  id: string;
  firstName: string;
  lastName: string;
  licenseNumber: string;
  licenseJurisdiction: string | null;
  /** ISO-8601: cuándo se marcó. */
  flaggedAt: string;
  check: Pick<LicenseRegistryCheck, 'outcome' | 'mismatches'>;
}

/** `GET /admin/professionals/license-reviews` (ENG-245). */
export async function getLicenseReviews(): Promise<LicenseReviewItem[]> {
  const response = await apiFetch('/admin/professionals/license-reviews');
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos cargar las matrículas a revisar.');
  }
  return (await response.json()) as LicenseReviewItem[];
}

/** `POST /admin/professionals/:id/license-review/dismissal` (ENG-245): "Ya lo revisé". */
export async function dismissLicenseReview(professionalId: string): Promise<void> {
  const response = await apiFetch(
    `/admin/professionals/${encodeURIComponent(professionalId)}/license-review/dismissal`,
    { method: 'POST' },
  );
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos guardar la revisión. Probá de nuevo.');
  }
}

export type LicenseDecision = 'VALIDADO' | 'RECHAZADO';

/**
 * `GET /admin/me`: confirma con el backend que la sesión es de un
 * administrador. El rol que tiene la web en memoria sirve para el menú; el que
 * decide es el backend, que lo lee de `profiles`.
 */
export async function getAdminProfile(): Promise<AdminProfile> {
  const response = await apiFetch('/admin/me');
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos abrir el panel de administración.');
  }
  return (await response.json()) as AdminProfile;
}

/** `GET /admin/professionals/licenses?status=…` (ENG-192). */
export async function getLicenseQueue(status: LicenseQueueStatus): Promise<LicenseQueueItem[]> {
  const response = await apiFetch(
    `/admin/professionals/licenses?status=${encodeURIComponent(status)}`,
  );
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos cargar las matrículas.');
  }
  return (await response.json()) as LicenseQueueItem[];
}

/** `PATCH /admin/professionals/:id/license` (ENG-192): validar o rechazar. */
export async function decideLicense(
  professionalId: string,
  decision: LicenseDecision,
  reason?: string,
): Promise<{ id: string; status: LicenseDecision }> {
  const response = await apiFetch(
    `/admin/professionals/${encodeURIComponent(professionalId)}/license`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reason ? { decision, reason } : { decision }),
    },
  );
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos guardar la decisión. Probá de nuevo.');
  }
  return (await response.json()) as { id: string; status: LicenseDecision };
}

/** Los estados de un profesional (ENG-241). */
export type ProfessionalStatus =
  | 'PENDIENTE_VALIDACION_MATRICULA'
  | 'VALIDADO'
  | 'RECHAZADO'
  | 'SUSPENDIDO';

/** Un profesional en el listado del administrador (ENG-241). */
export interface AdminProfessionalRow {
  id: string;
  firstName: string;
  lastName: string;
  licenseNumber: string;
  /** ENG-243. `null` en los que se registraron antes de pedirlo. */
  dni: string | null;
  /** Código de `LICENSE_JURISDICTIONS`, o `null` si no lo cargó. */
  licenseJurisdiction: string | null;
  specialties: string[];
  status: ProfessionalStatus;
  registeredAt: string;
  /** Los últimos 3 meses; la calificación es de todas sus reseñas publicadas. */
  activity: { completed: number; incidents: number; rating: number | null; reviews: number };
}

export interface AdminProfessionalPage {
  items: AdminProfessionalRow[];
  total: number;
  page: number;
  pageSize: number;
}

/** El detalle de un profesional, con la actividad de "Mi actividad". */
export interface AdminProfessionalDetail {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  licenseNumber: string;
  /** ENG-243. `null` en los que se registraron antes de pedirlo. */
  dni: string | null;
  /** Código de `LICENSE_JURISDICTIONS`, o `null` si no lo cargó. */
  licenseJurisdiction: string | null;
  specialties: string[];
  status: ProfessionalStatus;
  registeredAt: string;
  consultationPrice: number | null;
  currency: string;
  stats: ProfessionalStats;
}

/** Lo que resolvería suspenderlo: turnos pagados a reembolsar e impagos a cancelar. */
export interface SuspensionImpact {
  paid: number;
  unpaid: number;
}

export interface ProfessionalsFilter {
  status?: ProfessionalStatus;
  q?: string;
  page?: number;
  /** Días de alta de Argentina, `YYYY-MM-DD`, incluidos (ENG-271). */
  desde?: string;
  hasta?: string;
  orden?: 'apellido' | 'alta-reciente' | 'alta-antigua';
}

/** `GET /admin/professionals?status=&q=&page=&desde=&hasta=&orden=` (ENG-241, ENG-271). */
export async function getAdminProfessionals(
  filter: ProfessionalsFilter,
): Promise<AdminProfessionalPage> {
  const params = new URLSearchParams();
  if (filter.status) params.set('status', filter.status);
  if (filter.q?.trim()) params.set('q', filter.q.trim());
  if (filter.page && filter.page > 1) params.set('page', String(filter.page));
  if (filter.desde) params.set('desde', filter.desde);
  if (filter.hasta) params.set('hasta', filter.hasta);
  if (filter.orden && filter.orden !== 'apellido') params.set('orden', filter.orden);
  const query = params.toString();
  const response = await apiFetch(`/admin/professionals${query ? `?${query}` : ''}`);
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos cargar los profesionales.');
  }
  return (await response.json()) as AdminProfessionalPage;
}

/** `GET /admin/professionals/:id` (ENG-241). */
export async function getAdminProfessional(id: string): Promise<AdminProfessionalDetail> {
  const response = await apiFetch(`/admin/professionals/${encodeURIComponent(id)}`);
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos cargar el profesional.');
  }
  return (await response.json()) as AdminProfessionalDetail;
}

/** `GET /admin/professionals/:id/suspension-preview` (ENG-241). */
export async function getSuspensionPreview(id: string): Promise<SuspensionImpact> {
  const response = await apiFetch(
    `/admin/professionals/${encodeURIComponent(id)}/suspension-preview`,
  );
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos calcular qué turnos se verían afectados.');
  }
  return (await response.json()) as SuspensionImpact;
}

/** `PATCH /admin/professionals/:id/suspension` o `/reactivation` (ENG-241). */
export async function changeAccountStatus(
  id: string,
  action: 'suspension' | 'reactivation',
  reason: string,
): Promise<{ id: string; status: ProfessionalStatus; refunded?: number; cancelled?: number }> {
  const response = await apiFetch(`/admin/professionals/${encodeURIComponent(id)}/${action}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  if (!response.ok) {
    throw await toApiError(
      response,
      action === 'suspension'
        ? 'No pudimos suspender al profesional. Probá de nuevo.'
        : 'No pudimos reactivar al profesional. Probá de nuevo.',
    );
  }
  return (await response.json()) as {
    id: string;
    status: ProfessionalStatus;
    refunded?: number;
    cancelled?: number;
  };
}

/** La última verificación de la cadena de hash de la historia clínica (ENG-85). */
export interface IntegritySummary {
  at: string;
  /** `OK`, `INCONSISTENT`, `ANCHOR_REGRESSION` o `ERROR`. */
  status: string;
  inconsistencies: number;
  patientsChecked: number | null;
  entriesChecked: number | null;
}

/** Las métricas de la plataforma (ENG-195): solo agregados, nunca datos de una persona. */
export interface PlatformStats {
  from: string;
  to: string;
  usuarios: { pacientes: number; profesionales: number; nuevos: number };
  profesionales: {
    validados: number;
    pendientes: number;
    rechazados: number;
    suspendidos: number;
    porEspecialidad: { especialidad: string; profesionales: number }[];
  };
  turnos: {
    total: number;
    completados: number;
    cancelados: number;
    noAsistio: number;
    liberados: number;
    pendientes: number;
    porMes: { mes: string; turnos: number; completados: number }[];
  };
  cobros: { moneda: 'ARS'; cobrado: number; reembolsado: number; neto: number; pagos: number };
  resenas: { cantidad: number; promedio: number | null };
  integridad: IntegritySummary | null;
}

/** `GET /admin/stats?from=&to=` (ENG-195). */
export async function getPlatformStats(range: {
  from: string;
  to: string;
}): Promise<PlatformStats> {
  const params = new URLSearchParams(range);
  const response = await apiFetch(`/admin/stats?${params.toString()}`);
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos cargar las métricas de la plataforma.');
  }
  return (await response.json()) as PlatformStats;
}
