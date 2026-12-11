// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RecordingConsent } from './RecordingConsent';

const CONSENT = {
  available: true,
  version: 'v1',
  text: ['Se graba el audio.'],
  status: 'PENDING' as const,
  canChange: true,
  recording: false,
};

describe('RecordingConsent', () => {
  afterEach(cleanup);

  it('muestra el texto y deja entrar con o sin grabación', async () => {
    const onDecide = vi.fn();
    render(<RecordingConsent consent={CONSENT} pending={false} error={null} onDecide={onDecide} />);

    expect(screen.getByText('Se graba el audio.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Entrar sin grabación' }));
    await userEvent.click(screen.getByRole('button', { name: 'Permitir y entrar' }));

    expect(onDecide.mock.calls).toEqual([[false], [true]]);
  });
});
