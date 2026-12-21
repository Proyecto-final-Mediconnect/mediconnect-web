import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useNow } from '../../../shared/hooks/useNow';
import {
  useLiveNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useMyNotifications,
} from '../hooks/useNotifications';
import { useSummaryReadyAlert } from '../hooks/useSummaryReadyAlert';
import { relativeTime } from '../lib/relativeTime';
import { NotificationIcon } from './NotificationIcon';
import { SummaryReadyAlert } from './SummaryReadyAlert';

/**
 * La campanita de avisos del shell privado (ENG-69).
 *
 * El contador es lo único que se ve sin abrirla, así que es lo que tiene que
 * estar bien: cuenta los no leídos que dice el servidor y no los que hay en la
 * lista, que trae solo los últimos.
 *
 * Tocar un aviso lo marca como leído. El de un mensaje nuevo (ENG-70) además
 * lleva al chat; los de turnos no navegan: el texto ya dice qué pasó y con quién.
 *
 * ENG-264: los avisos llegan al instante por Realtime, el contador hace un pulso
 * corto cuando sube (sin animación con `prefers-reduced-motion`) y "Marcar todas
 * como leídas" deja el contador en 0.
 *
 * ENG-214: cuando llega un resumen con IA listo, además aparece un cartel en
 * cualquier pantalla con "Revisar el resumen".
 */
export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const now = useNow(60_000);
  const inbox = useMyNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const navigate = useNavigate();
  const location = useLocation();
  useLiveNotifications();

  // Una respuesta con otra forma (un 200 que no es la bandeja) no rompe el shell.
  const notifications = Array.isArray(inbox.data?.notifications) ? inbox.data.notifications : [];
  const unread = typeof inbox.data?.unreadCount === 'number' ? inbox.data.unreadCount : 0;

  // El pulso del contador: solo cuando sube (llegó un aviso), no al cargar ni al
  // leer. Cambiar la `key` vuelve a montar el número y reinicia la animación.
  const previousUnread = useRef<number | null>(null);
  const [pulse, setPulse] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const loaded = inbox.data !== undefined;
  const summaryReady = useSummaryReadyAlert(notifications, loaded, location.pathname);
  useEffect(() => {
    // Mientras carga, `unread` vale 0: tomarlo como base haría pulsar y anunciar
    // los avisos que ya había apenas llega la primera respuesta.
    if (!loaded) return;
    const before = previousUnread.current;
    previousUnread.current = unread;
    if (before !== null && unread > before) {
      setPulse((p) => p + 1);
      setAnnouncement(unread === 1 ? 'Tenés un aviso nuevo.' : `Tenés ${unread} avisos sin leer.`);
    }
  }, [loaded, unread]);

  // Se cierra con Escape o tocando afuera, como cualquier menú desplegable.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const label = unread > 0 ? `Avisos, ${unread} sin leer` : 'Avisos';

  return (
    <div ref={rootRef} className="relative">
      {summaryReady.alert && (
        <SummaryReadyAlert
          notification={summaryReady.alert}
          onClose={summaryReady.dismiss}
          onReview={() => {
            const n = summaryReady.alert!;
            summaryReady.dismiss();
            markRead.mutate(n.id);
            navigate(`/consultas/${n.consultationId}/resumen-ia`);
          }}
        />
      )}
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-brand-deep transition-colors hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <IconBell />
        {unread > 0 && (
          <span
            key={pulse}
            aria-hidden="true"
            className={`${pulse > 0 ? 'aviso-nuevo ' : ''}absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-white`}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label="Avisos"
          className="absolute right-0 top-full z-40 mt-2 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[14px] border border-line bg-white shadow-[0_18px_40px_rgba(4,29,40,0.18)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <p className="text-[15px] font-bold text-brand-deep">Avisos</p>
            <button
              type="button"
              onClick={() => markAll.mutate()}
              disabled={unread === 0 || markAll.isPending}
              className="text-[13px] font-semibold text-brand-hover hover:underline disabled:cursor-default disabled:text-muted disabled:no-underline"
            >
              Marcar todas como leídas
            </button>
          </div>
          {markAll.isError && (
            <p role="alert" className="border-b border-line px-5 py-2 text-[13px] text-danger">
              {markAll.error.message}
            </p>
          )}

          {inbox.isPending ? (
            <p role="status" className="px-5 py-6 text-sm text-muted">
              Cargando avisos…
            </p>
          ) : inbox.isError && !inbox.data ? (
            <p role="alert" className="px-5 py-6 text-sm text-danger">
              {inbox.error.message}
            </p>
          ) : notifications.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">No tenés avisos todavía.</p>
          ) : (
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
              {notifications.map((n) => {
                const unreadItem = n.readAt === null;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (unreadItem) markRead.mutate(n.id);
                        if (n.conversationId) {
                          setOpen(false);
                          navigate(`/mensajes/${n.conversationId}`);
                        } else if (n.consultationId) {
                          // ENG-214: el resumen con IA está listo; se revisa
                          // antes de que entre a la historia clínica.
                          setOpen(false);
                          navigate(`/consultas/${n.consultationId}/resumen-ia`);
                        } else if (n.type === 'MEDIPASS_ACCESO') {
                          // Alguien abrió el MediPass (ENG-177): se va a donde
                          // se ve quién está mirando y se le puede cortar.
                          setOpen(false);
                          navigate('/medipass');
                        } else if (n.type === 'CUENTA_MERCADOPAGO') {
                          // ENG-257: la cuenta de cobro dejó de servir; en
                          // "Mis cobros" se ve el estado y se vuelve a vincular.
                          setOpen(false);
                          navigate('/profesional/cobros');
                        } else if (n.type === 'CONTRACARGO') {
                          // ENG-260: al profesional, un paciente desconoció un
                          // pago; en "Mis cobros" se ve el contracargo.
                          setOpen(false);
                          navigate('/profesional/cobros');
                        } else if (
                          n.type === 'CUENTA_MERCADOPAGO_ADMIN' ||
                          n.type === 'CONTRACARGO_ADMIN'
                        ) {
                          // ENG-259: al admin, la cuenta de cobro de un
                          // profesional dejó de servir; va a su detalle. Si el
                          // aviso resume varias cuentas, no hay uno solo: va
                          // al listado.
                          setOpen(false);
                          navigate(
                            n.professionalId
                              ? `/admin/profesionales/${n.professionalId}`
                              : '/admin/profesionales',
                          );
                        } else if (n.type === 'REEMBOLSO_MANUAL') {
                          // ENG-261: al admin, un reembolso que hay que devolver
                          // a mano; la lista está arriba de las deudas.
                          setOpen(false);
                          navigate('/admin/deudas');
                        } else if (n.appointmentId) {
                          // ENG-208: un aviso de turno lleva a ese turno, donde
                          // están el detalle y lo que se puede hacer.
                          setOpen(false);
                          navigate(`/turnos/${n.appointmentId}`);
                        }
                      }}
                      aria-label={`${unreadItem ? 'Sin leer: ' : ''}${n.title}. ${n.body}`}
                      className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface focus:outline-none focus-visible:bg-surface ${
                        unreadItem ? 'bg-surface-teal/40' : ''
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-8 flex-none items-center justify-center rounded-full [&>svg]:h-4 [&>svg]:w-4 ${
                          unreadItem
                            ? 'bg-brand-hover text-white'
                            : 'bg-surface-teal text-brand-hover'
                        }`}
                      >
                        <NotificationIcon type={n.type} />
                      </span>
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <span className="flex items-baseline gap-2">
                          {/* ENG-301: el título entra en hasta dos renglones; cortado en
                              uno se leía «No te conectaste a una c…». */}
                          <span className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-[1.35] font-bold text-brand-deep">
                            {n.title}
                          </span>
                          <span className="flex-none text-[12px] text-muted">
                            {relativeTime(now, n.createdAt)}
                          </span>
                        </span>
                        <span className="line-clamp-3 text-[13px] leading-[1.5] text-ink">
                          {n.body}
                        </span>
                      </span>
                      {unreadItem && (
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-2 w-2 flex-none rounded-full bg-brand"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function IconBell() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-5 w-5"
    >
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}
