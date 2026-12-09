import { apiFetch } from '../../../shared/api/apiFetch';
import { toApiError } from '../../../shared/api/apiError';

export interface PricePreviewRow {
  commissionPercent: number;
  commission: number;
  netBeforeMercadoPago: number;
}

/** `GET /professionals/me/price-preview` (ENG-212): lo calcula el backend. */
export interface PricePreview {
  price: number;
  firstConsultation: PricePreviewRow;
  followUp: PricePreviewRow;
}

export async function getPricePreview(price: number): Promise<PricePreview> {
  const response = await apiFetch(
    `/professionals/me/price-preview?price=${encodeURIComponent(String(price))}`,
  );
  if (!response.ok) {
    throw await toApiError(response, 'No pudimos calcular lo que te queda.');
  }
  return (await response.json()) as PricePreview;
}
