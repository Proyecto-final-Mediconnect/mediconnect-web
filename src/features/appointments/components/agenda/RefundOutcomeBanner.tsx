import type { OutcomeNotice } from '../../../cancellation-policy/lib/policy';

const TONOS = {
  ok: {
    caja: 'border-brand/30 bg-surface-teal',
    icono: 'bg-brand text-white',
    chip: 'bg-white text-brand-deep',
    // Tilde
    trazo: 'M5 12.5l4.5 4.5L19 7.5',
  },
  pending: {
    caja: 'border-tag-warm-dot/40 bg-tag-warm',
    icono: 'bg-tag-warm-dot text-white',
    chip: 'bg-white text-tag-warm-ink',
    // Reloj
    trazo: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  },
  error: {
    caja: 'border-danger/30 bg-danger/5',
    icono: 'bg-danger text-white',
    chip: 'bg-white text-danger',
    // Signo de exclamación
    trazo: 'M12 7v6M12 17h.01',
  },
} as const;

/** Qué pasó al cancelar o pedir el reembolso (ENG-65). Solo lo dice la
 *  respuesta del pedido, así que se muestra hasta que se cierra. */
export function RefundOutcomeBanner({
  notice,
  onClose,
}: {
  notice: OutcomeNotice;
  onClose: () => void;
}) {
  const tono = TONOS[notice.tone];
  return (
    <div role="status" className={`flex items-start gap-3 rounded-[16px] border p-4 ${tono.caja}`}>
      <span
        aria-hidden="true"
        className={`flex size-9 flex-none items-center justify-center rounded-full ${tono.icono}`}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={tono.trazo} />
        </svg>
      </span>

      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-ink">{notice.title}</p>
          {notice.tag && (
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tono.chip}`}>
              {notice.tag}
            </span>
          )}
        </div>
        {notice.detail && <p className="text-sm text-muted">{notice.detail}</p>}
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar aviso"
        className="-m-1 flex size-8 flex-none items-center justify-center rounded-full text-muted hover:bg-white/70 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
