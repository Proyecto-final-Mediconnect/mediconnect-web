import { ACTIVE_LABELS, isActive } from '../lib/studyDrafts';
import type { StudyDraftList } from '../studyDraftTypes';
import { ROW_ACTION } from './DocumentRow';

/**
 * La acción de borrador con IA de un PDF del paciente: pedirlo, o volver al que
 * ya está sin terminar (también con la función apagada, para firmarlo o
 * descartarlo).
 */
export function StudyDraftAction({
  list,
  documentId,
  title,
  requesting,
  onRequest,
  onOpen,
}: {
  list: StudyDraftList;
  documentId: string;
  title: string;
  requesting: boolean;
  onRequest: () => void;
  onOpen: (draftId: string) => void;
}) {
  const drafts = list.drafts.filter((d) => d.documentId === documentId);
  const active = drafts.find(isActive);
  const signed = drafts.some((d) => d.state === 'FIRMADO');
  const label = active ? ACTIVE_LABELS[active.state]! : 'Armar borrador con IA';

  return (
    <>
      {signed && !active && (
        <span className="px-1 text-[12px] font-semibold text-muted">Ya firmaste un borrador</span>
      )}
      {(active || list.enabled) && (
        <button
          type="button"
          onClick={() => (active ? onOpen(active.id) : onRequest())}
          disabled={requesting}
          aria-label={`${label}: ${title}`}
          className={`${ROW_ACTION} text-brand-hover hover:bg-surface-teal`}
        >
          {requesting ? 'Pidiendo…' : label}
        </button>
      )}
    </>
  );
}
