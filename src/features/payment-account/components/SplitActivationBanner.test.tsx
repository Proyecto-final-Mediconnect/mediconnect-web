// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { PublicConfig } from '../../../shared/config/publicConfig';
import { TEST_PUBLIC_CONFIG } from '../../../shared/config/testPublicConfig';
import { SplitActivationBanner } from './SplitActivationBanner';
import type { PaymentAccountView } from '../types';

// `src/test/setup.ts` fija `usePublicConfig`; acá cada caso elige el split.
const publicConfig = vi.hoisted(() => ({ current: undefined as PublicConfig | undefined }));
vi.mock('../../../shared/config/publicConfig', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../shared/config/publicConfig')>()),
  usePublicConfig: () => publicConfig.current,
}));

const SIN_VINCULAR: PaymentAccountView = {
  available: true,
  status: 'SIN_VINCULAR',
  mpUserId: null,
  linkedAt: null,
  liveMode: null,
};

const VINCULADA: PaymentAccountView = {
  ...SIN_VINCULAR,
  status: 'VINCULADA',
  mpUserId: '3250900469',
  linkedAt: '2026-12-07T20:00:00Z',
};

/** Medianoche del 15 de enero en Argentina. */
const STARTS_AT = '2027-01-15T03:00:00.000Z';

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderBanner(
  account: PaymentAccountView,
  paymentsSplit: PublicConfig['paymentsSplit'],
  linkTo?: string,
) {
  publicConfig.current = { ...TEST_PUBLIC_CONFIG, paymentsSplit };
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(json(account)));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SplitActivationBanner linkTo={linkTo} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

/** Espera a que llegue la cuenta: recién ahí "no se muestra" quiere decir algo. */
const cargado = (client: QueryClient) =>
  waitFor(() => expect(client.getQueryState(['payment-account', 'me'])?.status).toBe('success'));

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe('SplitActivationBanner (ENG-255)', () => {
  it('test_should_show_banner_with_date_given_unlinked_account_and_start_date', async () => {
    renderBanner(SIN_VINCULAR, { enabled: false, startsAt: STARTS_AT }, '/profesional/cobros');

    const aviso = await screen.findByRole('status', { name: 'Cobro con MercadoPago' });
    expect(aviso).toHaveTextContent(
      'Desde el 15/01 necesitás tu cuenta de MercadoPago vinculada para recibir reservas.',
    );
    expect(screen.getByRole('link', { name: 'Vincular MercadoPago' })).toHaveAttribute(
      'href',
      '/profesional/cobros',
    );
  });

  it('test_should_hide_banner_given_linked_account', async () => {
    const client = renderBanner(
      VINCULADA,
      { enabled: true, startsAt: STARTS_AT },
      '/profesional/cobros',
    );
    await cargado(client);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('test_should_alert_not_in_catalog_given_split_enabled_and_revoked_account', async () => {
    renderBanner({ ...SIN_VINCULAR, status: 'REVOCADA' }, { enabled: true, startsAt: null });

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent(
      'Tu perfil no aparece en el catálogo hasta que vincules tu cuenta de MercadoPago.',
    );
    // Sin `linkTo` (Mis cobros): el botón es la tarjeta de la cuenta.
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('test_should_hide_banner_given_no_date_and_split_disabled', async () => {
    const client = renderBanner(
      SIN_VINCULAR,
      { enabled: false, startsAt: null },
      '/profesional/cobros',
    );
    await cargado(client);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('test_should_hide_banner_given_backend_without_payments_split', async () => {
    const client = renderBanner(SIN_VINCULAR, undefined, '/profesional/cobros');
    await cargado(client);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('test_should_hide_banner_given_date_and_linking_not_available', async () => {
    const client = renderBanner(
      { ...SIN_VINCULAR, available: false },
      { enabled: false, startsAt: STARTS_AT },
      '/profesional/cobros',
    );
    await cargado(client);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
