/**
 * Borrador de historia clínica a partir de un estudio en PDF del paciente, con
 * IA: el contrato de backend#200. Solo para el profesional que lo pidió.
 */

export type StudyDraftState =
  | 'EXTRAYENDO'
  | 'PARA_CONFIRMAR'
  | 'GENERANDO'
  | 'LISTO'
  | 'ERROR'
  | 'FIRMADO'
  | 'DESCARTADO';

export type StudyErrorCode =
  | 'SIN_TEXTO'
  | 'PDF_ILEGIBLE'
  | 'ARCHIVO_ALTERADO'
  | 'PACIENTE_NO_COINCIDE'
  | 'SEUDONIMIZACION_FALLO'
  | 'TEXTO_CAMBIO'
  | 'SIN_ACCESO'
  | 'SIN_CONSENTIMIENTO'
  | 'EXTRACCION_FALLO'
  | 'EXTRACCION_RECHAZADA'
  | 'EXTRACCION_INVALIDA'
  | 'INTERNO';

export interface StudyDraftSummary {
  id: string;
  documentId: string;
  state: StudyDraftState;
  errorCode: StudyErrorCode | null;
  requestedAt: string;
  updatedAt: string;
}

/** `GET /patients/:patientId/ai-drafts`: del más nuevo al más viejo. */
export interface StudyDraftList {
  /** Si se puede pedir un borrador nuevo en este entorno. */
  enabled: boolean;
  /**
   * Si el paciente consintió que sus estudios se procesen con IA (ENG-269).
   * Sin él, el backend rechaza el pedido.
   */
  patientConsent: boolean;
  /** Con la función apagada, vacía. */
  drafts: StudyDraftSummary[];
}

export interface StudyResult {
  analyte: string;
  value: string;
  unit: string;
  referenceRange: string;
}

export type StudyResultField = keyof StudyResult;
export type StudyTopField = 'studyType' | 'date' | 'conclusion';

/** Lo que propone la IA; `unverified` marca lo que no figura tal cual en el PDF. */
export interface ReviewedStudyDraft {
  studyType: string;
  date: string;
  conclusion: string;
  unverified: StudyTopField[];
  results: (StudyResult & { unverified: StudyResultField[] })[];
}

export interface StudyDraft extends StudyDraftSummary {
  patientId: string;
  canRetry: boolean;
  document: { title: string; documentDate: string | null };
  /** Solo en PARA_CONFIRMAR: el texto tapado que se mandaría. */
  pseudonymizedText: string | null;
  /** Solo en PARA_CONFIRMAR: va en el body de `confirm`. */
  textSha256: string | null;
  /** Solo en LISTO. */
  draft: ReviewedStudyDraft | null;
  entryId: string | null;
}

/** El body de `POST /study-drafts/:id/sign`: lo que entra a la historia clínica. */
export interface SignStudyDraftPayload {
  studyType: string;
  date?: string;
  results: { analyte: string; value: string; unit?: string; referenceRange?: string }[];
  conclusion?: string;
}
