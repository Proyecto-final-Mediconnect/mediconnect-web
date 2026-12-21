import { useState, type FormEvent } from 'react';
import type {
  PlatformSettings,
  PlatformSettingsValues,
} from '../features/admin/api/adminSettingsApi';
import { usePlatformSettings, useUpdatePlatformSettings } from '../features/admin/hooks/useAdmin';
import { Button } from '../shared/ui/Button';
import { ConfirmDialog } from '../shared/ui/ConfirmDialog';
import { formatDateTime } from '../features/admin/lib/reconciliation';
import { DashboardLayout } from './DashboardLayout';

type Clave = keyof PlatformSettingsValues;
type Formulario = Record<Clave, string>;
type Errores = Partial<Record<Clave, string>>;

/** Los mismos límites que valida el backend (`UpdatePlatformSettingsDto`). */
const MAX_PERCENT = 50;
const MIN_DIAS = 1;
const MAX_DIAS = 365;

/**
 * Desde cuándo rige un cambio: las comisiones se congelan en el turno al
 * reservar y el plazo de baja en la deuda al crearse; el tope de recupero se
 * lee en cada recupero, así que alcanza también a las deudas abiertas.
 */
type Alcance = 'nuevas' | 'inmediato';

const CAMPOS: {
  clave: Clave;
  label: string;
  ayuda: string;
  sufijo: '%' | 'días';
  alcance: Alcance;
}[] = [
  {
    clave: 'commissionFirstPercent',
    label: 'Comisión de la primera consulta',
    ayuda: 'La primera vez que un paciente se atiende con un profesional.',
    sufijo: '%',
    alcance: 'nuevas',
  },
  {
    clave: 'commissionFollowupPercent',
    label: 'Comisión de las consultas siguientes',
    ayuda: 'Desde la segunda consulta del paciente con el mismo profesional.',
    sufijo: '%',
    alcance: 'nuevas',
  },
  {
    clave: 'debtRecoveryCapPercent',
    label: 'Tope de recupero de deuda',
    ayuda: 'Lo máximo que se descuenta de cada cobro de un profesional que debe.',
    sufijo: '%',
    alcance: 'inmediato',
  },
  {
    clave: 'debtDelistDays',
    // ENG-278: "baja" sonaba a eliminar la cuenta. Es una suspensión: el
    // profesional deja de aparecer en el catálogo hasta que salde.
    label: 'Plazo para saldar una deuda',
    ayuda:
      'Días que tiene un profesional para saldar lo que debe. Si no lo salda, se lo suspende del catálogo: deja de aparecer en las búsquedas hasta que pague. Su cuenta no se elimina.',
    sufijo: 'días',
    alcance: 'nuevas',
  },
];

const TEXTO_ALCANCE: Record<Alcance, string> = {
  nuevas:
    'Las comisiones y el plazo para saldar deudas rigen para las reservas nuevas: los turnos ya reservados conservan su comisión y las deudas ya registradas, su plazo.',
  inmediato: 'El tope de recupero se aplica de inmediato, también a las deudas abiertas.',
};

/** Los textos de alcance de los campos que cambiaron, sin repetir. */
function alcancesDe(cambios: Partial<PlatformSettingsValues>): string[] {
  const alcances = new Set(
    CAMPOS.filter(({ clave }) => cambios[clave] !== undefined).map(({ alcance }) => alcance),
  );
  return (['nuevas', 'inmediato'] as const)
    .filter((a) => alcances.has(a))
    .map((a) => TEXTO_ALCANCE[a]);
}

const NUMERO = /^\d+([.,]\d+)?$/;
const DOS_DECIMALES = /^\d+([.,]\d{1,2})?$/;
const ENTERO = /^\d{1,3}$/;

const aNumero = (texto: string) => Number(texto.trim().replace(',', '.'));

function aFormulario(s: PlatformSettingsValues): Formulario {
  return {
    commissionFirstPercent: String(s.commissionFirstPercent),
    commissionFollowupPercent: String(s.commissionFollowupPercent),
    debtRecoveryCapPercent: String(s.debtRecoveryCapPercent),
    debtDelistDays: String(s.debtDelistDays),
  };
}

/** Valida como el backend y, si todo está bien, devuelve los números. */
function validar(form: Formulario): { errores: Errores; valores?: PlatformSettingsValues } {
  const errores: Errores = {};
  const valores = {} as PlatformSettingsValues;
  for (const { clave, sufijo } of CAMPOS) {
    const texto = form[clave].trim();
    if (sufijo === '%') {
      const n = aNumero(texto);
      // El rango antes que el formato: con `100` importa el máximo, no los decimales.
      if (!NUMERO.test(texto)) {
        errores[clave] = 'Ingresá un porcentaje, por ejemplo 10 o 12,5.';
      } else if (n > MAX_PERCENT) {
        errores[clave] = `No puede ser mayor a ${MAX_PERCENT} %.`;
      } else if (clave === 'debtRecoveryCapPercent' && n <= 0) {
        // La base exige un tope mayor a 0 (el backend acepta desde 0,01).
        errores[clave] = 'Tiene que ser mayor a 0 %.';
      } else if (!DOS_DECIMALES.test(texto)) {
        errores[clave] = 'Ingresá un porcentaje con hasta 2 decimales.';
      } else {
        valores[clave] = n;
      }
    } else {
      const n = Number(texto);
      if (!ENTERO.test(texto) || n < MIN_DIAS || n > MAX_DIAS) {
        errores[clave] = `Ingresá un número entero de días, de ${MIN_DIAS} a ${MAX_DIAS}.`;
      } else {
        valores[clave] = n;
      }
    }
  }
  return Object.keys(errores).length > 0 ? { errores } : { errores, valores };
}

function cambiosEntre(
  antes: PlatformSettingsValues,
  despues: PlatformSettingsValues,
): Partial<PlatformSettingsValues> {
  const cambios: Partial<PlatformSettingsValues> = {};
  for (const { clave } of CAMPOS) {
    if (antes[clave] !== despues[clave]) cambios[clave] = despues[clave];
  }
  return cambios;
}

const conSufijo = (n: number, sufijo: '%' | 'días') => `${n.toLocaleString('es-AR')} ${sufijo}`;

/**
 * Comisiones (ENG-258): el administrador cambia los porcentajes de comisión y
 * las reglas de deuda de la plataforma (ADR-019 §2 y §5).
 *
 * Las comisiones y el plazo de baja rigen para lo nuevo (se congelan en el
 * turno y en la deuda); el tope de recupero se aplica de inmediato, también a
 * las deudas abiertas. El backend valida lo mismo que acá y deja cada cambio
 * en la auditoría.
 */
export function AdminCommissionsPage() {
  const settings = usePlatformSettings();

  return (
    <DashboardLayout
      // ENG-303: sin `greeting`, el título va una vez y con la tipografía de
      // las demás pantallas del admin (antes salía arriba y otra vez abajo).
      barTitle="Comisiones"
      subtitle="Los porcentajes que cobra MediConnect y las reglas para recuperar deudas de los profesionales."
    >
      {settings.isPending ? (
        <div
          role="status"
          aria-label="Cargando las comisiones"
          className="h-[420px] animate-pulse rounded-[14px] bg-line-soft"
        />
      ) : settings.isError ? (
        <div
          role="alert"
          className="grid justify-items-start gap-3 rounded-[14px] border border-danger/30 bg-danger/5 px-5 py-4"
        >
          <p className="text-sm text-danger">{settings.error.message}</p>
          <Button variant="secondary" onClick={() => void settings.refetch()}>
            Reintentar
          </Button>
        </div>
      ) : (
        <Formulario vigente={settings.data} />
      )}
    </DashboardLayout>
  );
}

function Formulario({ vigente }: { vigente: PlatformSettings }) {
  const guardar = useUpdatePlatformSettings();
  const [form, setForm] = useState<Formulario>(() => aFormulario(vigente));
  const [errores, setErrores] = useState<Errores>({});
  const [pendientes, setPendientes] = useState<Partial<PlatformSettingsValues> | null>(null);
  const [guardado, setGuardado] = useState<Partial<PlatformSettingsValues> | null>(null);

  // Compara números, no textos: `10,0` es lo mismo que `10`.
  const sinCambios = CAMPOS.every(
    ({ clave }) => form[clave].trim() !== '' && aNumero(form[clave]) === vigente[clave],
  );

  function enviar(e: FormEvent) {
    e.preventDefault();
    setGuardado(null);
    const { errores, valores } = validar(form);
    setErrores(errores);
    if (!valores) return;
    const cambios = cambiosEntre(vigente, valores);
    if (Object.keys(cambios).length > 0) setPendientes(cambios);
  }

  function confirmar() {
    if (!pendientes) return;
    const cambios = pendientes;
    guardar.mutate(cambios, {
      onSuccess: (nuevo) => {
        setForm(aFormulario(nuevo));
        setGuardado(cambios);
      },
      onSettled: () => setPendientes(null),
    });
  }

  return (
    <form
      noValidate
      onSubmit={enviar}
      aria-label="Comisiones y reglas de deuda"
      className="grid gap-5 rounded-[14px] border border-line bg-white p-5"
    >
      <p className="rounded-[10px] bg-surface-teal px-4 py-3 text-[13px] leading-[1.6] text-brand-deep">
        Las comisiones y el plazo de baja rigen para las <strong>reservas nuevas</strong>: los
        turnos ya reservados conservan su comisión y las deudas ya registradas, su plazo. El tope de
        recupero se aplica <strong>de inmediato</strong>, también a las deudas abiertas.
      </p>

      <div className="grid gap-5 sm:grid-cols-2">
        {CAMPOS.map((campo) => (
          <Campo
            key={campo.clave}
            {...campo}
            value={form[campo.clave]}
            error={errores[campo.clave]}
            onChange={(value) => {
              setForm((f) => ({ ...f, [campo.clave]: value }));
              setGuardado(null);
              // Que no quede a la vista el error del último guardado.
              if (guardar.isError) guardar.reset();
            }}
          />
        ))}
      </div>

      {guardar.isError && (
        <p role="alert" className="text-sm text-danger">
          {guardar.error.message}
        </p>
      )}
      {guardado && (
        <div role="status" className="grid gap-1 text-sm text-brand">
          <p className="font-semibold">Guardamos los cambios.</p>
          {alcancesDe(guardado).map((texto) => (
            <p key={texto}>{texto}</p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12px] text-muted">
          Última modificación:{' '}
          {/* ENG-303: mismo formato que el resto (antes «8/12/26, 11:32 a. m.»). */}
          {formatDateTime(vigente.updatedAt)}
        </p>
        <Button type="submit" disabled={sinCambios || guardar.isPending}>
          {guardar.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </div>

      <ConfirmDialog
        open={pendientes !== null}
        titulo="¿Guardar los cambios?"
        confirmar="Guardar"
        pendiente={guardar.isPending}
        onConfirm={confirmar}
        onCancel={() => setPendientes(null)}
      >
        <ul className="grid gap-1">
          {CAMPOS.filter(({ clave }) => pendientes?.[clave] !== undefined).map(
            ({ clave, label, sufijo }) => (
              <li key={clave}>
                {label}: {conSufijo(vigente[clave], sufijo)} →{' '}
                <strong className="text-brand-deep">
                  {conSufijo(pendientes![clave]!, sufijo)}
                </strong>
              </li>
            ),
          )}
        </ul>
        {pendientes &&
          alcancesDe(pendientes).map((texto) => (
            <p key={texto} className="mt-2">
              {texto}
            </p>
          ))}
      </ConfirmDialog>
    </form>
  );
}

function Campo({
  clave,
  label,
  ayuda,
  sufijo,
  value,
  error,
  onChange,
}: {
  clave: Clave;
  label: string;
  ayuda: string;
  sufijo: '%' | 'días';
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = `settings-${clave}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-brand-deep">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode={sufijo === '%' ? 'decimal' : 'numeric'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={`${id}-ayuda${error ? ` ${id}-error` : ''}`}
          className={`w-full rounded-[10px] border py-3 pl-4 pr-14 text-[15px] font-medium text-ink outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/25 ${
            error ? 'border-danger' : 'border-line-strong'
          }`}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-4 text-sm font-semibold text-muted"
        >
          {sufijo}
        </span>
      </div>
      <p id={`${id}-ayuda`} className="text-[12px] leading-[1.5] text-muted">
        {ayuda}
      </p>
      {error && (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
