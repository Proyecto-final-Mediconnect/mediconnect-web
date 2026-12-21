import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Al entrar a otra pantalla, la página arranca desde arriba (ENG-288). Sin esto
 * el navegador conserva el scroll de la pantalla anterior: de la reserva al pago
 * se quedaba a mitad de camino y no se veían los pasos.
 *
 * Volver con "atrás" (`POP`) no sube: ahí el navegador restaura dónde estabas.
 * Un cambio solo de `?filtros` o `#ancla` tampoco, porque no cambia la pantalla.
 */
export function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navigationType]);

  return null;
}
