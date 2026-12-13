import { useState, type ReactNode } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog';
import { Modal } from '../../../shared/ui/Modal';
import { useOpenDocument } from '../hooks/usePatientDocuments';
import { useStudyDraft, useStudyDraftActions } from '../hooks/useStudyDrafts';
import { studyErrorMessage } from '../lib/studyDrafts';
import type { StudyDraft, StudyDraftState } from '../studyDraftTypes';
import { StudyDraftForm } from './StudyDraftForm';

const ANNOUNCEMENTS: Partial<Record<StudyDraftState, string>> = {
  PARA_CONFIRMAR: 'El texto del estudio está listo para que confirmes el envío.',
  LISTO: 'El borrador está listo para revisar.',
};

/**
 * El borrador de un estudio, en todos sus estados. La IA no escribe la historia
 * clínica: el profesional confirma qué texto se manda, compara lo propuesto con
 * el PDF y recién ahí firma o descarta.
 */
export function StudyDraftDialog({
  patientId,
  draftId,
  onClose,
}: {
  patientId: string;
  draftId: string;
  onClose: () => void;
}) {
  const query = useStudyDraft(draftId);
  const actions = useStudyDraftActions(patientId, draftId);
  const { confirm, sign, discard, retry } = actions;
  const abrir = useOpenDocument();
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState<'close' | 'discard' | null>(null);

  const draft = query.data;
  const state = draft?.state;
  // El cartel de "en curso" se desmonta cuando cambia el estado: el aviso va en
  // una región que no se va.
  const [prevState, setPrevState] = useState(state);
  const [announcement, setAnnouncement] = useState('');
  if (state !== prevState) {
    setPrevState(state);
    if (prevState === 'EXTRAYENDO' || prevState === 'GENERANDO') {
      setAnnouncement((state && ANNOUNCEMENTS[state]) ?? '');
    }
  }

  const pending = confirm.isPending || sign.isPending || discard.isPending || retry.isPending;
  const error =
    confirm.error?.message ??
    sign.error?.message ??
    discard.error?.message ??
    retry.error?.message ??
    abrir.error?.message;

  /** Cada intento borra el error anterior de las otras acciones. */
  const clearErrors = () => Object.values(actions).forEach((a) => a.reset());

  function close() {
    if (dirty && state === 'LISTO') setAsking('close');
    else onClose();
  }

  const openPdf = draft && (
    <Button type="button" variant="secondary" onClick={() => abrir.mutate(draft.documentId)}>
      Abrir el PDF
    </Button>
  );
  const discardButton = (
    <Button type="button" variant="ghost" onClick={() => setAsking('discard')} disabled={pending}>
      Descartar
    </Button>
  );
  const errorAlert = error && (
    <p
      role="alert"
      className="rounded-[10px] border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
    >
      {error}
    </p>
  );

  return (
    <>
      <Modal
        open
        titulo="Borrador de historia clínica"
        descripcion={draft?.document.title}
        onClose={close}
        pendiente={pending}
        tamano="ancho"
      >
        <p role="status" className="sr-only">
          {announcement}
        </p>
        {renderBody()}
      </Modal>

      <ConfirmDialog
        open={asking === 'discard'}
        titulo="¿Descartar el borrador?"
        confirmar="Descartar"
        cancelar="Volver"
        destructivo
        pendiente={discard.isPending}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          clearErrors();
          discard.mutate(undefined, { onSettled: () => setAsking(null) });
        }}
      >
        <p>
          Se borran el texto y el borrador, y no queda nada en la historia clínica. El documento del
          paciente no se toca.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={asking === 'close'}
        titulo="¿Cerrar sin firmar?"
        confirmar="Cerrar y perder los cambios"
        cancelar="Seguir editando"
        destructivo
        onCancel={() => setAsking(null)}
        onConfirm={onClose}
      >
        <p>Tus correcciones no se guardan: al volver vas a ver lo que propuso la IA.</p>
      </ConfirmDialog>
    </>
  );

  function renderBody() {
    if (!draft) {
      return query.isError ? (
        <div className="grid justify-items-start gap-3">
          <p role="alert" className="text-sm text-danger">
            {query.error.message}
          </p>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Probar de nuevo
          </Button>
        </div>
      ) : (
        <p role="status" className="text-sm text-muted">
          Cargando el borrador…
        </p>
      );
    }

    switch (draft.state) {
      case 'EXTRAYENDO':
      case 'GENERANDO':
        return (
          <Status
            message={
              draft.state === 'EXTRAYENDO'
                ? 'Estamos leyendo el PDF y ocultando los datos personales. Puede tardar unos minutos; podés cerrar y volver después.'
                : 'La IA está armando el borrador. Puede tardar unos minutos; podés cerrar y volver después.'
            }
            inProgress
          >
            {errorAlert}
            {actionsRow(openPdf, discardButton)}
          </Status>
        );
      case 'PARA_CONFIRMAR':
        return renderConfirm(draft);
      case 'LISTO':
        return draft.draft ? (
          <StudyDraftForm
            draft={draft.draft}
            pending={pending}
            signing={sign.isPending}
            openPdf={openPdf}
            discardButton={discardButton}
            errorAlert={errorAlert}
            onDirtyChange={setDirty}
            onSign={(payload, onSettled) => {
              clearErrors();
              sign.mutate(payload, { onSettled });
            }}
          />
        ) : (
          <Status message="No pudimos leer el borrador. Descartalo y armá uno nuevo.">
            {errorAlert}
            {actionsRow(openPdf, discardButton)}
          </Status>
        );
      case 'ERROR':
        return (
          <div className="grid gap-4">
            <p role="alert" className="text-sm text-danger">
              {studyErrorMessage(draft.errorCode)}
            </p>
            {errorAlert}
            {actionsRow(
              openPdf,
              discardButton,
              draft.canRetry && (
                <Button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    clearErrors();
                    retry.mutate();
                  }}
                >
                  {retry.isPending ? 'Reintentando…' : 'Volver a intentar'}
                </Button>
              ),
            )}
          </div>
        );
      case 'FIRMADO':
        return (
          <Status
            message="Firmaste el borrador: quedó en la historia clínica, marcado como extraído de este documento con IA y revisado por vos."
            focus
          >
            {actionsRow(
              <Button type="button" onClick={onClose}>
                Listo
              </Button>,
            )}
          </Status>
        );
      case 'DESCARTADO':
        return (
          <Status message="El borrador se descartó. No quedó nada en la historia clínica." focus>
            {actionsRow(
              <Button type="button" onClick={onClose}>
                Listo
              </Button>,
            )}
          </Status>
        );
    }
  }

  function renderConfirm({ pseudonymizedText, textSha256 }: StudyDraft) {
    if (!pseudonymizedText || !textSha256) {
      return (
        <Status message="No pudimos leer el texto del estudio. Descartá el borrador y armá uno nuevo.">
          {errorAlert}
          {actionsRow(openPdf, discardButton)}
        </Status>
      );
    }
    return (
      <div className="grid gap-4">
        <p id="study-text-help" className="text-sm leading-[1.7] text-ink">
          Este texto, con los datos personales tapados, es <strong>lo único que se envía</strong> al
          servicio de IA: el PDF no sale de MediConnect. Revisalo y confirmá solo si no queda nada
          que identifique al paciente.
        </p>
        <pre
          // Enfocable para poder scrollearlo con el teclado.
          tabIndex={0}
          role="region"
          aria-label="Texto que se enviaría a la IA"
          aria-describedby="study-text-help"
          className="max-h-[45dvh] overflow-auto whitespace-pre-wrap break-words rounded-[10px] border border-line bg-surface px-4 py-3 font-mono text-[12.5px] leading-[1.7] text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {pseudonymizedText}
        </pre>
        {errorAlert}
        {actionsRow(
          openPdf,
          discardButton,
          <Button
            type="button"
            disabled={pending}
            onClick={() => {
              clearErrors();
              confirm.mutate(textSha256);
            }}
          >
            {confirm.isPending ? 'Enviando…' : 'Confirmar y enviar a la IA'}
          </Button>,
        )}
      </div>
    );
  }
}

function actionsRow(...children: ReactNode[]) {
  return <div className="flex flex-wrap justify-end gap-3">{children}</div>;
}

function Status({
  message,
  inProgress = false,
  focus = false,
  children,
}: {
  message: string;
  inProgress?: boolean;
  /** Lleva el foco al mensaje al montarse (tras firmar o descartar). */
  focus?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="grid gap-4">
      <p
        role="status"
        tabIndex={focus ? -1 : undefined}
        ref={focus ? (el) => el?.focus() : undefined}
        className="flex items-start gap-2.5 text-sm leading-[1.7] text-ink outline-none"
      >
        {inProgress && (
          <span
            aria-hidden="true"
            className="mt-1.5 size-2.5 flex-none rounded-full bg-brand motion-safe:animate-pulse"
          />
        )}
        {message}
      </p>
      {children}
    </div>
  );
}
