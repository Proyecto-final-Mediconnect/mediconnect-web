// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PriceNetPreview } from './PriceNetPreview';
import { getPricePreview } from '../api/getPricePreview';

vi.mock('../api/getPricePreview', () => ({ getPricePreview: vi.fn() }));

function renderPreview(price: number | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PriceNetPreview price={price} currency="ARS" />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.mocked(getPricePreview).mockReset();
});

describe('PriceNetPreview (ENG-212)', () => {
  it('test_should_show_backend_net_for_first_and_followup_given_price', async () => {
    vi.mocked(getPricePreview).mockResolvedValue({
      price: 18000,
      firstConsultation: { commissionPercent: 10, commission: 1800, netBeforeMercadoPago: 16200 },
      followUp: { commissionPercent: 5, commission: 900, netBeforeMercadoPago: 17100 },
    });
    renderPreview(18000);

    const primera = (await screen.findByText(/Primera consulta de un paciente/)).closest('div');
    expect(primera).toHaveTextContent(/10 % de comisión/);
    expect(primera).toHaveTextContent(/16\.200/);
    expect(screen.getByText(/Consultas siguientes/).closest('div')).toHaveTextContent(/17\.100/);
    expect(screen.getByText(/sin cargos extra/)).toBeInTheDocument();
    expect(getPricePreview).toHaveBeenCalledWith(18000);
  });

  it('test_should_not_ask_backend_given_empty_price', () => {
    renderPreview(null);

    expect(getPricePreview).not.toHaveBeenCalled();
    expect(screen.queryByText(/Lo que te queda/)).toBeNull();
  });

  it('test_should_explain_given_backend_error', async () => {
    vi.mocked(getPricePreview).mockRejectedValue(new Error('caída'));
    renderPreview(18000);

    expect(await screen.findByText(/No pudimos calcular lo que te queda/)).toBeInTheDocument();
  });
});
