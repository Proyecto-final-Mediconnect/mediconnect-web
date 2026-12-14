/** Quién está en la sala de Daily y si esta pestaña graba (ENG-125). */

export type CallState = {
  /** La otra persona (el otro rol) está en la sala. */
  bothPresent: boolean;
  /**
   * Esta pestaña es la que graba. Si la misma persona tiene la consulta abierta
   * en otra pestaña que entró antes, graba esa: dos grabaciones del mismo
   * micrófono duplicarían lo que dijo en la transcripción.
   */
  recordHere: boolean;
  micOn: boolean;
  micLabel: string | null;
};

export type Participant = {
  local?: boolean;
  owner?: boolean;
  session_id?: string;
  joined_at?: Date | string;
  audio?: boolean;
  tracks?: { audio?: { persistentTrack?: MediaStreamTrack } };
};

const joinedAt = (p: Participant) => (p.joined_at ? new Date(p.joined_at).getTime() : Infinity);

/**
 * Quién está en la sala, a partir de `participants()` de Daily. El rol sale de
 * `owner`: el token del profesional es `is_owner` y el del paciente no. Contar
 * sesiones no alcanza: una segunda pestaña, o la sesión vieja que Daily mantiene
 * unos segundos después de recargar, es la misma persona.
 */
export function callStateFrom(
  participants: Record<string, Participant>,
  joined: boolean,
): Pick<CallState, 'bothPresent' | 'recordHere' | 'micOn'> {
  const local = participants.local;
  const remotes = Object.entries(participants)
    .filter(([key, p]) => key !== 'local' && !p.local)
    .map(([, p]) => p);
  const owner = Boolean(local?.owner);
  const sameRole = remotes.filter((p) => Boolean(p.owner) === owner);
  const mine = local ? joinedAt(local) : Infinity;
  const firstOfRole = sameRole.every(
    (p) =>
      mine < joinedAt(p) ||
      (mine === joinedAt(p) && (local?.session_id ?? '') < (p.session_id ?? '')),
  );
  return {
    bothPresent: joined && remotes.some((p) => Boolean(p.owner) !== owner),
    recordHere: firstOfRole,
    micOn: local?.audio === true,
  };
}

/**
 * La voz de la otra persona tal como llega por la llamada (ENG-268): el
 * profesional la graba como respaldo de la del paciente. Si la otra persona
 * tiene dos sesiones (una pestaña vieja que Daily mantiene unos segundos), se
 * toma la última que entró: es la que sigue hablando.
 */
export function counterpartAudio(
  participants: Record<string, Participant>,
): MediaStreamTrack | null {
  const owner = Boolean(participants.local?.owner);
  const others = Object.entries(participants)
    .filter(([key, p]) => key !== 'local' && !p.local && Boolean(p.owner) !== owner)
    .map(([, p]) => p)
    .sort((a, b) => joinedAt(b) - joinedAt(a));
  for (const p of others) {
    const track = p.tracks?.audio?.persistentTrack;
    if (track && track.readyState !== 'ended') return track;
  }
  return null;
}
