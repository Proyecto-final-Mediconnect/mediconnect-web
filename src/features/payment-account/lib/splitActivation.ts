import type { PublicConfig } from '../../../shared/config/publicConfig';
import type { PaymentAccountView } from '../types';

/** Qué avisarle al profesional sobre el cobro con split (ENG-255). */
export type SplitActivationNotice =
  /** Hay fecha anunciada y todavía no se prendió: cuándo la va a necesitar. */
  | { kind: 'upcoming'; startsAt: string }
  /** Ya se prendió: sin cuenta vinculada no aparece en el catálogo. */
  | { kind: 'active' };

/** Sin una cuenta que sirva para cobrar (`ERROR` todavía cobra: ADR-019 §9). */
const UNLINKED: readonly string[] = ['SIN_VINCULAR', 'REVOCADA'];

/**
 * ENG-255 (ADR-019 §9): si hay que avisarle al profesional que vincule su
 * cuenta de MercadoPago, y qué.
 *
 * - Con la cuenta vinculada (o con `ERROR`, que sigue cobrando), nada.
 * - Con el split prendido, que no aparece en el catálogo: es un hecho, aunque
 *   la vinculación no esté habilitada en el entorno.
 * - Con una fecha anunciada, cuándo la va a necesitar. Solo si puede vincular
 *   (`available`): no tiene sentido pedirle algo que todavía no puede hacer.
 * - Sin fecha y con el split apagado, nada. Tampoco con un backend anterior,
 *   que no manda `paymentsSplit`.
 */
export function splitActivationNotice(
  account: PaymentAccountView | undefined,
  config: PublicConfig | undefined,
): SplitActivationNotice | null {
  const split = config?.paymentsSplit;
  if (!account || !split || !UNLINKED.includes(account.status)) return null;
  if (split.enabled) return { kind: 'active' };
  if (split.startsAt && account.available) {
    return { kind: 'upcoming', startsAt: split.startsAt };
  }
  return null;
}
