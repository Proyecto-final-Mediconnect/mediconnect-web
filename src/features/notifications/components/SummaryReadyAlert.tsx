import type { InAppNotification } from '../types/notification';

/**
 * El cartel de "resumen listo": abajo a la derecha, sobre cualquier pantalla.
 * "Revisar" lleva al borrador; la cruz lo cierra (el aviso sigue en la campanita).
 */
export function SummaryReadyAlert({
  notification,
  onReview,
  onClose,
}: {
  notification: InAppNotification;
  onReview: () => void;
  onClose: () => void;
}) {
  return (
    <div
      role="status"
      aria-label="Resumen de la consulta listo"
      className="fixed bottom-6 right-6 z-50 w-[min(92vw,380px)] rounded-[12px] border border-brand/30 bg-white p-4 shadow-lg motion-safe:animate-[drawer-fade_200ms_ease-out]"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-brand-deep">{notification.title}</p>
          <p className="mt-0.5 text-[13px] leading-[1.6] text-muted">{notification.body}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar el aviso"
          className="-m-1 rounded-md p-1 text-muted hover:text-brand-deep focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <button
        type="button"
        onClick={onReview}
        className="mt-3 inline-flex items-center justify-center rounded-[10px] bg-brand-deep px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-night focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        Revisar el resumen
      </button>
    </div>
  );
}
