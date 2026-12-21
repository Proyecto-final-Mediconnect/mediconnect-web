import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog';
import { EntryField } from '../../clinical-records/components/EntryField';
import { useAiSummary, useAiSummaryActions } from '../hooks/useAiSummary';
import { groupTurns } from '../lib/transcriptTurns';
import {
  AI_SUMMARY_ERRORS,
  type AiSummary,
  type SummaryDraft,
  type SummaryFields,
  type TranscriptSegment,
} from '../types/aiSummary';

/**
 * Revisión del resumen con IA de una consulta (ENG-79, ENG-153, ENG-214).
 *
 * El borrador no está en la historia clínica: el profesional lo lee, lo corrige
 * y lo acepta, y recién ahí se guarda como una entrada firmada por él y marcada
 * como asistida por IA. También lo puede descartar, y entonces no queda nada.
 *
 * `onWriteManually`: si viene, en cada estado sin borrador se ofrece escribir la
 * evolución a mano, para no dejar al profesional esperando a la IA.
 *
 * `onDirtyChange`: avisa si el borrador tiene cambios sin guardar, para que el
 * que lo contiene confirme antes de salir (igual que el formulario manual).
 */
export function AiSummaryReview({
  consultationId,
  onWriteManually,
  onDone,
  onDirtyChange,
}: {
  consultationId: string;
  onWriteManually?: () => void;
  /** Se llama al aceptar o descartar. */
  onDone?: (summary: AiSummary) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const query = useAiSummary(consultationId);
  const state = query.data?.state;
  // El `role="status"` de "Estamos preparando…" se desmonta cuando llega el
  // borrador, así que el cambio se anuncia en una región que no se va.
  const [prevState, setPrevState] = useState(state);
  const [anuncio, setAnuncio] = useState('');
  // Después de aceptar o descartar, el foco va al mensaje nuevo y no a `body`.
  const [enfocar, setEnfocar] = useState(false);
  if (state !== prevState) {
    setPrevState(state);
    if (prevState === 'EN_CURSO' && state === 'LISTO') {
      setAnuncio('El resumen de la consulta está listo para revisar.');
    }
  }
  const done = (summary: AiSummary) => {
    setEnfocar(true);
    onDone?.(summary);
  };

  return (
    <>
      <p role="status" className="sr-only">
        {anuncio}
      </p>
      {renderState()}
    </>
  );

  function renderState() {
    if (query.isPending) {
      return <p className="text-sm text-muted">Cargando el resumen de la consulta…</p>;
    }
    // Un refetch que falla (polling, o el de después de un 409) deja `isError`
    // con los datos anteriores: se siguen mostrando para no desmontar el
    // borrador editado ni esconder la opción de escribir a mano.
    if (query.isError && !query.data) {
      return (
        <div className="grid justify-items-start gap-3">
          <p role="alert" className="text-sm text-danger">
            {query.error.message}
          </p>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Reintentar
          </Button>
        </div>
      );
    }

    const summary = query.data;
    const manual = onWriteManually && (
      <Button variant="secondary" onClick={onWriteManually}>
        Escribir la evolución yo
      </Button>
    );

    const final = enfocar ? { enfocar: true } : {};

    switch (summary.state) {
      case 'SIN_GRABACION':
        return (
          <Estado mensaje="Esta consulta no se grabó, así que no hay resumen con IA.">
            {manual}
          </Estado>
        );
      case 'EN_CURSO':
        return (
          <Estado
            mensaje="Estamos preparando el resumen de la consulta. Puede tardar unos minutos: te avisamos cuando esté listo para revisar."
            enCurso
          >
            {manual}
          </Estado>
        );
      case 'ERROR':
        return <ErrorState summary={summary} manual={manual} />;
      case 'VALIDADO':
        return <Estado mensaje="El resumen ya está guardado en la historia clínica." {...final} />;
      case 'DESCARTADO':
        return (
          <Estado
            // Sin `validatedAt` no lo descartó nadie: venció (backend #180).
            mensaje={
              summary.validatedAt
                ? 'Descartaste el resumen. No quedó nada en la historia clínica.'
                : 'El borrador venció porque pasaron 30 días sin revisarlo. No quedó nada en la historia clínica.'
            }
            {...final}
          >
            {manual}
          </Estado>
        );
      case 'LISTO':
        return summary.draft ? (
          <DraftForm
            // Otro borrador (tras reintentar) arranca de cero, sin lo editado.
            key={summary.generatedAt ?? 'borrador'}
            consultationId={consultationId}
            draft={summary.draft}
            transcript={summary.transcript}
            patientName={summary.patientName ?? null}
            onDone={done}
            onDirtyChange={onDirtyChange}
          />
        ) : (
          // El servidor no pudo leer el borrador: mejor decirlo que mostrar vacío.
          <Estado mensaje="No pudimos leer el borrador del resumen.">{manual}</Estado>
        );
    }
  }
}

function Estado({
  mensaje,
  enCurso = false,
  enfocar = false,
  children,
}: {
  mensaje: string;
  enCurso?: boolean;
  /** Lleva el foco al mensaje al montarse (tras aceptar o descartar). */
  enfocar?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="grid justify-items-start gap-4">
      <p
        role="status"
        tabIndex={enfocar ? -1 : undefined}
        ref={enfocar ? (el) => el?.focus() : undefined}
        className="flex items-start gap-2.5 text-sm text-ink outline-none"
      >
        {enCurso && (
          <span
            aria-hidden="true"
            className="mt-1 size-2.5 flex-none animate-pulse rounded-full bg-brand"
          />
        )}
        {mensaje}
      </p>
      {children}
    </div>
  );
}

function ErrorState({ summary, manual }: { summary: AiSummary; manual: ReactNode }) {
  const { retry } = useAiSummaryActions(summary.consultationId);
  const motivo = summary.errorCode
    ? AI_SUMMARY_ERRORS[summary.errorCode]
    : AI_SUMMARY_ERRORS.INTERNO;

  return (
    <div className="grid justify-items-start gap-4">
      <p role="alert" className="text-sm text-danger">
        No pudimos preparar el resumen. {motivo}
      </p>
      {retry.isError && (
        <p role="alert" className="text-sm text-danger">
          {retry.error.message}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {summary.canRetry && (
          <Button onClick={() => retry.mutate()} disabled={retry.isPending}>
            {retry.isPending ? 'Reintentando…' : 'Volver a intentar'}
          </Button>
        )}
        {manual}
      </div>
    </div>
  );
}

function DraftForm({
  consultationId,
  draft,
  transcript,
  patientName,
  onDone,
  onDirtyChange,
}: {
  consultationId: string;
  draft: SummaryDraft;
  transcript: TranscriptSegment[] | null;
  patientName: string | null;
  onDone?: (summary: AiSummary) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [form, setForm] = useState<SummaryFields>(() => fieldsOf(draft));
  const corrections = draft.corrections ?? [];
  const [attempted, setAttempted] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { accept, discard } = useAiSummaryActions(consultationId);
  const pending = accept.isPending || discard.isPending;

  const dirty = FIELDS.some((key) => form[key] !== draft[key]);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  // Al desmontarse (aceptado, descartado o reemplazado) ya no hay nada sin guardar.
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const reason = form.reason.trim();
  const reasonError = attempted && reason.length === 0 ? 'El motivo es obligatorio.' : undefined;
  const set = (key: keyof SummaryFields) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    if (reason.length === 0) return;

    accept.mutate(
      {
        reason,
        ...(form.findings.trim() && { findings: form.findings.trim() }),
        ...(form.diagnosis.trim() && { diagnosis: form.diagnosis.trim() }),
        ...(form.plan.trim() && { plan: form.plan.trim() }),
      },
      { onSuccess: (summary) => onDone?.(summary) },
    );
  }

  // El mensaje del backend distingue los 409: no todos quieren decir que la
  // consulta ya tiene una evolución (#180 también responde 409 si la HC está
  // recibiendo otra entrada, y ahí hay que volver a probar, no descartar).
  const error = accept.error?.message ?? discard.error?.message;

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-4">
      <div className="rounded-[10px] border border-brand/30 bg-surface-teal px-4 py-3 text-[13px] leading-[1.7] text-brand-deep">
        <span className="font-semibold">Borrador generado con IA.</span> Revisalo y corregí lo que
        haga falta: lo que guardes queda en la historia clínica firmado por vos, marcado como
        asistido por IA, y <span className="font-semibold">no se puede editar ni borrar</span>.
      </div>

      {corrections.length > 0 && (
        <div
          role="note"
          aria-label="Términos que interpretó la IA"
          className="rounded-[10px] border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] leading-[1.7] text-amber-900"
        >
          <p className="font-semibold">Revisá estos términos que interpretó la IA</p>
          <p>
            La transcripción los trajo distinto y en el borrador ya están corregidos. Confirmá que
            sean los correctos antes de guardar.
          </p>
          <ul className="mt-1 grid gap-0.5">
            {corrections.map(({ heard, meant }) => (
              <li key={`${heard}→${meant}`}>
                «{heard}» → <span className="font-semibold">{meant}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <EntryField
        id="ai-reason"
        label="Motivo de consulta"
        required
        rows={2}
        value={form.reason}
        error={reasonError}
        onChange={set('reason')}
      />
      <EntryField
        id="ai-findings"
        label="Evolución y hallazgos"
        rows={5}
        value={form.findings}
        onChange={set('findings')}
      />
      <EntryField
        id="ai-diagnosis"
        label="Diagnóstico"
        rows={2}
        value={form.diagnosis}
        onChange={set('diagnosis')}
      />
      <EntryField
        id="ai-plan"
        label="Plan e indicaciones"
        rows={4}
        value={form.plan}
        onChange={set('plan')}
      />

      {transcript && transcript.length > 0 && (
        <Transcript segments={transcript} patientName={patientName} />
      )}

      {error && (
        <p
          role="alert"
          className="rounded-[10px] border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      )}

      <div className="mt-1 flex flex-wrap justify-end gap-3">
        <Button
          type="button"
          variant="secondary"
          onClick={() => setConfirmDiscard(true)}
          disabled={pending}
        >
          Descartar
        </Button>
        <Button type="submit" disabled={pending}>
          {accept.isPending ? 'Guardando…' : 'Guardar en la historia clínica'}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDiscard}
        titulo="¿Descartar el resumen?"
        confirmar="Descartar"
        cancelar="Volver al resumen"
        destructivo
        pendiente={discard.isPending}
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() =>
          discard.mutate(undefined, {
            onSuccess: (summary) => {
              setConfirmDiscard(false);
              onDone?.(summary);
            },
            onError: () => setConfirmDiscard(false),
          })
        }
      >
        <p>
          Se borra el borrador y no queda nada en la historia clínica. Vas a poder cargar la
          evolución a mano desde la historia clínica del paciente.
        </p>
      </ConfirmDialog>
    </form>
  );
}

function mmss(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * La transcripción como conversación (ENG-270), para chequear el borrador contra
 * lo que se dijo. La lee el profesional: lo suyo va a la derecha y sin nombre,
 * como los mensajes propios en un chat; lo del paciente, a la izquierda y con su
 * nombre. El nombre lo pone la app: a la IA le llegó seudonimizada.
 */
function Transcript({
  segments,
  patientName,
}: {
  segments: TranscriptSegment[];
  patientName: string | null;
}) {
  const paciente = patientName?.trim() || 'Paciente';
  return (
    <details className="rounded-[10px] border border-line bg-white px-4 py-3">
      <summary className="cursor-pointer text-sm font-semibold text-brand-deep">
        Ver la transcripción
      </summary>
      <ol className="mt-3 grid max-h-[360px] gap-3 overflow-y-auto pr-1 text-[14px] leading-[1.55]">
        {groupTurns(segments).map((turn, index) => {
          const propio = turn.speaker === 'PROFESIONAL';
          return (
            <li
              key={index}
              className={`grid max-w-[85%] gap-1 ${propio ? 'justify-self-end justify-items-end' : 'justify-self-start justify-items-start'}`}
            >
              {propio ? (
                <span className="sr-only">Vos:</span>
              ) : (
                <span className="px-1 text-[12px] font-bold text-brand-deep">{paciente}</span>
              )}
              {turn.segments.map((segment, i) => (
                <p
                  key={i}
                  className={`m-0 rounded-[14px] px-3 py-2 ${propio ? 'rounded-tr-[4px] bg-brand/15' : 'rounded-tl-[4px] bg-line-soft'}`}
                >
                  {segment.text}
                  <span className="mt-0.5 block text-right text-[11px] text-muted">
                    {mmss(segment.startSec)}
                  </span>
                </p>
              ))}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

const FIELDS: (keyof SummaryFields)[] = ['reason', 'findings', 'diagnosis', 'plan'];

/** Solo los campos del formulario: las correcciones no se editan ni se guardan. */
function fieldsOf(draft: SummaryDraft): SummaryFields {
  return {
    reason: draft.reason,
    findings: draft.findings,
    diagnosis: draft.diagnosis,
    plan: draft.plan,
  };
}
