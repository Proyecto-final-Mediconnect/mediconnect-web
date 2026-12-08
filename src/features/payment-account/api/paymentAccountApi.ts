import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';
import type { PaymentAccountView } from '../types';

const PATH = '/professionals/me/payment-account';

export async function getMyPaymentAccount(): Promise<PaymentAccountView> {
  const response = await apiFetch(PATH);
  if (!response.ok) throw await toApiError(response, 'No pudimos cargar tu cuenta de cobro.');
  return (await response.json()) as PaymentAccountView;
}

/** La URL de MercadoPago donde el profesional autoriza a MediConnect. */
export async function startPaymentAccountLink(): Promise<string> {
  const response = await apiFetch(`${PATH}/link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origen: 'web' }),
  });
  if (!response.ok) throw await toApiError(response, 'No pudimos abrir MercadoPago.');
  const { url } = (await response.json()) as { url: string };
  return url;
}

export async function unlinkPaymentAccount(): Promise<PaymentAccountView> {
  const response = await apiFetch(PATH, { method: 'DELETE' });
  if (!response.ok) throw await toApiError(response, 'No pudimos desvincular la cuenta.');
  return (await response.json()) as PaymentAccountView;
}
