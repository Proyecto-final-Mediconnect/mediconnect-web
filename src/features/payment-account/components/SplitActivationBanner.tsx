import { Link } from 'react-router-dom';
import { usePublicConfig } from '../../../shared/config/publicConfig';
import { AR_TIME_ZONE } from '../../../shared/lib/dates';
import { useMyPaymentAccount } from '../hooks/usePaymentAccount';
import { splitActivationNotice } from '../lib/splitActivation';

const DAY_MONTH = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'numeric',
  timeZone: AR_TIME_ZONE,
});

/**
 * `15/01`, en hora de Argentina. Con `es-AR`, `2-digit` igual da `15/1`: los
 * ceros se agregan a mano.
 */
function dayMonth(iso: string): string {
  const parts = DAY_MONTH.formatToParts(new Date(iso));
  const get = (type: 'day' | 'month') =>
    (parts.find((p) => p.type === type)?.value ?? '').padStart(2, '0');
  return `${get('day')}/${get('month')}`;
}

/**
 * Aviso de que hace falta vincular la cuenta de MercadoPago para el cobro con
 * split (ENG-255, ADR-019 §9). Antes de la fecha anunciada, desde cuándo; con el
 * split prendido, que el perfil no aparece en el catálogo.
 *
 * `linkTo`: a dónde lleva el botón. En Mis cobros no va, porque la tarjeta de
 * la cuenta (con el botón de vincular) está justo abajo.
 */
export function SplitActivationBanner({ linkTo }: { linkTo?: string }) {
  const cuenta = useMyPaymentAccount();
  const config = usePublicConfig();
  const view = cuenta.data && 'status' in cuenta.data ? cuenta.data : undefined;
  const aviso = splitActivationNotice(view, config);
  if (!aviso || !view) return null;

  const activo = aviso.kind === 'active';
  return (
    <section
      role={activo ? 'alert' : 'status'}
      aria-label="Cobro con MercadoPago"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-tag-warm px-5 py-4 text-tag-warm-ink"
    >
      <p className="text-sm font-semibold leading-[1.6]">
        {activo
          ? 'Tu perfil no aparece en el catálogo hasta que vincules tu cuenta de MercadoPago.'
          : `Desde el ${dayMonth(aviso.startsAt)} necesitás tu cuenta de MercadoPago vinculada para recibir reservas.`}
      </p>
      {linkTo && view.available && (
        <Link
          to={linkTo}
          className="inline-flex shrink-0 items-center justify-center rounded-[9px] bg-brand-deep px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          Vincular MercadoPago
        </Link>
      )}
    </section>
  );
}
