import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog';
import { STUDY_LIMITS } from '../lib/studyDrafts';
import type {
  ReviewedStudyDraft,
  SignStudyDraftPayload,
  StudyResult,
  StudyResultField,
  StudyTopField,
} from '../studyDraftTypes';

const RESULT_LABELS: Record<StudyResultField, string> = {
  analyte: 'Qué se midió',
  value: 'Valor',
  unit: 'Unidad',
  referenceRange: 'Rango de referencia',
};
const RESULT_FIELDS = Object.keys(RESULT_LABELS) as StudyResultField[];

/** Una fila del editor. `original` es `null` en las que agrega el profesional. */
type Row = StudyResult & {
  key: number;
  original: ReviewedStudyDraft['results'][number] | null;
};

const toRows = (draft: ReviewedStudyDraft): Row[] =>
  draft.results.map((r, key) => ({
    key,
    analyte: r.analyte,
    value: r.value,
    unit: r.unit,
    referenceRange: r.referenceRange,
    original: r,
  }));

/**
 * El editor del borrador. Lo que no figura tal cual en el PDF va resaltado hasta
 * que se cambia. Firmar pide confirmación: la entrada no se puede editar ni
 * borrar.
 */
export function StudyDraftForm({
  draft,
  pending,
  signing,
  openPdf,
  discardButton,
  errorAlert,
  onDirtyChange,
  onSign,
}: {
  draft: ReviewedStudyDraft;
  pending: boolean;
  signing: boolean;
  openPdf: ReactNode;
  discardButton: ReactNode;
  errorAlert: ReactNode;
  onDirtyChange: (dirty: boolean) => void;
  onSign: (payload: SignStudyDraftPayload, onSettled: () => void) => void;
}) {
  const [top, setTop] = useState<Record<StudyTopField, string>>({
    studyType: draft.studyType,
    date: draft.date,
    institution: draft.institution ?? '',
    conclusion: draft.conclusion,
  });
  const [rows, setRows] = useState<Row[]>(() => toRows(draft));
  const nextKey = useRef(draft.results.length);
  const [attempted, setAttempted] = useState(false);
  const [payload, setPayload] = useState<SignStudyDraftPayload | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const dirty =
    top.studyType !== draft.studyType ||
    top.date !== draft.date ||
    top.institution !== (draft.institution ?? '') ||
    top.conclusion !== draft.conclusion ||
    rows.length !== draft.results.length ||
    rows.some((row) => !row.original || RESULT_FIELDS.some((f) => row[f] !== row.original?.[f]));
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const topFlagged = (f: StudyTopField) =>
    draft.unverified.includes(f) && top[f] === (draft[f] ?? '');
  const rowFlagged = (row: Row, f: StudyResultField) =>
    !!row.original?.unverified.includes(f) && row[f] === row.original[f];
  const flagged =
    (['studyType', 'date', 'institution', 'conclusion'] as const).filter(topFlagged).length +
    rows.reduce((n, row) => n + RESULT_FIELDS.filter((f) => rowFlagged(row, f)).length, 0);

  const required = (value: string) =>
    attempted && !value.trim() ? 'Este campo es obligatorio.' : undefined;

  const setRow = (key: number, field: StudyResultField, value: string) =>
    setRows((current) => current.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    const invalid = [...(formRef.current?.querySelectorAll('[data-required]') ?? [])].find(
      (el) => !(el as HTMLInputElement).value.trim(),
    );
    if (invalid) {
      (invalid as HTMLInputElement).focus();
      return;
    }
    setPayload({
      studyType: top.studyType.trim(),
      ...(top.date.trim() && { date: top.date.trim() }),
      ...(top.institution.trim() && { institution: top.institution.trim() }),
      results: rows.map((r) => ({
        analyte: r.analyte.trim(),
        value: r.value.trim(),
        ...(r.unit.trim() && { unit: r.unit.trim() }),
        ...(r.referenceRange.trim() && { referenceRange: r.referenceRange.trim() }),
      })),
      ...(top.conclusion.trim() && { conclusion: top.conclusion.trim() }),
    });
  }

  return (
    <>
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="grid gap-5">
        <div className="sticky top-0 z-10 -mx-7 -mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-line-soft bg-white px-7 py-3">
          <p className="min-w-0 flex-1 basis-[260px] text-[13px] leading-[1.6] text-brand-deep">
            <span className="font-semibold">Borrador generado con IA.</span> Comparalo con el PDF y
            corregí lo que haga falta.
          </p>
          {openPdf}
        </div>

        {flagged > 0 && (
          <p className="rounded-[10px] border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] leading-[1.7] text-amber-900">
            {flagged === 1 ? 'Hay 1 valor que no figura' : `Hay ${flagged} valores que no figuran`}{' '}
            tal cual en el PDF. Están resaltados: verificalos antes de firmar.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field
            id="study-type"
            label="Tipo de estudio"
            value={top.studyType}
            maxLength={STUDY_LIMITS.studyType}
            required
            flagged={topFlagged('studyType')}
            error={required(top.studyType)}
            onChange={(studyType) => setTop((t) => ({ ...t, studyType }))}
          />
          <Field
            id="study-date"
            label="Fecha"
            value={top.date}
            maxLength={STUDY_LIMITS.date}
            flagged={topFlagged('date')}
            onChange={(date) => setTop((t) => ({ ...t, date }))}
          />
        </div>

        <Field
          id="study-institution"
          label="Laboratorio o institución"
          value={top.institution}
          maxLength={STUDY_LIMITS.institution}
          flagged={topFlagged('institution')}
          onChange={(institution) => setTop((t) => ({ ...t, institution }))}
        />

        <div className="grid gap-3">
          <h3 className="text-[14px] font-bold text-brand-deep">Resultados</h3>
          {rows.map((row, index) => (
            <fieldset
              key={row.key}
              className="grid gap-3 rounded-[10px] border border-line px-4 pb-3 pt-1 sm:grid-cols-[2fr_1fr_1fr_1.5fr]"
            >
              <legend className="px-1 text-[12px] font-semibold text-muted">
                Resultado {index + 1}
              </legend>
              {RESULT_FIELDS.map((field) => {
                const needed = field === 'analyte' || field === 'value';
                return (
                  <Field
                    key={field}
                    id={`study-${field}-${row.key}`}
                    label={RESULT_LABELS[field]}
                    value={row[field]}
                    maxLength={STUDY_LIMITS[field]}
                    required={needed}
                    flagged={rowFlagged(row, field)}
                    error={needed ? required(row[field]) : undefined}
                    onChange={(value) => setRow(row.key, field, value)}
                  />
                );
              })}
              <button
                type="button"
                onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}
                aria-label={`Quitar resultado ${index + 1}`}
                className="justify-self-end rounded-full px-3 py-1 text-[13px] font-semibold text-danger hover:bg-danger/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-danger sm:col-span-full"
              >
                Quitar
              </button>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="secondary"
            className="justify-self-start"
            disabled={rows.length >= STUDY_LIMITS.results}
            onClick={() => {
              const key = nextKey.current++;
              setRows((current) => [
                ...current,
                { key, analyte: '', value: '', unit: '', referenceRange: '', original: null },
              ]);
            }}
          >
            Agregar resultado
          </Button>
        </div>

        <Field
          id="study-conclusion"
          label="Conclusión"
          value={top.conclusion}
          maxLength={STUDY_LIMITS.conclusion}
          rows={4}
          flagged={topFlagged('conclusion')}
          onChange={(conclusion) => setTop((t) => ({ ...t, conclusion }))}
        />

        {errorAlert}

        <div className="flex flex-wrap justify-end gap-3">
          {discardButton}
          <Button type="submit" disabled={pending}>
            {signing ? 'Firmando…' : 'Firmar y guardar en la historia clínica'}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={payload !== null}
        titulo="¿Firmar el borrador?"
        confirmar={signing ? 'Firmando…' : 'Firmar'}
        cancelar="Volver a revisar"
        pendiente={signing}
        onCancel={() => setPayload(null)}
        onConfirm={() => payload && onSign(payload, () => setPayload(null))}
      >
        <p>
          Se guarda en la historia clínica del paciente, firmado por vos.{' '}
          <strong>No tiene vuelta atrás: la entrada no se puede editar ni borrar.</strong>
        </p>
      </ConfirmDialog>
    </>
  );
}

function Field({
  id,
  label,
  value,
  maxLength,
  rows,
  required = false,
  flagged,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  maxLength: number;
  /** Con `rows` es un `textarea`. */
  rows?: number;
  required?: boolean;
  flagged: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  const flagId = flagged ? `${id}-flag` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const props = {
    id,
    value,
    maxLength,
    autoComplete: 'off',
    'aria-required': required,
    'aria-invalid': !!error,
    'aria-describedby': [flagId, errorId].filter(Boolean).join(' ') || undefined,
    'data-required': required || undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    className: `w-full min-w-0 rounded-[9px] border px-3 py-2 text-sm text-ink outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/30 ${
      error
        ? 'border-danger bg-white'
        : flagged
          ? 'border-amber-500 bg-amber-50'
          : 'border-line-strong bg-white'
    }`,
  };

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-[13px] font-semibold text-ink">
        {label}
      </label>
      {rows ? <textarea rows={rows} {...props} /> : <input type="text" {...props} />}
      {flagged && (
        <p id={flagId} className="text-[12px] font-semibold text-amber-800">
          No figura tal cual en el PDF
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-[12px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
