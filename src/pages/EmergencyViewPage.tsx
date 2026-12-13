import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  getEmergencySession,
  openEmergencySession,
  openVerifiedSession,
  SESION_VENCIDA,
} from '../features/medipass/api/medipassApi';
import { SESSION_QUERY_KEY, useSession } from '../features/auth/hooks/useSession';
import { habiaSesion } from '../features/auth/lib/sessionHint';
import { VitalBlockCard } from '../features/medipass/components/VitalBlockCard';
import {
  cuentaRegresiva,
  esMatriculaValida,
  formatCodigo,
  tarjetaDelHash,
} from '../features/medipass/lib/medipass';
import type { EmergencySession } from '../features/medipass/types/medipass';
import { isUnauthorized, type ApiError } from '../shared/api/apiError';
import { useNow } from '../shared/hooks/useNow';
import { Logo } from '../shared/ui/Logo';

/** Dónde se guarda el acceso abierto: sobrevive a recargar la página, no a cerrar la pestaña. */
const CLAVE_SESION = 'medipass.sesion';

function sesionGuardada(): string | null {
  try {
    return sessionStorage.getItem(CLAVE_SESION);
  } catch {
    return null;
  }
}

function guardarSesion(id: string | null): void {
  try {
    if (id) sessionStorage.setItem(CLAVE_SESION, id);
    else sessionStorage.removeItem(CLAVE_SESION);
  } catch {
    // Sin storage (modo privado): el acceso dura lo que la pestaña abierta.
  }
}

/**
 * Vista de emergencia del MediPass (ENG-135, ENG-73). **Es pública**: la abre un
 * médico de guardia que escaneó el QR del paciente con la cámara de su
 * celular, sin cuenta ni app.
 *
 * 1. El QR trae el código en la URL (`?codigo=`). El médico pone su nombre y su
 *    matrícula (o entra con su cuenta, ENG-139): el acceso queda a su nombre.
 * 2. `POST /medipass/sessions` abre un acceso de 30 minutos (ENG-104) y
 *    devuelve el bloque vital. El código sale de la URL apenas se usa, para que
 *    no quede en el historial del navegador.
 * 3. Si el acceso vence (410), vuelve a pedir el código.
 *
 * **Con la tarjeta de emergencia (ENG-176)** el QR trae el token en el
 * fragmento (`#tarjeta=`), que el navegador no manda a ningún servidor. No hay
 * código que tipear: el médico pone su nombre y entra. El fragmento también sale
 * de la URL apenas se usa.
 *
 * Código inexistente y código vencido muestran el mismo mensaje: distinguirlos
 * le diría a quien prueba códigos cuáles existieron.
 */
export function EmergencyViewPage() {
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  // Se lee una vez: después de abrir el acceso la URL se limpia, y el token no
  // tiene por qué seguir en memoria más allá del formulario.
  const [tarjeta] = useState(() => tarjetaDelHash(hash));
  // Con un código o una tarjeta en la URL es un escaneo nuevo: el acceso que
  // hubiera quedado guardado en la pestaña puede ser de **otro paciente**, y
  // mostrarlo sería darle al médico las alergias y la medicación equivocadas.
  const [sesionId, setSesionId] = useState<string | null>(() => {
    if (params.get('codigo') || tarjeta) {
      guardarSesion(null);
      return null;
    }
    return sesionGuardada();
  });
  const [aviso, setAviso] = useState<string | null>(null);

  function cerrar(mensaje: string | null): void {
    guardarSesion(null);
    setSesionId(null);
    setAviso(mensaje);
  }

  return (
    <main className="min-h-dvh bg-night px-4 py-6 sm:py-10">
      <div className="mx-auto grid w-full max-w-[560px] gap-6">
        <Logo tone="light" className="h-7" alt="MediConnect" />

        {sesionId ? (
          <AccesoAbierto
            sesionId={sesionId}
            onVencido={(mensaje) => cerrar(mensaje)}
            onTerminar={() => cerrar(null)}
          />
        ) : (
          <PedirAcceso
            codigoInicial={params.get('codigo') ?? ''}
            tarjeta={tarjeta}
            aviso={aviso}
            onAbierto={(sesion) => {
              guardarSesion(sesion.sesionId);
              setAviso(null);
              setSesionId(sesion.sesionId);
              // El código (o la tarjeta) no se queda en la barra ni en el historial.
              navigate('/medipass/emergencia', { replace: true });
            }}
          />
        )}
      </div>
    </main>
  );
}

function PedirAcceso({
  codigoInicial,
  tarjeta,
  aviso,
  onAbierto,
}: {
  codigoInicial: string;
  /** El token de la tarjeta de emergencia, si el QR lo trajo (ENG-176). */
  tarjeta: string | null;
  aviso: string | null;
  onAbierto: (sesion: EmergencySession) => void;
}) {
  const [codigo, setCodigo] = useState(formatCodigo(codigoInicial));
  const [nombre, setNombre] = useState('');
  const [matricula, setMatricula] = useState('');
  const [problema, setProblema] = useState<'faltan' | 'sinCodigo' | 'formato' | null>(null);
  const abrir = useMutation({ mutationFn: openEmergencySession, onSuccess: onAbierto });
  // ENG-139: un profesional con sesión entra sin completar sus datos. La página
  // sigue siendo pública: sin sesión no cambia nada, y a quien nunca inició
  // sesión en este navegador ni se le consulta `/me`.
  const { user } = useSession({ enabled: habiaSesion() });
  const queryClient = useQueryClient();
  const conCuenta = useMutation({
    mutationFn: openVerifiedSession,
    onSuccess: onAbierto,
    // Sesión vencida: se descarta la cacheada y el botón deja de ofrecerse.
    onError: (err) => {
      if (isUnauthorized(err)) queryClient.setQueryData(SESSION_QUERY_KEY, null);
    },
  });
  const abriendo = abrir.isPending || conCuenta.isPending;

  function entrarConCuenta() {
    if (!tarjeta && !codigo.trim()) {
      setProblema('sinCodigo');
      return;
    }
    setProblema(null);
    abrir.reset();
    conCuenta.mutate(tarjeta ? { tarjeta } : { codigo });
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    conCuenta.reset();
    if ((!tarjeta && !codigo.trim()) || !nombre.trim() || !matricula.trim()) {
      setProblema('faltan');
      return;
    }
    if (!esMatriculaValida(matricula.trim())) {
      setProblema('formato');
      return;
    }
    setProblema(null);
    abrir.mutate(tarjeta ? { tarjeta, nombre, matricula } : { codigo, nombre, matricula });
  }

  const mensajeLocal = {
    faltan: tarjeta
      ? 'Completá tu nombre y tu matrícula.'
      : 'Completá el código, tu nombre y tu matrícula.',
    sinCodigo: 'Completá el código.',
    formato: 'La matrícula no es válida. Ejemplo: MN 123456',
  };
  const error = problema
    ? mensajeLocal[problema]
    : (abrir.error?.message ?? conCuenta.error?.message ?? aviso);
  const matriculaConError = problema === 'formato' || (problema === 'faltan' && !matricula.trim());

  return (
    <section className="rounded-[14px] bg-white px-6 py-7 shadow-[0_18px_40px_rgba(4,29,40,0.35)]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-danger">
        Acceso de emergencia
      </p>
      <h1 className="font-display mt-2 text-[28px] leading-[1.15] text-brand-deep">
        Información vital del paciente
      </h1>
      <p className="mt-2 text-[14px] leading-[1.6] text-muted">
        Ingresá tu nombre y matrícula para ver alergias, medicación y contacto de emergencia. El
        acceso dura 30 minutos y queda registrado.
      </p>

      <form onSubmit={enviar} noValidate className="mt-6 grid gap-4">
        {tarjeta ? (
          // Con la tarjeta no hay nada que tipear: el QR ya trajo la credencial.
          <p className="flex items-center gap-2 rounded-[10px] bg-surface-teal px-4 py-3 text-[14px] font-semibold text-brand-hover">
            <span aria-hidden="true" className="size-2 rounded-full bg-brand" />
            Tarjeta de emergencia del paciente
          </p>
        ) : (
          <Campo
            id="codigo"
            label="Código MediPass"
            value={codigo}
            onChange={setCodigo}
            autoComplete="off"
            mono
          />
        )}
        <Campo
          id="nombre"
          label="Tu nombre y apellido"
          value={nombre}
          onChange={setNombre}
          autoComplete="name"
          autoFocus={codigoInicial !== '' || tarjeta !== null}
        />
        <Campo
          id="matricula"
          label="Matrícula"
          value={matricula}
          onChange={setMatricula}
          autoComplete="off"
          errorId={matriculaConError ? 'acceso-error' : undefined}
        />

        {error && (
          <p
            id="acceso-error"
            role="alert"
            className="rounded-[10px] border border-danger/30 bg-danger/5 px-4 py-3 text-[14px] font-semibold text-danger"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={abriendo}
          className="mt-1 rounded-[9px] bg-brand-deep py-3.5 text-[15px] font-bold text-white transition-opacity disabled:cursor-wait disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          {abrir.isPending ? 'Abriendo…' : 'Ver información vital'}
        </button>
        {user?.role === 'PROFESIONAL' && (
          <button
            type="button"
            onClick={entrarConCuenta}
            disabled={abriendo}
            className="rounded-[9px] border border-brand-deep py-3.5 text-[15px] font-bold text-brand-deep disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {conCuenta.isPending ? 'Abriendo…' : 'Entrar con mi cuenta de profesional'}
          </button>
        )}
      </form>
    </section>
  );
}

function Campo({
  id,
  label,
  value,
  onChange,
  autoComplete,
  autoFocus = false,
  mono = false,
  errorId,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  autoFocus?: boolean;
  mono?: boolean;
  /** El id del mensaje de error, si este campo es el que falla. */
  errorId?: string;
}) {
  return (
    <label htmlFor={id} className="grid gap-1.5">
      <span className="text-[13px] font-semibold text-brand-deep">{label}</span>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        autoCapitalize={mono ? 'characters' : 'words'}
        spellCheck={false}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        className={`min-h-12 rounded-[10px] border border-line-strong bg-white px-4 text-[16px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30 ${
          mono ? 'font-mono tracking-[0.12em]' : ''
        }`}
      />
    </label>
  );
}

function AccesoAbierto({
  sesionId,
  onVencido,
  onTerminar,
}: {
  sesionId: string;
  onVencido: (mensaje: string) => void;
  onTerminar: () => void;
}) {
  const now = useNow(1000);
  const sesion = useQuery({
    queryKey: ['medipass', 'session', sesionId],
    queryFn: () => getEmergencySession(sesionId),
    // Cada minuto: si el paciente lo revocó o venció, la pantalla se entera.
    // Después de un error se reintenta antes, para salir rápido del aviso.
    refetchInterval: (query) => (query.state.status === 'error' ? 15_000 : 60_000),
    retry: false,
  });

  const expiraEl = sesion.data?.expiraEl;
  const vital = sesion.data?.vital;
  const restante = expiraEl ? new Date(expiraEl).getTime() - now.getTime() : null;
  // Solo el 410 (vencido o revocado) o la cuenta regresiva en cero cierran el
  // acceso. Un corte de red, un 500 o un 429 en el refetch de cada minuto no: en
  // una guardia con mala señal, cerrar haría perder la información vital y el
  // código ya no serviría para reabrirla.
  const vencio =
    (sesion.isError && (sesion.error as Partial<ApiError>).status === 410) ||
    (restante !== null && restante <= 0);

  // Vencido o revocado: vuelve al formulario con el motivo.
  useEffect(() => {
    if (!vencio) return;
    onVencido(sesion.isError ? sesion.error.message : SESION_VENCIDA);
  }, [vencio, onVencido, sesion.isError, sesion.error]);

  if (vencio) return null;

  // Falló la primera carga, sin nada que mostrar: se ofrece reintentar en vez
  // de descartar un acceso que puede seguir vigente.
  if (sesion.isError && !vital) {
    return (
      <div role="alert" className="grid gap-3 rounded-[14px] bg-white px-6 py-6 text-center">
        <p className="text-[14px] font-semibold text-danger">{sesion.error.message}</p>
        <button
          type="button"
          onClick={() => void sesion.refetch()}
          className="justify-self-center rounded-[9px] bg-brand-deep px-5 py-2.5 text-[14px] font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (!vital || restante === null) {
    return (
      <p role="status" className="text-center text-[14px] text-on-night">
        Abriendo el MediPass…
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      {sesion.isError && (
        // react-query conserva el último dato bueno: se sigue mostrando, con aviso.
        <p
          role="status"
          className="rounded-[10px] border border-white/15 bg-white/5 px-4 py-2.5 text-center text-[13px] text-on-night"
        >
          No pudimos actualizar el acceso. Reintentando…
        </p>
      )}
      <VitalBlockCard
        vital={vital}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-6 py-4 sm:px-7">
            <p role="timer" className="text-[12px] text-on-night-soft">
              El acceso vence en{' '}
              <span className="font-bold tabular-nums text-brand-bright">
                {cuentaRegresiva(restante)}
              </span>
            </p>
            <button
              type="button"
              onClick={onTerminar}
              className="rounded-[8px] border border-white/20 px-4 py-2 text-[13px] font-bold text-white hover:border-white/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-bright"
            >
              Terminar acceso
            </button>
          </div>
        }
      />
      <p className="text-center text-[12px] leading-[1.6] text-on-night-soft">
        Este acceso queda registrado y se limita al bloque vital. Las notas clínicas completas
        requieren la autorización explícita del paciente.
      </p>
    </div>
  );
}
