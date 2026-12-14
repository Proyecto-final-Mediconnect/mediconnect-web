// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

type Handler = () => void;
const daily = vi.hoisted(() => ({
  createCallObject: vi.fn(),
  getCallInstance: vi.fn(),
}));
vi.mock('@daily-co/daily-js', () => ({
  default: { createCallObject: daily.createCallObject, getCallInstance: daily.getCallInstance },
}));

import { DailyCallRoom } from './DailyCallRoom';

const ROOM_URL = 'https://mediconnect.daily.co/consulta-a1b2c3d4e5f6?t=token';

function fakeCall() {
  const handlers: Record<string, Handler[]> = {};
  let participants: Record<string, unknown> = {
    local: { local: true, owner: true, audio: true, video: false, tracks: {} },
  };
  let state = 'new';
  return {
    on: vi.fn((event: string, fn: Handler) => {
      (handlers[event] ??= []).push(fn);
    }),
    join: vi.fn(async () => {
      state = 'joined-meeting';
    }),
    destroy: vi.fn().mockResolvedValue(undefined),
    participants: () => participants,
    meetingState: () => state,
    getInputDevices: vi.fn().mockResolvedValue({ mic: { label: 'Mic USB' } }),
    setLocalAudio: vi.fn(),
    setLocalVideo: vi.fn(),
    startScreenShare: vi.fn(),
    stopScreenShare: vi.fn(),
    emit(event: string, next?: Record<string, unknown>) {
      if (next) participants = next;
      handlers[event]?.forEach((fn) => fn());
    },
  };
}

let call: ReturnType<typeof fakeCall>;

beforeEach(() => {
  call = fakeCall();
  daily.createCallObject.mockReset().mockReturnValue(call);
  daily.getCallInstance.mockReset().mockReturnValue(undefined);
  vi.stubGlobal('MediaStream', class {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('DailyCallRoom', () => {
  it('test_should_join_with_room_token_given_professional_enters', async () => {
    render(<DailyCallRoom roomUrl={ROOM_URL} counterpartName="Ana" />);

    await waitFor(() =>
      expect(call.join).toHaveBeenCalledWith({
        url: 'https://mediconnect.daily.co/consulta-a1b2c3d4e5f6',
        token: 'token',
      }),
    );
    expect(await screen.findByText(/Esperando a que Ana entre/)).toBeInTheDocument();
  });

  it('test_should_report_patient_audio_and_call_state_given_patient_joins', async () => {
    const onCounterpartAudio = vi.fn();
    const onCallState = vi.fn();
    render(
      <DailyCallRoom
        roomUrl={ROOM_URL}
        counterpartName="Ana"
        onCounterpartAudio={onCounterpartAudio}
        onCallState={onCallState}
      />,
    );
    await waitFor(() => expect(call.join).toHaveBeenCalled());

    const audio = { id: 'voz-ana', readyState: 'live' };
    act(() =>
      call.emit('participant-joined', {
        local: { local: true, owner: true, audio: true, tracks: {} },
        ana: {
          owner: false,
          audio: true,
          tracks: { audio: { state: 'playable', persistentTrack: audio } },
        },
      }),
    );

    await waitFor(() => expect(onCounterpartAudio).toHaveBeenLastCalledWith(audio));
    await waitFor(() =>
      expect(onCallState).toHaveBeenLastCalledWith(
        expect.objectContaining({ bothPresent: true, micOn: true, micLabel: 'Mic USB' }),
      ),
    );
    expect(screen.getByText('Ana tiene la cámara apagada.')).toBeInTheDocument();
  });

  it('test_should_toggle_mic_and_camera_given_buttons_pressed', async () => {
    render(<DailyCallRoom roomUrl={ROOM_URL} counterpartName="Ana" />);
    await waitFor(() => expect(call.join).toHaveBeenCalled());
    const mic = await screen.findByRole('button', { name: 'Silenciar micrófono' });
    await waitFor(() => expect(mic).toBeEnabled());

    await userEvent.click(mic);
    await userEvent.click(screen.getByRole('button', { name: 'Encender cámara' }));

    expect(call.setLocalAudio).toHaveBeenCalledWith(false);
    expect(call.setLocalVideo).toHaveBeenCalledWith(true);
  });

  it('test_should_destroy_call_given_unmount', async () => {
    const { unmount } = render(<DailyCallRoom roomUrl={ROOM_URL} counterpartName="Ana" />);
    await waitFor(() => expect(call.join).toHaveBeenCalled());

    unmount();

    await waitFor(() => expect(call.destroy).toHaveBeenCalled());
  });

  it('test_should_show_error_given_join_fails', async () => {
    call.join.mockRejectedValueOnce(new Error('sala cerrada'));

    render(<DailyCallRoom roomUrl={ROOM_URL} counterpartName="Ana" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos abrir la sala');
  });
  it('test_should_show_call_ended_given_daily_drops_a_joined_call', async () => {
    render(<DailyCallRoom roomUrl={ROOM_URL} counterpartName="Ana" />);
    await waitFor(() => expect(call.join).toHaveBeenCalled());

    // Un error antes de entrar no es una llamada cortada.
    act(() => call.emit('error'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    act(() => {
      call.emit('joined-meeting');
      call.emit('left-meeting');
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('La llamada se cortó');
  });
});
