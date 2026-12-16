/** Dirección de la web antes de tener dominio propio. */
const OLD_HOST = 'mediconnect-web-bigz.onrender.com';
const CURRENT_ORIGIN = 'https://www.mediconnect.com.ar';

/**
 * Manda a la misma página del dominio propio a quien entra por la dirección
 * vieja de Render. El backend acepta un solo origen (`WEB_ORIGIN`), así que ahí
 * ya no se puede ni iniciar sesión, pero siguen dando vueltas QR de emergencia
 * impresos, mails y apps instaladas con esa dirección.
 *
 * Se conservan la ruta, los parámetros y el `#`: el QR de emergencia y los links
 * de recuperación llevan ahí sus datos. `replace` evita que "atrás" vuelva a la
 * dirección vieja.
 *
 * Devuelve `true` si está redirigiendo: en ese caso no hay que montar la app.
 */
export function redirectOldDomain(
  location: Pick<
    Location,
    'hostname' | 'pathname' | 'search' | 'hash' | 'replace'
  > = window.location,
): boolean {
  if (location.hostname !== OLD_HOST) return false;

  location.replace(`${CURRENT_ORIGIN}${location.pathname}${location.search}${location.hash}`);
  return true;
}
