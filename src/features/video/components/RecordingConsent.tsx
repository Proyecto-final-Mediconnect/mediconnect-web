import { Button } from '../../../shared/ui/Button';
import type { RecordingConsent as Consent } from '../types/dailyRoom';

/**
 * Consentimiento de grabación (ENG-125), antes de entrar a la sala y no adentro.
 *
 * Dos botones y nada pre-marcado: no aceptar es tan fácil como aceptar, y la
 * consulta se hace igual. El texto viene del backend, que es el que guarda qué
 * versión se aceptó.
 */
export function RecordingConsent({
  consent,
  pending,
  error,
  onDecide,
}: {
  consent: Consent;
  pending: boolean;
  error: string | null;
  onDecide: (accepted: boolean) => void;
}) {
  return (
    <section
      aria-labelledby="consentimiento-titulo"
      className="max-w-[620px] rounded-[14px] border border-line bg-white p-7"
    >
      <h2
        id="consentimiento-titulo"
        className="font-display text-[26px] leading-[1.2] text-brand-deep"
      >
        ¿Permitís grabar el audio de la consulta?
      </h2>
      {consent.text.map((parrafo) => (
        <p key={parrafo} className="mt-3 text-sm leading-[1.7] text-muted">
          {parrafo}
        </p>
      ))}
      {consent.status !== 'PENDING' && (
        <p className="mt-3 text-sm font-semibold text-brand-deep">
          Tu decisión actual: {consent.status === 'GRANTED' ? 'permitís grabar' : 'sin grabación'}.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="button" disabled={pending} onClick={() => onDecide(true)}>
          Permitir y entrar
        </Button>
        <Button type="button" disabled={pending} onClick={() => onDecide(false)}>
          Entrar sin grabación
        </Button>
      </div>
    </section>
  );
}
