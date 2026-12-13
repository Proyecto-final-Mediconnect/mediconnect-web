// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AiSummaryPage } from './AiSummaryPage';

describe('AiSummaryPage (ENG-214)', () => {
  afterEach(cleanup);

  it('test_should_redirect_to_appointments_given_invalid_consultation_id', () => {
    render(
      <MemoryRouter initialEntries={['/consultas/no-es-un-uuid/resumen-ia']}>
        <Routes>
          <Route path="/consultas/:consultationId/resumen-ia" element={<AiSummaryPage />} />
          <Route path="/mis-turnos" element={<p>Mis turnos</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Mis turnos')).toBeInTheDocument();
  });
});
