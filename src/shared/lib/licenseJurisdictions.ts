/**
 * Jurisdicción que otorgó la matrícula (ENG-243, ADR-021): Nación y las 24
 * jurisdicciones. Los códigos son los que guarda el backend
 * (`src/professionals/license-jurisdiction.ts`).
 */
export const LICENSE_JURISDICTIONS = {
  NACION: 'Nación',
  CABA: 'Ciudad Autónoma de Buenos Aires',
  BUENOS_AIRES: 'Buenos Aires',
  CATAMARCA: 'Catamarca',
  CHACO: 'Chaco',
  CHUBUT: 'Chubut',
  CORDOBA: 'Córdoba',
  CORRIENTES: 'Corrientes',
  ENTRE_RIOS: 'Entre Ríos',
  FORMOSA: 'Formosa',
  JUJUY: 'Jujuy',
  LA_PAMPA: 'La Pampa',
  LA_RIOJA: 'La Rioja',
  MENDOZA: 'Mendoza',
  MISIONES: 'Misiones',
  NEUQUEN: 'Neuquén',
  RIO_NEGRO: 'Río Negro',
  SALTA: 'Salta',
  SAN_JUAN: 'San Juan',
  SAN_LUIS: 'San Luis',
  SANTA_CRUZ: 'Santa Cruz',
  SANTA_FE: 'Santa Fe',
  SANTIAGO_DEL_ESTERO: 'Santiago del Estero',
  TIERRA_DEL_FUEGO: 'Tierra del Fuego',
  TUCUMAN: 'Tucumán',
} as const;

export type LicenseJurisdiction = keyof typeof LICENSE_JURISDICTIONS;

export const LICENSE_JURISDICTION_CODES = Object.keys(LICENSE_JURISDICTIONS) as [
  LicenseJurisdiction,
  ...LicenseJurisdiction[],
];

/** Nombre de una jurisdicción, o el texto para los que no la cargaron. */
export function jurisdictionLabel(code: string | null | undefined): string {
  if (!code) return 'Sin cargar';
  return LICENSE_JURISDICTIONS[code as LicenseJurisdiction] ?? code;
}
