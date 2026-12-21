import type { LicenseQueueItem } from '../api/adminApi';

/**
 * Búsqueda de las listas chicas del admin (ENG-294). Se filtra en el cliente:
 * la cola de matrículas tiene tope de 200 y la recaudación es una fila por
 * profesional, así que ya está todo en pantalla.
 */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Todas las palabras de `busqueda` aparecen en alguno de los `campos`. */
export function matchesAll(busqueda: string, campos: (string | null | undefined)[]): boolean {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return true;
  const texto = normalizar(campos.filter(Boolean).join(' '));
  return palabras.every((p) => texto.includes(p));
}

export type LicenseOrder = 'antiguas' | 'recientes';

export const LICENSE_ORDER_LABELS: Record<LicenseOrder, string> = {
  antiguas: 'Alta más vieja primero',
  recientes: 'Alta más nueva primero',
};

/** Matrículas por nombre, matrícula, DNI o mail, ordenadas por fecha de alta. */
export function filterLicenses(
  items: LicenseQueueItem[],
  busqueda: string,
  orden: LicenseOrder,
): LicenseQueueItem[] {
  const signo = orden === 'antiguas' ? 1 : -1;
  return items
    .filter((p) => matchesAll(busqueda, [p.firstName, p.lastName, p.licenseNumber, p.dni, p.email]))
    .sort((a, b) => (Date.parse(a.registeredAt) - Date.parse(b.registeredAt)) * signo);
}
