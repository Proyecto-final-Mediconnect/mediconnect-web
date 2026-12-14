import { describe, expect, it } from 'vitest';
import { callStateFrom, counterpartAudio } from './callState';

describe('callStateFrom', () => {
  const at = (s: number) => new Date(Date.UTC(2026, 11, 10, 15, 0, s));
  const profesional = { local: true, owner: true, session_id: 'p1', joined_at: at(0), audio: true };

  it('cuenta a la otra persona por su rol', () => {
    const state = callStateFrom(
      { local: profesional, s2: { owner: false, session_id: 's2', joined_at: at(5) } },
      true,
    );

    expect(state).toEqual({ bothPresent: true, recordHere: true, micOn: true });
  });

  it('una segunda pestaña de la misma persona no cuenta como el otro', () => {
    const state = callStateFrom(
      { local: profesional, p2: { owner: true, session_id: 'p2', joined_at: at(5) } },
      true,
    );

    expect(state.bothPresent).toBe(false);
  });

  it('con dos pestañas de la misma persona graba solo la que entró primero', () => {
    const paciente = { owner: false, session_id: 's9' };
    const room = {
      p: { owner: true, session_id: 'p1', joined_at: at(0) },
      vieja: { ...paciente, session_id: 's1', joined_at: at(1) },
    };

    expect(
      callStateFrom({ ...room, local: { ...paciente, local: true, joined_at: at(9) } }, true)
        .recordHere,
    ).toBe(false);
    expect(
      callStateFrom(
        { p: room.p, local: { ...paciente, local: true, session_id: 's1', joined_at: at(1) } },
        true,
      ).recordHere,
    ).toBe(true);
  });

  it('antes de entrar no hay nadie', () => {
    expect(
      callStateFrom({ local: profesional, s2: { owner: false, joined_at: at(1) } }, false)
        .bothPresent,
    ).toBe(false);
  });
});

describe('counterpartAudio', () => {
  const track = (id: string, readyState: MediaStreamTrackState = 'live') =>
    ({ id, readyState }) as MediaStreamTrack;
  const pro = { local: true, owner: true, joined_at: '2026-12-13T15:00:00Z' };

  it('test_should_return_patient_audio_given_professional_and_patient_in_room', () => {
    const audio = track('paciente');
    expect(
      counterpartAudio({
        local: pro,
        p1: { owner: false, tracks: { audio: { persistentTrack: audio } } },
      }),
    ).toBe(audio);
  });

  it('test_should_ignore_own_role_given_professional_in_two_tabs', () => {
    expect(
      counterpartAudio({
        local: pro,
        otraPestana: { owner: true, tracks: { audio: { persistentTrack: track('yo') } } },
      }),
    ).toBeNull();
  });

  it('test_should_prefer_latest_session_given_patient_rejoined', () => {
    const nueva = track('nueva');
    expect(
      counterpartAudio({
        local: pro,
        vieja: {
          owner: false,
          joined_at: '2026-12-13T15:01:00Z',
          tracks: { audio: { persistentTrack: track('vieja') } },
        },
        nueva: {
          owner: false,
          joined_at: '2026-12-13T15:05:00Z',
          tracks: { audio: { persistentTrack: nueva } },
        },
      }),
    ).toBe(nueva);
  });

  it('test_should_skip_ended_track_given_patient_left', () => {
    expect(
      counterpartAudio({
        local: pro,
        p1: { owner: false, tracks: { audio: { persistentTrack: track('x', 'ended') } } },
      }),
    ).toBeNull();
  });
});
