import type { MediPassScope, VitalBlock } from '../types/medipass';
/**
 * Reglas del MediPass (EP-05). Puras y testeadas, como el resto.
 */

/**
 * `mm:ss` de lo que falta. Por encima de una hora se corta en `59:59`: no hay
 * nada en el MediPass que dure tanto, y un tercer campo confundiría más.
 */
export function cuentaRegresiva(ms: number): string {
  const total = Math.max(0, Math.min(Math.floor(ms / 1000), 59 * 60 + 59));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * La URL que codifica el QR: la vista de emergencia con el código cargado. El
 * médico la abre con la cámara del celular, sin instalar nada.
 */
export function emergencyUrl(origin: string, codigo: string): string {
  return `${origin}/medipass/emergencia?codigo=${encodeURIComponent(codigo)}`;
}

/**
 * La URL que va en el QR de la tarjeta de emergencia (ENG-176).
 *
 * El token va en el **fragmento** (`#tarjeta=`) y no en la query: el navegador
 * no manda el fragmento a ningún servidor, así que no queda en los logs del
 * hosting, de un proxy ni en el `Referer`. A diferencia del código rotativo,
 * este token no vence solo, y no puede andar suelto.
 */
export function emergencyCardUrl(origin: string, tarjeta: string): string {
  return `${origin}/medipass/emergencia#tarjeta=${encodeURIComponent(tarjeta)}`;
}

/** El token de la tarjeta si la URL lo trae en el fragmento, o `null`. */
export function tarjetaDelHash(hash: string): string | null {
  const valor = new URLSearchParams(hash.replace(/^#/, '')).get('tarjeta');
  return valor && /^[A-Za-z0-9_-]{20,}$/.test(valor) ? valor : null;
}

/** `AB12CD34` → `AB12-CD34`: de a cuatro se lee y se dicta sin errores. */
export function formatCodigo(codigo: string): string {
  const limpio = codigo.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  return limpio.length === 8 ? `${limpio.slice(0, 4)}-${limpio.slice(4)}` : limpio;
}

const BLOQUES_SCOPE = [
  'grupoSanguineo',
  'alergias',
  'medicacion',
  'condiciones',
  'contacto',
] as const satisfies readonly (keyof MediPassScope)[];

/**
 * La ficha como la ve el consultante (ENG-149): sin los bloques apagados. Es lo
 * mismo que hace el backend al responderle (`applyScope`).
 */
export function recortarPorScope(vital: VitalBlock, scope: MediPassScope | undefined): VitalBlock {
  if (!scope) return vital;
  const recortada: VitalBlock = { ...vital };
  for (const bloque of BLOQUES_SCOPE) if (!scope[bloque]) delete recortada[bloque];
  return recortada;
}

/**
 * Si el texto puede ser una matrícula (ENG-139). Espeja la regla del backend
 * (`esMatriculaValida`) para avisar antes de mandar: sin puntos, espacios ni
 * guiones, sigla opcional de hasta 6 letras y de 3 a 8 dígitos, no todos cero.
 */
export function esMatriculaValida(matricula: string): boolean {
  return /^[A-Za-z]{0,6}(?!0+$)\d{3,8}$/.test(matricula.replace(/[.\s-]/g, ''));
}
