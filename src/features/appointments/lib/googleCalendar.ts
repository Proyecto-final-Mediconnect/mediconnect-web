/** `20261210T150000Z`, como lo pide el link de plantilla de Google. */
const stamp = (date: Date) =>
  date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/** Link "Agregar a Google Calendar" (ENG-193): sin API ni credenciales. */
export function googleCalendarUrl(turno: {
  id: string;
  counterpart: string;
  scheduledAt: string;
  durationMinutes: number;
}): string {
  const start = new Date(turno.scheduledAt);
  const end = new Date(start.getTime() + turno.durationMinutes * 60_000);
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Consulta con ${turno.counterpart} — MediConnect`,
    dates: `${stamp(start)}/${stamp(end)}`,
    details: `Detalle del turno: ${window.location.origin}/turnos/${turno.id}`,
  });
  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}
