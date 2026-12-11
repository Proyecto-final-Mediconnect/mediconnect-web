import { useState } from 'react';
import { getAppointmentCalendar } from '../api/appointmentsApi';
import { googleCalendarUrl } from '../lib/googleCalendar';

const OPTION =
  'rounded-[8px] px-3 py-2 text-left text-sm font-semibold text-brand-deep hover:bg-surface-teal';

/** "Agregar al calendario" del detalle del turno (ENG-193). */
export function AddToCalendar(turno: {
  id: string;
  counterpart: string;
  scheduledAt: string;
  durationMinutes: number;
}) {
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setError(null);
    try {
      const url = URL.createObjectURL(await getAppointmentCalendar(turno.id));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'turno.ics';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="grid justify-items-start gap-2">
      <details>
        <summary className="inline-flex cursor-pointer list-none items-center rounded-[10px] border border-line px-5 py-3 text-sm font-bold text-brand-deep hover:bg-surface-teal focus-visible:ring-2 focus-visible:ring-brand">
          Agregar al calendario
        </summary>
        <div className="mt-2 grid gap-1 rounded-[10px] border border-line bg-white p-2">
          <a
            href={googleCalendarUrl(turno)}
            target="_blank"
            rel="noopener noreferrer"
            className={OPTION}
          >
            Google Calendar
          </a>
          <button type="button" onClick={() => void download()} className={OPTION}>
            Descargar archivo (.ics)
          </button>
        </div>
      </details>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
