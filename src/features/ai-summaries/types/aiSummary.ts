/**
 * Resumen con IA de una consulta (ENG-214). Espeja `AiSummaryView` del backend.
 *
 * El borrador **no es parte de la historia clínica**: entra recién cuando el
 * profesional lo revisa y lo acepta, como una entrada firmada por él y marcada
 * como asistida por IA.
 */

export type AiSummaryState =
  /**
   * La consulta no se grabó (sin consentimiento o sin audio). Es terminal:
   * hasta que exista la grabación (ENG-125), toda consulta queda así.
   */
  | 'SIN_GRABACION'
  /** En la cola o procesándose, incluidos los reintentos solos. */
  | 'EN_CURSO'
  /** Hay un borrador para revisar. */
  | 'LISTO'
  /** Falló y no se va a reintentar solo. */
  | 'ERROR'
  | 'VALIDADO'
  | 'DESCARTADO';

export type AiSummaryErrorCode =
  | 'SIN_AUDIO'
  | 'AUDIO_VACIO'
  | 'TRANSCRIPCION_FALLO'
  | 'SEUDONIMIZACION_FALLO'
  | 'RESUMEN_FALLO'
  | 'RESUMEN_RECHAZADO'
  | 'RESUMEN_INVALIDO'
  | 'INTERNO';

export interface SummaryDraft {
  reason: string;
  findings: string;
  diagnosis: string;
  plan: string;
}

export interface TranscriptSegment {
  speaker: 'PROFESIONAL' | 'PACIENTE';
  startSec: number;
  text: string;
}

export interface AiSummary {
  consultationId: string;
  state: AiSummaryState;
  errorCode: AiSummaryErrorCode | null;
  canRetry: boolean;
  draft: SummaryDraft | null;
  transcript: TranscriptSegment[] | null;
  generatedAt: string | null;
  validatedAt: string | null;
  entryId: string | null;
}

/** Lo que el profesional acepta: el borrador, con lo que haya corregido. */
export interface AcceptSummaryPayload {
  reason: string;
  findings?: string;
  diagnosis?: string;
  plan?: string;
}

/** Qué pasó, dicho para el profesional. Sin jerga del pipeline. */
export const AI_SUMMARY_ERRORS: Record<AiSummaryErrorCode, string> = {
  SIN_AUDIO: 'No encontramos la grabación de la consulta.',
  AUDIO_VACIO: 'En la grabación no se escuchan voces para transcribir.',
  TRANSCRIPCION_FALLO: 'No pudimos transcribir la grabación.',
  SEUDONIMIZACION_FALLO:
    'No pudimos ocultar todos los datos personales de la transcripción, así que no la mandamos a resumir.',
  RESUMEN_FALLO: 'El servicio de resumen no respondió.',
  RESUMEN_RECHAZADO: 'El servicio de resumen no pudo resumir esta consulta.',
  RESUMEN_INVALIDO: 'El resumen salió incompleto.',
  INTERNO: 'Algo falló de nuestro lado.',
};
