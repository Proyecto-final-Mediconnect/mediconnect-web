// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ProfessionalsList } from './ProfessionalsList';
import type { ProfessionalCard } from '../types/catalog';

const ana: ProfessionalCard = {
  id: '11111111-1111-4111-8111-111111111111',
  firstName: 'Ana',
  lastName: 'García',
  photoUrl: null,
  primarySpecialty: { id: 'spec-1', name: 'Cardiología' },
  specialties: [{ id: 'spec-1', name: 'Cardiología' }],
  price: 18000,
  currency: 'ARS',
};

class IntersectionObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function renderList(isFiltering: boolean) {
  vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ProfessionalsList
          basePath="/profesionales"
          professionals={[ana]}
          total={1}
          isLoading={false}
          isFiltering={isFiltering}
          isError={false}
          onRetry={() => {}}
          hasNextPage={false}
          isFetchingNextPage={false}
          onLoadMore={() => {}}
          hasFilters
          search="cardio"
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ProfessionalsList mientras busca (ENG-292)', () => {
  it('test_should_announce_searching_given_filtering', () => {
    renderList(true);
    expect(screen.getByRole('status')).toHaveTextContent('Buscando profesionales…');
    expect(screen.getAllByRole('list')[0]).toHaveClass('opacity-50');
  });

  it('test_should_show_count_given_results_ready', () => {
    renderList(false);
    expect(screen.getByRole('status')).toHaveTextContent('1 profesional disponible');
    expect(screen.getAllByRole('list')[0]).not.toHaveClass('opacity-50');
  });
});
