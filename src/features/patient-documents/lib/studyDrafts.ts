import type { StudyDraftState, StudyDraftSummary, StudyErrorCode } from '../studyDraftTypes';

/** Los topes del DTO de la firma (backend#200). */
export const STUDY_LIMITS = {
  studyType: 200,
  date: 40,
  institution: 200,
  results: 100,
  analyte: 200,
  value: 100,
  unit: 50,
  referenceRange: 200,
  conclusion: 5000,
} as const;

/** Qué se le dice al profesional por cada `errorCode`. */
const ERRORS: Record<StudyErrorCode, string> = {
  SIN_TEXTO:
    'No se pudo leer este estudio: el PDF no tiene texto (puede ser un escaneo o una foto).',
  PDF_ILEGIBLE: 'El archivo no se pudo abrir como PDF. Puede estar dañado o protegido.',
  ARCHIVO_ALTERADO:
    'El archivo no coincide con el que subió el paciente, así que no se procesó. Pedile que lo vuelva a subir.',
  PACIENTE_NO_COINCIDE:
    'El nombre o el DNI del estudio no coinciden con los del paciente. Revisá que el documento sea suyo.',
  SEUDONIMIZACION_FALLO:
    'No pudimos ocultar todos los datos personales, así que no se envió nada a la IA.',
  TEXTO_CAMBIO:
    'El texto ya no es el que confirmaste, así que no se envió. Descartá este borrador y armá uno nuevo.',
  SIN_ACCESO:
    'El paciente retiró el documento o ya no tenés permiso sobre su historia clínica: no se procesó.',
  EXTRACCION_FALLO: 'El servicio de IA no respondió.',
  EXTRACCION_RECHAZADA: 'El servicio de IA no quiso procesar este estudio.',
  EXTRACCION_INVALIDA: 'La respuesta de la IA llegó incompleta o con un formato inesperado.',
  INTERNO: 'Ocurrió un error al preparar el borrador.',
};

export function studyErrorMessage(code: StudyErrorCode | null): string {
  return (code && ERRORS[code]) || ERRORS.INTERNO;
}

/** Los estados en los que trabaja el servidor: solo en estos se vuelve a preguntar. */
export function isInProgress(state: StudyDraftState | undefined): boolean {
  return state === 'EXTRAYENDO' || state === 'GENERANDO';
}

export function isActive(draft: StudyDraftSummary): boolean {
  return draft.state !== 'FIRMADO' && draft.state !== 'DESCARTADO';
}

/** El texto del botón de un documento que ya tiene un borrador sin terminar. */
export const ACTIVE_LABELS: Partial<Record<StudyDraftState, string>> = {
  EXTRAYENDO: 'Leyendo el PDF…',
  PARA_CONFIRMAR: 'Confirmar envío a la IA',
  GENERANDO: 'Armando borrador…',
  LISTO: 'Revisar borrador',
  ERROR: 'Ver error del borrador',
};
